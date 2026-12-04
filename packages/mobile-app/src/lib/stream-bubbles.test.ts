import { describe, expect, test } from "bun:test";
import {
	layoutBubbles,
	streamBubbleClass,
	streamRowGapClass,
} from "./stream-bubbles";

describe("layoutBubbles", () => {
	test("groups consecutive bubbles from the same sender", () => {
		const layout = layoutBubbles([
			{ role: "user", at: "10:01" },
			{ role: "user", at: "10:02" },
			{ role: "assistant", at: "10:02" },
			{ role: "assistant", at: "10:03" },
			{ role: "user", at: "10:04" },
		]);
		expect(layout.map((l) => l.grouped)).toEqual([
			false,
			true,
			false,
			true,
			false,
		]);
	});

	test("shows the time once per same-minute run", () => {
		const layout = layoutBubbles([
			{ role: "user", at: "10:01" },
			{ role: "user", at: "10:01" },
			{ role: "assistant", at: "10:01" },
		]);
		expect(layout.map((l) => l.showTime)).toEqual([false, true, true]);
	});

	test("hides empty time labels", () => {
		expect(layoutBubbles([{ role: "assistant", at: "" }])).toEqual([
			{ grouped: false, showTime: false },
		]);
	});
});

describe("streamBubbleClass", () => {
	test("maps role and grouping to modifier classes", () => {
		expect(streamBubbleClass("user", false)).toBe(
			"stream-bubble stream-bubble--user",
		);
		expect(streamBubbleClass("assistant", true)).toBe(
			"stream-bubble stream-bubble--assistant stream-bubble--grouped",
		);
	});
});

describe("streamRowGapClass", () => {
	test("first row has no gap, runs are tight, sender changes breathe", () => {
		expect(streamRowGapClass(0, false)).toBe("");
		expect(streamRowGapClass(3, true)).toBe("mt-0.5");
		expect(streamRowGapClass(3, false)).toBe("mt-3");
	});
});
