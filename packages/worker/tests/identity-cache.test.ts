import type { Message } from "@earendil-works/pi-ai";
import { getCurrentSystemPrompt } from "@earendil-works/pi-ai/utils/transcript";
import { describe, expect, it } from "vitest";
import {
	clearIdentityClock,
	dayLine,
	installIdentityClock,
} from "../src/extensions/identity.js";
import {
	clearProviderRequestCapture,
	installProviderRequestCapture,
} from "../src/extensions/provider-tools.js";
import { sendRpc, uniqueAccountId } from "./helpers.js";

function messageText(message: Message): string {
	const content = message.content;
	if (typeof content === "string") return content;
	if (!Array.isArray(content)) return "";
	return content
		.map((part) => {
			if (part && typeof part === "object" && "type" in part) {
				const block = part as { type: string; text?: string };
				if (block.type === "text" && typeof block.text === "string") {
					return block.text;
				}
			}
			return "";
		})
		.join("");
}

function userTexts(messages: readonly Message[]): string[] {
	return messages
		.filter((message) => message.role === "user")
		.map((message) => messageText(message));
}

function tagged(line: string, body: string): string {
	return `<date>\n${line}\n</date>\n${body}`;
}

describe("identity prompt cache", () => {
	it("freezes the day line on each user turn and keeps the system prefix stable", async () => {
		const accountId = uniqueAccountId("identity-cache");
		const scope = { accountId, familyId: "default" };
		const chatKey = "bot:cache-bot";
		let now = new Date("2026-11-30T12:00:00.000Z");
		installIdentityClock(() => now);
		const sink = installProviderRequestCapture();
		try {
			const family = await sendRpc(
				"family.update",
				{ harvestDelayMs: 0, timezone: "UTC" },
				scope,
			);
			expect(family.frame.ok).toBe(true);
			const created = await sendRpc(
				"bot.create",
				{
					slug: "cache-bot",
					name: "Cache Bot",
					model: "faux/echo",
					tools: ["read"],
				},
				scope,
			);
			expect(created.frame.ok).toBe(true);

			const sameDay = dayLine("UTC", now);
			await submit(scope, chatKey, "alpha");
			now = new Date("2026-11-30T22:00:00.000Z");
			expect(dayLine("UTC", now)).toBe(sameDay);
			await submit(scope, chatKey, "beta");
			now = new Date("2026-12-01T01:00:00.000Z");
			const nextDay = dayLine("UTC", now);
			expect(nextDay).not.toBe(sameDay);
			await submit(scope, chatKey, "gamma");

			const memory = "User prefers cache-stable espresso.";
			const written = await sendRpc(
				"file.write",
				{
					botId: "cache-bot",
					path: "/.cadmus/MEMORY.md",
					content: memory,
				},
				scope,
			);
			expect(written.frame.ok).toBe(true);
			await submit(scope, chatKey, "delta");

			const requests = sink.filter((entry) => entry.botId === "cache-bot");
			expect(requests).toHaveLength(4);
			const prompts = requests.map((entry) =>
				getCurrentSystemPrompt(entry.messages),
			);
			expect(prompts[0]).toBe(prompts[1]);
			expect(prompts[1]).toBe(prompts[2]);
			expect(prompts[2]).not.toBe(prompts[3]);
			expect(prompts[3]).toContain(memory);
			expect(prompts[2]).not.toContain(memory);
			for (const prompt of prompts) {
				expect(prompt).not.toContain("<date>");
				expect(prompt).not.toContain("Today is");
			}

			expect(userTexts(requests[0]?.messages ?? [])).toEqual([
				tagged(sameDay, "alpha"),
			]);
			expect(userTexts(requests[1]?.messages ?? [])).toEqual([
				tagged(sameDay, "alpha"),
				tagged(sameDay, "beta"),
			]);
			expect(userTexts(requests[2]?.messages ?? [])).toEqual([
				tagged(sameDay, "alpha"),
				tagged(sameDay, "beta"),
				tagged(nextDay, "gamma"),
			]);
			expect(userTexts(requests[3]?.messages ?? [])).toEqual([
				tagged(sameDay, "alpha"),
				tagged(sameDay, "beta"),
				tagged(nextDay, "gamma"),
				tagged(nextDay, "delta"),
			]);

			const transcript = await sendRpc<{
				messages: {
					role: string;
					text: string;
					blocks?: { type: string; text?: string }[];
				}[];
			}>("chat.get", { chatKey }, scope);
			expect(transcript.frame.ok).toBe(true);
			const users = (transcript.frame.result?.messages ?? []).filter(
				(message) => message.role === "user",
			);
			expect(users.map((message) => message.text)).toEqual([
				"alpha",
				"beta",
				"gamma",
				"delta",
			]);
			const visible = JSON.stringify(
				users.map((message) => ({
					text: message.text,
					blocks: message.blocks,
				})),
			);
			expect(visible).not.toContain("<date>");
			expect(visible).not.toContain("Today is");
		} finally {
			clearIdentityClock();
			clearProviderRequestCapture();
		}
	});
});

async function submit(
	scope: { accountId: string; familyId: string },
	chatKey: string,
	text: string,
): Promise<void> {
	const turn = await sendRpc<{ reply: string }>(
		"turn.submit",
		{ chatKey, text },
		scope,
	);
	expect(turn.frame.ok, JSON.stringify(turn.frame)).toBe(true);
}
