import { Link } from "@tanstack/react-router";
import { Boxes, CalendarClock, Pencil, Sparkles } from "lucide-react";
import { BOT_COLOR_CHOICES } from "@/lib/bot-colors";
import { cn } from "@/lib/cn";
import { botById } from "@/lib/mock-data";
import { usePrototype } from "@/lib/prototype-state";

export function BotSettingsPanel({ botId }: { botId: string }) {
	const { botDraft, setBotDraft } = usePrototype();
	const bot = botById(botId);
	const draft = botDraft(botId);

	if (!bot) {
		return (
			<div className="flex h-full items-center justify-center p-4 text-sm text-muted">
				Bot not found
			</div>
		);
	}

	return (
		<div className="flex h-full min-h-0 w-full flex-col">
			<header className="border-b border-border px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 md:pt-4">
				<p className="text-xs font-medium tracking-wide text-muted uppercase">
					Bot
				</p>
				<div className="mt-2 flex items-center gap-3">
					<span
						className="flex size-12 shrink-0 items-center justify-center rounded-2xl font-display text-lg font-semibold text-[#0b0c0e]"
						style={{ background: draft.hue }}
						aria-hidden
					>
						{draft.name.slice(0, 1)}
					</span>
					<div className="min-w-0 flex-1">
						<label className="block">
							<span className="sr-only">Bot name</span>
							<input
								type="text"
								value={draft.name}
								onChange={(e) => setBotDraft(botId, { name: e.target.value })}
								className="font-display w-full rounded-xl border border-border bg-ink-wash px-3 py-2 text-base font-semibold text-text outline-none focus-visible:border-accent/50"
							/>
						</label>
						<p className="mt-1 truncate text-sm text-muted">{bot.tagline}</p>
					</div>
				</div>
			</header>

			<div className="no-scrollbar min-h-0 flex-1 space-y-6 overflow-y-auto px-4 py-4">
				<section>
					<p className="text-xs font-medium tracking-wide text-muted uppercase">
						Color
					</p>
					<fieldset className="mt-3 flex flex-wrap gap-2 border-0 p-0">
						<legend className="sr-only">Bot color</legend>
						{BOT_COLOR_CHOICES.map((color) => {
							const selected = draft.hue.toLowerCase() === color.toLowerCase();
							return (
								<button
									key={color}
									type="button"
									aria-pressed={selected}
									aria-label={`Color ${color}`}
									onClick={() => setBotDraft(botId, { hue: color })}
									className={cn(
										"size-9 rounded-full transition",
										selected
											? "ring-2 ring-accent ring-offset-2 ring-offset-bg"
											: "opacity-80 hover:opacity-100",
									)}
									style={{ background: color }}
								/>
							);
						})}
					</fieldset>
				</section>

				<section>
					<Link
						to="/bots/$botId/edit"
						params={{ botId }}
						className="tap-row flex w-full items-center justify-center gap-2 rounded-2xl bg-accent px-4 font-semibold text-on-accent transition hover:brightness-105"
					>
						<Pencil className="size-4" aria-hidden />
						Edit
					</Link>
				</section>

				<section className="space-y-1 border-t border-border pt-4">
					<p className="text-xs font-medium tracking-wide text-muted uppercase">
						Later
					</p>
					<p className="text-sm text-muted">
						Skeleton slots for schedules, tools envs, and skills — not built in
						this prototype.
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
	);
}
