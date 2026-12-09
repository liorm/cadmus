import { describe, expect, it } from "bun:test";
import {
	findOpenAskQuestions,
	resolveAdminLiveChrome,
	shouldShowLiveWorking,
} from "./awaiting-ask-question";

const greeting =
	"Hi — I'm Jester. Nice to meet you — what would you like me to focus on?";

const parkedMessages = [
	{
		role: "assistant",
		text: greeting,
		toolCalls: [
			{
				id: "ask-1",
				name: "ask_question",
				arguments: {
					question: "What would you like me to focus on?",
					type: "single",
					options: [
						{ id: "a", label: "A" },
						{ id: "b", label: "B" },
					],
				},
			},
		],
	},
];

describe("resolveAdminLiveChrome (BotStreamPage)", () => {
	it("hides the live Running bubble when first-run ask_question is parked with stale streamText", () => {
		const chrome = resolveAdminLiveChrome({
			busy: true,
			activeToolName: "ask_question",
			activeToolCallId: "ask-1",
			activeToolArgs: parkedMessages[0]?.toolCalls?.[0]?.arguments,
			streamText: greeting,
			messages: parkedMessages,
		});
		expect(chrome.showLiveWorking).toBe(false);
		expect(chrome.awaitingAsk).toBe(true);
		expect(chrome.pendingStreamText).toBeUndefined();
		expect(chrome.openAskCount).toBe(1);
	});

	it("hides the live bubble after reload when busy and transcript still has an open ask", () => {
		const chrome = resolveAdminLiveChrome({
			busy: true,
			streamText: "",
			messages: parkedMessages,
		});
		expect(chrome.showLiveWorking).toBe(false);
		expect(chrome.awaitingAsk).toBe(true);
	});

	it("keeps live chrome for ordinary generation", () => {
		const chrome = resolveAdminLiveChrome({
			busy: true,
			activeToolName: "web.fetch",
			streamText: "Looking that up…",
			messages: [],
		});
		expect(chrome.showLiveWorking).toBe(true);
		expect(chrome.awaitingAsk).toBe(false);
	});

	it("shows live chrome again once the model continues after an answer", () => {
		const chrome = resolveAdminLiveChrome({
			busy: true,
			streamText: `${greeting} Got it — debugging it is.`,
			messages: parkedMessages,
		});
		expect(chrome.showLiveWorking).toBe(true);
	});
});

describe("findOpenAskQuestions", () => {
	it("returns only unanswered ask_question calls", () => {
		expect(
			findOpenAskQuestions([
				{
					role: "assistant",
					toolCalls: [
						{ id: "ask-1", name: "ask_question", arguments: {} },
						{
							id: "ask-2",
							name: "ask_question",
							arguments: {},
							result: { content: '{"selected":["a"]}' },
						},
					],
				},
			]),
		).toEqual([{ toolCallId: "ask-1", args: {}, resultContent: undefined }]);
	});
});

describe("shouldShowLiveWorking", () => {
	it("is false while ask_question is the active parked tool", () => {
		expect(
			shouldShowLiveWorking({
				busy: true,
				activeToolName: "ask_question",
				streamText: greeting,
				lastTranscriptAssistantText: greeting,
			}),
		).toBe(false);
	});
});
