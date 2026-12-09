import { describe, expect, it } from "bun:test";
import type { TranscriptMessageView } from "@cadmus/contract/types";
import { ASK_QUESTION_TOOL_NAME } from "@/lib/ask-question";
import { buildRenderedSegments, buildStreamSegments } from "./stream-segments";

describe("buildStreamSegments", () => {
	it("skips messages marked not visible to the user", () => {
		const messages: TranscriptMessageView[] = [
			{
				id: 1,
				role: "user",
				entryKind: "pi.user",
				visibleToUser: false,
				visibleToModel: true,
				text: "[FIRST_RUN]\nhidden bootstrap",
				timestamp: 1000,
			},
			{
				id: 2,
				role: "assistant",
				entryKind: "pi.assistant",
				visibleToUser: true,
				visibleToModel: true,
				text: "Hi — what should I focus on?",
				timestamp: 1100,
			},
		];
		const segments = buildStreamSegments(messages);
		expect(segments).toHaveLength(1);
		expect(segments[0]?.kind).toBe("item");
		if (segments[0]?.kind !== "item") return;
		expect(segments[0].item.type).toBe("assistant");
		if (segments[0].item.type !== "assistant") return;
		expect(segments[0].item.message.text).toContain("focus");
	});
});

describe("buildRenderedSegments", () => {
	it("keeps parked ask_question on the settled greeting when live chrome is suppressed", () => {
		const messages: TranscriptMessageView[] = [
			{
				id: 1,
				role: "user",
				entryKind: "pi.user",
				visibleToUser: false,
				visibleToModel: true,
				text: "[FIRST_RUN]\nhidden",
				timestamp: 1000,
			},
			{
				id: 2,
				role: "assistant",
				entryKind: "pi.assistant",
				visibleToUser: true,
				visibleToModel: true,
				text: "Hi — I'm Jester. Nice to meet you — what would you like me to focus on?",
				toolCalls: [
					{
						id: "ask-1",
						name: ASK_QUESTION_TOOL_NAME,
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
				timestamp: 1100,
			},
		];
		const segments = buildStreamSegments(messages);
		// BotStreamPage passes busy:false into buildRenderedSegments while
		// ask_question is parked so tools stay on the greeting, not a live bubble.
		const { renderedSegments, trailingLiveTools } = buildRenderedSegments(
			messages,
			segments,
			{ busy: false },
		);
		expect(trailingLiveTools).toEqual([]);
		expect(renderedSegments).toHaveLength(1);
		const assistant = renderedSegments[0];
		expect(assistant?.kind).toBe("item");
		if (assistant?.kind === "item") {
			expect(assistant.item.type).toBe("assistant");
			expect(assistant.attachedTools?.map((c) => c.name)).toEqual([
				ASK_QUESTION_TOOL_NAME,
			]);
			expect(assistant.attachedTools?.[0]?.result).toBeUndefined();
		}
	});

	it("attaches prior client tool calls and inline serverTool calls to the same assistant message", () => {
		const messages: TranscriptMessageView[] = [
			{
				id: 326,
				role: "user",
				entryKind: "pi.user",
				visibleToUser: true,
				visibleToModel: true,
				text: "Whats today news",
				timestamp: 1000,
			},
			{
				id: 329,
				role: "assistant",
				entryKind: "pi.assistant",
				visibleToUser: true,
				visibleToModel: true,
				text: "",
				toolCalls: [
					{
						id: "call_1",
						name: "web.fetch",
						arguments: { url: "https://text.npr.org/" },
					},
				],
				timestamp: 1100,
			},
			{
				id: 331,
				role: "toolResult",
				entryKind: "pi.tool-result",
				visibleToUser: true,
				visibleToModel: true,
				text: "HTTP 520",
				toolCallId: "call_1",
				toolName: "web.fetch",
				isError: true,
				timestamp: 1300,
			},
			{
				id: 333,
				role: "assistant",
				entryKind: "pi.assistant",
				visibleToUser: true,
				visibleToModel: true,
				text: "Here are the headlines.",
				toolCalls: [
					{
						id: "google:web.search",
						name: "web.search",
						arguments: { queries: ["world news today"] },
						server: true,
						result: {
							content: JSON.stringify([
								{ title: "npr.org", uri: "https://text.npr.org/" },
							]),
							isError: false,
						},
					},
				],
				timestamp: 3600,
			},
			{
				id: 335,
				role: "user",
				entryKind: "pi.user",
				visibleToUser: true,
				visibleToModel: true,
				text: "Thanks!",
				timestamp: 5000,
			},
		];

		const segments = buildStreamSegments(messages);
		const { renderedSegments } = buildRenderedSegments(messages, segments);

		expect(renderedSegments).toHaveLength(3);
		expect(renderedSegments[0]?.kind).toBe("item");
		const assistant = renderedSegments[1];
		expect(assistant?.kind).toBe("item");
		if (assistant?.kind === "item") {
			expect(assistant.item.type).toBe("assistant");
			expect(assistant.attachedTools?.map((c) => c.name)).toEqual([
				"web.fetch",
				"web.search",
			]);
			expect(assistant.attachedTools?.[1]?.server).toBe(true);
		}
		const followup = renderedSegments[2];
		expect(followup?.kind).toBe("item");
		if (followup?.kind === "item") {
			expect(followup.item.type).toBe("user");
		}
	});

	it("flushes pending tools before a subsequent user message instead of dropping them", () => {
		const messages: TranscriptMessageView[] = [
			{
				id: 1,
				role: "user",
				entryKind: "pi.user",
				visibleToUser: true,
				visibleToModel: true,
				text: "Run tool",
			},
			{
				id: 2,
				role: "assistant",
				entryKind: "pi.assistant",
				visibleToUser: true,
				visibleToModel: true,
				text: "Calling...",
				toolCalls: [{ id: "c1", name: "read", arguments: { path: "a.txt" } }],
			},
			{
				id: 3,
				role: "toolResult",
				entryKind: "pi.tool-result",
				visibleToUser: true,
				visibleToModel: true,
				text: "ok",
				toolCallId: "c1",
				toolName: "read",
			},
			{
				id: 4,
				role: "user",
				entryKind: "pi.user",
				visibleToUser: true,
				visibleToModel: true,
				text: "Never mind",
			},
		];

		const segments = buildStreamSegments(messages);
		const { renderedSegments } = buildRenderedSegments(messages, segments);

		expect(
			renderedSegments.map((s) => (s.kind === "item" ? s.item.type : s.kind)),
		).toEqual(["user", "assistant", "tools", "user"]);
	});

	it("keeps answered ask_question cards before later create-bot replies", () => {
		const messages: TranscriptMessageView[] = [
			{
				id: 10,
				role: "assistant",
				entryKind: "pi.assistant",
				visibleToUser: true,
				visibleToModel: true,
				text: "What should we focus on?",
				toolCalls: [
					{
						id: "ask_focus",
						name: ASK_QUESTION_TOOL_NAME,
						arguments: {
							question: "What should we focus on?",
							type: "single",
							options: [
								{ id: "fun", label: "Just chatting / Fun" },
								{ id: "work", label: "Work" },
							],
						},
					},
				],
				timestamp: 1000,
			},
			{
				id: 11,
				role: "toolResult",
				entryKind: "pi.tool-result",
				visibleToUser: true,
				visibleToModel: true,
				text: JSON.stringify({ selected: ["fun"] }),
				toolCallId: "ask_focus",
				toolName: ASK_QUESTION_TOOL_NAME,
				timestamp: 1500,
			},
			{
				id: 12,
				role: "user",
				entryKind: "pi.user",
				visibleToUser: true,
				visibleToModel: true,
				text: "Create a new bot for fun",
				timestamp: 2000,
			},
			{
				id: 13,
				role: "assistant",
				entryKind: "pi.assistant",
				visibleToUser: true,
				visibleToModel: true,
				text: "Created a new fun peer bot named Jester.",
				timestamp: 3000,
			},
		];

		const segments = buildStreamSegments(messages);
		const { renderedSegments } = buildRenderedSegments(messages, segments);
		const kinds = renderedSegments.map((s) =>
			s.kind === "item" ? s.item.type : s.kind,
		);
		expect(kinds).toEqual(["assistant", "user", "assistant"]);

		const first = renderedSegments[0];
		expect(first?.kind).toBe("item");
		if (first?.kind === "item") {
			expect(first.item.type).toBe("assistant");
			expect(first.attachedTools?.map((c) => c.name)).toEqual([
				ASK_QUESTION_TOOL_NAME,
			]);
			expect(first.attachedTools?.[0]?.result?.content).toContain("fun");
		}

		const last = renderedSegments[2];
		expect(last?.kind).toBe("item");
		if (last?.kind === "item" && last.item.type === "assistant") {
			expect(last.item.message.text).toContain("Jester");
			expect(last.attachedTools ?? []).toEqual([]);
		}
	});

	it("does not attach earlier ask_question tools onto a later assistant reply", () => {
		const messages: TranscriptMessageView[] = [
			{
				id: 1,
				role: "assistant",
				entryKind: "pi.assistant",
				visibleToUser: true,
				visibleToModel: true,
				text: "",
				toolCalls: [
					{
						id: "ask_only",
						name: ASK_QUESTION_TOOL_NAME,
						arguments: {
							question: "Coffee?",
							type: "single",
							options: [
								{ id: "yes", label: "Coffee" },
								{ id: "no", label: "Tea" },
							],
						},
						result: {
							content: JSON.stringify({ selected: ["yes"] }),
							isError: false,
						},
					},
				],
				timestamp: 1000,
			},
			{
				id: 2,
				role: "assistant",
				entryKind: "pi.assistant",
				visibleToUser: true,
				visibleToModel: true,
				text: "Created a new fun peer bot.",
				timestamp: 2000,
			},
		];

		const segments = buildStreamSegments(messages);
		const { renderedSegments } = buildRenderedSegments(messages, segments);
		expect(
			renderedSegments.map((s) => (s.kind === "item" ? s.item.type : s.kind)),
		).toEqual(["tools", "assistant"]);

		const tools = renderedSegments[0];
		expect(tools?.kind).toBe("item");
		if (tools?.kind === "item" && tools.item.type === "tools") {
			expect(tools.item.calls.map((c) => c.name)).toEqual([
				ASK_QUESTION_TOOL_NAME,
			]);
		}
		const assistant = renderedSegments[1];
		if (assistant?.kind === "item" && assistant.item.type === "assistant") {
			expect(assistant.attachedTools ?? []).toEqual([]);
		}
	});
});
