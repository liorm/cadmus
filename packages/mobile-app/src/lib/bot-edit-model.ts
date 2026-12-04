/** Sections shown in the bot edit sheet. Extend when more bot settings land. */
export type BotEditSectionId = "identity" | "appearance";

export type BotEditSection = {
	id: BotEditSectionId;
	label: string;
};

export const BOT_EDIT_SECTIONS: readonly BotEditSection[] = [
	{ id: "identity", label: "Identity" },
	{ id: "appearance", label: "Appearance" },
] as const;

export function botEditSectionIds(): BotEditSectionId[] {
	return BOT_EDIT_SECTIONS.map((section) => section.id);
}
