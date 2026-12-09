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
	ms = 20_000,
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

describe("bot first-run greeting", () => {
	it("parks ask_question with 3 soul-tailored options on create", async () => {
		const scope = await adminScope("default");
		const ws = await connectTestWs(scope);
		try {
			const slug = `focus-${crypto.randomUUID().slice(0, 8)}`;
			ws.events.length = 0;
			const created = await ws.send<{
				bot: { id: string; primaryChatKey: string };
			}>("bot.create", {
				slug,
				name: "Focus Bot",
				model: "faux/echo",
				soul: "You are a coding partner who helps debug and ship software.",
				firstRun: true,
			});
			expect(created.ok, JSON.stringify(created)).toBe(true);
			const chatKey = created.result?.bot.primaryChatKey ?? `bot:${slug}`;

			const toolCall = await waitForEvent(
				ws.events,
				"turn.tool_call",
				(e) =>
					e.payload.chatKey === chatKey &&
					e.payload.toolName === "ask_question",
			);

			const args = toolCall.payload.args as {
				question?: string;
				type?: string;
				options?: Array<{ id: string; label: string }>;
			};
			expect(args.type).toBe("single");
			expect(args.options).toHaveLength(3);
			expect(args.options?.map((o) => o.id)).toEqual([
				"build",
				"debug",
				"learn-code",
			]);

			const snapshot = await sendRpc<{
				busy: boolean;
				messages: Array<{
					role: string;
					visibleToUser?: boolean;
					text?: string;
					toolCalls?: Array<{
						id: string;
						name: string;
						arguments?: unknown;
					}>;
				}>;
			}>("chat.get", { chatKey }, scope);
			expect(snapshot.frame.ok).toBe(true);
			expect(snapshot.frame.result?.busy).toBe(true);

			const userMsgs = (snapshot.frame.result?.messages ?? []).filter(
				(m) => m.role === "user",
			);
			expect(userMsgs.every((m) => m.visibleToUser === false)).toBe(true);

			const visibleAssistants = (snapshot.frame.result?.messages ?? []).filter(
				(m) =>
					m.role === "assistant" &&
					m.visibleToUser !== false &&
					Boolean(m.text?.trim()),
			);
			// Admin BotStreamPage mirrors this: exactly one settled greeting while
			// ask_question is parked — never a second live Running bubble.
			expect(visibleAssistants).toHaveLength(1);
			const assistant = visibleAssistants.find((m) =>
				m.toolCalls?.some((c) => c.name === "ask_question"),
			);
			expect(assistant?.text).toMatch(/Focus Bot|focus on/i);
			expect(assistant?.text ?? "").not.toMatch(/you are a/i);
			expect(String(args.question ?? "")).toMatch(/you like me to focus/i);
			expect(
				assistant?.toolCalls?.find((c) => c.id === toolCall.payload.toolCallId),
			).toBeTruthy();

			const status = await sendRpc<{ status: { busy: boolean } }>(
				"chat.status",
				{ chatKey },
				scope,
			);
			expect(status.frame.result?.status.busy).toBe(true);

			const answered = await sendRpc<{
				ok: true;
				answer: { selected: string[] };
			}>(
				"ask_question.answer",
				{
					chatKey,
					toolCallId: toolCall.payload.toolCallId,
					selected: ["debug"],
				},
				scope,
			);
			expect(answered.frame.ok, JSON.stringify(answered.frame)).toBe(true);

			const toolResult = await waitForEvent(
				ws.events,
				"turn.tool_result",
				(e) => e.payload.toolCallId === toolCall.payload.toolCallId,
			);
			expect(toolResult.payload.isError).toBeFalsy();
			expect(String(toolResult.payload.content)).toContain("debug");

			await waitForEvent(
				ws.events,
				"chat.state",
				(e) => e.payload.chatKey === chatKey && e.payload.busy === false,
			);

			const after = await sendRpc<{
				busy: boolean;
				messages: Array<{ role: string; text?: string }>;
			}>("chat.get", { chatKey }, scope);
			expect(after.frame.result?.busy).toBe(false);
			const texts = (after.frame.result?.messages ?? [])
				.filter((m) => m.role === "assistant")
				.map((m) => m.text ?? "")
				.join("\n");
			expect(texts.toLowerCase()).toMatch(/focus|debug|got it/);

			// Idempotent: bot.update must not re-trigger first-run.
			ws.events.length = 0;
			const updated = await ws.send("bot.update", {
				botId: slug,
				name: "Focus Bot 2",
			});
			expect(updated.ok).toBe(true);
			await new Promise((r) => setTimeout(r, 200));
			expect(
				ws.events.some(
					(e) =>
						e.type === "turn.tool_call" &&
						e.payload.toolName === "ask_question",
				),
			).toBe(false);
		} finally {
			ws.close();
		}
	});

	it("uses default options when soul is empty", async () => {
		const scope = await adminScope("default");
		const slug = `empty-${crypto.randomUUID().slice(0, 8)}`;
		const created = await sendRpc<{
			bot: { primaryChatKey: string };
		}>(
			"bot.create",
			{
				slug,
				name: "Blank",
				model: "faux/echo",
				soul: "",
				firstRun: true,
			},
			scope,
		);
		expect(created.frame.ok, JSON.stringify(created.frame)).toBe(true);
		const chatKey = created.frame.result?.bot.primaryChatKey ?? `bot:${slug}`;

		const deadline = Date.now() + 20_000;
		let options: Array<{ id: string }> | undefined;
		while (Date.now() < deadline) {
			const snapshot = await sendRpc<{
				messages: Array<{
					toolCalls?: Array<{ name: string; arguments?: unknown }>;
				}>;
			}>("chat.get", { chatKey }, scope);
			const ask = (snapshot.frame.result?.messages ?? [])
				.flatMap((m) => m.toolCalls ?? [])
				.find((c) => c.name === "ask_question");
			if (ask) {
				const args = ask.arguments as { options?: Array<{ id: string }> };
				options = args.options;
				break;
			}
			await new Promise((r) => setTimeout(r, 50));
		}
		expect(options?.map((o) => o.id)).toEqual([
			"organize",
			"thinking",
			"project",
		]);
	});
});
