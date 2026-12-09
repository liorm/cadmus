import { describe, expect, it } from "bun:test";
import {
	formatAskQuestionAnswerSummary,
	parseAskQuestionAnswer,
	parseAskQuestionArgs,
} from "./ask-question";

describe("parseAskQuestionArgs", () => {
	it("parses a valid payload", () => {
		expect(
			parseAskQuestionArgs({
				question: "Focus?",
				type: "single",
				options: [
					{ id: "a", label: "A" },
					{ id: "b", label: "B", description: "Bee" },
				],
			}),
		).toEqual({
			question: "Focus?",
			type: "single",
			options: [
				{ id: "a", label: "A" },
				{ id: "b", label: "B", description: "Bee" },
			],
		});
	});
});

describe("parseAskQuestionAnswer", () => {
	it("requires selected or other", () => {
		expect(parseAskQuestionAnswer({ selected: [] })).toBeNull();
		expect(parseAskQuestionAnswer({ selected: [], other: "x" })).toEqual({
			selected: [],
			other: "x",
		});
	});
});

describe("formatAskQuestionAnswerSummary", () => {
	it("formats answered state", () => {
		expect(
			formatAskQuestionAnswerSummary(
				{
					question: "Q",
					type: "single",
					options: [{ id: "a", label: "Alpha" }],
				},
				{ selected: ["a"] },
			),
		).toBe("Alpha");
	});
});
