import { describe, expect, it } from "vitest";
import {
	adminScope,
	callApi,
	type FamilyUsageResult,
	sendRpc,
	useWorkerFixture,
} from "./helpers.js";

describe("Family Usage Reporting (family.usage)", () => {
	useWorkerFixture();

	it("returns zeroed totals on an empty family and aggregates runs, tokens, series, and models across turns and filters", async () => {
		const scope = await adminScope("default");
		// Tests use a 200ms compact settle delay; size-triggered compact would inflate run counts.
		const harvestOff = await sendRpc(
			"family.update",
			{ compactSettleDelayMs: 0 },
			scope,
		);
		expect(harvestOff.status).toBe(200);

		const emptyRes = await callApi<FamilyUsageResult>(
			"family.usage",
			{ range: "30d" },
			scope,
		);
		expect(emptyRes.ok).toBe(true);
		expect(emptyRes.result?.range).toBe("30d");
		expect(emptyRes.result?.series).toHaveLength(30);
		expect(emptyRes.result?.totals).toEqual({
			runs: 0,
			calls: 0,
			tokens: 0,
			input: 0,
			cached: 0,
			output: 0,
			cost: 0,
		});
		expect(emptyRes.result?.models).toEqual([]);

		// Create two bots using faux/echo
		const botARes = await sendRpc<{ bot: { id: string } }>(
			"bot.create",
			{ slug: "alpha", name: "Alpha", model: "faux/echo", thinking: "off" },
			scope,
		);
		expect(botARes.status).toBe(200);

		const botBRes = await sendRpc<{ bot: { id: string } }>(
			"bot.create",
			{ slug: "beta", name: "Beta", model: "faux/echo", thinking: "off" },
			scope,
		);
		expect(botBRes.status).toBe(200);

		// Submit two turns to alpha and one turn to beta
		const turn1 = await sendRpc(
			"turn.submit",
			{ chatKey: "bot:alpha", text: "Hello alpha one" },
			scope,
		);
		expect(turn1.status).toBe(200);

		const turn2 = await sendRpc(
			"turn.submit",
			{ chatKey: "bot:alpha", text: "Hello alpha two" },
			scope,
		);
		expect(turn2.status).toBe(200);

		const turn3 = await sendRpc(
			"turn.submit",
			{ chatKey: "bot:beta", text: "Hello beta one" },
			scope,
		);
		expect(turn3.status).toBe(200);

		// Query unfiltered usage for today
		const todayRes = await callApi<FamilyUsageResult>(
			"family.usage",
			{ range: "today" },
			scope,
		);
		expect(todayRes.ok).toBe(true);
		const today = todayRes.result;
		expect(today).toBeDefined();
		expect(today?.range).toBe("today");
		expect(today?.series).toHaveLength(1);
		expect(today?.totals.runs).toBe(3);
		expect(today?.totals.calls).toBe(3);
		expect(today?.totals.tokens).toBeGreaterThan(0);
		expect(today?.totals.tokens).toBe(
			(today?.totals.input ?? 0) +
				(today?.totals.cached ?? 0) +
				(today?.totals.output ?? 0),
		);
		expect(today?.models.length).toBe(1);
		expect(today?.models[0]?.model).toBe("faux/echo");
		expect(today?.models[0]?.calls).toBe(3);
		expect(today?.availableModels.map((m) => m.model)).toEqual(["faux/echo"]);

		// Filter by botId=alpha
		const alphaRes = await callApi<FamilyUsageResult>(
			"family.usage",
			{ range: "7d", botId: "alpha" },
			scope,
		);
		expect(alphaRes.ok).toBe(true);
		expect(alphaRes.result?.series).toHaveLength(7);
		expect(alphaRes.result?.totals.runs).toBe(2);
		expect(alphaRes.result?.totals.calls).toBe(2);

		// Filter by botId=beta
		const betaRes = await callApi<FamilyUsageResult>(
			"family.usage",
			{ range: "all", botId: "beta" },
			scope,
		);
		expect(betaRes.ok).toBe(true);
		expect(betaRes.result?.totals.runs).toBe(1);
		expect(betaRes.result?.totals.calls).toBe(1);

		// Filter by unknown model returns zeroed totals but keeps availableModels
		const otherModelRes = await callApi<FamilyUsageResult>(
			"family.usage",
			{ range: "30d", model: "xai/grok-4.6" },
			scope,
		);
		expect(otherModelRes.ok).toBe(true);
		expect(otherModelRes.result?.totals.runs).toBe(0);
		expect(otherModelRes.result?.models).toEqual([]);
		expect(otherModelRes.result?.availableModels.length).toBe(1);
	});
});
