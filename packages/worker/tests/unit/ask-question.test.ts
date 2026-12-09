import { describe, expect, it } from "vitest";
import { isChatLiveBusy } from "../../src/ask-question-busy.js";
import {
	normalizeAskQuestionAnswer,
	normalizeAskQuestionArgs,
} from "../../src/extensions/ask-question-tools.js";

describe("normalizeAskQuestionArgs", () => {
	it("fills missing option ids", () => {
		const normalized = normalizeAskQuestionArgs({
			question: "Pick one",
			type: "single",
			options: [{ label: "A" }, { label: "B", description: "Bee" }],
		});
		expect(normalized.ok).toBe(true);
		if (!normalized.ok) return;
		expect(normalized.value.options).toEqual([
			{ id: "opt_1", label: "A" },
			{ id: "opt_2", label: "B", description: "Bee" },
		]);
	});

	it("rejects fewer than two options", () => {
		const normalized = normalizeAskQuestionArgs({
			question: "Pick one",
			type: "single",
			options: [{ label: "A" }],
		});
		expect(normalized.ok).toBe(false);
	});
});

describe("normalizeAskQuestionAnswer", () => {
	const question = {
		question: "Pick",
		type: "single" as const,
		options: [
			{ id: "a", label: "A" },
			{ id: "b", label: "B" },
		],
	};

	it("accepts other-only answers", () => {
		const answer = normalizeAskQuestionAnswer({ other: "custom" }, question);
		expect(answer).toEqual({
			ok: true,
			value: { selected: [], other: "custom" },
		});
	});

	it("rejects multiple selections for single type", () => {
		const answer = normalizeAskQuestionAnswer(
			{ selected: ["a", "b"] },
			question,
		);
		expect(answer.ok).toBe(false);
	});
});

describe("isChatLiveBusy", () => {
	it("treats a parked ask_question as busy", () => {
		expect(
			isChatLiveBusy({
				tools: [
					{
						callId: "c1",
						name: "ask_question",
						status: "sleeping",
					},
				],
			} as never),
		).toBe(true);
		expect(isChatLiveBusy({ tools: [] } as never)).toBe(false);
	});
});
