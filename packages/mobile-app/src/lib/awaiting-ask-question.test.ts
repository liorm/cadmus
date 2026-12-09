import { describe, expect, it } from "bun:test";
import {
	findOpenAskQuestions,
	isAwaitingAskQuestionAnswer,
	shouldShowLiveWorking,
} from "./awaiting-ask-question";

describe("shouldShowLiveWorking", () => {
	it("hides WorkingStatus while ask_question is parked with stale streamText", () => {
		expect(
			shouldShowLiveWorking({
				busy: true,
				activeToolName: "ask_question",
				openAskCount: 1,
				streamText: "Hey there! I'm Jester.",
				lastTranscriptAssistantText: "Hey there! I'm Jester.",
			}),
		).toBe(false);
		expect(
			isAwaitingAskQuestionAnswer({
				busy: true,
				activeToolName: "ask_question",
			}),
		).toBe(true);
	});

	it("hides WorkingStatus after reload with an open transcript ask", () => {
		expect(shouldShowLiveWorking({ busy: true, openAskCount: 1 })).toBe(false);
	});

	it("shows WorkingStatus again once generation continues past the greeting", () => {
		expect(
			shouldShowLiveWorking({
				busy: true,
				openAskCount: 1,
				streamText: "Hey there! I'm Jester. Got it.",
				lastTranscriptAssistantText: "Hey there! I'm Jester.",
			}),
		).toBe(true);
	});
});

describe("findOpenAskQuestions", () => {
	it("returns unanswered ask_question tool calls", () => {
		expect(
			findOpenAskQuestions([
				{
					role: "assistant",
					toolCalls: [
						{ id: "ask-1", name: "ask_question", arguments: { q: 1 } },
					],
				},
			]),
		).toEqual([
			{ toolCallId: "ask-1", args: { q: 1 }, resultContent: undefined },
		]);
	});
});
