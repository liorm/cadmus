import {
	ASK_QUESTION_TOOL_NAME,
	type AskQuestionAnswer,
	type AskQuestionArgs,
	type AskQuestionOption,
} from "@cadmus/contract/tools";
import type { Context } from "@earendil-works/chord/context";
import {
	defineExtension,
	defineSignal,
	defineTool,
	type ToolExecutionApi,
} from "@earendil-works/pi-durable";
import { Type } from "typebox";
import { getLogger } from "../log.js";
import type { CadmusExtensionDescriptor } from "./cadmus-tools.js";
import { toolError, toolText } from "./file-tools.js";

/** How long a parked ask_question waits before expiring (7 days). */
export const ASK_QUESTION_TIMEOUT_MS = 7 * 24 * 60 * 60 * 1000;

const AskQuestionAnswerSignal = defineSignal({
	name: "cadmus.ask_question_answer",
	version: 1,
	schema: Type.Object({
		selected: Type.Array(Type.String()),
		other: Type.Optional(Type.String()),
	}),
});

export { AskQuestionAnswerSignal };

const AskQuestionOptionSchema = Type.Object({
	id: Type.Optional(
		Type.String({
			minLength: 1,
			description:
				"Stable option id returned in the tool result when selected. Defaults to opt_1..opt_N when omitted.",
		}),
	),
	label: Type.String({
		minLength: 1,
		description: "Short option label shown in the UI.",
	}),
	description: Type.Optional(
		Type.String({
			description: "Optional longer description under the label.",
		}),
	),
});

const AskQuestionParameters = Type.Object({
	question: Type.String({
		minLength: 1,
		description: "Question text presented to the user.",
	}),
	options: Type.Array(AskQuestionOptionSchema, {
		minItems: 2,
		maxItems: 4,
		description: "Two to four selectable options.",
	}),
	type: Type.Union([Type.Literal("single"), Type.Literal("multiple")], {
		description:
			"single: at most one option. multiple: zero or more options. The UI also offers free-text other.",
	}),
});

export function normalizeAskQuestionArgs(
	raw: unknown,
): { ok: true; value: AskQuestionArgs } | { ok: false; error: string } {
	if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
		return { ok: false, error: "ask_question arguments must be an object." };
	}
	const rec = raw as Record<string, unknown>;
	const question = typeof rec.question === "string" ? rec.question.trim() : "";
	if (!question) {
		return { ok: false, error: "question is required." };
	}
	const type = rec.type;
	if (type !== "single" && type !== "multiple") {
		return { ok: false, error: "type must be 'single' or 'multiple'." };
	}
	if (!Array.isArray(rec.options)) {
		return { ok: false, error: "options must be an array of 2 to 4 items." };
	}
	if (rec.options.length < 2 || rec.options.length > 4) {
		return { ok: false, error: "options must contain 2 to 4 items." };
	}
	const options: AskQuestionOption[] = [];
	const seen = new Set<string>();
	for (let i = 0; i < rec.options.length; i++) {
		const item = rec.options[i];
		if (!item || typeof item !== "object" || Array.isArray(item)) {
			return { ok: false, error: `options[${i}] must be an object.` };
		}
		const opt = item as Record<string, unknown>;
		const label = typeof opt.label === "string" ? opt.label.trim() : "";
		if (!label) {
			return { ok: false, error: `options[${i}].label is required.` };
		}
		const idRaw =
			typeof opt.id === "string" && opt.id.trim()
				? opt.id.trim()
				: `opt_${i + 1}`;
		if (seen.has(idRaw)) {
			return { ok: false, error: `Duplicate option id '${idRaw}'.` };
		}
		seen.add(idRaw);
		const description =
			typeof opt.description === "string" && opt.description.trim()
				? opt.description.trim()
				: undefined;
		options.push({
			id: idRaw,
			label,
			...(description ? { description } : {}),
		});
	}
	return { ok: true, value: { question, options, type } };
}

export function normalizeAskQuestionAnswer(
	raw: {
		selected?: unknown;
		other?: unknown;
	},
	question: AskQuestionArgs,
): { ok: true; value: AskQuestionAnswer } | { ok: false; error: string } {
	const selectedRaw = Array.isArray(raw.selected) ? raw.selected : [];
	const selected: string[] = [];
	const allowed = new Set(question.options.map((o) => o.id));
	for (const id of selectedRaw) {
		if (typeof id !== "string" || !id.trim()) {
			return { ok: false, error: "selected ids must be non-empty strings." };
		}
		const trimmed = id.trim();
		if (!allowed.has(trimmed)) {
			return { ok: false, error: `Unknown option id '${trimmed}'.` };
		}
		if (!selected.includes(trimmed)) selected.push(trimmed);
	}
	if (question.type === "single" && selected.length > 1) {
		return {
			ok: false,
			error: "single selection allows at most one option.",
		};
	}
	const other =
		typeof raw.other === "string" && raw.other.trim()
			? raw.other.trim()
			: undefined;
	if (selected.length === 0 && !other) {
		return {
			ok: false,
			error: "Select at least one option or provide other text.",
		};
	}
	return {
		ok: true,
		value: {
			selected,
			...(other ? { other } : {}),
		},
	};
}

async function readDeliveredAnswer(
	api: ToolExecutionApi,
	context: Context,
): Promise<AskQuestionAnswer | "expired" | undefined> {
	const state = await api.readSignal(AskQuestionAnswerSignal, "done", context);
	if (state === undefined) return undefined;
	if ("expired" in state) return "expired";
	return state.value as AskQuestionAnswer;
}

export function askQuestionToolsExtension() {
	return defineExtension({
		name: "cadmus.ask-question",
		tools: [
			defineTool({
				name: ASK_QUESTION_TOOL_NAME,
				description:
					"Ask the user a multiple-choice question with 2–4 options. type is single (pick one) or multiple (pick any). The UI also offers a free-text other answer. The tool parks until the user answers; the structured answer returns as the tool result. Prefer this for clarifications and first-run focus questions.",
				parameters: AskQuestionParameters,
				replay: "safe",
				executionMode: "sequential",
				async execute(args, api, context) {
					const prior = await api.memo<AskQuestionAnswer>("result", context);
					if (prior !== undefined) {
						return toolText(JSON.stringify(prior));
					}

					const normalized = normalizeAskQuestionArgs(args);
					if (!normalized.ok) return toolError(normalized.error);

					const delivered = await readDeliveredAnswer(api, context);
					if (delivered === "expired") {
						return toolError("ask_question timed out waiting for an answer.");
					}
					if (delivered !== undefined) {
						await api.memo("result", delivered, context);
						return toolText(JSON.stringify(delivered));
					}

					// Normalize option ids into details so reconnecting UIs see stable ids.
					await api.details(
						{
							question: normalized.value.question,
							options: normalized.value.options,
							type: normalized.value.type,
						},
						context,
					);

					getLogger().debug("ask_question parked", {
						callId: api.callId,
						type: normalized.value.type,
						optionCount: normalized.value.options.length,
					});

					return {
						sleep: {
							checkpoint: { parked: true as const },
							signals: [AskQuestionAnswerSignal.key("done")],
							until: api.now() + ASK_QUESTION_TIMEOUT_MS,
						},
					};
				},
				async cancel(_args, api, context) {
					getLogger().debug("ask_question cancelled while parked", {
						callId: api.callId,
						checkpoint: api.checkpoint,
					});
					void context;
				},
			}),
		],
	});
}

export function askQuestionToolsExtensionDescriptor(): CadmusExtensionDescriptor {
	return {
		extension: askQuestionToolsExtension(),
		defaultEnabled: true,
		allowlistPolicy: { mode: "catalog" },
		isActive: (ctx) => !ctx.isConsultMember && !ctx.isHarvest,
	};
}
