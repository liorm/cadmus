import { Boxes, CalendarClock, Pencil, Sparkles, X } from "lucide-react";
import { useState } from "react";
import { BotEditSheet } from "@/components/BotEditSheet";
import { botById } from "@/lib/mock-data";
import { usePrototype } from "@/lib/prototype-state";

/** Readonly bot summary skeleton — edits go through the Edit sheet. */
export function BotSettingsPanel({
	botId,
	onHide,
}: {
	botId: string;
	/** Tablet: dismiss the side panel (mobile sheet uses its own close). */
	onHide?: () => void;
}) {
	const { botDraft } = usePrototype();
	const bot = botById(botId);
	const draft = botDraft(botId);
	const [editOpen, setEditOpen] = useState(false);

	if (!bot) {
		return (
			<div className="flex h-full items-center justify-center p-4 text-sm text-muted">
				Bot not found
			</div>
		);
	}

	return (
		<>
			<div className="flex h-full min-h-0 w-full flex-col">
				<header className="border-b border-border px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 md:pt-4">
					<div className="flex items-start justify-between gap-2">
						<p className="text-xs font-medium tracking-wide text-muted uppercase">
							Bot
						</p>
						{onHide ? (
							<button
								type="button"
								onClick={onHide}
								className="hidden items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium text-muted hover:bg-ink-wash hover:text-text md:inline-flex"
								aria-label="Hide bot settings"
							>
								Hide
								<X className="size-3.5" aria-hidden />
							</button>
						) : null}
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
							<p className="mt-1 truncate text-sm text-muted">{bot.tagline}</p>
						</div>
					</div>
				</header>

				<div className="no-scrollbar min-h-0 flex-1 space-y-6 overflow-y-auto px-4 py-4">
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

					<section>
						<button
							type="button"
							onClick={() => setEditOpen(true)}
							className="tap-row flex w-full items-center justify-center gap-2 rounded-2xl bg-accent px-4 font-semibold text-on-accent transition hover:brightness-105"
						>
							<Pencil className="size-4" aria-hidden />
							Edit
						</button>
					</section>

					<section className="space-y-1 border-t border-border pt-4">
						<p className="text-xs font-medium tracking-wide text-muted uppercase">
							Later
						</p>
						<p className="text-sm text-muted">
							Skeleton slots for schedules, tools envs, and skills — not built
							in this prototype.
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
				<BotEditSheet botId={botId} onClose={() => setEditOpen(false)} />
			) : null}
		</>
	);
}
