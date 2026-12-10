/** Sections shown in the bot edit/create sheet. Extend when more bot settings land. */
export type BotEditSectionId =
	| "identity"
	| "appearance"
	| "model"
	| "compaction";

export type BotEditSection = {
	id: BotEditSectionId;
	label: string;
};

export const BOT_EDIT_SECTIONS: readonly BotEditSection[] = [
	{ id: "identity", label: "Identity" },
	{ id: "appearance", label: "Appearance" },
	{ id: "model", label: "Model" },
	{ id: "compaction", label: "Compaction" },
] as const;

export function botEditSectionIds(): BotEditSectionId[] {
	return BOT_EDIT_SECTIONS.map((section) => section.id);
}

export type BotEditMode = "create" | "edit";

export function botEditSheetTitle(mode: BotEditMode): string {
	return mode === "create" ? "Create bot" : "Edit bot";
}

export function botEditSubmitLabel(mode: BotEditMode, busy: boolean): string {
	if (busy) return mode === "create" ? "Creating…" : "Saving…";
	return mode === "create" ? "Create bot" : "Save";
}
