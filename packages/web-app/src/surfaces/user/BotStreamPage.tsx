import type { AskQuestionAnswer } from "@cadmus/contract/tools";
import { Link } from "@tanstack/react-router";
import {
	ArrowDown,
	ArrowLeft,
	ChevronDown,
	ChevronRight,
	History,
	PanelRight,
	PanelRightClose,
	Sparkles,
	Square,
	Wrench,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AskQuestionCard } from "@/components/AskQuestionCard";
import { BotBadge } from "@/components/BotBadge";
import { Composer } from "@/components/Composer";
import { GroupChatViewerSheet } from "@/components/GroupChatViewerSheet";
import { Markdown } from "@/components/Markdown";
import { ToolCallCard } from "@/components/ToolCallCard";
import { useCadmus } from "@/context/CadmusContext";
import { useAutoScroll } from "@/hooks/useAutoScroll";
import { ASK_QUESTION_TOOL_NAME } from "@/lib/ask-question";
import { resolveAdminLiveChrome } from "@/lib/awaiting-ask-question";
import { countTurnsSincePreviousBoundary } from "@/lib/compaction-stream";
import {
	formatDurationMs,
	formatRelative,
	formatShortTimestamp,
} from "@/lib/format-time";
import type { GroupChatMessage } from "@/lib/group-chat-data";
import { useWorkspacePreferences } from "@/lib/preferences";
import {
	buildRenderedSegments,
	buildStreamSegments,
} from "@/lib/stream-segments";
import { cn } from "@/lib/utils";
import { CadmusVfsDrawer } from "@/surfaces/user/CadmusVfsDrawer";

function formatTurnError(raw?: string): string {
	if (!raw) return "Turn failed.";
	try {
		const outer = JSON.parse(raw) as { error?: { message?: string } };
		const innerRaw = outer?.error?.message;
		if (typeof innerRaw === "string") {
			try {
				const inner = JSON.parse(innerRaw) as { error?: { message?: string } };
				if (typeof inner?.error?.message === "string") {
					return inner.error.message;
				}
			} catch {
				return innerRaw;
			}
		}
	} catch {
		// fall back to raw text
	}
	return raw;
}

export function BotStreamPage({ botId }: { botId: string }) {
	const {
		client,
		bots,
		chatStates,
		compactingChats,
		activeChat,
		loadBotChat,
		loadOlderMessages,
		markChatSeen,
		setLastBotId,
		queueTurn,
		noteUserText,
		retryChat,
	} = useCadmus();

	const bot = useMemo(() => bots.find((b) => b.id === botId), [bots, botId]);
	const chatKey = bot?.primaryChatKey ?? `bot:${botId}`;

	const [vfsOpen, setVfsOpen] = useState(false);
	const { timestamps: timestampPref } = useWorkspacePreferences();
	const [expandedBoundaries, setExpandedBoundaries] = useState<
		Record<string, boolean>
	>({});
	const [expandedTools, setExpandedTools] = useState<Record<string, boolean>>(
		{},
	);
	const [groupViewer, setGroupViewer] = useState<{
		open: boolean;
		topic?: string;
		status?: string;
		members?: string[];
		transcript?: GroupChatMessage[];
		response?: string;
	}>({ open: false });
	const [askSubmittingId, setAskSubmittingId] = useState<string | undefined>();

	const messages = activeChat.chatKey === chatKey ? activeChat.messages : [];
	const entries = activeChat.chatKey === chatKey ? activeChat.entries : [];
	const notes = activeChat.chatKey === chatKey ? activeChat.notes : [];
	const hasMore = activeChat.chatKey === chatKey ? activeChat.hasMore : false;

	const live = chatStates[chatKey];
	const compacting = Boolean(
		compactingChats[chatKey] || live?.status?.compaction?.active,
	);

	const liveChrome = useMemo(
		() =>
			resolveAdminLiveChrome({
				busy: live?.busy,
				activeToolName: live?.activeTool?.toolName,
				activeToolCallId: live?.activeTool?.toolCallId,
				activeToolArgs: live?.activeTool?.args,
				streamText: live?.streamText,
				messages,
			}),
		[live, messages],
	);
	const { showLiveWorking, awaitingAsk, pendingStreamText, liveAsk } =
		liveChrome;

	const { scrollRef, handleScroll, scrollToBottom } = useAutoScroll({
		chatKey,
		streamingActive: showLiveWorking,
	});
	const bottomSentinelRef = useRef<HTMLDivElement>(null);
	const [scrolledUp, setScrolledUp] = useState(false);

	useEffect(() => {
		if (
			typeof CSS !== "undefined" &&
			CSS.supports("container-type", "scroll-state")
		) {
			return;
		}
		const root = scrollRef.current;
		const sentinel = bottomSentinelRef.current;
		if (!root || !sentinel || typeof IntersectionObserver === "undefined") {
			return;
		}
		const observer = new IntersectionObserver(
			(entries) => {
				const entry = entries[0];
				if (entry) setScrolledUp(!entry.isIntersecting);
			},
			{ root, threshold: 0 },
		);
		observer.observe(sentinel);
		return () => observer.disconnect();
	}, [scrollRef]);

	useEffect(() => {
		setLastBotId(botId);
		void loadBotChat(chatKey);
	}, [botId, chatKey, loadBotChat, setLastBotId]);

	const messageCount = messages.length;
	useEffect(() => {
		if (messageCount >= 0) {
			markChatSeen(chatKey);
		}
	}, [chatKey, markChatSeen, messageCount]);

	const segments = useMemo(() => buildStreamSegments(messages), [messages]);

	const { renderedSegments, trailingLiveTools } = useMemo(
		() =>
			buildRenderedSegments(
				messages,
				segments,
				// While ask_question is parked, treat the turn as settled for
				// segment layout so tools flush onto the greeting instead of a
				// trailing live bubble.
				showLiveWorking ? live : { ...live, busy: false },
			),
		[live, messages, segments, showLiveWorking],
	);

	function toggleBoundary(key: string) {
		setExpandedBoundaries((prev) => ({ ...prev, [key]: !prev[key] }));
	}

	function toggleTools(key: string) {
		setExpandedTools((prev) => ({ ...prev, [key]: !prev[key] }));
	}

	const answerAskQuestion = useCallback(
		async (toolCallId: string, answer: AskQuestionAnswer) => {
			setAskSubmittingId(toolCallId);
			try {
				const res = await client.callRpc("ask_question.answer", {
					chatKey,
					toolCallId,
					selected: answer.selected,
					...(answer.other ? { other: answer.other } : {}),
				});
				if (!res.ok) {
					throw new Error(res.error?.message ?? "Answer failed");
				}
			} finally {
				setAskSubmittingId(undefined);
			}
		},
		[chatKey, client],
	);

	function handleSend(text: string, steer: boolean) {
		noteUserText(chatKey, text);
		queueTurn({
			chatKey,
			text,
			clientMsgId: crypto.randomUUID(),
			whenBusy: steer ? "steer" : "queue",
		});
	}

	if (!bot) {
		return (
			<div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
				<p className="text-sm font-medium text-text">Bot not found</p>
				<p className="mt-1 text-xs text-text-muted">
					Select a bot from your sidebar or create a new one.
				</p>
				<Link
					to="/bots"
					className="mt-4 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-text hover:bg-surface-raised"
				>
					Back to bots
				</Link>
			</div>
		);
	}

	return (
		<div className="flex min-h-0 flex-1 overflow-hidden">
			{/* Stream Canvas */}
			<div className="flex min-w-0 flex-1 flex-col">
				{/* Stream Header */}
				<header className="flex shrink-0 items-center justify-between gap-2 border-b border-border bg-surface px-3 py-2">
					<div className="flex min-w-0 items-center gap-2.5">
						<Link
							to="/bots"
							aria-label="Back to bots"
							className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-text-muted hover:bg-surface-raised hover:text-text md:hidden"
						>
							<ArrowLeft className="h-4 w-4" />
						</Link>
						<BotBadge bot={bot} className="size-8 shrink-0" />
						<div className="min-w-0">
							<h1 className="truncate text-sm font-semibold text-text">
								{bot.name}
							</h1>
							<p className="truncate font-mono text-[11px] text-text-muted">
								{bot.model}
							</p>
						</div>
					</div>

					<div className="flex shrink-0 items-center gap-1.5">
						<button
							type="button"
							onClick={() => setVfsOpen((v) => !v)}
							aria-label="Toggle bot side panel"
							title="Bot status, schedules & /.cadmus/"
							className={cn(
								"inline-flex h-8 w-8 items-center justify-center rounded-lg transition",
								vfsOpen
									? "border border-accent/40 bg-accent/15 text-accent"
									: "text-text-muted hover:bg-surface-raised hover:text-text",
							)}
						>
							{vfsOpen ? (
								<PanelRightClose className="h-4 w-4" />
							) : (
								<PanelRight className="h-4 w-4" />
							)}
						</button>
					</div>
				</header>

				{/* Live Background Compaction Banner */}
				{compacting ? (
					<div
						role="status"
						className="flex shrink-0 items-center gap-2 border-b border-accent/30 bg-accent/10 px-4 py-1.5 text-xs text-accent"
					>
						<Sparkles className="h-3.5 w-3.5 shrink-0 animate-pulse" />
						<span>
							Compacting earlier turns in background… active replies stay
							unblocked.
						</span>
					</div>
				) : null}

				{/* Scrollable Transcript Stream */}
				<div
					ref={scrollRef}
					tabIndex={-1}
					onScroll={handleScroll}
					className={cn(
						"cadmus-stream-scroller relative min-h-0 flex-1 overflow-y-auto px-3 py-4 outline-none sm:px-6",
						scrolledUp && "cadmus-scrolled-up",
					)}
				>
					<div className="mx-auto flex w-full max-w-[72ch] flex-col gap-3">
						{hasMore ? (
							<div className="flex justify-center">
								<button
									type="button"
									disabled={activeChat.loadingOlder}
									onClick={() => void loadOlderMessages(chatKey)}
									className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 py-1.5 text-xs font-medium text-text-muted hover:border-accent/40 hover:text-text disabled:opacity-50"
								>
									<History className="h-3.5 w-3.5" />
									{activeChat.loadingOlder
										? "Loading earlier history…"
										: "Load earlier history"}
								</button>
							</div>
						) : null}

						{renderedSegments.length === 0 &&
						!showLiveWorking &&
						!awaitingAsk ? (
							<div className="my-12 rounded-xl border border-dashed border-border bg-surface/40 p-6 text-left">
								<div className="mb-3 flex items-center gap-3">
									<BotBadge bot={bot} className="size-9 shrink-0" />
									<div>
										<h2 className="text-sm font-semibold text-text">
											{bot.name}
										</h2>
										<p className="text-xs text-text-muted">
											Continuous stream with automatic context compaction.
										</p>
									</div>
								</div>
							</div>
						) : null}

						{renderedSegments.map((seg, idx) => {
							if (seg.kind === "boundary") {
								const msg = seg.message;
								if (msg.role === "compaction") {
									const boundaryKey = String(msg.id ?? idx);
									const expanded = Boolean(expandedBoundaries[boundaryKey]);
									const summarizedTurns = countTurnsSincePreviousBoundary(
										messages,
										seg.index,
									);
									return (
										<div
											key={boundaryKey}
											className="my-2 rounded-xl border border-accent/30 bg-accent/8 px-3 py-2"
										>
											<button
												type="button"
												onClick={() => toggleBoundary(boundaryKey)}
												aria-expanded={expanded}
												className="flex w-full items-center justify-between gap-2 text-left text-xs font-medium text-accent"
											>
												<span className="inline-flex items-center gap-1.5">
													<Sparkles className="h-3.5 w-3.5 shrink-0" />
													<span>
														Compacted earlier context
														{summarizedTurns > 0
															? ` · ${summarizedTurns} user ${summarizedTurns === 1 ? "turn" : "turns"}`
															: ""}
													</span>
												</span>
												<span className="inline-flex items-center gap-1 text-[11px] opacity-80">
													{expanded ? "Hide summary" : "View summary"}
													{expanded ? (
														<ChevronDown className="h-3.5 w-3.5" />
													) : (
														<ChevronRight className="h-3.5 w-3.5" />
													)}
												</span>
											</button>
											{expanded ? (
												<div className="mt-2 border-t border-accent/20 pt-2 text-xs text-text">
													{msg.firstKeptEntryId !== undefined ? (
														<div className="mb-1.5 font-mono text-[10px] text-text-muted">
															Kept from entry #{msg.firstKeptEntryId}
														</div>
													) : null}
													<Markdown
														source={msg.text || "Compaction summary recorded."}
													/>
												</div>
											) : null}
										</div>
									);
								}

								return (
									<div
										key={String(msg.id ?? idx)}
										className="my-2 flex items-center gap-3 text-[11px] text-text-muted"
									>
										<div className="h-px flex-1 bg-border" />
										<span className="rounded-full border border-border bg-surface px-2.5 py-0.5 font-medium">
											{msg.text || "Context window reset"}
											{msg.timestamp
												? ` · ${
														timestampPref === "clock"
															? formatShortTimestamp(msg.timestamp)
															: formatRelative(msg.timestamp)
													}`
												: ""}
										</span>
										<div className="h-px flex-1 bg-border" />
									</div>
								);
							}

							const { item, visibleToModel, attachedTools } = seg;
							if (item.type === "system") return null;

							if (item.type === "tools") {
								const toolsKey = `tools-${item.startId}-${idx}`;
								const askCalls = item.calls.filter(
									(call) => call.name === ASK_QUESTION_TOOL_NAME,
								);
								const otherCalls = item.calls.filter(
									(call) => call.name !== ASK_QUESTION_TOOL_NAME,
								);
								const open = Boolean(expandedTools[toolsKey]);
								return (
									<div
										key={toolsKey}
										className="flex w-full flex-col items-start gap-1.5"
									>
										{askCalls.map((call) => (
											<div
												key={call.id}
												className="w-full max-w-[min(70ch,85%)]"
											>
												<ToolCallCard
													call={call}
													bots={bots}
													askQuestionSubmitting={askSubmittingId === call.id}
													onAnswerAskQuestion={answerAskQuestion}
													onOpenGroupChat={(data) =>
														setGroupViewer({ open: true, ...data })
													}
												/>
											</div>
										))}
										{otherCalls.length > 0 ? (
											<>
												<button
													type="button"
													onClick={() => toggleTools(toolsKey)}
													aria-expanded={open}
													className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] text-text-muted hover:bg-surface-raised hover:text-text"
												>
													<Wrench className="h-3 w-3" />
													<span>
														{otherCalls.length}{" "}
														{otherCalls.length === 1
															? "tool call"
															: "tool calls"}
													</span>
												</button>
												{open ? (
													<div className="mt-1.5 w-full space-y-1.5">
														{otherCalls.map((call) => (
															<ToolCallCard
																key={call.id}
																call={call}
																bots={bots}
																onOpenGroupChat={(data) =>
																	setGroupViewer({ open: true, ...data })
																}
															/>
														))}
													</div>
												) : null}
											</>
										) : null}
									</div>
								);
							}

							if (item.type === "user") {
								return (
									<div key={item.message.id} className="space-y-2">
										{seg.showTimestamp && item.message.timestamp ? (
											<div className="my-3 flex items-center gap-3 text-[11px] text-text-muted/80">
												<div className="h-px flex-1 bg-border/40" />
												<span className="rounded-full border border-border/50 bg-surface/60 px-2.5 py-0.5 font-medium tabular-nums">
													{timestampPref === "clock"
														? formatShortTimestamp(item.message.timestamp)
														: formatRelative(item.message.timestamp)}
												</span>
												<div className="h-px flex-1 bg-border/40" />
											</div>
										) : null}
										<div
											className={cn(
												"flex justify-end",
												!visibleToModel && "opacity-75",
											)}
										>
											<div className="min-w-0 max-w-[min(60ch,80%)] rounded-xl border border-border bg-surface-raised px-3.5 py-2 text-[14px] leading-relaxed text-text">
												<Markdown
													source={item.message.text}
													className="text-[14px]"
												/>
											</div>
										</div>
									</div>
								);
							}

							if (
								item.message.stopReason === "error" &&
								!item.message.text.trim()
							) {
								return (
									<div
										key={item.message.id}
										role="alert"
										className="max-w-[70ch] rounded-lg border border-status-failed/40 bg-status-failed/10 px-3.5 py-2.5 text-xs text-status-failed"
									>
										{formatTurnError(item.message.errorMessage)}
									</div>
								);
							}

							const toolsKey = `msg-tools-${item.message.id}`;
							const toolsOpen = Boolean(expandedTools[toolsKey]);
							return (
								<div
									key={item.message.id}
									className={cn(
										"flex flex-col items-start",
										!visibleToModel && "opacity-75",
									)}
								>
									<div className="min-w-0 max-w-[min(70ch,85%)] rounded-xl border border-border bg-surface px-4 py-2.5 text-[15px] leading-relaxed text-text">
										<div className="mb-1.5 flex min-h-6 items-center gap-2 text-[11px] text-text-muted">
											<span className="font-medium text-text/80">
												{bot.name}
											</span>
											{seg.generationDurationMs !== undefined &&
											seg.generationDurationMs > 0 ? (
												<span className="tabular-nums">
													{formatDurationMs(seg.generationDurationMs)}
												</span>
											) : null}
											{attachedTools && attachedTools.length > 0 ? (
												<button
													type="button"
													onClick={() => toggleTools(toolsKey)}
													aria-expanded={toolsOpen}
													aria-label={`Toggle ${attachedTools.length} tool ${attachedTools.length === 1 ? "call" : "calls"}`}
													className={cn(
														"inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] transition",
														toolsOpen
															? "bg-surface-raised text-text"
															: "text-text-muted hover:bg-surface-raised hover:text-text",
													)}
												>
													<Wrench className="h-3 w-3" />
													<span className="tabular-nums">
														{attachedTools.length}
													</span>
												</button>
											) : null}
										</div>
										<Markdown source={item.message.text} />
										{attachedTools && attachedTools.length > 0
											? (() => {
													const askCalls = attachedTools.filter(
														(call) => call.name === ASK_QUESTION_TOOL_NAME,
													);
													const otherCalls = attachedTools.filter(
														(call) => call.name !== ASK_QUESTION_TOOL_NAME,
													);
													return (
														<>
															{askCalls.map((call) => (
																<div key={call.id} className="mt-2.5">
																	<ToolCallCard
																		call={call}
																		bots={bots}
																		compact
																		askQuestionSubmitting={
																			askSubmittingId === call.id
																		}
																		onAnswerAskQuestion={answerAskQuestion}
																		onOpenGroupChat={(data) =>
																			setGroupViewer({ open: true, ...data })
																		}
																	/>
																</div>
															))}
															{otherCalls.length > 0 && toolsOpen ? (
																<div className="mt-2.5 rounded-lg bg-surface-raised/50 px-1 py-0.5">
																	{otherCalls.map((call) => (
																		<ToolCallCard
																			key={call.id}
																			call={call}
																			bots={bots}
																			compact
																			onOpenGroupChat={(data) =>
																				setGroupViewer({ open: true, ...data })
																			}
																		/>
																	))}
																</div>
															) : null}
														</>
													);
												})()
											: null}
									</div>
								</div>
							);
						})}

						{pendingStreamText ? (
							<div className="flex flex-col items-start">
								<div className="min-w-0 max-w-[min(70ch,85%)] rounded-xl border border-border bg-surface px-4 py-2.5 text-[15px] leading-relaxed text-text">
									<div className="mb-1.5 flex min-h-6 items-center gap-2 text-[11px] text-text-muted">
										<span className="font-medium text-text/80">{bot.name}</span>
									</div>
									<Markdown source={pendingStreamText} />
								</div>
							</div>
						) : null}

						{awaitingAsk &&
						liveAsk &&
						!messages.some((m) =>
							m.toolCalls?.some((c) => c.id === liveAsk.toolCallId),
						) ? (
							<div className="flex w-full flex-col items-start gap-1.5">
								<div className="w-full max-w-[min(70ch,85%)]">
									<AskQuestionCard
										toolCallId={liveAsk.toolCallId}
										args={liveAsk.args}
										submitting={askSubmittingId === liveAsk.toolCallId}
										onSubmit={(answer) =>
											answerAskQuestion(liveAsk.toolCallId, answer)
										}
									/>
								</div>
							</div>
						) : null}

						{showLiveWorking ? (
							<div
								className="flex flex-col items-start"
								data-testid="admin-live-working"
							>
								<div className="min-w-0 max-w-[min(70ch,85%)] rounded-xl border border-border bg-surface px-4 py-2.5 text-[15px] leading-relaxed text-text">
									<div className="mb-1.5 flex min-h-6 items-center gap-2 text-[11px] text-text-muted">
										<span className="font-medium text-text/80">{bot.name}</span>
										<span className="inline-flex items-center gap-1.5">
											<span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />
											<span>
												{live?.activeTool
													? `Running ${live.activeTool.toolName}…`
													: "Thinking…"}
											</span>
										</span>
										{trailingLiveTools.length > 0 ? (
											<span className="inline-flex items-center gap-1 rounded bg-surface-raised px-1.5 py-0.5 text-[11px] text-text">
												<Wrench className="h-3 w-3" />
												<span className="tabular-nums">
													{trailingLiveTools.length}
												</span>
											</span>
										) : null}
										<button
											type="button"
											onClick={() => {
												void client.callRpc("turn.interrupt", { chatKey });
											}}
											aria-label="Stop generating"
											className="ml-auto inline-flex items-center gap-1 rounded border border-border px-1.5 py-0.5 text-[11px] text-text-muted transition hover:border-text-muted hover:text-text"
										>
											<Square className="h-2.5 w-2.5 fill-current" />
											<span>Stop</span>
										</button>
									</div>
									{trailingLiveTools.length > 0 || live?.activeTool ? (
										<div className="mb-2.5 space-y-1.5">
											{trailingLiveTools.map((call) => (
												<ToolCallCard
													key={call.id}
													call={call}
													bots={bots}
													compact
													askQuestionSubmitting={askSubmittingId === call.id}
													onAnswerAskQuestion={answerAskQuestion}
													onOpenGroupChat={(data) =>
														setGroupViewer({ open: true, ...data })
													}
												/>
											))}
											{live?.activeTool &&
											live.activeTool.toolName !== ASK_QUESTION_TOOL_NAME &&
											!trailingLiveTools.some(
												(c) => c.id === live.activeTool?.toolCallId,
											) ? (
												<div className="flex items-center gap-2 px-2 py-1 text-xs text-text-muted">
													<span
														className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent"
														aria-hidden="true"
													/>
													<span className="font-mono font-medium text-text">
														{live.activeTool.toolName}
													</span>
													<span className="text-[11px]">running…</span>
												</div>
											) : null}
										</div>
									) : null}
									{live?.streamText ? (
										<Markdown source={live.streamText} />
									) : trailingLiveTools.length === 0 && !live?.activeTool ? (
										<span
											className="inline-block h-4 w-1.5 animate-pulse rounded-sm bg-text-muted/60 align-middle"
											aria-hidden="true"
										/>
									) : null}
								</div>
							</div>
						) : null}

						{live?.failedReason ? (
							<div
								role="alert"
								className="flex items-center justify-between gap-3 rounded-xl border border-status-failed/40 bg-status-failed/10 px-3.5 py-2.5 text-xs text-status-failed"
							>
								<span className="min-w-0 flex-1">{live.failedReason}</span>
								<button
									type="button"
									onClick={() => void retryChat(chatKey)}
									className="shrink-0 rounded-md border border-status-failed/40 px-2.5 py-1 font-semibold hover:bg-status-failed/15"
								>
									Retry
								</button>
							</div>
						) : null}

						<div
							ref={bottomSentinelRef}
							aria-hidden="true"
							className="cadmus-scroll-target h-px w-full shrink-0"
						/>
					</div>

					<button
						type="button"
						onClick={scrollToBottom}
						onBlur={(e) => {
							if (!e.relatedTarget) {
								scrollRef.current?.focus({ preventScroll: true });
							}
						}}
						aria-label="Jump to latest messages"
						className="cadmus-jump-latest flex items-center gap-1.5 rounded-full border border-border bg-surface/95 px-3 py-1.5 text-xs font-medium text-text shadow-lg backdrop-blur-sm hover:border-accent/50 hover:text-accent"
					>
						<ArrowDown className="h-3.5 w-3.5" />
						<span>Jump to latest</span>
					</button>
				</div>

				{/* Composer */}
				<div className="mx-auto w-full max-w-[72ch] shrink-0">
					<Composer
						placeholder={`Message ${bot.name}…`}
						steerEnabled={Boolean(live?.busy)}
						onSend={handleSend}
					/>
				</div>
			</div>

			{/* Slide-over /.cadmus/ VFS Drawer */}
			<CadmusVfsDrawer
				open={vfsOpen}
				onClose={() => setVfsOpen(false)}
				bot={bot}
				chatKey={chatKey}
				entries={entries}
				notes={notes}
			/>

			<GroupChatViewerSheet
				open={groupViewer.open}
				onOpenChange={(open) => setGroupViewer((prev) => ({ ...prev, open }))}
				topic={groupViewer.topic}
				status={groupViewer.status}
				members={groupViewer.members}
				transcript={groupViewer.transcript}
				response={groupViewer.response}
				bots={bots}
			/>
		</div>
	);
}
