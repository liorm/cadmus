import { describe, expect, it } from "bun:test";
import type { TranscriptMessageView } from "@cadmus/contract/types";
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
});
