import { describe, expect, it } from "vitest";
import {
	buildCadmusCompactionSummary,
	contextSizeExceeded,
	DEFAULT_COMPACT_IDLE_MS,
	DEFAULT_COMPACT_MAX_CONTEXT_TOKENS,
	normalizeCompactIdleMs,
	normalizeCompactMaxContextTokens,
	resolveCompactIdleMs,
	resolveCompactMaxContextTokens,
} from "../../src/compaction-lifecycle.js";

describe("compaction lifecycle defaults & summary", () => {
	it("keeps the documented idle and absolute size defaults", () => {
		expect(DEFAULT_COMPACT_IDLE_MS).toBe(86_400_000);
		expect(DEFAULT_COMPACT_MAX_CONTEXT_TOKENS).toBe(150_000);
		expect(resolveCompactIdleMs(undefined, "test")).toBe(
			DEFAULT_COMPACT_IDLE_MS,
		);
		expect(resolveCompactMaxContextTokens(undefined, "test")).toBe(
			DEFAULT_COMPACT_MAX_CONTEXT_TOKENS,
		);
		expect(contextSizeExceeded(150_000, 150_000)).toBe(true);
		expect(contextSizeExceeded(149_999, 150_000)).toBe(false);
		expect(contextSizeExceeded(200_000, 0)).toBe(false);
	});

	it("clamps test size/idle overrides and normalizes bot values", () => {
		expect(resolveCompactIdleMs("5000", "test")).toBe(5000);
		expect(resolveCompactIdleMs("nope", "test")).toBe(DEFAULT_COMPACT_IDLE_MS);
		expect(resolveCompactMaxContextTokens("70000", "test")).toBe(70_000);
		expect(resolveCompactMaxContextTokens("abc", "test")).toBe(
			DEFAULT_COMPACT_MAX_CONTEXT_TOKENS,
		);
		expect(normalizeCompactIdleMs(3_600_000)).toBe(3_600_000);
		expect(normalizeCompactIdleMs(0)).toBe(DEFAULT_COMPACT_IDLE_MS);
		expect(normalizeCompactMaxContextTokens(50_000)).toBe(50_000);
		expect(normalizeCompactMaxContextTokens(-1)).toBe(
			DEFAULT_COMPACT_MAX_CONTEXT_TOKENS,
		);
	});

	it("builds a structured summary that retains calibration instructions", () => {
		const summary = buildCadmusCompactionSummary({
			messages: [
				{
					role: "user",
					content: [
						{
							type: "text",
							text: "From now on your task is to review PRs only. [remember: Prefer conventional commits]",
						},
					],
					timestamp: 1,
				},
				{
					role: "assistant",
					content: [
						{ type: "text", text: "Understood — I will review PRs only." },
					],
					timestamp: 2,
				},
				{
					role: "user",
					content: [{ type: "text", text: "Please look at #42" }],
					timestamp: 3,
				},
			] as never,
			instructions: "Retain calibration",
		});
		expect(summary).toContain("## Active Task / Calibration");
		expect(summary).toContain("From now on your task is to review PRs only");
		expect(summary).toContain("## Conversation Summary");
		expect(summary).toContain("## Key Facts");
		expect(summary).toContain("Prefer conventional commits");
		expect(summary).toContain("Compact guidance: Retain calibration");
	});
});
