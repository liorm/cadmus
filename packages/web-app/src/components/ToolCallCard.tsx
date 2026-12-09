import type { AskQuestionAnswer } from "@cadmus/contract/tools";
import type { BotRecord } from "@cadmus/contract/types";
import { useState } from "react";
import { AskQuestionCard } from "@/components/AskQuestionCard";
import { BotBadge } from "@/components/BotBadge";
import { Button } from "@/components/ui/button";
import { ASK_QUESTION_TOOL_NAME } from "@/lib/ask-question";
import {
	type GroupChatMessage,
	parseMessageBotArgs,
	parseMessageBotResult,
} from "@/lib/group-chat-data";
import type { ToolExecutionDetail } from "@/lib/group-tool-runs";
import { cn } from "@/lib/utils";

export interface ToolCallCardProps {
	call: ToolExecutionDetail;
	bots?: BotRecord[];
	compact?: boolean;
	onOpenGroupChat?: (data: {
		topic?: string;
		status?: string;
		members?: string[];
		transcript?: GroupChatMessage[];
		response?: string;
		groupId?: string;
	}) => void;
	onAnswerAskQuestion?: (
		toolCallId: string,
		answer: AskQuestionAnswer,
	) => void | Promise<void>;
	askQuestionSubmitting?: boolean;
}

function formatDuration(ms?: number): string | null {
	if (ms === undefined || ms === null) return null;
	if (ms < 1000) return `${ms}ms`;
	return `${(ms / 1000).toFixed(1)}s`;
}

function toolArgPreview(args: unknown): string | null {
	if (!args || typeof args !== "object" || Array.isArray(args)) return null;
	const record = args as Record<string, unknown>;
	const preferredKeys = ["path", "query", "command", "url", "slug", "name"];
	for (const key of preferredKeys) {
		const val = record[key];
		if (typeof val === "string" && val.trim()) return val.trim();
	}
	if (Array.isArray(record.queries)) {
		const queries = record.queries
			.filter((q): q is string => typeof q === "string" && q.trim().length > 0)
			.map((q) => q.trim());
		if (queries.length > 0) return queries.join(", ");
	}
	for (const val of Object.values(record)) {
		if (typeof val === "string" && val.trim()) return val.trim();
	}
	return null;
}

type ServerSource = { title: string; uri: string };

function parseServerSources(
	content: string | undefined,
): ServerSource[] | null {
	if (!content) return null;
	try {
		const parsed = JSON.parse(content) as unknown;
		if (!Array.isArray(parsed) || parsed.length === 0) return null;
		const sources: ServerSource[] = [];
		const seen = new Set<string>();
		for (const item of parsed) {
			if (!item || typeof item !== "object") return null;
			const rec = item as { title?: unknown; uri?: unknown };
			if (typeof rec.uri !== "string" || !/^https?:\/\//i.test(rec.uri)) {
				return null;
			}
			if (seen.has(rec.uri)) continue;
			seen.add(rec.uri);
			sources.push({
				title:
					typeof rec.title === "string" && rec.title.trim()
						? rec.title.trim()
						: rec.uri,
				uri: rec.uri,
			});
		}
		return sources.length > 0 ? sources : null;
	} catch {
		return null;
	}
}

function safeStringify(val: unknown): string {
	if (typeof val === "string") return val;
	try {
		return JSON.stringify(val, null, 2);
	} catch {
		return String(val);
	}
}

export function ToolCallCard({
	call,
	bots = [],
	compact = false,
	onOpenGroupChat,
	onAnswerAskQuestion,
	askQuestionSubmitting = false,
}: ToolCallCardProps) {
	const [expanded, setExpanded] = useState(false);
	const duration = formatDuration(call.durationMs);
	const isError = Boolean(call.isError || call.result?.isError);

	const botMap = new Map<string, BotRecord>();
	for (const b of bots) {
		botMap.set(b.id, b);
	}

	const isMessageBot = call.name === "message_bot";
	const mbArgs = isMessageBot ? parseMessageBotArgs(call.args) : null;
	const mbResult = isMessageBot
		? parseMessageBotResult(call.result?.content)
		: null;
	const isAskQuestion = call.name === ASK_QUESTION_TOOL_NAME;
	if (isAskQuestion) {
		return (
			<AskQuestionCard
				toolCallId={call.id}
				args={call.args}
				resultContent={
					typeof call.result?.content === "string"
						? call.result.content
						: undefined
				}
				readOnly={Boolean(call.result)}
				submitting={askQuestionSubmitting}
				compact={compact}
				onSubmit={
					onAnswerAskQuestion && !call.result
						? (answer) => onAnswerAskQuestion(call.id, answer)
						: undefined
				}
			/>
		);
	}

	const targetSlug = mbArgs?.slug ?? mbArgs?.to?.[0];
	const targetBot = targetSlug ? botMap.get(targetSlug) : undefined;
	const topic = mbArgs?.topic ?? mbResult?.topic;
	const msgCount = mbResult?.transcript?.length ?? 0;

	return (
		<div
			data-testid={`tool-card-${call.name}`}
			className={cn(
				compact
					? "border-b border-border/40 text-text last:border-b-0"
					: "rounded-md border border-border bg-surface text-text",
				isError && (compact ? "text-status-failed" : "border-status-failed/40"),
			)}
		>
			<button
				type="button"
				aria-expanded={expanded}
				aria-label={`Toggle details for ${call.name}`}
				onClick={() => setExpanded((v) => !v)}
				className={cn(
					"flex w-full items-center gap-2 text-left transition hover:bg-surface-raised/60",
					compact
						? "px-2 py-1 text-xs"
						: "min-h-tap px-3 py-1.5 text-[length:var(--fs-sm)]",
				)}
			>
				<span
					className={cn(
						"text-xs font-bold",
						isError ? "text-status-failed" : "text-status-success",
					)}
					aria-hidden="true"
				>
					{isError ? "✕" : "✓"}
				</span>

				<span className="font-mono text-[length:var(--fs-xs)] font-medium text-text">
					{call.name}
				</span>

				{call.server ? (
					<span className="rounded bg-surface-raised px-1.5 py-0.5 text-[10px] font-medium text-text-muted">
						server
					</span>
				) : null}

				{isMessageBot && topic ? (
					<span className="min-w-0 flex-1 truncate text-[length:var(--fs-xs)] text-text-muted">
						· {topic}
					</span>
				) : compact && toolArgPreview(call.args) ? (
					<span className="min-w-0 flex-1 truncate font-mono text-[11px] text-text-muted/80">
						{toolArgPreview(call.args)}
					</span>
				) : (
					<span className="flex-1" />
				)}

				{duration ? (
					<span className="text-[length:var(--fs-xs)] text-text-muted">
						{duration}
					</span>
				) : null}

				<span
					aria-hidden="true"
					className={cn(
						"inline-flex items-center justify-center text-text-muted",
						compact ? "px-1 py-0.5" : "min-h-tap min-w-tap",
					)}
				>
					{expanded ? "▾" : "›"}
				</span>
			</button>

			{isMessageBot ? (
				<div className="border-t border-border/60 bg-surface-raised/40 px-3 py-2">
					<div className="flex flex-wrap items-center justify-between gap-2">
						<div className="flex items-center gap-2">
							{targetBot || targetSlug ? (
								<span className="inline-flex items-center gap-1.5 text-[length:var(--fs-xs)] text-text-muted">
									To:
									<BotBadge
										bot={
											targetBot ?? {
												id: targetSlug ?? "bot",
												name: targetSlug ?? "bot",
											}
										}
										className="size-4 min-h-0 min-w-0 text-[10px]"
									/>
									<span className="font-medium text-text">
										{targetBot?.name ?? targetSlug}
									</span>
								</span>
							) : null}
							{mbResult?.status ? (
								<span
									className={cn(
										"rounded px-1.5 py-0.5 text-[10px] font-medium",
										mbResult.status === "ended"
											? "bg-status-success/15 text-status-success"
											: "bg-surface text-text-muted",
									)}
								>
									{mbResult.status}
								</span>
							) : null}
						</div>

						{onOpenGroupChat ? (
							<Button
								type="button"
								variant="outlined"
								className="min-h-0 min-w-0 h-7 px-2.5 text-[length:var(--fs-xs)]"
								onClick={() => {
									onOpenGroupChat({
										topic: topic ?? "Inter-bot Chat",
										status: mbResult?.status ?? "ended",
										members:
											mbResult?.members ?? (targetSlug ? [targetSlug] : []),
										transcript: mbResult?.transcript,
										response: mbResult?.response,
										groupId: mbResult?.groupId,
									});
								}}
							>
								View Group Chat {msgCount > 0 ? `(${msgCount})` : ""} ›
							</Button>
						) : null}
					</div>
				</div>
			) : null}

			{expanded ? (
				<div className="border-t border-border px-3 py-2 text-[length:var(--fs-xs)]">
					{call.args ? (
						<div className="mb-2">
							<div className="mb-1 font-semibold text-text-muted">
								Arguments:
							</div>
							<pre className="max-h-36 overflow-auto rounded bg-bg p-2 font-mono text-[11px] text-text whitespace-pre-wrap">
								{safeStringify(call.args)}
							</pre>
						</div>
					) : null}

					{call.result?.content
						? (() => {
								const sources = call.server
									? parseServerSources(call.result.content)
									: null;
								if (sources) {
									return (
										<div>
											<div className="mb-1 font-semibold text-text-muted">
												Sources:
											</div>
											<ul className="max-h-48 space-y-1 overflow-auto rounded bg-bg p-2 text-[11px]">
												{sources.map((src) => (
													<li key={src.uri}>
														<a
															href={src.uri}
															target="_blank"
															rel="noreferrer noopener"
															className="text-accent underline decoration-accent/40 hover:decoration-accent"
														>
															{src.title}
														</a>
													</li>
												))}
											</ul>
										</div>
									);
								}
								return (
									<div>
										<div className="mb-1 font-semibold text-text-muted">
											Result:
										</div>
										<pre
											className={cn(
												"max-h-48 overflow-auto rounded bg-bg p-2 font-mono text-[11px] text-text whitespace-pre-wrap",
												isError &&
													"border border-status-failed/40 text-status-failed",
											)}
										>
											{safeStringify(call.result.content)}
										</pre>
									</div>
								);
							})()
						: null}
				</div>
			) : null}
		</div>
	);
}
