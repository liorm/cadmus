import { ASK_QUESTION_TOOL_NAME } from "@/lib/ask-question";

export type OpenAskQuestion = {
	toolCallId: string;
	args: unknown;
	resultContent?: string;
};

type ToolCallLike = {
	id?: string;
	name?: string;
	arguments?: unknown;
	result?: { content?: unknown };
};

type MessageLike = {
	role?: string;
	text?: string;
	toolCalls?: ToolCallLike[];
};

/** Open (unanswered) ask_question tool calls still on the transcript. */
export function findOpenAskQuestions(
	messages: readonly MessageLike[],
): OpenAskQuestion[] {
	const rows: OpenAskQuestion[] = [];
	for (const m of messages) {
		if (m.role !== "assistant" || !m.toolCalls) continue;
		for (const call of m.toolCalls) {
			if (call.name !== ASK_QUESTION_TOOL_NAME) continue;
			if (!call.id) continue;
			const resultContent =
				typeof call.result?.content === "string"
					? call.result.content
					: undefined;
			if (resultContent) continue;
			rows.push({
				toolCallId: call.id,
				args: call.arguments,
				resultContent,
			});
		}
	}
	return rows;
}

export function normalizeAssistantText(text: string | undefined): string {
	return (text ?? "").replace(/\s+/g, " ").trim();
}

/**
 * True while chat.busy is only because ask_question is parked awaiting an
 * answer. Admin BotStreamPage and mobile StreamView must not render live
 * Running/Working chrome in this state.
 */
export function isAwaitingAskQuestionAnswer(input: {
	busy?: boolean;
	activeToolName?: string;
	openAskCount?: number;
	streamText?: string;
	lastTranscriptAssistantText?: string;
}): boolean {
	if (!input.busy) return false;
	if (input.activeToolName === ASK_QUESTION_TOOL_NAME) return true;
	if (input.activeToolName) return false;
	if ((input.openAskCount ?? 0) <= 0) return false;
	const stream = normalizeAssistantText(input.streamText);
	if (!stream) return true;
	const last = normalizeAssistantText(input.lastTranscriptAssistantText);
	return !last || stream === last;
}

export function shouldShowLiveWorking(input: {
	busy?: boolean;
	activeToolName?: string;
	openAskCount?: number;
	streamText?: string;
	lastTranscriptAssistantText?: string;
}): boolean {
	if (!input.busy) return false;
	return !isAwaitingAskQuestionAnswer(input);
}

/**
 * Decide what the admin BotStreamPage live chrome should render for a parked
 * or running turn. Unit-tested against the real first-run duplicate case.
 */
export function resolveAdminLiveChrome(input: {
	busy?: boolean;
	activeToolName?: string;
	activeToolCallId?: string;
	activeToolArgs?: unknown;
	streamText?: string;
	messages: readonly MessageLike[];
}): {
	showLiveWorking: boolean;
	awaitingAsk: boolean;
	pendingStreamText?: string;
	liveAsk?: { toolCallId: string; args?: unknown };
	openAskCount: number;
} {
	const openAsks = findOpenAskQuestions(input.messages);
	const lastTranscriptAssistantText = [...input.messages]
		.reverse()
		.find(
			(m) => m.role === "assistant" && normalizeAssistantText(m.text),
		)?.text;
	const awaitingAsk = isAwaitingAskQuestionAnswer({
		busy: input.busy,
		activeToolName: input.activeToolName,
		openAskCount: openAsks.length,
		streamText: input.streamText,
		lastTranscriptAssistantText,
	});
	const showLiveWorking = shouldShowLiveWorking({
		busy: input.busy,
		activeToolName: input.activeToolName,
		openAskCount: openAsks.length,
		streamText: input.streamText,
		lastTranscriptAssistantText,
	});

	let pendingStreamText: string | undefined;
	if (awaitingAsk) {
		const pending = normalizeAssistantText(input.streamText);
		if (pending) {
			const already = input.messages.some(
				(m) =>
					m.role === "assistant" && normalizeAssistantText(m.text) === pending,
			);
			if (!already) pendingStreamText = pending;
		}
	}

	const liveAsk =
		input.activeToolName === ASK_QUESTION_TOOL_NAME && input.activeToolCallId
			? {
					toolCallId: input.activeToolCallId,
					args: input.activeToolArgs,
				}
			: undefined;

	return {
		showLiveWorking,
		awaitingAsk,
		pendingStreamText,
		liveAsk,
		openAskCount: openAsks.length,
	};
}
