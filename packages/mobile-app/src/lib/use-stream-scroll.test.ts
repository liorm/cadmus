import { describe, expect, test } from "bun:test";
import { isNearBottom, SCROLL_BOTTOM_THRESHOLD } from "./use-stream-scroll";

describe("isNearBottom", () => {
	test("true when flush at bottom", () => {
		expect(isNearBottom(1000, 500, 500)).toBe(true);
	});

	test("true within threshold", () => {
		expect(isNearBottom(1000, 500 - SCROLL_BOTTOM_THRESHOLD, 500)).toBe(true);
	});

	test("false when scrolled up past threshold", () => {
		expect(isNearBottom(1000, 500 - SCROLL_BOTTOM_THRESHOLD - 1, 500)).toBe(
			false,
		);
	});

	test("respects custom threshold", () => {
		expect(isNearBottom(1000, 400, 500, 100)).toBe(true);
		expect(isNearBottom(1000, 399, 500, 100)).toBe(false);
	});
});
