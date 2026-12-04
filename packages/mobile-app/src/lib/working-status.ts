const WAITING = [
	"Working…",
	"Getting started…",
	"On it…",
	"Warming up…",
] as const;

const STREAMING = [
	"Writing…",
	"Drafting…",
	"Almost there…",
	"Putting it together…",
] as const;

const WITH_TOOLS = [
	"Using tools…",
	"Digging in…",
	"Checking things…",
	"Running tools…",
] as const;

export function workingPhrase(
	tick: number,
	opts: {
		toolCallCount?: number;
		lastToolName?: string;
		hasStream?: boolean;
	} = {},
): string {
	const toolCallCount = opts.toolCallCount ?? 0;
	if (toolCallCount > 0) {
		return WITH_TOOLS[Math.abs(tick) % WITH_TOOLS.length] ?? WITH_TOOLS[0];
	}
	if (opts.hasStream) {
		return STREAMING[Math.abs(tick) % STREAMING.length] ?? STREAMING[0];
	}
	return WAITING[Math.abs(tick) % WAITING.length] ?? WAITING[0];
}
