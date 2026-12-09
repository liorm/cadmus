import { describe, expect, it } from "bun:test";
import type { TranscriptMessageView } from "@cadmus/contract/types";
import { ASK_QUESTION_TOOL_NAME } from "@/lib/ask-question";
import { buildChronologicalStreamItems } from "./stream-items";

describe("buildChronologicalStreamItems", () => {
	it("interleaves answered ask_question cards before later messages", () => {
		const messages = [
			{
				id: 1,
				role: "assistant",
				entryKind: "pi.assistant",
				visibleToUser: true,
				visibleToModel: true,
				text: "What are you here for?",
				toolCalls: [
					{
						id: "ask_1",
						name: ASK_QUESTION_TOOL_NAME,
						arguments: {
							question: "What are you here for?",
							type: "single",
							options: [
								{ id: "fun", label: "Just chatting / Fun" },
								{ id: "work", label: "Work" },
							],
						},
						result: {
							content: JSON.stringify({ selected: ["fun"] }),
							isError: false,
						},
					},
				],
				timestamp: 1000,
			},
			{
				id: 2,
				role: "user",
				entryKind: "pi.user",
				visibleToUser: true,
				visibleToModel: true,
				text: "Create a new bot for fun",
				timestamp: 2000,
			},
			{
				id: 3,
				role: "assistant",
				entryKind: "pi.assistant",
				visibleToUser: true,
				visibleToModel: true,
				text: "Created a new fun peer bot named Jester.",
				timestamp: 3000,
			},
		] as TranscriptMessageView[];

		const items = buildChronologicalStreamItems({ messages });
		expect(items.map((item) => item.kind)).toEqual([
			"bubble",
			"ask",
			"bubble",
			"bubble",
		]);
		expect(items[0]?.kind === "bubble" && items[0].bubble.body).toContain(
			"What are you here for",
		);
		expect(items[1]?.kind === "ask" && items[1].ask.toolCallId).toBe("ask_1");
		expect(items[1]?.kind === "ask" && items[1].ask.resultContent).toContain(
			"fun",
		);
		expect(items[2]?.kind === "bubble" && items[2].bubble.body).toContain(
			"Create a new bot",
		);
		expect(items[3]?.kind === "bubble" && items[3].bubble.body).toContain(
			"Jester",
		);
	});

	it("places a live unanswered ask after transcript content", () => {
		const messages = [
			{
				id: 1,
				role: "user",
				entryKind: "pi.user",
				visibleToUser: true,
				visibleToModel: true,
				text: "hi",
				timestamp: 1000,
			},
		] as TranscriptMessageView[];

		const items = buildChronologicalStreamItems({
			messages,
			liveAsk: {
				toolCallId: "live_1",
				toolName: ASK_QUESTION_TOOL_NAME,
				args: {
					question: "Pick one",
					type: "single",
					options: [
						{ id: "a", label: "A" },
						{ id: "b", label: "B" },
					],
				},
			},
		});
		expect(items.map((item) => item.kind)).toEqual(["bubble", "ask"]);
		expect(items[1]?.kind === "ask" && items[1].ask.toolCallId).toBe("live_1");
	});

	it("does not duplicate a live ask already present on the transcript", () => {
		const messages = [
			{
				id: 1,
				role: "assistant",
				entryKind: "pi.assistant",
				visibleToUser: true,
				visibleToModel: true,
				text: "",
				toolCalls: [
					{
						id: "ask_dup",
						name: ASK_QUESTION_TOOL_NAME,
						arguments: {
							question: "Q?",
							type: "single",
							options: [
								{ id: "a", label: "A" },
								{ id: "b", label: "B" },
							],
						},
					},
				],
				timestamp: 1000,
			},
		] as TranscriptMessageView[];

		const items = buildChronologicalStreamItems({
			messages,
			liveAsk: {
				toolCallId: "ask_dup",
				toolName: ASK_QUESTION_TOOL_NAME,
				args: {},
			},
		});
		expect(items.filter((item) => item.kind === "ask")).toHaveLength(1);
	});
});
