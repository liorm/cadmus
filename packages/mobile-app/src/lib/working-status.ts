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

const TOOL_LABELS: Record<string, string> = {
	read: "Read file",
	write: "Write file",
	edit: "Edit file",
	delete: "Delete file",
	ls: "List files",
	find: "Find files",
	grep: "Search files",
	schedule_create: "Create schedule",
	schedule_list: "List schedules",
	schedule_update: "Update schedule",
	schedule_delete: "Delete schedule",
	task_add: "Add task",
	create_bot: "Create bot",
	search_bot: "Search bots",
	list_bots: "List bots",
	message_bot: "Message bot",
	ask_question: "Ask question",
	"web.fetch": "Web fetch",
	"web.search": "Web search",
	"x.search": "X search",
	code_execute: "Code execution",
	bash: "Shell",
};

export function toolDisplayName(name: string): {
	label: string;
	isCode: boolean;
} {
	const mapped = TOOL_LABELS[name];
	if (mapped) return { label: mapped, isCode: false };
	return { label: name, isCode: true };
}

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
