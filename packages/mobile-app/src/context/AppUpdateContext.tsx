import {
	createContext,
	type ReactNode,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { useConnectionStatus } from "@/context/ConnectionStatusContext";
import {
	activateWaitingWorkerAndReload,
	checkForAppUpdate,
	isUpdateAvailable,
} from "@/lib/app-update";
import { APP_UPDATE_CHECK_INTERVAL_MS } from "@/lib/app-version";
import { getMobileSwRegistration } from "@/lib/register-sw";

export type AppUpdateUi = {
	updateAvailable: boolean;
	reloading: boolean;
	checkNow: () => Promise<void>;
	reloadToUpdate: () => Promise<void>;
};

const Ctx = createContext<AppUpdateUi | null>(null);

/**
 * Watches version.json + the service worker registration for updates.
 * Checks on PWA resume / reconnect (via ConnectionStatusProvider) and on a
 * foreground interval. Applying the update is user-gated (Reload).
 */
export function AppUpdateProvider({ children }: { children: ReactNode }) {
	const { browserOnline, rawOffline, appActive } = useConnectionStatus();
	const [updateAvailable, setUpdateAvailable] = useState(false);
	const [reloading, setReloading] = useState(false);
	const wasActiveRef = useRef(appActive);
	const wasOfflineRef = useRef(rawOffline);
	const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
	const listeningRef = useRef(false);

	const checkNow = useCallback(async () => {
		if (!browserOnline) return;
		const registration = await getMobileSwRegistration();
		registrationRef.current = registration;

		if (registration && !listeningRef.current) {
			listeningRef.current = true;
			if (registration.waiting) setUpdateAvailable(true);
			registration.addEventListener("updatefound", () => {
				const installing = registration.installing;
				if (!installing) return;
				installing.addEventListener("statechange", () => {
					if (
						installing.state === "installed" &&
						navigator.serviceWorker.controller
					) {
						setUpdateAvailable(true);
					}
				});
			});
		}

		const result = await checkForAppUpdate(registration);
		if (isUpdateAvailable(result)) setUpdateAvailable(true);
	}, [browserOnline]);

	const reloadToUpdate = useCallback(async () => {
		if (reloading) return;
		setReloading(true);
		try {
			const registration =
				registrationRef.current ?? (await getMobileSwRegistration());
			await activateWaitingWorkerAndReload(registration);
		} catch {
			setReloading(false);
			window.location.reload();
		}
	}, [reloading]);

	// Resume / reconnect probes.
	useEffect(() => {
		const resumed = appActive && !wasActiveRef.current;
		wasActiveRef.current = appActive;

		const reconnected = !rawOffline && wasOfflineRef.current;
		wasOfflineRef.current = rawOffline;

		if (!appActive || !browserOnline) return;
		if (resumed || reconnected) {
			void checkNow();
		}
	}, [appActive, browserOnline, rawOffline, checkNow]);

	// Initial + periodic checks while the app is foregrounded and online.
	useEffect(() => {
		if (!appActive || !browserOnline) return;
		void checkNow();
		const id = window.setInterval(() => {
			void checkNow();
		}, APP_UPDATE_CHECK_INTERVAL_MS);
		return () => window.clearInterval(id);
	}, [appActive, browserOnline, checkNow]);

	const value = useMemo<AppUpdateUi>(
		() => ({
			updateAvailable,
			reloading,
			checkNow,
			reloadToUpdate,
		}),
		[updateAvailable, reloading, checkNow, reloadToUpdate],
	);

	return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAppUpdate(): AppUpdateUi {
	const ctx = useContext(Ctx);
	if (!ctx) {
		throw new Error("useAppUpdate outside AppUpdateProvider");
	}
	return ctx;
}
