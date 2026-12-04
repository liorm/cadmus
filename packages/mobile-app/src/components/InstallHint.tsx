import { Download, Share, X } from "lucide-react";
import { useEffect, useState } from "react";
import {
	type BeforeInstallPromptLike,
	dismissInstallHint,
	isInstallHintCoolingDown,
	isIosSafari,
	isStandaloneDisplay,
} from "@/lib/install-hint";

const SHOW_DELAY_MS = 2_800;

/**
 * Soft, dismissible install teach-in:
 * - Chromium: uses deferred `beforeinstallprompt`
 * - iOS Safari: Share → Add to Home Screen tip
 * Quiet for 30 days after dismiss; never shown in standalone / installed mode.
 */
export function InstallHint() {
	const [deferred, setDeferred] = useState<BeforeInstallPromptLike | null>(
		null,
	);
	const [visible, setVisible] = useState(false);
	const [iosTip, setIosTip] = useState(false);
	const [busy, setBusy] = useState(false);

	useEffect(() => {
		if (isStandaloneDisplay() || isInstallHintCoolingDown()) return;

		let showTimer: ReturnType<typeof setTimeout> | undefined;
		const armShow = () => {
			if (showTimer) return;
			showTimer = setTimeout(() => setVisible(true), SHOW_DELAY_MS);
		};

		const onBip = (event: Event) => {
			event.preventDefault();
			setDeferred(event as BeforeInstallPromptLike);
			setIosTip(false);
			armShow();
		};

		window.addEventListener("beforeinstallprompt", onBip);

		if (isIosSafari()) {
			setIosTip(true);
			armShow();
		}

		return () => {
			window.removeEventListener("beforeinstallprompt", onBip);
			if (showTimer) clearTimeout(showTimer);
		};
	}, []);

	if (!visible || (!deferred && !iosTip)) return null;

	const close = () => {
		dismissInstallHint();
		setVisible(false);
		setDeferred(null);
	};

	const install = async () => {
		if (!deferred || busy) return;
		setBusy(true);
		try {
			await deferred.prompt();
			const choice = await deferred.userChoice;
			if (choice.outcome === "accepted") {
				dismissInstallHint();
				setVisible(false);
			} else {
				// User closed the native sheet — stay quiet for the cooldown.
				dismissInstallHint();
				setVisible(false);
			}
		} catch {
			dismissInstallHint();
			setVisible(false);
		} finally {
			setBusy(false);
			setDeferred(null);
		}
	};

	return (
		<div
			className="anim-slide-up pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:p-4"
			role="dialog"
			aria-label="Install Cadmus"
		>
			<div className="pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-2xl border border-border bg-surface-raised/95 px-3.5 py-3 shadow-[0_-8px_32px_rgba(0,0,0,0.35)] backdrop-blur-md">
				<span
					className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent"
					aria-hidden
				>
					{iosTip ? (
						<Share className="size-5" />
					) : (
						<Download className="size-5" />
					)}
				</span>
				<div className="min-w-0 flex-1">
					<p className="font-display text-sm font-semibold text-text">
						{iosTip ? "Add Cadmus to your Home Screen" : "Install Cadmus"}
					</p>
					<p className="mt-0.5 text-xs leading-relaxed text-muted">
						{iosTip
							? "Tap Share, then Add to Home Screen for a full-screen app icon."
							: "Install for a one-tap, full-screen Cadmus on this device."}
					</p>
					<div className="mt-2.5 flex flex-wrap items-center gap-2">
						{deferred ? (
							<button
								type="button"
								onClick={() => void install()}
								disabled={busy}
								className="rounded-xl bg-accent px-3 py-1.5 text-xs font-semibold text-on-accent disabled:opacity-60"
							>
								{busy ? "Opening…" : "Install"}
							</button>
						) : null}
						<button
							type="button"
							onClick={close}
							className="rounded-xl px-2.5 py-1.5 text-xs font-medium text-muted hover:text-text"
						>
							Not now
						</button>
					</div>
				</div>
				<button
					type="button"
					onClick={close}
					className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full text-muted hover:bg-surface hover:text-text"
					aria-label="Dismiss install hint"
				>
					<X className="size-4" />
				</button>
			</div>
		</div>
	);
}
