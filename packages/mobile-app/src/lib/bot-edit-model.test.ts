import { describe, expect, it } from "bun:test";
import {
	BOT_EDIT_SECTIONS,
	botEditSectionIds,
	botEditSheetTitle,
	botEditSubmitLabel,
} from "./bot-edit-model";

describe("bot-edit-model", () => {
	it("exposes identity, appearance, model, and compaction sections for the edit sheet", () => {
		expect(botEditSectionIds()).toEqual([
			"identity",
			"appearance",
			"model",
			"compaction",
		]);
		expect(BOT_EDIT_SECTIONS.map((s) => s.label)).toEqual([
			"Identity",
			"Appearance",
			"Model",
			"Compaction",
		]);
	});

	it("labels create and edit sheet chrome", () => {
		expect(botEditSheetTitle("create")).toBe("Create bot");
		expect(botEditSheetTitle("edit")).toBe("Edit bot");
		expect(botEditSubmitLabel("create", false)).toBe("Create bot");
		expect(botEditSubmitLabel("edit", false)).toBe("Save");
		expect(botEditSubmitLabel("create", true)).toBe("Creating…");
		expect(botEditSubmitLabel("edit", true)).toBe("Saving…");
	});
});
