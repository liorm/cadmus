import { describe, expect, it } from "vitest";
import {
	adminScope,
	connectTestWs,
	type ServerEvent,
	sendRpc,
	useWorkerFixture,
} from "./helpers.js";

useWorkerFixture();

async function waitForEvent<T extends ServerEvent["type"]>(
	events: ServerEvent[],
	type: T,
	match: (event: Extract<ServerEvent, { type: T }>) => boolean,
	ms = 15_000,
): Promise<Extract<ServerEvent, { type: T }>> {
	const deadline = Date.now() + ms;
	for (;;) {
		const found = events.find(
			(event): event is Extract<ServerEvent, { type: T }> =>
				event.type === type &&
				match(event as Extract<ServerEvent, { type: T }>),
		);
		if (found) return found;
		if (Date.now() >= deadline) {
			throw new Error(`Timed out waiting for ${type}`);
		}
		await new Promise((r) => setTimeout(r, 25));
	}
}

describe("ask_question tool", () => {
	it("parks until ask_question.answer and returns the structured result", async () => {
		const scope = await adminScope("default");
		const ws = await connectTestWs(scope);
		try {
			const slug = `asker-${crypto.randomUUID().slice(0, 8)}`;
			expect(
				(
					await ws.send("bot.create", {
						slug,
						name: "Asker",
						model: "faux/echo",
					})
				).ok,
			).toBe(true);
			const chatKey = `bot:${slug}`;
			await ws.send("chat.update", { chatKey, harvest: false });

			const args = {
				question: "What should I focus on?",
				type: "single",
				options: [
					{ id: "soul", label: "Soul", description: "Persona" },
					{ id: "memory", label: "Memory" },
					{ id: "skills", label: "Skills" },
				],
			};
			ws.events.length = 0;
			const submitPromise = ws.send<{ reply: string }>("turn.submit", {
				chatKey,
				text: `[tool:ask_question ${JSON.stringify(args)}]`,
			});

			const toolCall = await waitForEvent(
				ws.events,
				"turn.tool_call",
				(e) =>
					e.payload.chatKey === chatKey &&
					e.payload.toolName === "ask_question",
			);

			const answered = await sendRpc<{
				ok: true;
				answer: { selected: string[]; other?: string };
			}>(
				"ask_question.answer",
				{
					chatKey,
					toolCallId: toolCall.payload.toolCallId,
					selected: ["memory"],
					other: "Also note habits",
				},
				scope,
			);
			expect(answered.frame.ok, JSON.stringify(answered.frame)).toBe(true);
			expect(answered.frame.result?.answer.selected).toEqual(["memory"]);
			expect(answered.frame.result?.answer.other).toBe("Also note habits");

			const toolResult = await waitForEvent(
				ws.events,
				"turn.tool_result",
				(e) => e.payload.toolCallId === toolCall.payload.toolCallId,
			);
			expect(toolResult.payload.isError).toBeFalsy();
			const content = JSON.parse(String(toolResult.payload.content)) as {
				selected: string[];
				other?: string;
			};
			expect(content.selected).toEqual(["memory"]);
			expect(content.other).toBe("Also note habits");

			const settled = await submitPromise;
			expect(settled.ok, JSON.stringify(settled)).toBe(true);

			const snapshot = await sendRpc<{
				busy: boolean;
				messages: Array<{
					role: string;
					toolCalls?: Array<{
						id: string;
						name: string;
						result?: { content?: string };
					}>;
				}>;
			}>("chat.get", { chatKey }, scope);
			expect(snapshot.frame.ok).toBe(true);
			expect(snapshot.frame.result?.busy).toBe(false);
			const ask = snapshot.frame.result?.messages
				.flatMap((m) => m.toolCalls ?? [])
				.find((c) => c.id === toolCall.payload.toolCallId);
			expect(ask?.name).toBe("ask_question");
			expect(ask?.result?.content).toContain("memory");
		} finally {
			ws.close();
		}
	});

	it("supports multiple selection without free-text", async () => {
		const scope = await adminScope("default");
		const ws = await connectTestWs(scope);
		try {
			const slug = `multi-${crypto.randomUUID().slice(0, 8)}`;
			expect(
				(
					await ws.send("bot.create", {
						slug,
						name: "Multi",
						model: "faux/echo",
					})
				).ok,
			).toBe(true);
			const chatKey = `bot:${slug}`;
			await ws.send("chat.update", { chatKey, harvest: false });

			const args = {
				question: "Pick topics",
				type: "multiple",
				options: [
					{ id: "a", label: "A" },
					{ id: "b", label: "B" },
					{ id: "c", label: "C" },
					{ id: "d", label: "D" },
				],
			};
			ws.events.length = 0;
			const submitPromise = ws.send<{ reply: string }>("turn.submit", {
				chatKey,
				text: `[tool:ask_question ${JSON.stringify(args)}]`,
			});
			const toolCall = await waitForEvent(
				ws.events,
				"turn.tool_call",
				(e) =>
					e.payload.chatKey === chatKey &&
					e.payload.toolName === "ask_question",
			);
			const answered = await sendRpc(
				"ask_question.answer",
				{
					chatKey,
					toolCallId: toolCall.payload.toolCallId,
					selected: ["a", "c"],
				},
				scope,
			);
			expect(answered.frame.ok, JSON.stringify(answered.frame)).toBe(true);

			const toolResult = await waitForEvent(
				ws.events,
				"turn.tool_result",
				(e) => e.payload.toolCallId === toolCall.payload.toolCallId,
			);
			const content = JSON.parse(String(toolResult.payload.content)) as {
				selected: string[];
			};
			expect(content.selected).toEqual(["a", "c"]);
			expect((await submitPromise).ok).toBe(true);
		} finally {
			ws.close();
		}
	});
});
