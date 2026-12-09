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
	ms = 10_000,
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

describe("bot.changed catalog events", () => {
	it("broadcasts created/updated/deleted for RPC bot mutations", async () => {
		const scope = await adminScope("default");
		const ws = await connectTestWs(scope);

		try {
			const slug = `herald-${crypto.randomUUID().slice(0, 8)}`;
			ws.events.length = 0;
			const created = await ws.send<{ bot: { id: string; name: string } }>(
				"bot.create",
				{
					slug,
					name: "Herald",
					model: "faux/echo",
					firstRun: false,
				},
			);
			expect(created.ok).toBe(true);
			expect(created.result?.bot.id).toBe(slug);

			const createdEvent = await waitForEvent(
				ws.events,
				"bot.changed",
				(e) => e.payload.action === "created" && e.payload.botId === slug,
			);
			expect(createdEvent.payload.bot?.id).toBe(slug);

			const updated = await ws.send("bot.update", {
				botId: slug,
				name: "Herald Renamed",
			});
			expect(updated.ok).toBe(true);

			await waitForEvent(
				ws.events,
				"bot.changed",
				(e) => e.payload.action === "updated" && e.payload.botId === slug,
			);

			const deleted = await ws.send("bot.delete", { botId: slug });
			expect(deleted.ok).toBe(true);

			await waitForEvent(
				ws.events,
				"bot.changed",
				(e) => e.payload.action === "deleted" && e.payload.botId === slug,
			);
		} finally {
			ws.close();
		}
	});

	it("broadcasts created when create_bot runs during a turn", async () => {
		const scope = await adminScope("default");
		const ws = await connectTestWs(scope);

		try {
			const lead = `lead-${crypto.randomUUID().slice(0, 8)}`;
			const jester = `jester-${crypto.randomUUID().slice(0, 8)}`;
			await ws.send("bot.create", {
				slug: lead,
				name: "Lead",
				model: "faux/echo",
				firstRun: false,
			});
			ws.events.length = 0;

			const turn = await ws.send<{ reply: string }>("turn.submit", {
				chatKey: `bot:${lead}`,
				text: `[tool:create_bot ${JSON.stringify({
					slug: jester,
					name: "Jester",
					soul: "A fun peer.",
				})}]`,
			});
			expect(turn.ok).toBe(true);

			await waitForEvent(
				ws.events,
				"bot.changed",
				(e) => e.payload.action === "created" && e.payload.botId === jester,
			);

			const listed = await sendRpc<{ bots: { id: string }[] }>(
				"bot.list",
				{},
				scope,
			);
			expect(listed.frame.result?.bots.map((b) => b.id).sort()).toEqual(
				[jester, lead].sort(),
			);
		} finally {
			ws.close();
		}
	});
});
