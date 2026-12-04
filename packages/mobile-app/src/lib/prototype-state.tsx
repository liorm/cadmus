import {
	createContext,
	type ReactNode,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useState,
} from "react";

export type BotDraft = {
	name: string;
	hue: string;
};

type PrototypeUiState = {
	/** DEV reviewer: simulate offline even when the browser is online. */
	offlineSim: boolean;
	settingsOpen: boolean;
	/** DEV reviewer: override displayed role in dock/settings compare. */
	devRoleOverride: "account-admin" | "user" | null;
	botDrafts: Record<string, BotDraft>;
	setOfflineSim: (value: boolean) => void;
	openSettings: () => void;
	closeSettings: () => void;
	setDevRoleOverride: (role: "account-admin" | "user" | null) => void;
	botDraft: (botId: string, fallback: BotDraft) => BotDraft;
	setBotDraft: (
		botId: string,
		base: BotDraft,
		patch: Partial<BotDraft>,
	) => void;
};

const Ctx = createContext<PrototypeUiState | null>(null);

const STORAGE_KEY = "cadmus.mobile-proto.ui.v1";

type Persisted = {
	offlineSim: boolean;
	botDrafts?: Record<string, BotDraft>;
};

function load(): Persisted {
	try {
		const raw = localStorage.getItem(STORAGE_KEY);
		if (!raw) return { offlineSim: false, botDrafts: {} };
		return JSON.parse(raw) as Persisted;
	} catch {
		return { offlineSim: false, botDrafts: {} };
	}
}

function save(next: Persisted) {
	try {
		localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
	} catch {
		/* ignore */
	}
}

export function PrototypeProvider({ children }: { children: ReactNode }) {
	const initial = load();
	const [offlineSim, setOfflineSimState] = useState(initial.offlineSim);
	const [settingsOpen, setSettingsOpen] = useState(false);
	const [devRoleOverride, setDevRoleOverride] = useState<
		"account-admin" | "user" | null
	>(null);
	const [botDrafts, setBotDrafts] = useState<Record<string, BotDraft>>(
		() => initial.botDrafts ?? {},
	);

	const setOfflineSim = useCallback(
		(value: boolean) => {
			setOfflineSimState(value);
			save({ offlineSim: value, botDrafts });
		},
		[botDrafts],
	);

	const setBotDraft = useCallback(
		(botId: string, base: BotDraft, patch: Partial<BotDraft>) => {
			setBotDrafts((prev) => {
				const current = prev[botId] ?? base;
				const nextDrafts = {
					...prev,
					[botId]: { ...current, ...patch },
				};
				save({ offlineSim, botDrafts: nextDrafts });
				return nextDrafts;
			});
		},
		[offlineSim],
	);

	const botDraft = useCallback(
		(botId: string, fallback: BotDraft): BotDraft => {
			return botDrafts[botId] ?? fallback;
		},
		[botDrafts],
	);

	const value = useMemo<PrototypeUiState>(
		() => ({
			offlineSim,
			settingsOpen,
			devRoleOverride,
			botDrafts,
			setOfflineSim,
			openSettings: () => setSettingsOpen(true),
			closeSettings: () => setSettingsOpen(false),
			setDevRoleOverride,
			botDraft,
			setBotDraft,
		}),
		[
			botDraft,
			botDrafts,
			devRoleOverride,
			offlineSim,
			setBotDraft,
			setOfflineSim,
			settingsOpen,
		],
	);

	return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function usePrototypeUi() {
	const ctx = useContext(Ctx);
	if (!ctx) throw new Error("usePrototypeUi outside PrototypeProvider");
	return ctx;
}

/** Subscribe to browser online/offline so UI can react when the network returns. */
export function useBrowserOnline(): boolean {
	const [online, setOnline] = useState(
		() => typeof navigator === "undefined" || navigator.onLine,
	);

	useEffect(() => {
		const on = () => setOnline(true);
		const off = () => setOnline(false);
		window.addEventListener("online", on);
		window.addEventListener("offline", off);
		setOnline(navigator.onLine);
		return () => {
			window.removeEventListener("online", on);
			window.removeEventListener("offline", off);
		};
	}, []);

	return online;
}

/** Effective offline: browser offline, disconnected workspace, or DEV simulation. */
export function useEffectiveOffline(connectionDisconnected: boolean): boolean {
	const { offlineSim } = usePrototypeUi();
	const browserOnline = useBrowserOnline();
	return (
		!browserOnline ||
		connectionDisconnected ||
		(import.meta.env.DEV && offlineSim)
	);
}
