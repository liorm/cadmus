import { X } from "lucide-react";
import { BOT_COLOR_CHOICES } from "@/lib/bot-colors";
import { cn } from "@/lib/cn";
import { botById } from "@/lib/mock-data";
import { usePrototype } from "@/lib/prototype-state";

/** Settings-menu-style edit popup (not a full-page route). */
export function BotEditSheet({
	botId,
	onClose,
}: {
	botId: string;
	onClose: () => void;
}) {
	const { botDraft, setBotDraft } = usePrototype();
	const bot = botById(botId);
	const draft = botDraft(botId);

	if (!bot) return null;

	return (
		<div className="fixed inset-0 z-50 flex items-end justify-center md:items-center md:p-6">
			<button
				type="button"
				aria-label="Close edit"
				className="absolute inset-0 bg-black/55 backdrop-blur-[2px]"
				onClick={onClose}
			/>
			<section
				role="dialog"
				aria-modal="true"
				aria-labelledby="bot-edit-title"
				className="anim-slide-up relative flex max-h-[min(92dvh,720px)] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-border bg-surface shadow-2xl md:rounded-3xl"
			>
				<header className="flex items-start justify-between gap-3 border-b border-border px-5 pt-5 pb-4">
					<div>
						<p className="text-xs font-medium tracking-wide text-accent uppercase">
							Edit bot
						</p>
						<h2
							id="bot-edit-title"
							className="font-display mt-1 text-xl font-semibold tracking-tight"
						>
							{draft.name}
						</h2>
					</div>
					<button
						type="button"
						onClick={onClose}
						className="flex size-10 items-center justify-center rounded-full bg-ink-wash text-muted hover:text-text"
						aria-label="Close"
					>
						<X className="size-5" />
					</button>
				</header>

				<div className="no-scrollbar min-h-0 flex-1 space-y-6 overflow-y-auto px-5 py-5 pb-8">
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
								const selected =
									draft.hue.toLowerCase() === color.toLowerCase();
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
			</section>
		</div>
	);
}
