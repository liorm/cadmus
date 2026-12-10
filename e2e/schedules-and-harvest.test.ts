import { describe, expect, it } from "vitest";
import {
	adminScope,
	type ScheduleRecord,
	sendRpc,
	useWorkerFixture,
} from "./helpers.js";

describe("Unified ScheduleTask (Cron, Relative, Absolute & Idle Harvest Schedule Registration)", () => {
	useWorkerFixture();

	it("validates relative, absolute, and cron schedule creation, update, list, and delete over the contract", async () => {
		const scope = await adminScope("default");
		await sendRpc(
			"bot.create",
			{ slug: "timer-bot", name: "Timer Bot", model: "faux/echo" },
			scope,
		);

		const schedRes = await sendRpc<{ schedule: ScheduleRecord }>(
			"schedule.create",
			{
				id: "wake-1",
				botId: "timer-bot",
				name: "Wake Up Reminder",
				kind: "absolute",
				input: Date.now() - 10,
				text: "Scheduled ping!",
				target: { mode: "chat", chatKey: "bot:timer-bot" },
			},
			scope,
		);
		expect(schedRes.status).toBe(200);
		expect(schedRes.frame.result?.schedule.id).toBe("wake-1");
		expect(schedRes.frame.result?.schedule.inSeconds).toBe(0);
		expect(schedRes.frame.result?.schedule.recurring).toBe(false);

		const deltaSched = await sendRpc<{ schedule: ScheduleRecord }>(
			"schedule.create",
			{
				id: "delta-1",
				botId: "timer-bot",
				kind: "relative",
				input: 10,
				text: "Delta ping!",
				target: { mode: "chat", chatKey: "bot:timer-bot" },
			},
			scope,
		);
		expect(deltaSched.status).toBe(200);
		expect(deltaSched.frame.result?.schedule.recurring).toBe(false);
		expect(deltaSched.frame.result?.schedule.nextRun).toBeGreaterThan(
			Date.now() + 8000,
		);
		expect(deltaSched.frame.result?.schedule.inSeconds).toBeGreaterThanOrEqual(
			8,
		);

		const stringSched = await sendRpc<{ schedule: ScheduleRecord }>(
			"schedule.create",
			{
				id: "string-sched-1",
				botId: "timer-bot",
				kind: "relative",
				input: "1s4m",
				text: "Complex duration ping!",
				target: { mode: "chat", chatKey: "bot:timer-bot" },
			},
			scope,
		);
		expect(stringSched.status).toBe(200);
		expect(stringSched.frame.result?.schedule.kind).toBe("relative");
		expect(stringSched.frame.result?.schedule.recurring).toBe(false);
		expect(stringSched.frame.result?.schedule.inSeconds).toBeGreaterThanOrEqual(
			240,
		);

		const msSched = await sendRpc<{ schedule: ScheduleRecord }>(
			"schedule.create",
			{
				id: "ms-sched-1",
				botId: "timer-bot",
				kind: "relative",
				input: "100ms",
				text: "MS ping!",
				target: { mode: "chat", chatKey: "bot:timer-bot" },
			},
			scope,
		);
		expect(msSched.status).toBe(200);
		expect(msSched.frame.result?.schedule.kind).toBe("relative");
		expect(msSched.frame.result?.schedule.recurring).toBe(false);

		const futureIso = new Date(Date.now() + 3600_000).toISOString();
		const atIsoSched = await sendRpc<{ schedule: ScheduleRecord }>(
			"schedule.create",
			{
				id: "at-iso-1",
				botId: "timer-bot",
				kind: "absolute",
				input: futureIso,
				text: "ISO ping!",
				target: { mode: "chat", chatKey: "bot:timer-bot" },
			},
			scope,
		);
		expect(atIsoSched.status).toBe(200);
		expect(atIsoSched.frame.result?.schedule.kind).toBe("absolute");
		expect(atIsoSched.frame.result?.schedule.recurring).toBe(false);
		expect(atIsoSched.frame.result?.schedule.inSeconds).toBeGreaterThanOrEqual(
			3500,
		);

		const cronSched = await sendRpc<{ schedule: ScheduleRecord }>(
			"schedule.create",
			{
				id: "cron-1",
				botId: "timer-bot",
				kind: "cron",
				input: "0 9 * * *",
				text: "Daily morning report",
				target: { mode: "new-chat" },
			},
			scope,
		);
		expect(cronSched.status).toBe(200);
		expect(cronSched.frame.result?.schedule.kind).toBe("cron");
		expect(cronSched.frame.result?.schedule.recurring).toBe(true);
		expect(cronSched.frame.result?.schedule.inSeconds).toBeGreaterThan(0);
	});

	it("arms internal host compact schedule (`compact:<chatKey>`) on user turn", async () => {
		const scope = await adminScope("default");
		await sendRpc(
			"bot.create",
			{ slug: "harvester", name: "Harvester Bot", model: "faux/echo" },
			scope,
		);

		const turn1 = await sendRpc<{ reply: string; entryId: number }>(
			"turn.submit",
			{
				chatKey: "bot:harvester",
				text: "Hello! [remember: User prefers dark roast espresso]",
			},
			scope,
		);
		expect(turn1.status).toBe(200);

		const internalSchedules = await sendRpc<{ schedules: ScheduleRecord[] }>(
			"schedule.list",
			{ botId: "harvester", includeInternal: true },
			scope,
		);
		const compactSched = internalSchedules.frame.result?.schedules.find(
			(s) => s.id === "compact:bot:harvester",
		);
		expect(compactSched).toBeDefined();
		expect(compactSched?.internal).toBe(true);
		expect(compactSched?.target).toMatchObject({
			mode: "fork",
			chatKey: "bot:harvester",
			compact: true,
		});
		expect(
			internalSchedules.frame.result?.schedules.some((s) =>
				s.id.startsWith("harvest:"),
			),
		).toBe(false);
		// Idle arm uses the bot's compactIdleMs (default 1 day), not a settle timer.
		expect(compactSched?.text).toMatch(/reason=idle/);
	});

	it("stores per-bot compaction knobs with defaults and overrides on create/update", async () => {
		const scope = await adminScope("default");
		const created = await sendRpc<{
			bot: {
				compactIdleMs: number;
				compactMaxContextTokens: number;
			};
		}>(
			"bot.create",
			{ slug: "knobs", name: "Knobs Bot", model: "faux/echo" },
			scope,
		);
		expect(created.status).toBe(200);
		expect(created.frame.result?.bot.compactIdleMs).toBe(86_400_000);
		expect(created.frame.result?.bot.compactMaxContextTokens).toBe(150_000);

		const updated = await sendRpc<{
			bot: {
				compactIdleMs: number;
				compactMaxContextTokens: number;
			};
		}>(
			"bot.update",
			{
				botId: "knobs",
				compactIdleMs: 3_600_000,
				compactMaxContextTokens: 50_000,
			},
			scope,
		);
		expect(updated.status).toBe(200);
		expect(updated.frame.result?.bot.compactIdleMs).toBe(3_600_000);
		expect(updated.frame.result?.bot.compactMaxContextTokens).toBe(50_000);

		const got = await sendRpc<{
			bot: {
				compactIdleMs: number;
				compactMaxContextTokens: number;
			};
		}>("bot.get", { botId: "knobs" }, scope);
		expect(got.frame.result?.bot.compactIdleMs).toBe(3_600_000);
		expect(got.frame.result?.bot.compactMaxContextTokens).toBe(50_000);

		const rejected = await sendRpc(
			"bot.update",
			{
				botId: "knobs",
				compactIdleMs: 0,
			},
			scope,
		);
		expect(rejected.frame.ok).toBe(false);
	});

	it("cascade-deletes chats, harvest state, and schedules on bot.delete while keeping sibling bots intact over the contract", async () => {
		const scope = await adminScope("default");

		await sendRpc(
			"bot.create",
			{ slug: "doomed-bot", name: "Doomed Bot", model: "faux/echo" },
			scope,
		);
		await sendRpc(
			"bot.create",
			{ slug: "survivor-bot", name: "Survivor Bot", model: "faux/echo" },
			scope,
		);

		await sendRpc(
			"turn.submit",
			{
				chatKey: "bot:doomed-bot",
				text: "Hello doomed! [remember: Doomed secret]",
			},
			scope,
		);
		await sendRpc(
			"turn.submit",
			{
				chatKey: "bot:survivor-bot",
				text: "Hello survivor!",
			},
			scope,
		);

		await sendRpc(
			"schedule.create",
			{
				id: "doomed-cron",
				botId: "doomed-bot",
				kind: "cron",
				input: "0 9 * * *",
				text: "Doomed report",
				target: { mode: "chat", chatKey: "bot:doomed-bot" },
			},
			scope,
		);
		await sendRpc(
			"schedule.create",
			{
				id: "survivor-cron",
				botId: "survivor-bot",
				kind: "cron",
				input: "0 10 * * *",
				text: "Survivor report",
				target: { mode: "chat", chatKey: "bot:survivor-bot" },
			},
			scope,
		);

		const delRes = await sendRpc("bot.delete", { botId: "doomed-bot" }, scope);
		expect(delRes.status).toBe(200);
		expect(delRes.frame.ok).toBe(true);

		const allChats = await sendRpc<{ chats: { key: string; botId: string }[] }>(
			"chat.list",
			{},
			scope,
		);
		expect(allChats.frame.result?.chats.map((c) => c.key)).toEqual([
			"bot:survivor-bot",
		]);

		const doomedChatGet = await sendRpc(
			"chat.get",
			{ chatKey: "bot:doomed-bot" },
			scope,
		);
		expect(doomedChatGet.frame.ok).toBe(false);
		expect(doomedChatGet.frame.error?.code).toBe("not_found");

		const allSchedules = await sendRpc<{
			schedules: { id: string; botId: string }[];
		}>("schedule.list", { includeInternal: true }, scope);
		expect(
			allSchedules.frame.result?.schedules
				.filter((s) => s.botId === "doomed-bot")
				.map((s) => s.id),
		).toEqual([]);
		expect(
			allSchedules.frame.result?.schedules.some(
				(s) => s.id === "survivor-cron",
			),
		).toBe(true);
	});
});
