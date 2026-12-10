/** Helpers for bot compaction knobs shown in the edit sheet. */

export const DEFAULT_COMPACT_IDLE_MS = 86_400_000;
export const DEFAULT_COMPACT_MAX_CONTEXT_TOKENS = 150_000;

export type IdleUnit = "hours" | "days";

export function idleMsToUnitValue(ms: number, unit: IdleUnit): number {
	const hours = ms / 3_600_000;
	if (unit === "days") return Math.round((hours / 24) * 100) / 100;
	return Math.round(hours * 100) / 100;
}

export function preferIdleUnit(ms: number): IdleUnit {
	return ms >= 86_400_000 || ms % 86_400_000 === 0 ? "days" : "hours";
}

export function idleUnitValueToMs(value: number, unit: IdleUnit): number {
	if (!Number.isFinite(value) || value <= 0) return DEFAULT_COMPACT_IDLE_MS;
	const hours = unit === "days" ? value * 24 : value;
	return Math.max(1, Math.round(hours * 3_600_000));
}

export function tokensToK(tokens: number): number {
	return Math.round((tokens / 1000) * 10) / 10;
}

export function kToTokens(k: number): number {
	if (!Number.isFinite(k) || k <= 0) return DEFAULT_COMPACT_MAX_CONTEXT_TOKENS;
	return Math.max(1, Math.round(k * 1000));
}

export function parsePositiveNumber(raw: string): number | undefined {
	const trimmed = raw.trim();
	if (!trimmed) return undefined;
	const n = Number(trimmed);
	if (!Number.isFinite(n) || n <= 0) return undefined;
	return n;
}
