import type {
	AskQuestionAnswer,
	AskQuestionArgs,
} from "@cadmus/contract/tools";
import { ASK_QUESTION_TOOL_NAME } from "@cadmus/contract/tools";

export { ASK_QUESTION_TOOL_NAME };

export function parseAskQuestionArgs(args: unknown): AskQuestionArgs | null {
	if (!args || typeof args !== "object" || Array.isArray(args)) return null;
	const rec = args as Record<string, unknown>;
	const question = typeof rec.question === "string" ? rec.question.trim() : "";
	if (!question) return null;
	if (rec.type !== "single" && rec.type !== "multiple") return null;
	if (
		!Array.isArray(rec.options) ||
		rec.options.length < 2 ||
		rec.options.length > 4
	) {
		return null;
	}
	const options: AskQuestionArgs["options"] = [];
	const seen = new Set<string>();
	for (let i = 0; i < rec.options.length; i++) {
		const item = rec.options[i];
		if (!item || typeof item !== "object" || Array.isArray(item)) return null;
		const opt = item as Record<string, unknown>;
		const label = typeof opt.label === "string" ? opt.label.trim() : "";
		if (!label) return null;
		const id =
			typeof opt.id === "string" && opt.id.trim()
				? opt.id.trim()
				: `opt_${i + 1}`;
		if (seen.has(id)) return null;
		seen.add(id);
		const description =
			typeof opt.description === "string" && opt.description.trim()
				? opt.description.trim()
				: undefined;
		options.push({
			id,
			label,
			...(description ? { description } : {}),
		});
	}
	return { question, options, type: rec.type };
}

export function parseAskQuestionAnswer(raw: unknown): AskQuestionAnswer | null {
	if (!raw) return null;
	let parsed: unknown = raw;
	if (typeof raw === "string") {
		try {
			parsed = JSON.parse(raw);
		} catch {
			return null;
		}
	}
	if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
		return null;
	}
	const rec = parsed as Record<string, unknown>;
	if (!Array.isArray(rec.selected)) return null;
	const selected = rec.selected.filter(
		(id): id is string => typeof id === "string" && id.trim().length > 0,
	);
	const other =
		typeof rec.other === "string" && rec.other.trim()
			? rec.other.trim()
			: undefined;
	if (selected.length === 0 && !other) return null;
	return { selected, ...(other ? { other } : {}) };
}

export function formatAskQuestionAnswerSummary(
	question: AskQuestionArgs,
	answer: AskQuestionAnswer,
): string {
	const labels = answer.selected
		.map((id) => question.options.find((o) => o.id === id)?.label ?? id)
		.filter(Boolean);
	const parts: string[] = [];
	if (labels.length > 0) parts.push(labels.join(", "));
	if (answer.other) parts.push(answer.other);
	return parts.join(" · ") || "Answered";
}
