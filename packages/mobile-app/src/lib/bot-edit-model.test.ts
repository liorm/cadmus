import { describe, expect, it } from "bun:test";
import { BOT_EDIT_SECTIONS, botEditSectionIds } from "./bot-edit-model";

describe("bot-edit-model", () => {
	it("exposes identity and appearance sections for the edit sheet", () => {
		expect(botEditSectionIds()).toEqual(["identity", "appearance"]);
		expect(BOT_EDIT_SECTIONS.map((s) => s.label)).toEqual([
			"Identity",
			"Appearance",
		]);
	});
});
