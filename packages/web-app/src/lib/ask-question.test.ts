import { describe, expect, it } from "vitest";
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
				type: "multiple",
				options: [{ id: "a", label: "A" }, { label: "B" }],
			}),
		).toEqual({
			question: "Focus?",
			type: "multiple",
			options: [
				{ id: "a", label: "A" },
				{ id: "opt_2", label: "B" },
			],
		});
	});
});

describe("parseAskQuestionAnswer", () => {
	it("parses JSON string results", () => {
		expect(
			parseAskQuestionAnswer(
				JSON.stringify({ selected: ["a"], other: "hello" }),
			),
		).toEqual({ selected: ["a"], other: "hello" });
	});
});

describe("formatAskQuestionAnswerSummary", () => {
	it("joins labels and other text", () => {
		expect(
			formatAskQuestionAnswerSummary(
				{
					question: "Q",
					type: "multiple",
					options: [
						{ id: "a", label: "Alpha" },
						{ id: "b", label: "Beta" },
					],
				},
				{ selected: ["a", "b"], other: "Gamma" },
			),
		).toBe("Alpha, Beta · Gamma");
	});
});
