/**
 * Pure mobile UX helpers (zero React dependency) for bot list filtering and
 * IME-safe, pointer-aware composer submission.
 */

export function filterBots<T extends { name: string; lastPreview?: string }>(
	rows: readonly T[],
	query: string,
): T[] {
	const needle = query.trim().toLowerCase();
	if (!needle) return [...rows];
	return rows.filter(
		(row) =>
			row.name.toLowerCase().includes(needle) ||
			(row.lastPreview?.toLowerCase().includes(needle) ?? false),
	);
}

/**
 * Enter sends on fine-pointer (desktop) devices only when not composing an IME
 * sequence. Touch devices insert a newline so users can write multi-line
 * messages and tap Send.
 */
export function shouldSubmitOnEnter(
	event: {
		key: string;
		shiftKey: boolean;
		isComposing?: boolean;
		keyCode?: number;
	},
	isFinePointer: boolean,
): boolean {
	if (!isFinePointer) return false;
	if (event.key !== "Enter" || event.shiftKey) return false;
	if (event.isComposing || event.keyCode === 229) return false;
	return true;
}
