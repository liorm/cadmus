import { describe, expect, test } from "bun:test";
import { filterBots, shouldSubmitOnEnter } from "@/lib/mobile-ux";
import { isSelectableTarget } from "@/lib/use-visual-viewport";

describe("shouldSubmitOnEnter", () => {
	test("submits on plain Enter for fine pointer (desktop)", () => {
		expect(
			shouldSubmitOnEnter(
				{ key: "Enter", shiftKey: false, isComposing: false, keyCode: 13 },
				true,
			),
		).toBe(true);
	});

	test("inserts newline on Shift+Enter for fine pointer", () => {
		expect(
			shouldSubmitOnEnter(
				{ key: "Enter", shiftKey: true, isComposing: false, keyCode: 13 },
				true,
			),
		).toBe(false);
	});

	test("never submits on Enter for touch / coarse pointer", () => {
		expect(
			shouldSubmitOnEnter(
				{ key: "Enter", shiftKey: false, isComposing: false, keyCode: 13 },
				false,
			),
		).toBe(false);
	});

	test("blocks submit during IME composition or Safari keyCode 229", () => {
		expect(
			shouldSubmitOnEnter(
				{ key: "Enter", shiftKey: false, isComposing: true, keyCode: 13 },
				true,
			),
		).toBe(false);
		expect(
			shouldSubmitOnEnter(
				{ key: "Enter", shiftKey: false, isComposing: false, keyCode: 229 },
				true,
			),
		).toBe(false);
	});
});

describe("filterBots", () => {
	const bots = [
		{ id: "1", name: "Atlas", lastPreview: "Deploy finished" },
		{ id: "2", name: "Milo", lastPreview: "Weekly calendar summary" },
		{ id: "3", name: "Nova", lastPreview: undefined },
	];

	test("returns all bots when query is empty or whitespace", () => {
		expect(filterBots(bots, "")).toHaveLength(3);
		expect(filterBots(bots, "   ")).toHaveLength(3);
	});

	test("matches bot name and preview case-insensitively", () => {
		expect(filterBots(bots, "mil").map((b) => b.id)).toEqual(["2"]);
		expect(filterBots(bots, "DEPLOY").map((b) => b.id)).toEqual(["1"]);
		expect(filterBots(bots, "zzz")).toEqual([]);
	});
});

describe("isSelectableTarget", () => {
	function makeElement(matches: boolean): EventTarget {
		return {
			closest: () => (matches ? {} : null),
		} as unknown as EventTarget;
	}

	test("returns false for null or non-selectable chrome", () => {
		expect(isSelectableTarget(null)).toBe(false);
		expect(isSelectableTarget(makeElement(false))).toBe(false);
	});

	test("returns true for elements inside selectable regions", () => {
		expect(isSelectableTarget(makeElement(true))).toBe(true);
	});

	test("handles text-node-like targets via parentElement", () => {
		const textNode = {
			parentElement: { closest: () => ({}) },
		} as unknown as EventTarget;
		expect(isSelectableTarget(textNode)).toBe(true);
	});
});
