import { Link } from "@tanstack/react-router";
import {
	ArrowLeft,
	SendHorizontal,
	SlidersHorizontal,
	WifiOff,
	X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { BotSettingsPanel } from "@/components/BotSettingsPanel";
import { cn } from "@/lib/cn";
import { botById, STREAMS, type StreamMessage } from "@/lib/mock-data";
import {
	cacheLastStream,
	postOfflineSnapshotToSw,
	readCachedStream,
} from "@/lib/offline-cache";
import { usePrototype } from "@/lib/prototype-state";

export function StreamView({
	botId,
	showBack,
	botPanelOpen = false,
	onToggleBotPanel,
}: {
	botId: string;
	showBack: boolean;
	/** Tablet: whether the right bot settings panel is open. */
	botPanelOpen?: boolean;
	onToggleBotPanel?: () => void;
}) {
	const { offline, setLastOpenedBotId, botDraft } = usePrototype();
	const bot = botById(botId);
	const draft = botDraft(botId);
	const [draftMsg, setDraftMsg] = useState("");
	const [messages, setMessages] = useState<StreamMessage[]>(() => {
		if (offline) {
			return readCachedStream(botId) ?? STREAMS[botId] ?? [];
		}
		return STREAMS[botId] ?? [];
	});
	const [phoneBotSettingsOpen, setPhoneBotSettingsOpen] = useState(false);

	useEffect(() => {
		const seeded = offline
			? (readCachedStream(botId) ?? STREAMS[botId] ?? [])
			: (STREAMS[botId] ?? []);
		setMessages(seeded);
		setDraftMsg("");
		setPhoneBotSettingsOpen(false);
		setLastOpenedBotId(botId);
		if (!offline) {
			cacheLastStream(botId, seeded);
			postOfflineSnapshotToSw();
		}
	}, [botId, offline, setLastOpenedBotId]);

	useEffect(() => {
		if (offline) return;
		cacheLastStream(botId, messages);
		postOfflineSnapshotToSw();
	}, [botId, messages, offline]);

	if (!bot) {
		return (
			<div className="flex h-full w-full min-w-0 flex-1 items-center justify-center text-muted">
				Bot not found
			</div>
		);
	}

	const cached = bot.cachedOffline;
	const blockedOffline = offline && !cached;

	const send = () => {
		const text = draftMsg.trim();
		if (!text || offline) return;
		setMessages((prev) => [
			...prev,
			{
				id: `local-${Date.now()}`,
				role: "user",
				body: text,
				at: "Now",
			},
			{
				id: `local-bot-${Date.now()}`,
				role: "bot",
				body: "(Prototype) Live reply would stream here when online.",
				at: "Now",
			},
		]);
		setDraftMsg("");
	};

	return (
		<div className="anim-push-in relative flex h-full w-full min-w-0 flex-1 flex-col bg-stream/40">
			<header className="flex w-full items-center gap-2 border-b border-border/80 px-2 py-2 md:px-3">
				{showBack ? (
					<Link
						to="/"
						className="flex size-11 items-center justify-center rounded-full text-muted hover:bg-surface-raised hover:text-text"
						aria-label="Back to bots"
					>
						<ArrowLeft className="size-5" />
					</Link>
				) : (
					<span className="w-2" />
				)}
				<span
					className="flex size-10 items-center justify-center rounded-xl font-display text-sm font-semibold text-[#0b0c0e]"
					style={{ background: draft.hue }}
					aria-hidden
				>
					{draft.name.slice(0, 1)}
				</span>
				<div className="min-w-0 flex-1">
					<h2 className="font-display truncate text-base font-semibold">
						{draft.name}
					</h2>
					<p className="truncate text-sm text-muted">{bot.tagline}</p>
				</div>
				<button
					type="button"
					onClick={() => setPhoneBotSettingsOpen(true)}
					className="mr-1 flex size-11 items-center justify-center rounded-full text-muted hover:bg-surface-raised hover:text-text md:hidden"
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
							"mr-1 hidden size-11 items-center justify-center rounded-full hover:bg-surface-raised md:flex",
							botPanelOpen
								? "bg-accent/15 text-accent"
								: "text-muted hover:text-text",
						)}
						aria-label={
							botPanelOpen ? "Hide bot settings" : "Show bot settings"
						}
						title={botPanelOpen ? "Hide bot settings" : "Show bot settings"}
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
				<div className="no-scrollbar min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4 md:px-6 lg:px-8">
					{messages.map((msg) => {
						if (msg.role === "system") {
							return (
								<div key={msg.id} className="flex justify-center py-1">
									<span className="rounded-full border border-border bg-surface px-3 py-1 text-xs text-muted">
										{msg.body}
									</span>
								</div>
							);
						}
						const mine = msg.role === "user";
						return (
							<div
								key={msg.id}
								className={cn("flex", mine ? "justify-end" : "justify-start")}
							>
								<div
									className={cn(
										"max-w-[min(100%,42rem)] rounded-2xl px-3.5 py-2.5 text-[15px] leading-relaxed whitespace-pre-wrap md:max-w-[min(92%,52rem)]",
										mine
											? "rounded-br-md bg-accent text-on-accent"
											: "rounded-bl-md border border-border bg-surface-raised text-text",
									)}
								>
									{msg.body}
									<div
										className={cn(
											"mt-1 text-[11px]",
											mine ? "text-on-accent/70" : "text-muted",
										)}
									>
										{msg.at}
									</div>
								</div>
							</div>
						);
					})}
				</div>
			)}

			<div className="w-full border-t border-border/80 bg-surface/90 px-3 pt-2 pb-[max(3.5rem,calc(env(safe-area-inset-bottom)+2.75rem))] backdrop-blur-md md:px-6 md:pb-3 lg:px-8">
				{offline ? (
					<p className="mb-2 flex items-center gap-1.5 px-1 text-xs text-accent">
						<WifiOff className="size-3.5" aria-hidden />
						Send needs a connection — reading cached stream only
					</p>
				) : null}
				<div className="flex items-end gap-2">
					<textarea
						rows={1}
						value={draftMsg}
						onChange={(e) => setDraftMsg(e.target.value)}
						placeholder={
							offline ? "Offline — can’t send" : `Message ${draft.name}`
						}
						disabled={offline || blockedOffline}
						className="max-h-32 min-h-11 flex-1 resize-none rounded-2xl border border-border bg-ink-wash px-3.5 py-2.5 text-[15px] text-text outline-none placeholder:text-muted disabled:opacity-60"
						onKeyDown={(e) => {
							if (e.key === "Enter" && !e.shiftKey) {
								e.preventDefault();
								send();
							}
						}}
					/>
					<button
						type="button"
						onClick={send}
						disabled={offline || blockedOffline || !draftMsg.trim()}
						className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-accent text-on-accent transition enabled:hover:brightness-105 disabled:opacity-40"
						aria-label="Send"
					>
						<SendHorizontal className="size-5" />
					</button>
				</div>
			</div>

			{phoneBotSettingsOpen ? (
				<div className="fixed inset-0 z-30 flex flex-col md:hidden">
					<button
						type="button"
						aria-label="Close bot settings"
						className="absolute inset-0 bg-black/55"
						onClick={() => setPhoneBotSettingsOpen(false)}
					/>
					<section className="anim-slide-up relative mt-auto flex max-h-[88dvh] flex-col overflow-hidden rounded-t-3xl border border-border bg-surface shadow-2xl">
						<div className="flex justify-end px-3 pt-3">
							<button
								type="button"
								onClick={() => setPhoneBotSettingsOpen(false)}
								className="flex size-10 items-center justify-center rounded-full bg-ink-wash text-muted"
								aria-label="Close"
							>
								<X className="size-5" />
							</button>
						</div>
						<div className="min-h-0 flex-1 overflow-hidden pb-[env(safe-area-inset-bottom)]">
							<BotSettingsPanel botId={botId} />
						</div>
					</section>
				</div>
			) : null}
		</div>
	);
}
