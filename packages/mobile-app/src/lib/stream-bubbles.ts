export type StreamRole = "user" | "assistant";

export type BubbleLayout = {
	/** Same sender as the bubble above: tighter gap, squared top corner on the sender side. */
	grouped: boolean;
	/** False when the next bubble in the same run carries the same time label. */
	showTime: boolean;
};

export function layoutBubbles(
	rows: readonly { role: StreamRole; at: string }[],
): BubbleLayout[] {
	return rows.map((row, index) => {
		const prev = rows[index - 1];
		const next = rows[index + 1];
		const nextRepeatsTime = next?.role === row.role && next.at === row.at;
		return {
			grouped: prev?.role === row.role,
			showTime: Boolean(row.at) && !nextRepeatsTime,
		};
	});
}

export function streamBubbleClass(role: StreamRole, grouped: boolean): string {
	return [
		"stream-bubble",
		role === "user" ? "stream-bubble--user" : "stream-bubble--assistant",
		grouped ? "stream-bubble--grouped" : "",
	]
		.filter(Boolean)
		.join(" ");
}

/** Vertical rhythm: tight inside a sender run, a clear break between senders. */
export function streamRowGapClass(index: number, grouped: boolean): string {
	if (index === 0) return "";
	return grouped ? "mt-0.5" : "mt-3";
}
