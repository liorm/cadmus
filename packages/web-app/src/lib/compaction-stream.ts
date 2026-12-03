import type { TranscriptMessageView } from "@cadmus/contract/types";

/**
 * Counts how many user turns occurred in the contiguous slice leading up to a
 * `compaction` or `reset` boundary marker at `boundaryIndex`.
 */
export function countTurnsSincePreviousBoundary(
	messages: readonly TranscriptMessageView[],
	boundaryIndex: number,
): number {
	let users = 0;
	for (let i = boundaryIndex - 1; i >= 0; i--) {
		const msg = messages[i];
		if (!msg) continue;
		if (msg.role === "compaction" || msg.role === "reset") break;
		if (msg.role === "user") users += 1;
	}
	return users;
}
