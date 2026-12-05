/**
 * User-facing copy for the member PWA.
 * Kept in one module so strings stay consistent and are easy to localize later.
 */
export const uiCopy = {
	updateAvailableTitle: "Update available",
	updateAvailableBody: "A new version of Cadmus is ready.",
	reload: "Reload",
	reloading: "Reloading…",
} as const;

export type UiCopyKey = keyof typeof uiCopy;
