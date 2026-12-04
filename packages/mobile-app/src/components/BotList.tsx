import { Link } from "@tanstack/react-router";
import { CloudOff, Search } from "lucide-react";
import { useEffect, useMemo } from "react";
import { useConnectionStatus } from "@/context/ConnectionStatusContext";
import { useMemberWorkspace } from "@/context/MemberWorkspaceContext";
import { botHue, formatListTime } from "@/lib/bot-colors";
import { cn } from "@/lib/cn";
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

export function BotList({
	activeBotId,
	onEditBot,
}: {
	activeBotId?: string;
	onEditBot?: (botId: string) => void;
}) {
	const { bots, chatStates, directoryReady } = useMemberWorkspace();
	const { botDraft } = usePrototypeUi();
	const { offline, rawOffline } = useConnectionStatus();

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

	const cachedBots = readCachedBots();
	const list =
		offline || (!directoryReady && cachedBots.length > 0)
			? cachedBots.length > 0
				? cachedBots
				: liveRows
			: liveRows;

	return (
		<div className="flex h-full min-h-0 flex-col">
			<div className="px-4 pt-1 pb-3">
				<label className="tap-row flex items-center gap-2 rounded-2xl border border-border bg-surface-raised/80 px-3">
					<Search className="size-4 text-muted" aria-hidden />
					<input
						type="search"
						placeholder="Search bots"
						className="h-11 w-full bg-transparent text-[15px] text-text outline-none placeholder:text-muted"
						disabled={offline}
					/>
				</label>
			</div>

			{offline ? (
				<p className="flex items-center gap-2 px-5 pb-2 text-sm text-accent">
					<CloudOff className="size-4" aria-hidden />
					Showing cached bots only
				</p>
			) : null}

			<ul className="no-scrollbar min-h-0 flex-1 overflow-y-auto px-2 pb-28 md:pb-4">
				{list.map((bot) => {
					const active = activeBotId === bot.id;
					const fallback = { name: bot.name, hue: bot.hue };
					const draft = botDraft(bot.id, fallback);
					return (
						<li key={bot.id}>
							<div
								className={cn(
									"flex w-full items-center gap-1 rounded-2xl transition",
									active
										? "bg-accent/12"
										: "hover:bg-surface-raised/80 active:bg-surface-raised",
								)}
							>
								<Link
									to="/bots/$botId"
									params={{ botId: bot.id }}
									className="tap-row flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5"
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
								{onEditBot ? (
									<button
										type="button"
										onClick={() => onEditBot(bot.id)}
										className="tap-row mr-2 shrink-0 rounded-xl px-2.5 py-2 text-sm font-medium text-accent hover:bg-accent/10"
										aria-label={`Edit ${draft.name}`}
									>
										Edit
									</button>
								) : null}
							</div>
						</li>
					);
				})}
			</ul>
		</div>
	);
}
