import type { TranscriptMessageView } from "@cadmus/contract/types";
import { ASK_QUESTION_TOOL_NAME } from "@/lib/ask-question";
import { formatMessageTime } from "@/lib/bot-colors";
import type { MessageImage } from "@/lib/message-images";
import { imagesFromMessage } from "@/lib/message-images";

export type StreamBubble = {
	id: string;
	role: "user" | "assistant";
	body: string;
	at: string;
	images: MessageImage[];
};

export type StreamAsk = {
	toolCallId: string;
	args: unknown;
	resultContent?: string;
	/** Transcript message id that issued the tool call (for stable ordering). */
	messageId: number;
};

export type StreamItem =
	| { kind: "bubble"; bubble: StreamBubble }
	| { kind: "ask"; ask: StreamAsk };

export type LiveAskTool = {
	toolCallId: string;
	toolName: string;
	args?: unknown;
};

/**
 * Build a chronological stream: user/assistant bubbles interleaved with
 * ask_question cards at the tool-call position (pending or answered).
 */
export function buildChronologicalStreamItems(input: {
	messages: readonly TranscriptMessageView[];
	pendingUser?: { id: string; text: string; at: number };
	liveAsk?: LiveAskTool;
}): StreamItem[] {
	const items: StreamItem[] = [];
	const seenAskIds = new Set<string>();

	for (const m of input.messages) {
		if (m.visibleToUser === false) continue;

		if (m.role === "user" || m.role === "assistant") {
			const images = imagesFromMessage(m);
			const text = m.text?.trim() ?? "";
			if (text || images.length > 0) {
				items.push({
					kind: "bubble",
					bubble: {
						id: String(m.id),
						role: m.role,
						body: m.text ?? "",
						at: formatMessageTime(m.timestamp),
						images,
					},
				});
			}
		}

		if (m.role === "assistant" && m.toolCalls?.length) {
			for (const call of m.toolCalls) {
				if (call.name !== ASK_QUESTION_TOOL_NAME) continue;
				seenAskIds.add(call.id);
				items.push({
					kind: "ask",
					ask: {
						toolCallId: call.id,
						args: call.arguments,
						resultContent:
							typeof call.result?.content === "string"
								? call.result.content
								: undefined,
						messageId: m.id,
					},
				});
			}
		}
	}

	const pending = input.pendingUser;
	if (pending) {
		const already = items.some(
			(item) =>
				item.kind === "bubble" &&
				(item.bubble.id === pending.id ||
					(item.bubble.role === "user" && item.bubble.body === pending.text)),
		);
		if (!already) {
			items.push({
				kind: "bubble",
				bubble: {
					id: pending.id,
					role: "user",
					body: pending.text,
					at: formatMessageTime(pending.at),
					images: [],
				},
			});
		}
	}

	const live = input.liveAsk;
	if (
		live &&
		live.toolName === ASK_QUESTION_TOOL_NAME &&
		!seenAskIds.has(live.toolCallId)
	) {
		items.push({
			kind: "ask",
			ask: {
				toolCallId: live.toolCallId,
				args: live.args,
				messageId: Number.MAX_SAFE_INTEGER,
			},
		});
	}

	return items;
}

/** Bubble rows only — used for layout grouping of consecutive bubbles. */
export function bubblesFromStreamItems(
	items: readonly StreamItem[],
): StreamBubble[] {
	return items.filter((i) => i.kind === "bubble").map((i) => i.bubble);
}
