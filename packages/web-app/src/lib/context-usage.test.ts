import { describe, expect, it } from "bun:test";
import type { ChatStatusRecord } from "@cadmus/contract/types";
import { contextUsageFromStatus } from "./context-usage";

function status(partial: {
	entryCount?: number;
	totalEntryCount?: number;
	compactionCount?: number;
	contextTokens?: number;
	contextWindow?: number;
	active?: boolean;
}): ChatStatusRecord {
	return {
		chatKey: "bot:demo",
		conversationId: 1,
		botId: "demo",
		botName: "Demo",
		model: "faux/echo",
		thinking: "off",
		tools: "all",
		busy: false,
		entryCount: partial.entryCount ?? 12,
		totalEntryCount: partial.totalEntryCount ?? 40,
		compactionCount: partial.compactionCount ?? 2,
		compaction: {
			active: partial.active ?? false,
			contextTokens: partial.contextTokens ?? 32_000,
			contextWindow: partial.contextWindow ?? 128_000,
			policy: {
				enabled: true,
				reserveTokens: 16_384,
				keepRecentTokens: 20_000,
				backgroundTokens: 78_848,
			},
		},
		harvestWatermark: 0,
		nextWakeAt: null,
		usage: {} as ChatStatusRecord["usage"],
		botUsage: {} as ChatStatusRecord["botUsage"],
	};
}

describe("contextUsageFromStatus", () => {
	it("returns null without status", () => {
		expect(contextUsageFromStatus(undefined)).toBeNull();
		expect(contextUsageFromStatus(null)).toBeNull();
	});

	it("computes percent bar fields, entry counts, and compaction count", () => {
		const snap = contextUsageFromStatus(status({}));
		expect(snap).not.toBeNull();
		expect(snap?.contextTokens).toBe(32_000);
		expect(snap?.contextWindow).toBe(128_000);
		expect(snap?.percent).toBe(25);
		expect(snap?.entryCount).toBe(12);
		expect(snap?.totalEntryCount).toBe(40);
		expect(snap?.compactionCount).toBe(2);
		expect(snap?.label).toContain("32,000");
		expect(snap?.label).toContain("128,000");
		expect(snap?.label).toContain("25%");
		expect(snap?.detail).toContain("12 in context");
		expect(snap?.detail).toContain("40 total entries");
		expect(snap?.detail).toContain("2 compactions");
	});

	it("omits percent when context window is unknown", () => {
		const snap = contextUsageFromStatus(
			status({ contextTokens: 100, contextWindow: 0 }),
		);
		expect(snap?.contextWindow).toBeNull();
		expect(snap?.percent).toBeNull();
		expect(snap?.label).toBe("100 tokens");
	});

	it("flags active compaction in the detail line", () => {
		const snap = contextUsageFromStatus(
			status({
				active: true,
				contextTokens: 90_000,
				compactionCount: 1,
			}),
		);
		expect(snap?.active).toBe(true);
		expect(snap?.detail).toContain("compacting…");
		expect(snap?.detail).toContain("1 compaction");
	});
});
