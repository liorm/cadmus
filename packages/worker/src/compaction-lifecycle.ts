/**
 * Host-managed compaction lifecycle defaults and helpers (issue #86).
 *
 * Auto pi-durable compaction is disabled; Cadmus arms an internal
 * `compact:<chatKey>` ScheduleTask and, when size or idle thresholds are met,
 * harvests since the last compaction then calls Conversation.compact().
 */

import type { Message } from "@earendil-works/pi-ai";
import { parseClampedInt, resolveClampedTestInt } from "./env-overrides.js";

/** Idle before host-managed compaction when context is still under the size bar (1 day). */
export const DEFAULT_COMPACT_IDLE_MS = 86_400_000;

/**
 * Absolute estimated-context token count that triggers size-based compaction
 * (aggressive default: compact once the live context is this large).
 */
export const DEFAULT_COMPACT_SIZE_TOKENS = 150_000;

/**
 * Short pause after a turn before a size-triggered compact actually runs, so we
 * never start harvest/compact mid-turn. Family setting `compactSettleDelayMs`
 * (env default 60s). `0` disables size-triggered arming.
 */
export const DEFAULT_COMPACT_SETTLE_DELAY_MS = 60_000;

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
	const overridden = resolveClampedTestInt(raw, deployEnv, 0, 365 * 86_400_000);
	if (overridden !== null) return overridden;
	const parsed = parseClampedInt(raw, 0, 365 * 86_400_000);
	return parsed ?? DEFAULT_COMPACT_IDLE_MS;
}

export function resolveCompactSizeTokens(
	raw: string | undefined,
	deployEnv: unknown,
): number {
	const overridden = resolveClampedTestInt(raw, deployEnv, 0, 10_000_000);
	if (overridden !== null) return overridden;
	const parsed = parseClampedInt(raw, 0, 10_000_000);
	return parsed ?? DEFAULT_COMPACT_SIZE_TOKENS;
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
		if (message.role === "system") continue;
		const text = messagePlainText(message).trim();
		if (!text) continue;
		const line = truncate(text, 240);
		if (message.role === "user") {
			userSnippets.push(line);
			if (CALIBRATION_PATTERNS.some((re) => re.test(text))) {
				calibration.push(`- User: ${line}`);
			}
			const remember = /\[remember:\s*([^\]]+)\]/i.exec(text);
			if (remember?.[1]) {
				facts.push(`- ${truncate(remember[1], 200)}`);
			}
		} else if (message.role === "assistant") {
			assistantSnippets.push(line);
			if (CALIBRATION_PATTERNS.some((re) => re.test(text))) {
				calibration.push(`- Assistant: ${line}`);
			}
		}
	}

	if (input.instructions?.trim()) {
		// Keep host instructions visible inside the summary for auditability.
		calibration.unshift(
			`- Compact guidance: ${truncate(input.instructions, 200)}`,
		);
	}

	const firstUser = userSnippets[0];
	const lastUser = userSnippets[userSnippets.length - 1];
	const progress = [
		`- Summarized ${userSnippets.length} user turns and ${assistantSnippets.length} assistant turns.`,
		firstUser ? `- Initial topic: ${firstUser}` : undefined,
		lastUser && lastUser !== firstUser
			? `- Latest request: ${lastUser}`
			: undefined,
	].filter((line): line is string => Boolean(line));

	const calibrationBody =
		calibration.length > 0
			? calibration.join("\n")
			: "None captured in this window.";
	const factsBody =
		facts.length > 0 ? facts.join("\n") : "None captured in this window.";

	return [
		"## Active Task / Calibration",
		calibrationBody,
		"",
		"## Conversation Summary",
		progress.join("\n"),
		"",
		"## Key Facts",
		factsBody,
	].join("\n");
}
