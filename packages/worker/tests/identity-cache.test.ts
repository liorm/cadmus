import type { Message } from "@earendil-works/pi-ai";
import { getCurrentSystemPrompt } from "@earendil-works/pi-ai/utils/transcript";
import { describe, expect, it } from "vitest";
import {
	clearIdentityClock,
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
	return `<time>\n${line}\n</time>\n${body}`;
}

const JERUSALEM_MORNING =
	"2026-11-30T07:43:12+02:00 (Monday), time zone Asia/Jerusalem";
const JERUSALEM_AFTERNOON =
	"2026-11-30T14:00:00+02:00 (Monday), time zone Asia/Jerusalem";
const JERUSALEM_NEXT_DAY =
	"2026-12-01T00:30:00+02:00 (Tuesday), time zone Asia/Jerusalem";

describe("identity prompt cache", () => {
	it("freezes each turn's local time and keeps the system prefix stable", async () => {
		const accountId = uniqueAccountId("identity-cache");
		const scope = { accountId, familyId: "default" };
		const chatKey = "bot:cache-bot";
		let now = new Date("2026-11-30T05:43:12.000Z");
		installIdentityClock(() => now);
		const sink = installProviderRequestCapture();
		try {
			const family = await sendRpc(
				"family.update",
				{ compactSettleDelayMs: 0, timezone: "UTC" },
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
					timezone: "Asia/Jerusalem",
				},
				scope,
			);
			expect(created.frame.ok).toBe(true);

			await submit(scope, chatKey, "alpha");
			now = new Date("2026-11-30T12:00:00.000Z");
			await submit(scope, chatKey, "beta");
			now = new Date("2026-11-30T22:30:00.000Z");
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
				expect(prompt).not.toContain("<time>");
				expect(prompt).not.toContain("<date>");
				expect(prompt).not.toContain("Today is");
			}

			expect(userTexts(requests[0]?.messages ?? [])).toEqual([
				tagged(JERUSALEM_MORNING, "alpha"),
			]);
			expect(userTexts(requests[1]?.messages ?? [])).toEqual([
				tagged(JERUSALEM_MORNING, "alpha"),
				tagged(JERUSALEM_AFTERNOON, "beta"),
			]);
			expect(userTexts(requests[2]?.messages ?? [])).toEqual([
				tagged(JERUSALEM_MORNING, "alpha"),
				tagged(JERUSALEM_AFTERNOON, "beta"),
				tagged(JERUSALEM_NEXT_DAY, "gamma"),
			]);
			expect(userTexts(requests[3]?.messages ?? [])).toEqual([
				tagged(JERUSALEM_MORNING, "alpha"),
				tagged(JERUSALEM_AFTERNOON, "beta"),
				tagged(JERUSALEM_NEXT_DAY, "gamma"),
				tagged(JERUSALEM_NEXT_DAY, "delta"),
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
			expect(visible).not.toContain("<time>");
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
