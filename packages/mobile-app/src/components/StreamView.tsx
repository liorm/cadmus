import { Link } from "@tanstack/react-router";
import { ArrowLeft, SendHorizontal, WifiOff } from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";
import { botById, STREAMS, type StreamMessage } from "@/lib/mock-data";
import { usePrototype } from "@/lib/prototype-state";

export function StreamView({
	botId,
	showBack,
}: {
	botId: string;
	showBack: boolean;
}) {
	const { offline, setLastOpenedBotId, openSettings, accountName } =
		usePrototype();
	const bot = botById(botId);
	const [draft, setDraft] = useState("");
	const [messages, setMessages] = useState<StreamMessage[]>(
		() => STREAMS[botId] ?? [],
	);

	useEffect(() => {
		setMessages(STREAMS[botId] ?? []);
		setDraft("");
		setLastOpenedBotId(botId);
	}, [botId, setLastOpenedBotId]);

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
		const text = draft.trim();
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
		setDraft("");
	};

	return (
		<div className="anim-push-in flex h-full w-full min-w-0 flex-1 flex-col bg-stream/40">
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
					style={{ background: bot.hue }}
					aria-hidden
				>
					{bot.name.slice(0, 1)}
				</span>
				<div className="min-w-0 flex-1">
					<h2 className="font-display truncate text-base font-semibold">
						{bot.name}
					</h2>
					<p className="truncate text-sm text-muted">{bot.tagline}</p>
				</div>
				<button
					type="button"
					onClick={openSettings}
					className="mr-1 flex size-10 items-center justify-center rounded-full bg-accent font-display text-sm font-semibold text-on-accent md:hidden"
					aria-label="Open settings"
					title={accountName}
				>
					{accountName.slice(0, 1)}
				</button>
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
										// Bubbles stay readable; the stream column itself is full-width.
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
						value={draft}
						onChange={(e) => setDraft(e.target.value)}
						placeholder={
							offline ? "Offline — can’t send" : `Message ${bot.name}`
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
						disabled={offline || blockedOffline || !draft.trim()}
						className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-accent text-on-accent transition enabled:hover:brightness-105 disabled:opacity-40"
						aria-label="Send"
					>
						<SendHorizontal className="size-5" />
					</button>
				</div>
			</div>
		</div>
	);
}
