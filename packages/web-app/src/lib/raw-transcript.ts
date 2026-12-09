import type { RawTranscriptEntry } from "@cadmus/contract/types";

/** One collapsible/detail section inside a raw entry card. */
export interface RawSection {
	label: string;
	body: string;
	tone?: "default" | "muted" | "accent" | "danger";
	collapsible?: boolean;
	defaultCollapsed?: boolean;
	/** Prefer monospace / JSON formatting. */
	mono?: boolean;
}

/** Typed presentation of one durable Pi transcript entry for the admin raw view. */
export interface RawEntryView {
	id: string;
	entryId: number;
	kind: string;
	badge: string;
	title: string;
	meta: string[];
	sections: RawSection[];
	/** True when the entry kind is not one of the known pi.* kinds. */
	unknown?: boolean;
}

/** @deprecated Prefer RawEntryView; kept for callers that still flatten to lines. */
export interface RawLine {
	id: string;
	role:
		| "user"
		| "assistant"
		| "system"
		| "thinking"
		| "tool_call"
		| "tool_result"
		| "compaction"
		| "reset"
		| "usage"
		| "error"
		| "unknown";
	time?: string;
	name?: string;
	body: string;
}

function clock(timestamp: unknown): string | undefined {
	if (typeof timestamp !== "number" || !Number.isFinite(timestamp)) return;
	const date = new Date(timestamp);
	const hh = String(date.getHours()).padStart(2, "0");
	const mm = String(date.getMinutes()).padStart(2, "0");
	const ss = String(date.getSeconds()).padStart(2, "0");
	return `${hh}:${mm}:${ss}`;
}

function prettyJson(value: unknown): string {
	try {
		return JSON.stringify(value, null, 2);
	} catch {
		return String(value);
	}
}

function textOf(content: unknown): string {
	if (typeof content === "string") return content;
	if (!Array.isArray(content)) return "";
	const parts: string[] = [];
	for (const part of content) {
		if (typeof part === "string") {
			parts.push(part);
			continue;
		}
		if (!part || typeof part !== "object") continue;
		const block = part as { type?: string; text?: string };
		if (
			(block.type === "text" || block.type === undefined) &&
			typeof block.text === "string"
		) {
			parts.push(block.text);
		}
	}
	return parts.join("\n").trim();
}

function thinkingOf(content: unknown): string[] {
	if (!Array.isArray(content)) return [];
	const parts: string[] = [];
	for (const part of content) {
		if (!part || typeof part !== "object") continue;
		const block = part as {
			type?: string;
			thinking?: string;
			redacted?: boolean;
		};
		if (block.type !== "thinking") continue;
		if (block.redacted) {
			parts.push("[redacted thinking]");
			continue;
		}
		if (typeof block.thinking === "string" && block.thinking.trim()) {
			parts.push(block.thinking);
		}
	}
	return parts;
}

function imagesOf(
	content: unknown,
): Array<{ mimeType: string; bytes: number }> {
	if (!Array.isArray(content)) return [];
	const images: Array<{ mimeType: string; bytes: number }> = [];
	for (const part of content) {
		if (!part || typeof part !== "object") continue;
		const block = part as { type?: string; mimeType?: string; data?: string };
		if (block.type !== "image" || typeof block.mimeType !== "string") continue;
		images.push({
			mimeType: block.mimeType,
			bytes: typeof block.data === "string" ? block.data.length : 0,
		});
	}
	return images;
}

function toolCallsOf(
	content: unknown,
): Array<{ name: string; id?: string; args: string; kind: string }> {
	if (!Array.isArray(content)) return [];
	const calls: Array<{
		name: string;
		id?: string;
		args: string;
		kind: string;
	}> = [];
	for (const part of content) {
		if (!part || typeof part !== "object") continue;
		const block = part as {
			type?: string;
			id?: string;
			name?: string;
			arguments?: unknown;
			args?: unknown;
			status?: string;
			result?: unknown;
		};
		if (
			block.type !== "toolCall" &&
			block.type !== "tool_call" &&
			block.type !== "serverTool"
		) {
			continue;
		}
		const raw = block.arguments ?? block.args ?? {};
		const args = typeof raw === "string" ? raw : prettyJson(raw);
		calls.push({
			name: block.name ?? "tool",
			id: typeof block.id === "string" ? block.id : undefined,
			args,
			kind: block.type ?? "toolCall",
		});
	}
	return calls;
}

function usageSummary(usage: unknown): string | undefined {
	if (!usage || typeof usage !== "object") return;
	const u = usage as Record<string, unknown>;
	const parts: string[] = [];
	for (const key of [
		"input",
		"output",
		"cacheRead",
		"cacheWrite",
		"reasoning",
		"totalTokens",
	] as const) {
		const value = u[key];
		if (typeof value === "number" && Number.isFinite(value)) {
			parts.push(`${key}=${value}`);
		}
	}
	const cost = u.cost;
	if (cost && typeof cost === "object") {
		const total = (cost as { total?: unknown }).total;
		if (typeof total === "number" && Number.isFinite(total)) {
			parts.push(`cost.total=${total}`);
		}
	}
	return parts.length > 0 ? parts.join(" · ") : prettyJson(usage);
}

function badgeForKind(kind: string): string {
	switch (kind) {
		case "pi.user":
		case "user":
			return "user";
		case "pi.assistant":
		case "assistant":
			return "assistant";
		case "pi.system":
		case "system":
			return "system";
		case "pi.tool-result":
		case "pi.toolResult":
		case "toolResult":
			return "tool_result";
		case "pi.compaction":
		case "compaction":
			return "compaction";
		case "pi.reset":
		case "reset":
			return "reset";
		default:
			return kind.startsWith("pi.") ? kind.slice(3) : kind || "unknown";
	}
}

function pushFullJson(sections: RawSection[], entry: RawTranscriptEntry) {
	sections.push({
		label: "Full entry JSON",
		body: prettyJson(entry),
		mono: true,
		collapsible: true,
		defaultCollapsed: true,
		tone: "muted",
	});
}

function viewFromMessage(
	entry: RawTranscriptEntry,
	message: Record<string, unknown>,
	index: number,
): RawEntryView {
	const role = typeof message.role === "string" ? message.role : "unknown";
	const time = clock(message.timestamp);
	const content = message.content;
	const meta: string[] = [`#${entry.id}`];
	if (time) meta.push(time);
	if (typeof entry.head === "number") meta.push(`head=${entry.head}`);
	if (typeof entry.byTaskId === "number") meta.push(`task=${entry.byTaskId}`);

	const sections: RawSection[] = [];
	const thinking = thinkingOf(content);
	const images = imagesOf(content);
	const calls = toolCallsOf(content);
	const body = textOf(content);

	if (role === "system") {
		if (body) {
			sections.push({ label: "Content", body, mono: true });
		}
		if (message.sections && typeof message.sections === "object") {
			sections.push({
				label: "Prompt sections",
				body: prettyJson(message.sections),
				mono: true,
				collapsible: true,
			});
		}
		if (Array.isArray(message.toolsAdded) && message.toolsAdded.length > 0) {
			sections.push({
				label: "Tools added",
				body: prettyJson(message.toolsAdded),
				mono: true,
				collapsible: true,
			});
		}
		if (
			Array.isArray(message.toolsRemoved) &&
			message.toolsRemoved.length > 0
		) {
			sections.push({
				label: "Tools removed",
				body: prettyJson(message.toolsRemoved),
				mono: true,
				collapsible: true,
			});
		}
		if (sections.length === 0) {
			sections.push({
				label: "System delta",
				body: "Positional system/prompt/tool change (empty content).",
				tone: "muted",
			});
		}
	} else if (role === "user" || role === "assistant") {
		if (body) sections.push({ label: "Text", body });
		for (const [i, think] of thinking.entries()) {
			sections.push({
				label: thinking.length > 1 ? `Thinking ${i + 1}` : "Thinking",
				body: think,
				tone: "accent",
				collapsible: true,
			});
		}
		for (const [i, call] of calls.entries()) {
			sections.push({
				label: `${call.kind}: ${call.name}${call.id ? ` (${call.id})` : ""}`,
				body: call.args,
				mono: true,
				collapsible: true,
			});
			void i;
		}
		for (const image of images) {
			sections.push({
				label: "Image",
				body: `${image.mimeType} · ${image.bytes} base64 chars`,
				tone: "muted",
			});
		}
		if (role === "assistant") {
			if (typeof message.provider === "string") {
				meta.push(`provider=${message.provider}`);
			}
			if (typeof message.model === "string") {
				meta.push(`model=${message.model}`);
			}
			if (typeof message.responseModel === "string") {
				meta.push(`responseModel=${message.responseModel}`);
			}
			if (typeof message.thinkingLevel === "string") {
				meta.push(`thinking=${message.thinkingLevel}`);
			}
			if (typeof message.providerThinkingLevel === "string") {
				meta.push(`providerThinking=${message.providerThinkingLevel}`);
			}
			if (typeof message.stopReason === "string") {
				meta.push(`stop=${message.stopReason}`);
			}
			if (typeof message.rawStopReason === "string") {
				meta.push(`rawStop=${message.rawStopReason}`);
			}
			if (typeof message.durationMs === "number") {
				meta.push(`${message.durationMs}ms`);
			}
			if (typeof message.api === "string") {
				meta.push(`api=${message.api}`);
			}
			const usage = usageSummary(message.usage);
			if (usage) {
				sections.push({
					label: "Usage",
					body: usage,
					mono: true,
					tone: "muted",
				});
			}
			if (typeof message.errorMessage === "string" && message.errorMessage) {
				sections.push({
					label: "Error",
					body: message.errorMessage,
					tone: "danger",
				});
			}
			if (message.diagnostics !== undefined) {
				sections.push({
					label: "Diagnostics",
					body: prettyJson(message.diagnostics),
					mono: true,
					collapsible: true,
					defaultCollapsed: true,
					tone: "muted",
				});
			}
			if (message.deferred !== undefined) {
				sections.push({
					label: "Deferred",
					body: prettyJson(message.deferred),
					mono: true,
					collapsible: true,
					defaultCollapsed: true,
				});
			}
		}
		if (sections.length === 0) {
			sections.push({
				label: "Payload",
				body: prettyJson(message),
				mono: true,
				collapsible: true,
			});
		}
	} else if (role === "toolResult" || role === "tool_result") {
		const name =
			typeof message.toolName === "string" ? message.toolName : "tool";
		if (typeof message.toolCallId === "string") {
			meta.push(`call=${message.toolCallId}`);
		}
		if (message.isError) meta.push("error");
		if (typeof message.durationMs === "number") {
			meta.push(`${message.durationMs}ms`);
		}
		sections.push({
			label: `Result: ${name}`,
			body: body || (message.isError ? "error" : "ok"),
			mono: true,
			tone: message.isError ? "danger" : "default",
		});
		if (message.details !== undefined) {
			sections.push({
				label: "Details",
				body: prettyJson(message.details),
				mono: true,
				collapsible: true,
				defaultCollapsed: true,
			});
		}
		if (message.nestedCalls !== undefined) {
			sections.push({
				label: "Nested calls",
				body: prettyJson(message.nestedCalls),
				mono: true,
				collapsible: true,
				defaultCollapsed: true,
			});
		}
		const usage = usageSummary(message.usage);
		if (usage) {
			sections.push({
				label: "Tool usage",
				body: usage,
				mono: true,
				tone: "muted",
			});
		}
	} else {
		sections.push({
			label: `Message (${role || "unknown"})`,
			body: prettyJson(message),
			mono: true,
			collapsible: true,
		});
	}

	if (entry.data !== undefined && index === 0) {
		sections.push({
			label: "Entry data",
			body: prettyJson(entry.data),
			mono: true,
			collapsible: true,
			defaultCollapsed: true,
			tone: "muted",
		});
	}
	if (index === 0) pushFullJson(sections, entry);

	return {
		id: `${entry.id}-${index}-${role || "msg"}`,
		entryId: entry.id,
		kind: entry.kind,
		badge: badgeForKind(entry.kind),
		title:
			role === "toolResult" || role === "tool_result"
				? typeof message.toolName === "string"
					? message.toolName
					: "tool result"
				: role || badgeForKind(entry.kind),
		meta,
		sections,
	};
}

function viewFromCompaction(entry: RawTranscriptEntry): RawEntryView {
	const models = Array.isArray(entry.model) ? entry.model : [];
	const first = models[0] as Record<string, unknown> | undefined;
	const data = (entry.data ?? {}) as { reason?: string };
	const body = first ? textOf(first.content) : "";
	const meta: string[] = [`#${entry.id}`];
	if (typeof entry.head === "number") meta.push(`firstKept=${entry.head}`);
	if (typeof entry.byTaskId === "number") meta.push(`task=${entry.byTaskId}`);
	if (data.reason) meta.push(`reason=${data.reason}`);
	const time = first ? clock(first.timestamp) : undefined;
	if (time) meta.push(time);

	const sections: RawSection[] = [
		{
			label: "Summary",
			body: body || "Context compacted",
			tone: "accent",
		},
	];
	if (entry.data !== undefined) {
		sections.push({
			label: "Compaction data",
			body: prettyJson(entry.data),
			mono: true,
			collapsible: true,
		});
	}
	pushFullJson(sections, entry);

	return {
		id: `${entry.id}-compaction`,
		entryId: entry.id,
		kind: entry.kind,
		badge: "compaction",
		title: data.reason ? `Compaction (${data.reason})` : "Compaction",
		meta,
		sections,
	};
}

function viewFromReset(entry: RawTranscriptEntry): RawEntryView {
	const models = Array.isArray(entry.model) ? entry.model : [];
	const first = models[0] as Record<string, unknown> | undefined;
	const body = first ? textOf(first.content) : "";
	const meta: string[] = [`#${entry.id}`];
	if (typeof entry.head === "number") meta.push(`head=${entry.head}`);
	const time = first ? clock(first.timestamp) : undefined;
	if (time) meta.push(time);

	const sections: RawSection[] = [
		{
			label: "Handoff",
			body: body || "Conversation context reset",
			tone: "accent",
		},
	];
	pushFullJson(sections, entry);

	return {
		id: `${entry.id}-reset`,
		entryId: entry.id,
		kind: entry.kind,
		badge: "reset",
		title: "Reset",
		meta,
		sections,
	};
}

function viewUnknown(entry: RawTranscriptEntry): RawEntryView {
	const meta: string[] = [`#${entry.id}`, `kind=${entry.kind}`];
	if (typeof entry.head === "number") meta.push(`head=${entry.head}`);
	if (typeof entry.byTaskId === "number") meta.push(`task=${entry.byTaskId}`);
	const sections: RawSection[] = [
		{
			label: "Entry JSON",
			body: prettyJson(entry),
			mono: true,
			collapsible: true,
			defaultCollapsed: false,
		},
	];
	return {
		id: `${entry.id}-unknown`,
		entryId: entry.id,
		kind: entry.kind,
		badge: badgeForKind(entry.kind),
		title: entry.kind || "unknown entry",
		meta,
		sections,
		unknown: true,
	};
}

/**
 * Build typed raw-view cards for every durable transcript entry.
 * Unknown kinds fall back to expandable JSON so nothing is hidden.
 */
export function rawEntryViews(entries: RawTranscriptEntry[]): RawEntryView[] {
	const views: RawEntryView[] = [];
	for (const entry of entries) {
		const kind = entry.kind;
		if (kind === "pi.compaction" || kind === "compaction") {
			views.push(viewFromCompaction(entry));
			continue;
		}
		if (kind === "pi.reset" || kind === "reset") {
			views.push(viewFromReset(entry));
			continue;
		}

		const models = Array.isArray(entry.model) ? entry.model : [];
		if (models.length === 0) {
			views.push(viewUnknown(entry));
			continue;
		}

		const knownMessageKind =
			kind === "pi.user" ||
			kind === "user" ||
			kind === "pi.assistant" ||
			kind === "assistant" ||
			kind === "pi.system" ||
			kind === "system" ||
			kind === "pi.tool-result" ||
			kind === "pi.toolResult" ||
			kind === "toolResult";

		if (!knownMessageKind) {
			views.push(viewUnknown(entry));
			continue;
		}

		for (const [index, message] of models.entries()) {
			if (!message || typeof message !== "object") {
				views.push({
					id: `${entry.id}-${index}-invalid`,
					entryId: entry.id,
					kind: entry.kind,
					badge: badgeForKind(entry.kind),
					title: "Invalid model payload",
					meta: [`#${entry.id}`],
					sections: [
						{
							label: "Value",
							body: prettyJson(message),
							mono: true,
						},
					],
					unknown: true,
				});
				continue;
			}
			views.push(
				viewFromMessage(entry, message as Record<string, unknown>, index),
			);
		}
	}
	return views;
}

/** Flatten durable transcript entries into the legacy raw-view rows. */
export function rawTranscriptLines(entries: RawTranscriptEntry[]): RawLine[] {
	const lines: RawLine[] = [];
	for (const view of rawEntryViews(entries)) {
		const time = view.meta.find((m) => /^\d{2}:\d{2}:\d{2}$/.test(m));
		for (const section of view.sections) {
			if (section.label === "Full entry JSON") continue;
			let role: RawLine["role"] = "unknown";
			const label = section.label.toLowerCase();
			if (view.badge === "compaction") role = "compaction";
			else if (view.badge === "reset") role = "reset";
			else if (label.startsWith("thinking")) role = "thinking";
			else if (label.startsWith("toolcall") || label.startsWith("servertool"))
				role = "tool_call";
			else if (label.startsWith("result:")) role = "tool_result";
			else if (label === "usage" || label === "tool usage") role = "usage";
			else if (label === "error") role = "error";
			else if (view.badge === "system") role = "system";
			else if (view.badge === "user") role = "user";
			else if (view.badge === "assistant") role = "assistant";
			else if (view.unknown) role = "unknown";

			const name =
				role === "tool_call"
					? section.label.replace(/^(toolCall|serverTool|tool_call):\s*/i, "")
					: role === "tool_result"
						? section.label.replace(/^Result:\s*/i, "")
						: role === "compaction"
							? (view.meta
									.find((m) => m.startsWith("reason="))
									?.slice("reason=".length) ?? view.title)
							: undefined;

			lines.push({
				id: `${view.id}-${section.label}`,
				role,
				time,
				name,
				body: section.body,
			});
		}
	}
	return lines;
}
