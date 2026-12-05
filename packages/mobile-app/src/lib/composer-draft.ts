/** sessionStorage key for unsent stream composer text (survives update reload). */
export function composerDraftKey(botId: string): string {
	return `cadmus.mobile.composer.${botId}`;
}

export function readComposerDraft(
	botId: string,
	storage: Pick<Storage, "getItem"> | null = defaultSessionStorage(),
): string {
	if (!storage) return "";
	try {
		return storage.getItem(composerDraftKey(botId)) ?? "";
	} catch {
		return "";
	}
}

export function writeComposerDraft(
	botId: string,
	text: string,
	storage: Pick<
		Storage,
		"setItem" | "removeItem"
	> | null = defaultSessionStorage(),
): void {
	if (!storage) return;
	try {
		const key = composerDraftKey(botId);
		if (!text) storage.removeItem(key);
		else storage.setItem(key, text);
	} catch {
		/* private mode / quota */
	}
}

export function clearComposerDraft(
	botId: string,
	storage: Pick<Storage, "removeItem"> | null = defaultSessionStorage(),
): void {
	if (!storage) return;
	try {
		storage.removeItem(composerDraftKey(botId));
	} catch {
		/* ignore */
	}
}

function defaultSessionStorage(): Storage | null {
	try {
		return typeof sessionStorage === "undefined" ? null : sessionStorage;
	} catch {
		return null;
	}
}
