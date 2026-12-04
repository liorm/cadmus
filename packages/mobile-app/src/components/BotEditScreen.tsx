import { Link, useRouterState } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { BOT_COLOR_CHOICES } from "@/lib/bot-colors";
import { cn } from "@/lib/cn";
import { botById } from "@/lib/mock-data";
import { usePrototype } from "@/lib/prototype-state";

function botIdFromPath(pathname: string): string | undefined {
	const match = pathname.match(/(?:^|\/)bots\/([^/]+)\/edit\/?$/);
	return match?.[1];
}

/** Stub edit surface opened from bot settings Edit — not full product forms. */
export function BotEditScreen() {
	const pathname = useRouterState({ select: (s) => s.location.pathname });
	const botId = botIdFromPath(pathname) ?? "";
	const { botDraft, setBotDraft } = usePrototype();
	const bot = botById(botId);
	const draft = botDraft(botId);

	if (!bot) {
		return (
			<div className="flex h-full items-center justify-center text-muted">
				Bot not found
			</div>
		);
	}

	return (
		<div className="anim-push-in flex h-full w-full min-w-0 flex-1 flex-col bg-surface">
			<header className="flex items-center gap-2 border-b border-border px-2 py-2 pt-[max(0.5rem,env(safe-area-inset-top))] md:px-3">
				<Link
					to="/bots/$botId"
					params={{ botId }}
					className="flex size-11 items-center justify-center rounded-full text-muted hover:bg-ink-wash hover:text-text"
					aria-label="Back to bot"
				>
					<ArrowLeft className="size-5" />
				</Link>
				<div className="min-w-0 flex-1">
					<p className="text-xs font-medium tracking-wide text-muted uppercase">
						Edit bot
					</p>
					<h1 className="font-display truncate text-lg font-semibold">
						{draft.name}
					</h1>
				</div>
			</header>

			<div className="no-scrollbar min-h-0 flex-1 space-y-6 overflow-y-auto px-4 py-5 md:px-6">
				<label className="block space-y-2">
					<span className="text-sm font-medium text-text">Name</span>
					<input
						type="text"
						value={draft.name}
						onChange={(e) => setBotDraft(botId, { name: e.target.value })}
						className="w-full rounded-2xl border border-border bg-ink-wash px-3.5 py-3 text-[15px] text-text outline-none focus-visible:border-accent/50"
					/>
				</label>

				<div className="space-y-2">
					<p className="text-sm font-medium text-text">Color</p>
					<fieldset className="flex flex-wrap gap-2 border-0 p-0">
						<legend className="sr-only">Color</legend>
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
										"size-10 rounded-full transition",
										selected
											? "ring-2 ring-accent ring-offset-2 ring-offset-bg"
											: "opacity-80 hover:opacity-100",
									)}
									style={{ background: color }}
								/>
							);
						})}
					</fieldset>
				</div>

				<p className="rounded-2xl border border-dashed border-border px-4 py-3 text-sm text-muted">
					Stub only — soul, memory, schedules, envs, and skills land in later
					product slices.
				</p>
			</div>
		</div>
	);
}
