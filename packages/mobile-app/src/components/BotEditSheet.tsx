import { X } from "lucide-react";
import { useMemberWorkspace } from "@/context/MemberWorkspaceContext";
import { BOT_COLOR_CHOICES, botHue } from "@/lib/bot-colors";
import { BOT_EDIT_SECTIONS } from "@/lib/bot-edit-model";
import { cn } from "@/lib/cn";
import { usePrototypeUi } from "@/lib/prototype-state";

/** Edit bot name, color, and future settings from the bot side panel. */
export function BotEditSheet({
	botId,
	onClose,
}: {
	botId: string;
	onClose: () => void;
}) {
	const { botById } = useMemberWorkspace();
	const { botDraft, setBotDraft } = usePrototypeUi();
	const bot = botById(botId);

	if (!bot) return null;

	const fallback = { name: bot.name, hue: botHue(bot) };
	const draft = botDraft(botId, fallback);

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

				<div className="space-y-6 overflow-y-auto px-5 py-5">
					{BOT_EDIT_SECTIONS.map((section) => {
						if (section.id === "identity") {
							return (
								<label key={section.id} className="block">
									<span className="text-sm font-medium text-muted">
										Display name
									</span>
									<input
										type="text"
										value={draft.name}
										onChange={(e) =>
											setBotDraft(botId, fallback, { name: e.target.value })
										}
										className="mt-2 w-full rounded-2xl border border-border bg-ink-wash px-3.5 py-2.5 text-[15px] text-text outline-none"
									/>
								</label>
							);
						}

						if (section.id === "appearance") {
							return (
								<div key={section.id}>
									<p className="text-sm font-medium text-muted">Accent color</p>
									<div className="mt-3 flex flex-wrap gap-2">
										{BOT_COLOR_CHOICES.map((hue) => (
											<button
												key={hue}
												type="button"
												onClick={() => setBotDraft(botId, fallback, { hue })}
												className={cn(
													"size-10 rounded-full ring-offset-2 ring-offset-bg",
													draft.hue === hue
														? "ring-2 ring-accent"
														: "ring-1 ring-border/60",
												)}
												style={{ background: hue }}
												aria-label={`Color ${hue}`}
											/>
										))}
									</div>
								</div>
							);
						}

						return null;
					})}
				</div>
			</section>
		</div>
	);
}
