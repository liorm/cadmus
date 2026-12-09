import type { CadmusClient, ConnectionStatus } from "@cadmus/contract/client";
import type {
	BotRecord,
	ServerEvent,
	TranscriptMessageView,
} from "@cadmus/contract/types";
import {
	createContext,
	type ReactNode,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { useSession } from "@/context/SessionContext";
import { useAppActive } from "@/lib/app-active";
import { createMemberCadmusClient } from "@/lib/cadmus-client";
import { useBrowserOnline } from "@/lib/prototype-state";
import {
	currentAccessToken,
	onSessionTokens,
	REFRESH_MARGIN_MS,
	refreshSession,
} from "@/lib/session";

const CHAT_PREVIEW_LIMIT = 20;
const CHAT_PAGE_LIMIT = 50;

export type PendingUserMessage = {
	id: string;
	text: string;
	at: number;
};

export type ActiveToolState = {
	toolCallId: string;
	toolName: string;
	args?: unknown;
};

export type ChatLiveState = {
	busy?: boolean;
	streamText?: string;
	lastBotText?: string;
	lastBotAt?: number;
	lastUserText?: string;
	/** Optimistic outbound user bubble until transcript reloads. */
	pendingUser?: PendingUserMessage;
	/** Tool calls observed on the live turn (for in-progress feedback). */
	toolCallCount?: number;
	lastToolName?: string;
	/** Live tool currently executing / parked (for ask_question UI). */
	activeTool?: ActiveToolState;
};

export type ActiveChatState = {
	chatKey: string | null;
	messages: TranscriptMessageView[];
};

type OutboundTurn = {
	chatKey: string;
	text: string;
	clientMsgId: string;
};

const EMPTY_ACTIVE_CHAT: ActiveChatState = {
	chatKey: null,
	messages: [],
};

function lastAssistantMessage(
	messages: TranscriptMessageView[],
): TranscriptMessageView | undefined {
	for (let i = messages.length - 1; i >= 0; i -= 1) {
		const m = messages[i];
		if (m?.role === "assistant" && m.text.trim()) return m;
	}
	return undefined;
}

function lastAssistantPreview(
	messages: Array<{ role: string; text: string; timestamp?: number }>,
) {
	for (let i = messages.length - 1; i >= 0; i -= 1) {
		const m = messages[i];
		if (m?.role === "assistant" && m.text.trim()) return m;
	}
	return undefined;
}

export type MemberWorkspaceValue = {
	client: CadmusClient;
	connectionStatus: ConnectionStatus;
	bots: BotRecord[];
	directoryReady: boolean;
	directoryError?: string;
	chatStates: Record<string, ChatLiveState>;
	activeChat: ActiveChatState;
	lastBotId?: string;
	refreshDirectory: () => Promise<void>;
	loadBotChat: (chatKey: string) => Promise<void>;
	queueTurn: (turn: OutboundTurn) => void;
	noteUserText: (chatKey: string, text: string) => void;
	setLastBotId: (botId: string | undefined) => void;
	botById: (botId: string) => BotRecord | undefined;
};

const Ctx = createContext<MemberWorkspaceValue | null>(null);

function lastBotStorageKey(accountId: string): string {
	return `cadmus.mobile.lastBotId.${accountId}`;
}

function loadLastBotId(accountId: string): string | undefined {
	try {
		const raw = localStorage.getItem(lastBotStorageKey(accountId));
		return raw && raw.length > 0 ? raw : undefined;
	} catch {
		return undefined;
	}
}

function saveLastBotId(accountId: string, botId: string | undefined): void {
	try {
		const key = lastBotStorageKey(accountId);
		if (!botId) localStorage.removeItem(key);
		else localStorage.setItem(key, botId);
	} catch {
		/* ignore */
	}
}

function applyChatBusy(
	current: ChatLiveState | undefined,
	busy: boolean,
): ChatLiveState {
	return {
		...current,
		busy,
		streamText: busy ? current?.streamText : "",
		toolCallCount: busy ? current?.toolCallCount : 0,
		lastToolName: busy ? current?.lastToolName : undefined,
		activeTool: busy ? current?.activeTool : undefined,
		pendingUser: busy ? current?.pendingUser : undefined,
	};
}

export function MemberWorkspaceProvider({ children }: { children: ReactNode }) {
	const { tokens, principal } = useSession();
	const accountId = principal?.accountId ?? tokens?.accountId ?? "";
	const userId = principal?.userId ?? tokens?.userId;

	const client = useMemo(
		() =>
			createMemberCadmusClient({
				accountId,
				userId,
				token: tokens?.accessToken,
			}),
		[accountId, tokens?.accessToken, userId],
	);

	const [connectionStatus, setConnectionStatus] =
		useState<ConnectionStatus>("disconnected");
	const [bots, setBots] = useState<BotRecord[]>([]);
	const [directoryReady, setDirectoryReady] = useState(false);
	const [directoryError, setDirectoryError] = useState<string | undefined>();
	const [chatStates, setChatStates] = useState<Record<string, ChatLiveState>>(
		{},
	);
	const [activeChat, setActiveChat] =
		useState<ActiveChatState>(EMPTY_ACTIVE_CHAT);
	const [lastBotId, setLastBotIdState] = useState<string | undefined>(() =>
		accountId ? loadLastBotId(accountId) : undefined,
	);

	const activeChatKeyRef = useRef<string | null>(null);
	activeChatKeyRef.current = activeChat.chatKey;
	const outbox = useRef<OutboundTurn[]>([]);
	const delivery = useRef(Promise.resolve());
	const needsRefreshRef = useRef(false);
	const appActive = useAppActive();
	const browserOnline = useBrowserOnline();
	const shouldConnect = appActive && browserOnline;

	useEffect(() => {
		if (tokens?.accessToken) client.setToken(tokens.accessToken);
	}, [client, tokens?.accessToken]);

	useEffect(() => {
		if (!accountId) return;
		setLastBotIdState(loadLastBotId(accountId));
	}, [accountId]);

	useEffect(() => {
		if (!tokens || !shouldConnect) return;
		const unsub = onSessionTokens((next) => {
			client.setToken(next.accessToken);
		});
		let timer: ReturnType<typeof setTimeout> | undefined;
		let cancelled = false;
		const runRefresh = () => {
			void refreshSession().then(() => {
				if (cancelled) return;
				schedule(5_000);
			});
		};
		const schedule = (minWaitMs: number) => {
			if (cancelled) return;
			const expiresAt = (currentAccessToken() ?? tokens).expiresAt;
			const remaining = expiresAt - Date.now() - REFRESH_MARGIN_MS;
			if (remaining <= 0 && minWaitMs === 0) {
				runRefresh();
				return;
			}
			const wait = Math.max(minWaitMs, remaining);
			timer = setTimeout(runRefresh, wait);
		};
		schedule(0);
		return () => {
			cancelled = true;
			unsub();
			if (timer) clearTimeout(timer);
		};
	}, [client, shouldConnect, tokens]);

	const patchState = useCallback((chatKey: string, patch: ChatLiveState) => {
		setChatStates((prev) => ({
			...prev,
			[chatKey]: { ...prev[chatKey], ...patch },
		}));
	}, []);

	const deliverTurn = useCallback(
		(turn: OutboundTurn) => {
			delivery.current = delivery.current
				.catch(() => undefined)
				.then(async () => {
					await client.callRpc("turn.submit", {
						chatKey: turn.chatKey,
						text: turn.text,
						clientMsgId: turn.clientMsgId,
					});
				});
		},
		[client],
	);

	const queueTurn = useCallback(
		(turn: OutboundTurn) => {
			const at = Date.now();
			setChatStates((prev) => ({
				...prev,
				[turn.chatKey]: {
					...prev[turn.chatKey],
					busy: true,
					streamText: "",
					toolCallCount: 0,
					lastToolName: undefined,
					lastUserText: turn.text,
					pendingUser: {
						id: turn.clientMsgId,
						text: turn.text,
						at,
					},
				},
			}));
			if (client.getStatus() === "connected") {
				deliverTurn(turn);
				return;
			}
			outbox.current.push(turn);
		},
		[client, deliverTurn],
	);

	const noteUserText = useCallback((chatKey: string, text: string) => {
		setChatStates((prev) => ({
			...prev,
			[chatKey]: { ...prev[chatKey], lastUserText: text },
		}));
	}, []);

	const loadBotChat = useCallback(
		async (chatKey: string) => {
			const res = await client.callRpc<{
				messages?: TranscriptMessageView[];
			}>("chat.get", {
				chatKey,
				raw: true,
				limit: CHAT_PAGE_LIMIT,
			});
			if (!res.ok || !res.result) return;
			const messages = res.result.messages ?? [];
			setActiveChat({ chatKey, messages });
			const lastAssistant = lastAssistantMessage(messages);
			if (lastAssistant) {
				patchState(chatKey, {
					lastBotText: lastAssistant.text,
					...(lastAssistant.timestamp
						? { lastBotAt: lastAssistant.timestamp }
						: {}),
				});
			}
		},
		[client, patchState],
	);

	const reconcileChatOnReconnect = useCallback(
		async (chatKey: string) => {
			await delivery.current.catch(() => undefined);
			await loadBotChat(chatKey);
			const statusRes = await client.callRpc<{
				status?: { busy?: boolean };
			}>("chat.status", { chatKey });
			if (!statusRes.ok || !statusRes.result?.status) return;
			const busy = Boolean(statusRes.result.status.busy);
			setChatStates((prev) => {
				const current = prev[chatKey];
				if (!busy && !current?.busy && !current?.pendingUser) return prev;
				return {
					...prev,
					[chatKey]: applyChatBusy(current, busy),
				};
			});
		},
		[client, loadBotChat],
	);

	const refreshDirectory = useCallback(async () => {
		const scope = client.getAccountId();
		try {
			const [botRes, chatRes] = await Promise.all([
				client.callRpc<{ bots: BotRecord[] }>("bot.list"),
				client.callRpc<{ chats: Array<{ key: string }> }>("chat.list", {
					kinds: ["direct"],
				}),
			]);
			if (client.getAccountId() !== scope) return;
			if (!botRes.ok || !chatRes.ok) {
				throw new Error(
					botRes.error?.message ??
						chatRes.error?.message ??
						"Could not load bots",
				);
			}
			const nextBots = botRes.result?.bots ?? [];
			setBots(nextBots);
			setDirectoryReady(true);
			setDirectoryError(undefined);

			const chats = chatRes.result?.chats ?? [];
			await Promise.all(
				chats.map(async (chat) => {
					try {
						const detail = await client.callRpc<{
							messages?: Array<{
								role: string;
								text: string;
								timestamp?: number;
							}>;
						}>("chat.get", { chatKey: chat.key, limit: CHAT_PREVIEW_LIMIT });
						if (!detail.ok) return;
						const messages = detail.result?.messages;
						const lastAssistant = messages
							? lastAssistantPreview(messages)
							: undefined;
						const firstUser = messages?.find(
							(m) => m.role === "user" && m.text.trim(),
						);
						if (lastAssistant) {
							patchState(chat.key, {
								lastBotText: lastAssistant.text,
								...(lastAssistant.timestamp
									? { lastBotAt: lastAssistant.timestamp }
									: {}),
							});
						}
						if (firstUser) {
							setChatStates((prev) => {
								if (prev[chat.key]?.lastUserText?.trim()) return prev;
								return {
									...prev,
									[chat.key]: {
										...prev[chat.key],
										lastUserText: firstUser.text,
									},
								};
							});
						}
					} catch {
						/* one preview must not block directory */
					}
				}),
			);
		} catch (err) {
			if (client.getAccountId() !== scope) return;
			setDirectoryReady(false);
			setDirectoryError(
				err instanceof Error && err.message
					? err.message
					: "Could not load bots",
			);
		}
	}, [client, patchState]);

	useEffect(() => {
		if (typeof navigator !== "undefined" && !navigator.onLine) {
			needsRefreshRef.current = true;
			return;
		}
		needsRefreshRef.current = false;
		void refreshDirectory();
	}, [refreshDirectory]);

	useEffect(() => {
		if (!shouldConnect) {
			setConnectionStatus("disconnected");
			client.close();
			return;
		}
		let timer: ReturnType<typeof setTimeout> | undefined;
		let attempt = 0;
		let closed = false;
		let online = false;
		const RECONNECT_BASE_MS = 400;
		const RECONNECT_MAX_MS = 8_000;
		const off = client.onStatusChange((status) => {
			setConnectionStatus(status);
			if (timer) {
				clearTimeout(timer);
				timer = undefined;
			}
			if (closed) return;
			if (status === "disconnected") {
				if (online) needsRefreshRef.current = true;
				online = false;
				const delay = Math.min(
					RECONNECT_MAX_MS,
					RECONNECT_BASE_MS * 2 ** attempt,
				);
				attempt += 1;
				timer = setTimeout(() => {
					if (!closed) client.connectWebSocket();
				}, delay);
				return;
			}
			if (status !== "connected") return;
			attempt = 0;
			const recovered = needsRefreshRef.current;
			needsRefreshRef.current = false;
			online = true;
			const pending = outbox.current.splice(0);
			for (const turn of pending) deliverTurn(turn);
			if (recovered) {
				void refreshDirectory();
				const openChatKey = activeChatKeyRef.current;
				if (openChatKey) {
					void reconcileChatOnReconnect(openChatKey).catch(() => undefined);
				}
			}
		});
		client.connectWebSocket();
		return () => {
			closed = true;
			if (online) needsRefreshRef.current = true;
			if (timer) clearTimeout(timer);
			off();
			client.close();
		};
	}, [
		client,
		deliverTurn,
		reconcileChatOnReconnect,
		refreshDirectory,
		shouldConnect,
	]);

	useEffect(() => {
		return client.subscribe((event: ServerEvent) => {
			if (event.type === "chat.state") {
				setChatStates((prev) => {
					const current = prev[event.payload.chatKey];
					const busy = event.payload.busy;
					return {
						...prev,
						[event.payload.chatKey]: applyChatBusy(current, busy),
					};
				});
				return;
			}
			if (event.type === "turn.delta") {
				setChatStates((prev) => {
					const current = prev[event.payload.chatKey];
					return {
						...prev,
						[event.payload.chatKey]: {
							...current,
							busy: true,
							streamText:
								event.payload.kind === "text"
									? `${current?.streamText ?? ""}${event.payload.delta}`
									: current?.streamText,
						},
					};
				});
				return;
			}
			if (event.type === "turn.tool_call") {
				const isAskQuestion = event.payload.toolName === "ask_question";
				setChatStates((prev) => {
					const current = prev[event.payload.chatKey];
					return {
						...prev,
						[event.payload.chatKey]: {
							...current,
							busy: true,
							streamText: isAskQuestion ? "" : current?.streamText,
							toolCallCount: (current?.toolCallCount ?? 0) + 1,
							lastToolName: event.payload.toolName,
							activeTool: {
								toolCallId: event.payload.toolCallId,
								toolName: event.payload.toolName,
								args: event.payload.args,
							},
						},
					};
				});
				if (
					isAskQuestion &&
					activeChatKeyRef.current === event.payload.chatKey
				) {
					void loadBotChat(event.payload.chatKey);
				}
				return;
			}
			if (event.type === "turn.tool_result") {
				setChatStates((prev) => {
					const current = prev[event.payload.chatKey];
					if (!current) return prev;
					const clearActive =
						current.activeTool?.toolCallId === event.payload.toolCallId;
					return {
						...prev,
						[event.payload.chatKey]: {
							...current,
							activeTool: clearActive ? undefined : current.activeTool,
							streamText: clearActive ? "" : current.streamText,
						},
					};
				});
				if (activeChatKeyRef.current === event.payload.chatKey) {
					void loadBotChat(event.payload.chatKey);
				}
				return;
			}
			if (event.type === "turn.completed") {
				const at = Date.now();
				setChatStates((prev) => {
					const current = prev[event.payload.chatKey];
					const failed = event.payload.status === "unanswered";
					return {
						...prev,
						[event.payload.chatKey]: {
							...current,
							busy: false,
							streamText: "",
							toolCallCount: 0,
							lastToolName: undefined,
							activeTool: undefined,
							pendingUser: undefined,
							lastBotText: failed
								? current?.lastBotText
								: (event.payload.text ?? current?.lastBotText),
							lastBotAt: failed ? current?.lastBotAt : at,
						},
					};
				});
				if (activeChatKeyRef.current === event.payload.chatKey) {
					void loadBotChat(event.payload.chatKey);
				}
				void refreshDirectory();
				return;
			}
			if (event.type === "bot.changed") {
				void refreshDirectory();
				return;
			}
			if (event.type === "bot.message") {
				patchState(event.payload.chatKey, {
					lastBotText: event.payload.reply ?? event.payload.text,
					lastBotAt: event.payload.when,
				});
			}
		});
	}, [client, loadBotChat, patchState, refreshDirectory]);

	const setLastBotId = useCallback(
		(botId: string | undefined) => {
			setLastBotIdState(botId);
			if (accountId) saveLastBotId(accountId, botId);
		},
		[accountId],
	);

	const botById = useCallback(
		(botId: string) => bots.find((b) => b.id === botId),
		[bots],
	);

	const value = useMemo<MemberWorkspaceValue>(
		() => ({
			client,
			connectionStatus,
			bots,
			directoryReady,
			directoryError,
			chatStates,
			activeChat,
			lastBotId,
			refreshDirectory,
			loadBotChat,
			queueTurn,
			noteUserText,
			setLastBotId,
			botById,
		}),
		[
			activeChat,
			botById,
			bots,
			chatStates,
			client,
			connectionStatus,
			directoryError,
			directoryReady,
			lastBotId,
			loadBotChat,
			noteUserText,
			queueTurn,
			refreshDirectory,
			setLastBotId,
		],
	);

	return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useMemberWorkspace(): MemberWorkspaceValue {
	const ctx = useContext(Ctx);
	if (!ctx) {
		throw new Error("useMemberWorkspace outside MemberWorkspaceProvider");
	}
	return ctx;
}
