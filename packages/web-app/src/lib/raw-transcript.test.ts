import { describe, expect, it } from "bun:test";
import type { RawTranscriptEntry } from "@cadmus/contract/types";
import { rawEntryViews, rawTranscriptLines } from "./raw-transcript";

describe("rawEntryViews", () => {
	it("renders user, assistant thinking/tools/usage, system, tool result, compaction, and reset", () => {
		const entries: RawTranscriptEntry[] = [
			{
				id: 1,
				conversationId: 1,
				kind: "pi.system",
				model: [
					{
						role: "system",
						timestamp: Date.parse("2026-11-02T18:04:00Z"),
						content: "",
						sections: { soul: "# Soul" },
						toolsAdded: [{ name: "web.fetch" }],
					},
				],
			},
			{
				id: 2,
				conversationId: 1,
				kind: "pi.user",
				model: [
					{
						role: "user",
						timestamp: Date.parse("2026-11-02T18:04:11Z"),
						content: [{ type: "text", text: "Shift heating" }],
					},
				],
			},
			{
				id: 3,
				conversationId: 1,
				kind: "pi.assistant",
				model: [
					{
						role: "assistant",
						provider: "faux",
						model: "echo",
						stopReason: "toolUse",
						durationMs: 42,
						usage: {
							input: 10,
							output: 5,
							cacheRead: 0,
							cacheWrite: 0,
							totalTokens: 15,
							cost: {
								input: 0,
								output: 0,
								cacheRead: 0,
								cacheWrite: 0,
								total: 0,
							},
						},
						content: [
							{ type: "thinking", thinking: "Plan the change" },
							{ type: "text", text: "On it." },
							{
								type: "toolCall",
								id: "c1",
								name: "read_file",
								arguments: { path: "automations.yaml" },
							},
						],
					},
				],
			},
			{
				id: 4,
				conversationId: 1,
				kind: "pi.tool-result",
				data: { diagnostics: [{ type: "info", message: "ok" }] },
				model: [
					{
						role: "toolResult",
						toolName: "read_file",
						toolCallId: "c1",
						isError: false,
						content: [{ type: "text", text: "ok" }],
					},
				],
			},
			{
				id: 5,
				conversationId: 1,
				kind: "pi.compaction",
				head: 4,
				data: { reason: "threshold" },
				model: [{ role: "user", content: "Summary text" }],
			},
			{
				id: 6,
				conversationId: 1,
				kind: "pi.reset",
				head: 6,
				model: [{ role: "user", content: "New session" }],
			},
		];

		const views = rawEntryViews(entries);
		expect(views.map((v) => v.badge)).toEqual([
			"system",
			"user",
			"assistant",
			"tool_result",
			"compaction",
			"reset",
		]);

		const system = views[0];
		expect(system?.sections.some((s) => s.label === "Prompt sections")).toBe(
			true,
		);
		expect(system?.sections.some((s) => s.label === "Tools added")).toBe(true);

		const assistant = views[2];
		expect(
			assistant?.sections.some(
				(s) => s.label === "Thinking" && s.body === "Plan the change",
			),
		).toBe(true);
		expect(
			assistant?.sections.some((s) =>
				s.label.startsWith("toolCall: read_file"),
			),
		).toBe(true);
		expect(
			assistant?.sections.some(
				(s) => s.label === "Usage" && s.body.includes("totalTokens=15"),
			),
		).toBe(true);
		expect(assistant?.meta.some((m) => m === "stop=toolUse")).toBe(true);
		expect(assistant?.meta.some((m) => m === "model=echo")).toBe(true);

		const tool = views[3];
		expect(tool?.title).toBe("read_file");
		expect(tool?.sections.some((s) => s.label === "Entry data")).toBe(true);

		const compaction = views[4];
		expect(compaction?.title).toBe("Compaction (threshold)");
		expect(compaction?.sections[0]?.body).toBe("Summary text");
		expect(compaction?.meta.some((m) => m === "firstKept=4")).toBe(true);

		expect(views[5]?.sections[0]?.body).toBe("New session");

		for (const view of views) {
			expect(
				view.sections.some(
					(s) => s.label === "Full entry JSON" || s.label === "Entry JSON",
				),
			).toBe(true);
		}
	});

	it("falls back to expandable JSON for unknown entry kinds", () => {
		const entries: RawTranscriptEntry[] = [
			{
				id: 99,
				conversationId: 1,
				kind: "pi.custom-event",
				data: { steering: true, queue: "all" },
				model: [{ role: "custom", payload: { retry: 1 } }],
			},
		];
		const views = rawEntryViews(entries);
		expect(views).toHaveLength(1);
		expect(views[0]?.unknown).toBe(true);
		expect(views[0]?.sections[0]?.body).toContain("pi.custom-event");
		expect(views[0]?.sections[0]?.body).toContain("steering");
	});

	it("includes serverTool blocks and assistant errors", () => {
		const entries: RawTranscriptEntry[] = [
			{
				id: 10,
				conversationId: 1,
				kind: "pi.assistant",
				model: [
					{
						role: "assistant",
						provider: "faux",
						model: "echo",
						stopReason: "error",
						errorMessage: "provider timeout",
						usage: {
							input: 1,
							output: 0,
							cacheRead: 0,
							cacheWrite: 0,
							totalTokens: 1,
							cost: {
								input: 0,
								output: 0,
								cacheRead: 0,
								cacheWrite: 0,
								total: 0,
							},
						},
						content: [
							{
								type: "serverTool",
								id: "google:web.search",
								name: "web.search",
								arguments: { queries: ["top news"] },
								status: "done",
								result: "[]",
							},
							{ type: "text", text: "Headlines" },
						],
					},
				],
			},
		];
		const views = rawEntryViews(entries);
		expect(views[0]?.sections.some((s) => s.label.includes("web.search"))).toBe(
			true,
		);
		expect(
			views[0]?.sections.some(
				(s) => s.label === "Error" && s.body === "provider timeout",
			),
		).toBe(true);
		expect(views[0]?.meta.some((m) => m === "stop=error")).toBe(true);
	});
});

describe("rawTranscriptLines", () => {
	it("still flattens compaction and tool rows for legacy callers", () => {
		const entries: RawTranscriptEntry[] = [
			{
				id: 3,
				conversationId: 1,
				kind: "pi.compaction",
				head: 2,
				data: { reason: "threshold" },
				model: [{ role: "user", content: "Summary text" }],
			},
		];
		const lines = rawTranscriptLines(entries);
		expect(lines.some((l) => l.role === "compaction")).toBe(true);
		expect(lines.find((l) => l.role === "compaction")?.body).toBe(
			"Summary text",
		);
	});
});
