import { describe, expect, it } from "vitest";
import {
	buildCadmusCompactionSummary,
	contextSizeExceeded,
	DEFAULT_COMPACT_CONTEXT_FRACTION,
	DEFAULT_COMPACT_IDLE_MS,
	resolveCompactContextFraction,
	resolveCompactIdleMs,
} from "../../src/compaction-lifecycle.js";

describe("compaction lifecycle defaults & summary", () => {
	it("keeps the documented idle and size defaults", () => {
		expect(DEFAULT_COMPACT_IDLE_MS).toBe(86_400_000);
		expect(DEFAULT_COMPACT_CONTEXT_FRACTION).toBe(0.6);
		expect(resolveCompactIdleMs(undefined, "test")).toBe(
			DEFAULT_COMPACT_IDLE_MS,
		);
		expect(resolveCompactContextFraction(undefined)).toBe(
			DEFAULT_COMPACT_CONTEXT_FRACTION,
		);
		expect(contextSizeExceeded(76_800, 128_000, 0.6)).toBe(true);
		expect(contextSizeExceeded(76_799, 128_000, 0.6)).toBe(false);
	});

	it("clamps test idle overrides and ignores non-numeric fraction strings", () => {
		expect(resolveCompactIdleMs("5000", "test")).toBe(5000);
		expect(resolveCompactIdleMs("nope", "test")).toBe(DEFAULT_COMPACT_IDLE_MS);
		expect(resolveCompactContextFraction("0.75")).toBe(0.75);
		expect(resolveCompactContextFraction("abc")).toBe(
			DEFAULT_COMPACT_CONTEXT_FRACTION,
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
