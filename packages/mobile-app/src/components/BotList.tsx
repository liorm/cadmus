import { Link } from "@tanstack/react-router";
import { CloudOff, Search } from "lucide-react";
import { useEffect } from "react";
import { cn } from "@/lib/cn";
import { BOTS } from "@/lib/mock-data";
import {
	cacheRecentBots,
	postOfflineSnapshotToSw,
	readCachedBots,
} from "@/lib/offline-cache";
import { usePrototype } from "@/lib/prototype-state";

export function BotList({ activeBotId }: { activeBotId?: string }) {
	const { offline, botDraft } = usePrototype();

	useEffect(() => {
		if (!offline) {
			cacheRecentBots(BOTS);
			postOfflineSnapshotToSw();
		}
	}, [offline]);

	const cachedBots = readCachedBots();
	const bots = offline
		? cachedBots.length > 0
			? cachedBots
			: BOTS.filter((b) => b.cachedOffline)
		: BOTS;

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
				{bots.map((bot) => {
					const active = activeBotId === bot.id;
					const draft = botDraft(bot.id);
					return (
						<li key={bot.id}>
							<Link
								to="/bots/$botId"
								params={{ botId: bot.id }}
								className={cn(
									"tap-row flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 transition",
									active
										? "bg-accent/12"
										: "hover:bg-surface-raised/80 active:bg-surface-raised",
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
										<span className="shrink-0 text-xs text-muted">
											{bot.lastAt}
										</span>
									</span>
									<span className="mt-0.5 flex items-center gap-2">
										<span
											className={cn(
												"truncate text-sm",
												bot.unread > 0 ? "font-medium text-text" : "text-muted",
											)}
										>
											{bot.lastPreview}
										</span>
										{bot.unread > 0 ? (
											<span className="ml-auto flex size-5 shrink-0 items-center justify-center rounded-full bg-accent text-[11px] font-semibold text-on-accent">
												{bot.unread}
											</span>
										) : null}
									</span>
								</span>
							</Link>
						</li>
					);
				})}
			</ul>
		</div>
	);
}
