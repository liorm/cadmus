import { Boxes, CalendarClock, Pencil, Sparkles } from "lucide-react";
import { useState } from "react";
import { BotEditSheet } from "@/components/BotEditSheet";
import { BotUsageSummary } from "@/components/BotUsageSummary";
import { useMemberWorkspace } from "@/context/MemberWorkspaceContext";
import { botHue } from "@/lib/bot-colors";
import { cn } from "@/lib/cn";
import { usePrototypeUi } from "@/lib/prototype-state";

export function BotSettingsPanel({
	botId,
	inSheet = false,
}: {
	botId: string;
	inSheet?: boolean;
}) {
	const { botById } = useMemberWorkspace();
	const { botDraft } = usePrototypeUi();
	const bot = botById(botId);
	const [editOpen, setEditOpen] = useState(false);

	if (!bot) {
		return (
			<div className="flex h-full items-center justify-center p-4 text-sm text-muted">
				Bot not found
			</div>
		);
	}

	const fallback = { name: bot.name, hue: botHue(bot) };
	const draft = botDraft(botId, fallback);

	return (
		<>
			<div className={cn("flex w-full flex-col", !inSheet && "h-full min-h-0")}>
				<header
					className={cn(
						"border-b border-border px-4 pb-3",
						inSheet ? "pt-1" : "pt-[max(0.75rem,env(safe-area-inset-top))]",
					)}
				>
					<div className="flex items-center justify-between gap-2">
						<p className="text-xs font-medium tracking-wide text-muted uppercase">
							Bot
						</p>
						<button
							type="button"
							onClick={() => setEditOpen(true)}
							className="flex size-11 shrink-0 items-center justify-center rounded-full text-muted transition hover:bg-surface-raised hover:text-text active:scale-95"
							aria-label="Edit"
							title="Edit"
						>
							<Pencil className="size-4" aria-hidden />
						</button>
					</div>
					<div className="mt-2 flex items-center gap-3">
						<span
							className="flex size-12 shrink-0 items-center justify-center rounded-2xl font-display text-lg font-semibold text-[#0b0c0e]"
							style={{ background: draft.hue }}
							aria-hidden
						>
							{draft.name.slice(0, 1)}
						</span>
						<div className="min-w-0 flex-1">
							<p className="font-display truncate text-base font-semibold text-text">
								{draft.name}
							</p>
							<p className="mt-1 truncate font-mono text-xs text-muted">
								{bot.model}
							</p>
						</div>
					</div>
				</header>

				<div
					className={cn(
						"space-y-6 px-4 py-4",
						!inSheet &&
							"no-scrollbar scroll-pane min-h-0 flex-1 overflow-y-auto",
					)}
				>
					<section>
						<p className="text-xs font-medium tracking-wide text-muted uppercase">
							Identity
						</p>
						<dl className="mt-3 space-y-2 text-sm">
							<div className="flex justify-between gap-2">
								<dt className="text-muted">Id</dt>
								<dd className="select-text font-mono text-text">{bot.id}</dd>
							</div>
							<div className="flex justify-between gap-2">
								<dt className="text-muted">Timezone</dt>
								<dd className="select-text text-text">{bot.timezone}</dd>
							</div>
						</dl>
					</section>

					<section>
						<p className="text-xs font-medium tracking-wide text-muted uppercase">
							Color
						</p>
						<div className="mt-3 flex items-center gap-3">
							<span
								className="size-9 rounded-full ring-2 ring-accent ring-offset-2 ring-offset-bg"
								style={{ background: draft.hue }}
								aria-hidden
							/>
							<span className="font-mono text-sm text-muted">{draft.hue}</span>
						</div>
					</section>

					<BotUsageSummary botId={bot.id} timezone={bot.timezone} />

					<section className="space-y-1 border-t border-border pt-4">
						<p className="text-xs font-medium tracking-wide text-muted uppercase">
							Later
						</p>
						<ul className="mt-2 divide-y divide-border/70 rounded-2xl border border-border/80">
							<li className="flex items-center gap-3 px-3 py-3 text-sm text-muted">
								<CalendarClock className="size-4 shrink-0" aria-hidden />
								Schedules
							</li>
							<li className="flex items-center gap-3 px-3 py-3 text-sm text-muted">
								<Boxes className="size-4 shrink-0" aria-hidden />
								Tools envs
							</li>
							<li className="flex items-center gap-3 px-3 py-3 text-sm text-muted">
								<Sparkles className="size-4 shrink-0" aria-hidden />
								Skills
							</li>
						</ul>
					</section>
				</div>
			</div>

			{editOpen ? (
				<BotEditSheet
					mode="edit"
					botId={botId}
					onClose={() => setEditOpen(false)}
				/>
			) : null}
		</>
	);
}
