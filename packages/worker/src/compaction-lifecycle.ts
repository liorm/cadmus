/**
 * Host-managed compaction lifecycle defaults and helpers (issue #86).
 *
 * Auto pi-durable compaction is disabled; Cadmus arms an internal
 * `compact:<chatKey>` ScheduleTask and, when size or idle thresholds are met,
 * harvests since the last compaction then calls Conversation.compact().
 *
 * Size-triggered compact is armed at turn end with no settle timer (delay 0)
 * so harvest/compact never starts mid-turn. Idle uses the bot's compactIdleMs.
 */

import type { Message } from "@earendil-works/pi-ai";
import { parseClampedInt, resolveClampedTestInt } from "./env-overrides.js";

/** Idle before host-managed compaction when context is still under the size bar (1 day). */
export const DEFAULT_COMPACT_IDLE_MS = 86_400_000;

/**
 * Absolute estimated-context token count that triggers size-based compaction
 * at turn end (aggressive default: compact once the live context is this large).
 */
export const DEFAULT_COMPACT_MAX_CONTEXT_TOKENS = 150_000;

/** Upper clamps for bot compaction knobs (contract minimum is 1). */
export const MAX_COMPACT_IDLE_MS = 365 * 86_400_000;
export const MAX_COMPACT_MAX_CONTEXT_TOKENS = 10_000_000;

/**
 * Instructions passed to Conversation.compact() so any model summarizer path
 * (if beforeCompact does not supply a summary) retains standing task guidance.
 */
export const CADMUS_COMPACT_INSTRUCTIONS =
	"Retain bot-specific standing task instructions, calibration, constraints, and goals set during the conversation. Prefer a structured summary with Active Task / Calibration, Conversation Summary, and Key Facts sections.";

const CALIBRATION_PATTERNS: RegExp[] = [
	/\bfrom now on\b/i,
	/\byour (?:new )?task\b/i,
	/\bstanding (?:task|instruction|order)s?\b/i,
	/\bcalibrat(?:e|ion)\b/i,
	/\bprefer(?:ence)?s?\b/i,
	/\balways\b.+\b(?:when|if|you)\b/i,
	/\bnever\b.+\b(?:you|assistant|bot)\b/i,
	/\bremember (?:to|that)\b/i,
	/\binstructions?\b/i,
	/\bconstraints?\b/i,
	/\bgoals?\b/i,
	/\b\[\[calibrat/i,
	/\b\[calibrat/i,
];

export type CompactTriggerReason = "size" | "idle";

export function compactScheduleId(chatKey: string): string {
	return `compact:${chatKey}`;
}

export function resolveCompactIdleMs(
	raw: string | undefined,
	deployEnv: unknown,
): number {
	const overridden = resolveClampedTestInt(
		raw,
		deployEnv,
		1,
		MAX_COMPACT_IDLE_MS,
	);
	if (overridden !== null) return overridden;
	const parsed = parseClampedInt(raw, 1, MAX_COMPACT_IDLE_MS);
	return parsed ?? DEFAULT_COMPACT_IDLE_MS;
}

export function resolveCompactMaxContextTokens(
	raw: string | undefined,
	deployEnv: unknown,
): number {
	const overridden = resolveClampedTestInt(
		raw,
		deployEnv,
		1,
		MAX_COMPACT_MAX_CONTEXT_TOKENS,
	);
	if (overridden !== null) return overridden;
	const parsed = parseClampedInt(raw, 1, MAX_COMPACT_MAX_CONTEXT_TOKENS);
	return parsed ?? DEFAULT_COMPACT_MAX_CONTEXT_TOKENS;
}

/** Normalize a bot-provided idle duration; falls back to platform default. */
export function normalizeCompactIdleMs(value: number | undefined): number {
	if (
		typeof value === "number" &&
		Number.isFinite(value) &&
		value >= 1 &&
		value <= MAX_COMPACT_IDLE_MS
	) {
		return Math.floor(value);
	}
	return DEFAULT_COMPACT_IDLE_MS;
}

/** Normalize a bot-provided max-context threshold; falls back to platform default. */
export function normalizeCompactMaxContextTokens(
	value: number | undefined,
): number {
	if (
		typeof value === "number" &&
		Number.isFinite(value) &&
		value >= 1 &&
		value <= MAX_COMPACT_MAX_CONTEXT_TOKENS
	) {
		return Math.floor(value);
	}
	return DEFAULT_COMPACT_MAX_CONTEXT_TOKENS;
}

export function contextSizeExceeded(
	contextTokens: number,
	sizeThresholdTokens: number,
): boolean {
	if (sizeThresholdTokens <= 0) return false;
	return contextTokens >= sizeThresholdTokens;
}

function messagePlainText(message: Message): string {
	const content = message.content;
	if (typeof content === "string") return content;
	if (!Array.isArray(content)) return "";
	const parts: string[] = [];
	for (const block of content) {
		if (
			block &&
			typeof block === "object" &&
			"type" in block &&
			(block as { type: string }).type === "text" &&
			typeof (block as { text?: string }).text === "string"
		) {
			parts.push((block as { text: string }).text);
		}
	}
	return parts.join("\n");
}

function truncate(text: string, max: number): string {
	const trimmed = text.replace(/\s+/g, " ").trim();
	if (trimmed.length <= max) return trimmed;
	return `${trimmed.slice(0, max - 1)}…`;
}

/**
 * Builds the host-owned compaction summary. Retains standing task / calibration
 * lines discovered in the compacted prefix.
 */
export function buildCadmusCompactionSummary(input: {
	messages: readonly Message[];
	instructions?: string;
}): string {
	const calibration: string[] = [];
	const userSnippets: string[] = [];
	const assistantSnippets: string[] = [];
	const facts: string[] = [];

	for (const message of input.messages) {
		const text = messagePlainText(message);
		if (!text.trim()) continue;
		const role = message.role;
		if (role === "user" || role === "assistant") {
			const line = truncate(text, 240);
			if (CALIBRATION_PATTERNS.some((re) => re.test(text))) {
				calibration.push(`- (${role}) ${line}`);
			}
			if (role === "user") userSnippets.push(line);
			else assistantSnippets.push(line);
			const remember = /\[remember:\s*([^\]]+)\]/gi;
			for (const match of text.matchAll(remember)) {
				const fact = match[1]?.trim();
				if (fact) facts.push(`- ${truncate(fact, 160)}`);
			}
		}
	}

	const calibrationBlock =
		calibration.length > 0
			? calibration.slice(0, 12).join("\n")
			: "None captured in this window.";
	const summaryBits = [
		userSnippets.length
			? `User topics: ${userSnippets.slice(0, 6).join("; ")}`
			: null,
		assistantSnippets.length
			? `Assistant outcomes: ${assistantSnippets.slice(0, 6).join("; ")}`
			: null,
	].filter(Boolean);
	const conversationBlock =
		summaryBits.length > 0
			? summaryBits.join("\n")
			: "No substantive turns in this window.";
	const factsBlock =
		facts.length > 0 ? facts.slice(0, 12).join("\n") : "None captured.";

	const parts = [
		"## Active Task / Calibration",
		calibrationBlock,
		"",
		"## Conversation Summary",
		conversationBlock,
		"",
		"## Key Facts",
		factsBlock,
	];
	if (input.instructions?.trim()) {
		parts.push("", `Compact guidance: ${input.instructions.trim()}`);
	}
	return parts.join("\n");
}
