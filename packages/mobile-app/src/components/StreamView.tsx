import type { AskQuestionAnswer } from "@cadmus/contract/tools";
import { Link } from "@tanstack/react-router";
import {
	ArrowDown,
	ArrowLeft,
	SendHorizontal,
	SlidersHorizontal,
	WifiOff,
} from "lucide-react";
import {
	useCallback,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { AskQuestionCard } from "@/components/AskQuestionCard";
import { BotSettingsSheet } from "@/components/BotSettingsSheet";
import { Markdown } from "@/components/Markdown";
import { WorkingStatus } from "@/components/WorkingStatus";
import { useConnectionStatus } from "@/context/ConnectionStatusContext";
import { useMemberWorkspace } from "@/context/MemberWorkspaceContext";
import { ASK_QUESTION_TOOL_NAME } from "@/lib/ask-question";
import {
	findOpenAskQuestions,
	shouldShowLiveWorking,
} from "@/lib/awaiting-ask-question";
import { botHue } from "@/lib/bot-colors";
import { cn } from "@/lib/cn";
import {
	clearComposerDraft,
	readComposerDraft,
	writeComposerDraft,
} from "@/lib/composer-draft";
import { shouldSubmitOnEnter } from "@/lib/mobile-ux";
import {
	cacheLastStream,
	postOfflineSnapshotToSw,
	readCachedStream,
	transcriptToOffline,
} from "@/lib/offline-cache";
import { usePrototypeUi } from "@/lib/prototype-state";
import {
	layoutBubbles,
	streamBubbleClass,
	streamRowGapClass,
} from "@/lib/stream-bubbles";
import {
	buildChronologicalStreamItems,
	type StreamBubble,
	type StreamItem,
} from "@/lib/stream-items";
import { useStreamScroll } from "@/lib/use-stream-scroll";

const MAX_COMPOSER_HEIGHT_PX = 128;

function prefersFinePointer(): boolean {
	if (typeof window === "undefined" || !window.matchMedia) return false;
	return window.matchMedia("(pointer: fine)").matches;
}

export function StreamView({
	botId,
	showBack,
	hasTopBar = false,
	botPanelOpen = false,
	onToggleBotPanel,
}: {
	botId: string;
	showBack: boolean;
	hasTopBar?: boolean;
	botPanelOpen?: boolean;
	onToggleBotPanel?: () => void;
}) {
	const {
		client,
		botById,
		loadBotChat,
		activeChat,
		chatStates,
		queueTurn,
		noteUserText,
		setLastBotId,
	} = useMemberWorkspace();
	const { botDraft } = usePrototypeUi();
	const { offline, rawOffline } = useConnectionStatus();

	const bot = botById(botId);
	const chatKey = bot?.primaryChatKey ?? `bot:${botId}`;
	const state = chatStates[chatKey];
	const fallback = {
		name: bot?.name ?? "Bot",
		hue: bot ? botHue(bot) : "#e5a93c",
	};
	const draft = botDraft(botId, fallback);

	const [draftMsg, setDraftMsg] = useState(() => readComposerDraft(botId));
	const [phoneBotSettingsOpen, setPhoneBotSettingsOpen] = useState(false);
	const [stickToken, setStickToken] = useState(0);
	const [showNewMessage, setShowNewMessage] = useState(false);
	const [askSubmittingId, setAskSubmittingId] = useState<string | undefined>();
	const { scrollRef, isAtBottomRef, handleScroll, scrollToBottom } =
		useStreamScroll<HTMLDivElement>({ chatKey, stickToken });
	const contentSigRef = useRef("");
	const textareaRef = useRef<HTMLTextAreaElement | null>(null);
	const finePointer = useMemo(() => prefersFinePointer(), []);

	const resizeComposer = useCallback((el: HTMLTextAreaElement | null) => {
		if (!el) return;
		el.style.height = "auto";
		el.style.height = `${Math.min(el.scrollHeight, MAX_COMPOSER_HEIGHT_PX)}px`;
	}, []);

	const cachedMessages = useMemo(
		() => (offline ? (readCachedStream(botId) ?? []) : []),
		[botId, offline],
	);

	const liveAsk =
		!offline && state?.activeTool?.toolName === ASK_QUESTION_TOOL_NAME
			? state.activeTool
			: undefined;

	const streamItems = useMemo((): StreamItem[] => {
		if (offline) {
			return cachedMessages
				.filter((m) => m.role === "user" || m.role === "assistant")
				.map((m) => ({
					kind: "bubble" as const,
					bubble: {
						id: m.id,
						role: m.role as "user" | "assistant",
						body: m.body,
						at: m.at ?? "",
						images: [],
					},
				}));
		}
		if (activeChat.chatKey !== chatKey) {
			const pending = state?.pendingUser;
			if (!pending) return [];
			return buildChronologicalStreamItems({
				messages: [],
				pendingUser: pending,
			});
		}
		return buildChronologicalStreamItems({
			messages: activeChat.messages,
			pendingUser: state?.pendingUser,
			liveAsk,
		});
	}, [
		activeChat,
		cachedMessages,
		chatKey,
		liveAsk,
		offline,
		state?.pendingUser,
	]);

	const visibleMessages = useMemo((): StreamBubble[] => {
		return streamItems
			.filter(
				(item): item is { kind: "bubble"; bubble: StreamBubble } =>
					item.kind === "bubble",
			)
			.map((item) => item.bubble);
	}, [streamItems]);

	useEffect(() => {
		setDraftMsg(readComposerDraft(botId));
		setPhoneBotSettingsOpen(false);
		setShowNewMessage(false);
		setLastBotId(botId);
		if (offline) return;
		void loadBotChat(chatKey);
	}, [botId, chatKey, loadBotChat, offline, setLastBotId]);

	useEffect(() => {
		writeComposerDraft(botId, draftMsg);
	}, [botId, draftMsg]);

	useEffect(() => {
		if (rawOffline || activeChat.chatKey !== chatKey) return;
		const offlineMsgs = transcriptToOffline(activeChat.messages);
		cacheLastStream(botId, offlineMsgs);
		postOfflineSnapshotToSw();
	}, [activeChat, botId, chatKey, rawOffline]);

	const bubbleLayout = useMemo(
		() => layoutBubbles(visibleMessages),
		[visibleMessages],
	);

	const openAskCount = useMemo(() => {
		if (offline || activeChat.chatKey !== chatKey) return 0;
		return findOpenAskQuestions(activeChat.messages).length;
	}, [activeChat, chatKey, offline]);
	const lastTranscriptAssistantText = visibleMessages
		.filter((m) => m.role === "assistant")
		.at(-1)?.body;
	const showWorking =
		!offline &&
		shouldShowLiveWorking({
			busy: state?.busy,
			activeToolName: state?.activeTool?.toolName,
			openAskCount,
			streamText: state?.streamText,
			lastTranscriptAssistantText,
		});
	const workingGrouped = visibleMessages.at(-1)?.role === "assistant";
	const streamText = showWorking ? (state?.streamText ?? "") : "";
	const toolCallCount = showWorking ? (state?.toolCallCount ?? 0) : 0;
	const lastToolName = showWorking ? state?.lastToolName : undefined;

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

	const contentSig = useMemo(() => {
		const last = streamItems.at(-1);
		const lastKey =
			last?.kind === "bubble"
				? `${last.bubble.id}:${last.bubble.body.length}`
				: last?.kind === "ask"
					? `ask:${last.ask.toolCallId}:${last.ask.resultContent?.length ?? 0}`
					: "";
		return [
			chatKey,
			streamItems.length,
			lastKey,
			showWorking ? 1 : 0,
			streamText.length,
		].join("|");
	}, [chatKey, showWorking, streamItems, streamText.length]);

	useLayoutEffect(() => {
		if (contentSig === contentSigRef.current) return;
		const prev = contentSigRef.current;
		contentSigRef.current = contentSig;
		if (isAtBottomRef.current) {
			setShowNewMessage(false);
			return;
		}
		const sameChat =
			prev.startsWith(`${chatKey}|`) && contentSig.startsWith(`${chatKey}|`);
		if (sameChat && prev !== "") {
			setShowNewMessage(true);
		}
	}, [chatKey, contentSig, isAtBottomRef]);

	if (!bot && !offline) {
		return (
			<div className="flex h-full w-full min-w-0 flex-1 items-center justify-center text-muted">
				Bot not found
			</div>
		);
	}

	const hasCache = offline && cachedMessages.length > 0;
	const blockedOffline = offline && !hasCache && !bot;

	const send = () => {
		const text = draftMsg.trim();
		if (!text || offline || !bot || state?.busy) return;
		const clientMsgId = crypto.randomUUID();
		noteUserText(chatKey, text);
		queueTurn({ chatKey, text, clientMsgId });
		setDraftMsg("");
		clearComposerDraft(botId);
		setShowNewMessage(false);
		setStickToken((n) => n + 1);
	};

	const jumpToLatest = () => {
		scrollToBottom();
		setShowNewMessage(false);
	};

	const onStreamScroll = (event: { currentTarget: HTMLDivElement }) => {
		handleScroll(event);
		if (isAtBottomRef.current) setShowNewMessage(false);
	};

	return (
		<div className="anim-push-in relative flex h-full w-full min-w-0 flex-1 flex-col bg-stream/40">
			<header
				className={cn(
					"flex w-full items-center gap-2 border-b border-border/80 px-2 pb-2 md:px-3",
					hasTopBar ? "pt-2" : "pt-[max(0.5rem,env(safe-area-inset-top))]",
				)}
			>
				{showBack ? (
					<Link
						to="/"
						className="flex size-11 shrink-0 items-center justify-center rounded-full text-muted transition hover:bg-surface-raised hover:text-text active:scale-95 active:bg-surface-raised"
						aria-label="Back to bots"
					>
						<ArrowLeft className="size-5" />
					</Link>
				) : (
					<span className="w-2" />
				)}
				<span
					className="flex size-10 shrink-0 items-center justify-center rounded-xl font-display text-sm font-semibold text-[#0b0c0e]"
					style={{ background: draft.hue }}
					aria-hidden
				>
					{draft.name.slice(0, 1)}
				</span>
				<div className="min-w-0 flex-1">
					<h2 className="font-display truncate text-base font-semibold">
						{draft.name}
					</h2>
					<p className="truncate text-sm text-muted">
						{bot?.model ?? "Cached stream"}
					</p>
				</div>
				<button
					type="button"
					onClick={() => setPhoneBotSettingsOpen(true)}
					className="mr-1 flex size-11 shrink-0 items-center justify-center rounded-full text-muted transition hover:bg-surface-raised hover:text-text active:scale-95 active:bg-surface-raised md:hidden"
					aria-label="Bot settings"
				>
					<SlidersHorizontal className="size-5" />
				</button>
				{onToggleBotPanel ? (
					<button
						type="button"
						onClick={onToggleBotPanel}
						aria-pressed={botPanelOpen}
						className={cn(
							"mr-1 hidden size-11 shrink-0 items-center justify-center rounded-full transition hover:bg-surface-raised active:scale-95 md:flex",
							botPanelOpen
								? "bg-accent/15 text-accent"
								: "text-muted hover:text-text",
						)}
						aria-label={
							botPanelOpen ? "Hide bot settings" : "Show bot settings"
						}
					>
						<SlidersHorizontal className="size-5" />
					</button>
				) : null}
			</header>

			{blockedOffline ? (
				<div className="m-4 rounded-2xl border border-border bg-surface p-4 text-sm text-muted">
					This bot isn’t in the offline cache. Reconnect to open the stream.
				</div>
			) : (
				<div className="relative min-h-0 flex-1">
					<div
						ref={scrollRef}
						onScroll={onStreamScroll}
						className="no-scrollbar scroll-pane h-full overflow-y-auto px-3 py-4 md:px-6 lg:px-8"
					>
						{(() => {
							let bubbleIndex = 0;
							return streamItems.map((item, index) => {
								if (item.kind === "ask") {
									const ask = item.ask;
									return (
										<div
											key={`ask-${ask.toolCallId}`}
											className={cn(
												"flex justify-start",
												streamRowGapClass(index, false),
											)}
										>
											<div className="w-full max-w-[min(36rem,100%)]">
												<AskQuestionCard
													toolCallId={ask.toolCallId}
													args={ask.args}
													resultContent={ask.resultContent}
													readOnly={Boolean(ask.resultContent)}
													submitting={askSubmittingId === ask.toolCallId}
													onSubmit={
														ask.resultContent
															? undefined
															: (answer) =>
																	answerAskQuestion(ask.toolCallId, answer)
													}
												/>
											</div>
										</div>
									);
								}
								const msg = item.bubble;
								const mine = msg.role === "user";
								const layout = bubbleLayout[bubbleIndex] ?? {
									grouped: false,
									showTime: Boolean(msg.at),
								};
								bubbleIndex += 1;
								return (
									<div
										key={msg.id}
										className={cn(
											"flex",
											mine ? "justify-end" : "justify-start",
											streamRowGapClass(index, layout.grouped),
										)}
									>
										<div
											className={streamBubbleClass(msg.role, layout.grouped)}
										>
											{msg.body.trim() ? (
												<Markdown
													source={msg.body}
													variant={mine ? "onAccent" : "default"}
												/>
											) : null}
											{msg.images.length > 0 ? (
												<div className="cadmus-md-media">
													{msg.images.map((image) => (
														<img
															key={image.src}
															src={image.src}
															alt={image.alt ?? ""}
															className="cadmus-md-img"
															loading="lazy"
															decoding="async"
														/>
													))}
												</div>
											) : null}
											{layout.showTime ? (
												<div className="stream-bubble-time">{msg.at}</div>
											) : null}
										</div>
									</div>
								);
							});
						})()}
						{showWorking ? (
							<div
								className={cn(
									"flex justify-start",
									streamRowGapClass(streamItems.length, workingGrouped),
								)}
							>
								<WorkingStatus
									streamText={streamText}
									toolCallCount={toolCallCount}
									lastToolName={lastToolName}
									grouped={workingGrouped}
								/>
							</div>
						) : null}
					</div>
					{showNewMessage ? (
						<button
							type="button"
							onClick={jumpToLatest}
							className="absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 py-2 text-sm font-medium text-text shadow-lg shadow-black/25 hover:bg-surface-raised"
						>
							New message
							<ArrowDown className="size-4 text-accent" aria-hidden />
						</button>
					) : null}
				</div>
			)}

			<div
				className={cn(
					"w-full border-t border-border/80 bg-surface/90 px-3 pt-2 backdrop-blur-md md:px-6 lg:px-8",
					import.meta.env.DEV
						? "pb-[max(3.5rem,calc(env(safe-area-inset-bottom)+2.75rem))] md:pb-[max(0.75rem,env(safe-area-inset-bottom))]"
						: "pb-[max(0.5rem,env(safe-area-inset-bottom))]",
				)}
			>
				{offline ? (
					<p className="mb-2 flex items-center gap-1.5 px-1 text-xs text-accent">
						<WifiOff className="size-3.5 shrink-0" aria-hidden />
						Send needs a connection — reading cached stream only
					</p>
				) : null}
				<div className="flex items-end gap-2">
					<textarea
						ref={textareaRef}
						rows={1}
						value={draftMsg}
						onChange={(e) => {
							setDraftMsg(e.target.value);
							resizeComposer(e.currentTarget);
						}}
						placeholder={
							offline ? "Offline — can’t send" : `Message ${draft.name}`
						}
						disabled={offline || blockedOffline}
						enterKeyHint={finePointer ? "send" : "enter"}
						autoCapitalize="sentences"
						autoCorrect="on"
						className="max-h-32 min-h-11 flex-1 resize-none rounded-2xl border border-border bg-ink-wash px-3.5 py-2.5 text-base text-text outline-none transition placeholder:text-muted focus-visible:border-accent/70 focus-visible:ring-2 focus-visible:ring-accent/30 disabled:opacity-60 md:text-[15px]"
						onKeyDown={(e) => {
							if (
								shouldSubmitOnEnter(
									{
										key: e.key,
										shiftKey: e.shiftKey,
										isComposing: e.nativeEvent.isComposing,
										keyCode: e.keyCode,
									},
									finePointer,
								)
							) {
								e.preventDefault();
								send();
								if (textareaRef.current) {
									textareaRef.current.style.height = "auto";
								}
							}
						}}
					/>
					<button
						type="button"
						onClick={() => {
							send();
							if (textareaRef.current) {
								textareaRef.current.style.height = "auto";
							}
						}}
						disabled={
							offline ||
							blockedOffline ||
							!draftMsg.trim() ||
							Boolean(state?.busy)
						}
						className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-accent text-on-accent transition enabled:hover:brightness-105 enabled:active:scale-95 disabled:opacity-40"
						aria-label="Send"
					>
						<SendHorizontal className="size-5" />
					</button>
				</div>
			</div>

			{phoneBotSettingsOpen ? (
				<BotSettingsSheet
					botId={botId}
					onClose={() => setPhoneBotSettingsOpen(false)}
				/>
			) : null}
		</div>
	);
}
