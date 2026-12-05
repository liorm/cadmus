import { describe, expect, test } from "bun:test";
import {
	formatChartDateLabel,
	formatTokenCount,
	formatUsdCost,
} from "./format-usage";

describe("format-usage", () => {
	test("formatTokenCount formats integers with commas and clamps negatives", () => {
		expect(formatTokenCount(0)).toBe("0");
		expect(formatTokenCount(-5)).toBe("0");
		expect(formatTokenCount(482200)).toBe("482,200");
		expect(formatTokenCount(16)).toBe("16");
	});

	test("formatUsdCost formats dollars and sub-cent amounts", () => {
		expect(formatUsdCost(0)).toBe("$0.00");
		expect(formatUsdCost(0.53)).toBe("$0.53");
		expect(formatUsdCost(0.42)).toBe("$0.42");
		expect(formatUsdCost(0.0012)).toBe("$0.0012");
	});

	test("formatChartDateLabel formats YYYY-MM-DD to short month and day", () => {
		expect(formatChartDateLabel("2026-10-30")).toBe("Oct 30");
		expect(formatChartDateLabel("2026-11-28")).toBe("Nov 28");
		expect(formatChartDateLabel("2026-01-05")).toBe("Jan 5");
	});
});
