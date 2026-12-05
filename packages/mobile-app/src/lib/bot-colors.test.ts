import { describe, expect, it } from "bun:test";
import {
	BOT_COLOR_CHOICES,
	botHue,
	colorTokenFromHue,
	DEFAULT_BOT_HUE,
	hueFromColorToken,
} from "./bot-colors";

describe("bot-colors", () => {
	it("maps metadata.color tokens to palette hues", () => {
		expect(botHue({ id: "assistant", metadata: { color: "bot-3" } })).toBe(
			BOT_COLOR_CHOICES[2],
		);
		expect(hueFromColorToken("bot-3")).toBe(BOT_COLOR_CHOICES[2]);
		expect(hueFromColorToken(undefined)).toBe(DEFAULT_BOT_HUE);
	});

	it("persists palette hues as bot-N metadata tokens", () => {
		expect(colorTokenFromHue(BOT_COLOR_CHOICES[0])).toBe("bot-1");
		expect(colorTokenFromHue(BOT_COLOR_CHOICES[7])).toBe("bot-8");
		expect(colorTokenFromHue("#not-a-palette")).toBe("bot-1");
	});
});
