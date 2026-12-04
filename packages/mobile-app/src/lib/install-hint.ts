const DISMISS_KEY = "cadmus.mobile.install-hint.v1";
/** After dismiss, stay quiet for 30 days. */
export const INSTALL_HINT_COOLDOWN_MS = 30 * 24 * 60 * 60 * 1000;

export type BeforeInstallPromptLike = Event & {
	prompt: () => Promise<void>;
	userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export function readInstallHintDismissedAt(): number | null {
	try {
		const raw = localStorage.getItem(DISMISS_KEY);
		if (!raw) return null;
		const at = Number(raw);
		return Number.isFinite(at) ? at : null;
	} catch {
		return null;
	}
}

export function isInstallHintCoolingDown(
	now = Date.now(),
	dismissedAt = readInstallHintDismissedAt(),
): boolean {
	if (dismissedAt == null) return false;
	return now - dismissedAt < INSTALL_HINT_COOLDOWN_MS;
}

export function dismissInstallHint(now = Date.now()) {
	try {
		localStorage.setItem(DISMISS_KEY, String(now));
	} catch {
		/* ignore quota / private mode */
	}
}

/** True when the app already runs as an installed PWA / home-screen icon. */
export function isStandaloneDisplay(
	win: Pick<Window, "matchMedia" | "navigator"> = window,
): boolean {
	try {
		if (win.matchMedia("(display-mode: standalone)").matches) return true;
		if (win.matchMedia("(display-mode: fullscreen)").matches) return true;
	} catch {
		/* ignore */
	}
	const nav = win.navigator as Navigator & { standalone?: boolean };
	return nav.standalone === true;
}

/** iOS / iPadOS Safari (no beforeinstallprompt — teach Share → Add to Home Screen). */
export function isIosSafari(
	nav: Pick<Navigator, "userAgent" | "maxTouchPoints"> = navigator,
): boolean {
	const ua = nav.userAgent;
	const iOS =
		/iPad|iPhone|iPod/.test(ua) ||
		(nav.maxTouchPoints > 1 && /Macintosh/.test(ua));
	if (!iOS) return false;
	// Exclude other iOS browsers that inject CriOS / FxiOS / etc.
	return !/CriOS|FxiOS|EdgiOS|OPiOS|OPT\//.test(ua);
}
