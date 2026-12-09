import { Link } from "@tanstack/react-router";
import { CloudOff, Search, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useConnectionStatus } from "@/context/ConnectionStatusContext";
import { useMemberWorkspace } from "@/context/MemberWorkspaceContext";
import { botHue, formatListTime } from "@/lib/bot-colors";
import { cn } from "@/lib/cn";
import { filterBots } from "@/lib/mobile-ux";
import {
	cacheRecentBots,
	type OfflineBot,
	postOfflineSnapshotToSw,
	readCachedBots,
} from "@/lib/offline-cache";
import { usePrototypeUi } from "@/lib/prototype-state";

function toOfflineRow(
	bot: { id: string; name: string; metadata?: { color?: string } },
	preview?: string,
	lastAt?: string,
): OfflineBot {
	return {
		id: bot.id,
		name: bot.name,
		hue: botHue(bot),
		lastPreview: preview,
		lastAt,
		unread: 0,
	};
}

export function BotList({ activeBotId }: { activeBotId?: string }) {
	const { bots, chatStates, directoryReady } = useMemberWorkspace();
	const { botDraft } = usePrototypeUi();
	const { offline, rawOffline } = useConnectionStatus();
	const [query, setQuery] = useState("");

	const liveRows = useMemo(() => {
		return bots.map((bot) => {
			const state = chatStates[bot.primaryChatKey];
			const preview =
				state?.lastBotText?.trim() ||
				state?.lastUserText?.trim() ||
				"Start a conversation";
			return toOfflineRow(
				bot,
				preview,
				formatListTime(state?.lastBotAt) || undefined,
			);
		});
	}, [bots, chatStates]);

	useEffect(() => {
		if (!rawOffline && liveRows.length > 0) {
			cacheRecentBots(liveRows);
			postOfflineSnapshotToSw();
		}
	}, [liveRows, rawOffline]);

	const cachedBots = useMemo(
		() => (offline || !directoryReady ? readCachedBots() : []),
		[directoryReady, offline],
	);
	const list =
		offline || (!directoryReady && cachedBots.length > 0)
			? cachedBots.length > 0
				? cachedBots
				: liveRows
			: liveRows;

	const filtered = useMemo(() => filterBots(list, query), [list, query]);

	return (
		<div className="flex h-full min-h-0 flex-col">
			<div className="px-4 pt-1 pb-3">
				<label className="tap-row flex items-center gap-2 rounded-2xl border border-border bg-surface-raised/80 px-3 transition focus-within:border-accent/70 focus-within:ring-2 focus-within:ring-accent/30">
					<Search className="size-4 shrink-0 text-muted" aria-hidden />
					<input
						type="search"
						value={query}
						onChange={(e) => setQuery(e.target.value)}
						placeholder="Search bots"
						enterKeyHint="search"
						autoCapitalize="none"
						autoCorrect="off"
						className="h-11 w-full bg-transparent text-base text-text outline-none placeholder:text-muted md:text-[15px]"
					/>
					{query ? (
						<button
							type="button"
							onClick={() => setQuery("")}
							className="-mr-1.5 flex size-11 shrink-0 items-center justify-center rounded-full text-muted active:bg-ink-wash active:text-text"
							aria-label="Clear search"
						>
							<X className="size-4" />
						</button>
					) : null}
				</label>
			</div>

			{offline ? (
				<p className="flex items-center gap-2 px-5 pb-2 text-sm text-accent">
					<CloudOff className="size-4 shrink-0" aria-hidden />
					Showing cached bots only
				</p>
			) : null}

			<ul
				className={cn(
					"no-scrollbar scroll-pane min-h-0 flex-1 overflow-y-auto px-2",
					import.meta.env.DEV
						? "pb-28 md:pb-[max(1rem,env(safe-area-inset-bottom))]"
						: "pb-[max(1rem,env(safe-area-inset-bottom))]",
				)}
			>
				{filtered.length === 0 ? (
					<li className="px-4 py-8 text-center text-sm text-muted">
						{query.trim()
							? `No bots match “${query.trim()}”.`
							: !directoryReady
								? "Loading bots…"
								: "No bots available yet."}
					</li>
				) : (
					filtered.map((bot) => {
						const active = activeBotId === bot.id;
						const fallback = { name: bot.name, hue: bot.hue };
						const draft = botDraft(bot.id, fallback);
						return (
							<li key={bot.id}>
								<Link
									to="/bots/$botId"
									params={{ botId: bot.id }}
									className={cn(
										"tap-row flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 transition",
										active
											? "bg-accent/12"
											: "hover:bg-surface-raised/80 active:scale-[0.99] active:bg-surface-raised",
									)}
								>
									<span
										className="flex size-12 shrink-0 items-center justify-center rounded-2xl font-display text-base font-semibold text-[#0b0c0e]"
										style={{ background: draft.hue }}
										aria-hidden
									>
										{draft.name.slice(0, 1)}
									</span>
									<span className="min-w-0 flex-1">
										<span className="flex items-baseline justify-between gap-2">
											<span className="font-display truncate text-[15px] font-semibold text-text">
												{draft.name}
											</span>
											{bot.lastAt ? (
												<span className="shrink-0 text-xs text-muted">
													{bot.lastAt}
												</span>
											) : null}
										</span>
										<span className="mt-0.5 flex items-center gap-2">
											<span className="truncate text-sm text-muted">
												{bot.lastPreview ?? "…"}
											</span>
										</span>
									</span>
								</Link>
							</li>
						);
					})
				)}
			</ul>
		</div>
	);
}
