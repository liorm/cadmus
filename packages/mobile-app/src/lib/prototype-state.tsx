import {
	createContext,
	type ReactNode,
	useCallback,
	useContext,
	useMemo,
	useState,
} from "react";
import { botById, HATS, type Role, STREAMS } from "@/lib/mock-data";
import { cacheLastStream, postOfflineSnapshotToSw } from "@/lib/offline-cache";

export type BotDraft = {
	name: string;
	hue: string;
};

type PrototypeState = {
	signedIn: boolean;
	role: Role;
	accountName: string;
	offline: boolean;
	lastOpenedBotId: string | null;
	settingsOpen: boolean;
	signInAs: (role: Role) => void;
	signOut: () => void;
	setRole: (role: Role) => void;
	setOffline: (value: boolean) => void;
	setLastOpenedBotId: (id: string | null) => void;
	openSettings: () => void;
	closeSettings: () => void;
	botDraft: (botId: string) => BotDraft;
	setBotDraft: (botId: string, patch: Partial<BotDraft>) => void;
};

const Ctx = createContext<PrototypeState | null>(null);

const STORAGE_KEY = "cadmus.mobile-proto.v1";

type Persisted = {
	signedIn: boolean;
	role: Role;
	offline: boolean;
	lastOpenedBotId: string | null;
	botDrafts?: Record<string, BotDraft>;
};

function load(): Persisted {
	try {
		const raw = localStorage.getItem(STORAGE_KEY);
		if (!raw) {
			return {
				signedIn: false,
				role: "account-admin",
				offline: false,
				lastOpenedBotId: "bot_atlas",
				botDrafts: {},
			};
		}
		return JSON.parse(raw) as Persisted;
	} catch {
		return {
			signedIn: false,
			role: "account-admin",
			offline: false,
			lastOpenedBotId: "bot_atlas",
			botDrafts: {},
		};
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
	const [signedIn, setSignedIn] = useState(initial.signedIn);
	const [role, setRoleState] = useState<Role>(initial.role);
	const [offline, setOfflineState] = useState(initial.offline);
	const [lastOpenedBotId, setLastOpenedBotIdState] = useState<string | null>(
		initial.lastOpenedBotId,
	);
	const [settingsOpen, setSettingsOpen] = useState(false);
	const [botDrafts, setBotDrafts] = useState<Record<string, BotDraft>>(
		() => initial.botDrafts ?? {},
	);

	const persist = useCallback(
		(patch: Partial<Persisted>) => {
			const next: Persisted = {
				signedIn,
				role,
				offline,
				lastOpenedBotId,
				botDrafts,
				...patch,
			};
			save(next);
		},
		[botDrafts, lastOpenedBotId, offline, role, signedIn],
	);

	const signInAs = useCallback(
		(nextRole: Role) => {
			setSignedIn(true);
			setRoleState(nextRole);
			persist({ signedIn: true, role: nextRole });
		},
		[persist],
	);

	const signOut = useCallback(() => {
		setSignedIn(false);
		setSettingsOpen(false);
		persist({ signedIn: false });
	}, [persist]);

	const setRole = useCallback(
		(next: Role) => {
			setRoleState(next);
			persist({ role: next });
		},
		[persist],
	);

	const setOffline = useCallback(
		(value: boolean) => {
			setOfflineState(value);
			persist({ offline: value });
		},
		[persist],
	);

	const setLastOpenedBotId = useCallback(
		(id: string | null) => {
			setLastOpenedBotIdState(id);
			persist({ lastOpenedBotId: id });
			if (id && !offline) {
				cacheLastStream(id, STREAMS[id] ?? []);
				postOfflineSnapshotToSw();
			}
		},
		[offline, persist],
	);

	const botDraft = useCallback(
		(botId: string): BotDraft => {
			const base = botById(botId);
			const override = botDrafts[botId];
			return {
				name: override?.name ?? base?.name ?? "Bot",
				hue: override?.hue ?? base?.hue ?? "#e5a93c",
			};
		},
		[botDrafts],
	);

	const setBotDraft = useCallback(
		(botId: string, patch: Partial<BotDraft>) => {
			setBotDrafts((prev) => {
				const base = botById(botId);
				const current = prev[botId] ?? {
					name: base?.name ?? "Bot",
					hue: base?.hue ?? "#e5a93c",
				};
				const nextDrafts = {
					...prev,
					[botId]: { ...current, ...patch },
				};
				persist({ botDrafts: nextDrafts });
				return nextDrafts;
			});
		},
		[persist],
	);

	const accountName =
		HATS.find((h) => h.role === role)?.accountName ?? "Northwind Labs";

	const value = useMemo<PrototypeState>(
		() => ({
			signedIn,
			role,
			accountName,
			offline,
			lastOpenedBotId,
			settingsOpen,
			signInAs,
			signOut,
			setRole,
			setOffline,
			setLastOpenedBotId,
			openSettings: () => setSettingsOpen(true),
			closeSettings: () => setSettingsOpen(false),
			botDraft,
			setBotDraft,
		}),
		[
			accountName,
			botDraft,
			lastOpenedBotId,
			offline,
			role,
			setBotDraft,
			setLastOpenedBotId,
			setOffline,
			setRole,
			settingsOpen,
			signInAs,
			signOut,
			signedIn,
		],
	);

	return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function usePrototype() {
	const ctx = useContext(Ctx);
	if (!ctx) throw new Error("usePrototype outside provider");
	return ctx;
}
