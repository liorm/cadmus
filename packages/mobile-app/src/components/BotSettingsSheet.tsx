import { X } from "lucide-react";
import { BotSettingsPanel } from "@/components/BotSettingsPanel";

/** Phone bottom sheet hosting the same bot settings panel as the desktop rail. */
export function BotSettingsSheet({
	botId,
	onClose,
}: {
	botId: string;
	onClose: () => void;
}) {
	return (
		<div className="fixed inset-0 z-30 flex flex-col md:hidden">
			<button
				type="button"
				aria-label="Close bot settings"
				className="absolute inset-0 bg-black/55"
				onClick={onClose}
			/>
			<section className="anim-slide-up relative mt-auto flex max-h-[88dvh] flex-col overflow-hidden rounded-t-3xl border border-border bg-surface shadow-2xl">
				<div className="flex justify-end px-3 pt-3">
					<button
						type="button"
						onClick={onClose}
						className="flex size-10 items-center justify-center rounded-full bg-ink-wash text-muted"
						aria-label="Close"
					>
						<X className="size-5" />
					</button>
				</div>
				<div className="min-h-0 flex-1 overflow-hidden pb-[env(safe-area-inset-bottom)]">
					<BotSettingsPanel botId={botId} />
				</div>
			</section>
		</div>
	);
}
