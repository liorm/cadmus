import type { TranscriptMessageView } from "@cadmus/contract/types";
import {
	groupToolRuns,
	type ToolExecutionDetail,
	type ToolRunMessage,
	type TranscriptItem,
} from "./group-tool-runs";

export type StreamSegment =
	| { kind: "boundary"; message: TranscriptMessageView; index: number }
	| {
			kind: "item";
			item: TranscriptItem;
			visibleToModel: boolean;
	  };

export type RenderedSegment =
	| { kind: "boundary"; message: TranscriptMessageView; index: number }
	| {
			kind: "item";
			item: TranscriptItem;
			visibleToModel: boolean;
			showTimestamp?: boolean;
			generationDurationMs?: number;
			attachedTools?: ToolExecutionDetail[];
	  };

export function buildStreamSegments(
	messages: readonly TranscriptMessageView[],
): StreamSegment[] {
	const segments: StreamSegment[] = [];
	const visibilityById = new Map<number, boolean>();
	let buffer: ToolRunMessage[] = [];

	const flushBuffer = () => {
		if (buffer.length === 0) return;
		const grouped = groupToolRuns(buffer);
		for (const item of grouped) {
			const id = item.type === "tools" ? item.startId : item.message.id;
			const visibleToModel = visibilityById.get(id) ?? true;
			segments.push({ kind: "item", item, visibleToModel });
		}
		buffer = [];
	};

	for (let i = 0; i < messages.length; i++) {
		const msg = messages[i];
		if (!msg) continue;
		if (msg.visibleToUser === false) continue;
		if (msg.role === "compaction" || msg.role === "reset") {
			flushBuffer();
			segments.push({ kind: "boundary", message: msg, index: i });
		} else {
			visibilityById.set(msg.id, msg.visibleToModel !== false);
			buffer.push(msg as ToolRunMessage);
		}
	}
	flushBuffer();
	return segments;
}

export function buildRenderedSegments(
	messages: readonly TranscriptMessageView[],
	segments: readonly StreamSegment[],
	live?: { busy?: boolean; liveTools?: ToolExecutionDetail[] },
): {
	renderedSegments: RenderedSegment[];
	trailingLiveTools: ToolExecutionDetail[];
} {
	const timestampById = new Map<number, number>();
	for (const m of messages) {
		if (m.timestamp !== undefined) timestampById.set(m.id, m.timestamp);
	}
	const out: RenderedSegment[] = [];
	let pendingTools: ToolExecutionDetail[] = [];
	let pendingToolsStartTs: number | undefined;
	let lastMessageTs: number | undefined;

	const flushPendingTools = () => {
		if (pendingTools.length === 0) return;
		out.push({
			kind: "item",
			item: {
				type: "tools",
				names: [...new Set(pendingTools.map((c) => c.name))],
				count: pendingTools.length,
				calls: pendingTools,
				startId: 0,
				endId: 0,
			},
			visibleToModel: true,
		});
		pendingTools = [];
		pendingToolsStartTs = undefined;
	};

	for (const seg of segments) {
		if (seg.kind === "boundary") {
			flushPendingTools();
			out.push(seg);
			continue;
		}
		if (seg.item.type === "system") {
			continue;
		}
		if (seg.item.type === "tools") {
			// Tools resolved inline on the immediately preceding assistant message
			// (e.g. serverTool blocks like web.search/code.execute) belong to that
			// message's attachedTools rather than waiting for a later message.
			const prev = out[out.length - 1];
			if (
				prev?.kind === "item" &&
				prev.item.type === "assistant" &&
				seg.item.startId === prev.item.message.id &&
				seg.item.endId === prev.item.message.id
			) {
				prev.attachedTools = [...(prev.attachedTools ?? []), ...seg.item.calls];
				continue;
			}
			if (pendingToolsStartTs === undefined) {
				pendingToolsStartTs = timestampById.get(seg.item.startId);
			}
			pendingTools.push(...seg.item.calls);
			continue;
		}
		if (seg.item.type === "assistant") {
			const endTs = seg.item.message.timestamp;
			const generationDurationMs =
				pendingToolsStartTs !== undefined &&
				endTs !== undefined &&
				endTs > pendingToolsStartTs
					? endTs - pendingToolsStartTs
					: seg.item.message.durationMs;
			out.push({
				kind: "item",
				item: seg.item,
				visibleToModel: seg.visibleToModel,
				...(generationDurationMs !== undefined ? { generationDurationMs } : {}),
				...(pendingTools.length > 0 ? { attachedTools: pendingTools } : {}),
			});
			if (endTs !== undefined) {
				lastMessageTs = endTs;
			}
			pendingTools = [];
			pendingToolsStartTs = undefined;
			continue;
		}
		flushPendingTools();
		const userTs = seg.item.message.timestamp;
		const showTimestamp =
			userTs !== undefined &&
			(lastMessageTs === undefined || userTs - lastMessageTs > 5 * 60_000);
		if (userTs !== undefined) {
			lastMessageTs = userTs;
		}
		out.push({
			kind: "item",
			item: seg.item,
			visibleToModel: seg.visibleToModel,
			...(showTimestamp ? { showTimestamp: true } : {}),
		});
	}
	if (!live?.busy) {
		flushPendingTools();
	}
	return {
		renderedSegments: out,
		trailingLiveTools: live?.busy
			? live.liveTools?.length
				? live.liveTools
				: pendingTools
			: [],
	};
}
