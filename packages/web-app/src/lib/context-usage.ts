import type { ChatStatusRecord } from "@cadmus/contract/types";
import { formatTokenCount } from "@/lib/format-usage";

export interface ContextUsageSnapshot {
	contextTokens: number;
	contextWindow: number | null;
	percent: number | null;
	entryCount: number;
	totalEntryCount: number;
	compactionCount: number;
	active: boolean;
	label: string;
	detail: string;
}

/** Derive a UI-ready context usage snapshot from chat.status. */
export function contextUsageFromStatus(
	status: ChatStatusRecord | undefined | null,
): ContextUsageSnapshot | null {
	if (!status) return null;
	const contextTokens = status.compaction?.contextTokens ?? 0;
	const rawWindow = status.compaction?.contextWindow;
	const contextWindow =
		typeof rawWindow === "number" && rawWindow > 0 ? rawWindow : null;
	const percent =
		contextWindow !== null
			? Math.min(100, Math.max(0, (contextTokens / contextWindow) * 100))
			: null;
	const entryCount = status.entryCount ?? 0;
	const totalEntryCount = status.totalEntryCount ?? entryCount;
	const compactionCount = status.compactionCount ?? 0;
	const active = Boolean(status.compaction?.active);

	const tokenLabel =
		contextWindow !== null
			? `${formatTokenCount(contextTokens)} / ${formatTokenCount(contextWindow)} tokens`
			: `${formatTokenCount(contextTokens)} tokens`;
	const percentLabel =
		percent !== null
			? ` · ${percent < 10 ? percent.toFixed(1) : Math.round(percent)}%`
			: "";
	const label = `${tokenLabel}${percentLabel}`;
	const detailParts = [
		`${entryCount} in context`,
		`${totalEntryCount} total entries`,
		`${compactionCount} compaction${compactionCount === 1 ? "" : "s"}`,
	];
	if (active) detailParts.push("compacting…");

	return {
		contextTokens,
		contextWindow,
		percent,
		entryCount,
		totalEntryCount,
		compactionCount,
		active,
		label,
		detail: detailParts.join(" · "),
	};
}
