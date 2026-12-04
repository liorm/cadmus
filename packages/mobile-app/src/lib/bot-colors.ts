import type { BotRecord } from "@cadmus/contract/types";

/** Prototype palette for bot color chips (skeleton only). */
export const BOT_COLOR_CHOICES = [
	"#ef6b6b",
	"#e08a3c",
	"#d4b03a",
	"#4caf7a",
	"#3d9bc7",
	"#6d8cff",
	"#9b7cf0",
	"#d46bb3",
] as const;

function hashBotIdToIndex(id: string): number {
	let hash = 5381;
	for (let i = 0; i < id.length; i += 1) {
		hash = (hash * 33) ^ id.charCodeAt(i);
	}
	return Math.abs(hash) % BOT_COLOR_CHOICES.length;
}

function parseMetadataColor(value: string | undefined): number | undefined {
	if (value === undefined) return undefined;
	const trimmed = value.trim();
	const fromToken = /^bot-([1-8])$/.exec(trimmed);
	if (fromToken?.[1]) {
		const slot = Number(fromToken[1]) - 1;
		if (slot >= 0 && slot < BOT_COLOR_CHOICES.length) return slot;
	}
	const asNumber = Number(trimmed);
	if (Number.isInteger(asNumber) && asNumber >= 1 && asNumber <= 8) {
		return asNumber - 1;
	}
	return undefined;
}

export function botHue(bot: Pick<BotRecord, "id" | "metadata">): string {
	const fromMeta = parseMetadataColor(bot.metadata?.color);
	const index = fromMeta !== undefined ? fromMeta : hashBotIdToIndex(bot.id);
	return BOT_COLOR_CHOICES[index] ?? BOT_COLOR_CHOICES[0];
}

export function formatMessageTime(timestamp?: number): string {
	if (!timestamp) return "";
	const d = new Date(timestamp);
	const now = Date.now();
	if (now - timestamp < 60_000) return "Now";
	return d.toLocaleTimeString(undefined, {
		hour: "numeric",
		minute: "2-digit",
	});
}

export function formatListTime(timestamp?: number): string {
	if (!timestamp) return "";
	const d = new Date(timestamp);
	const now = new Date();
	if (d.toDateString() === now.toDateString()) {
		return d.toLocaleTimeString(undefined, {
			hour: "numeric",
			minute: "2-digit",
		});
	}
	return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}
