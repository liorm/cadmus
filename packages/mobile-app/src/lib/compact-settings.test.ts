import { describe, expect, it } from "bun:test";
import {
	idleMsToUnitValue,
	idleUnitValueToMs,
	kToTokens,
	parsePositiveNumber,
	preferIdleUnit,
	tokensToK,
} from "./compact-settings";

describe("compact-settings helpers", () => {
	it("converts idle duration between ms and hours/days", () => {
		expect(preferIdleUnit(86_400_000)).toBe("days");
		expect(preferIdleUnit(3_600_000)).toBe("hours");
		expect(idleMsToUnitValue(86_400_000, "days")).toBe(1);
		expect(idleMsToUnitValue(7_200_000, "hours")).toBe(2);
		expect(idleUnitValueToMs(1, "days")).toBe(86_400_000);
		expect(idleUnitValueToMs(2, "hours")).toBe(7_200_000);
	});

	it("converts k-token UI values and rejects non-positive input", () => {
		expect(tokensToK(150_000)).toBe(150);
		expect(kToTokens(50)).toBe(50_000);
		expect(parsePositiveNumber("12.5")).toBe(12.5);
		expect(parsePositiveNumber("0")).toBeUndefined();
		expect(parsePositiveNumber("-3")).toBeUndefined();
		expect(parsePositiveNumber("nope")).toBeUndefined();
	});
});
