import {
	createContext,
	type ReactNode,
	useCallback,
	useContext,
	useEffect,
	useRef,
	useState,
} from "react";
import {
	buildLoginRedirectUrl,
	fetchProvidersInfo,
	readPrincipal,
	refreshForBoot,
	type SessionPrincipal,
	type SessionTokens,
} from "@/lib/session";

export interface SessionState {
	signedIn: boolean;
	principal: SessionPrincipal | null;
	tokens: SessionTokens | null;
}

const SessionContext = createContext<SessionState>({
	signedIn: false,
	principal: null,
	tokens: null,
});

export function useSession(): SessionState {
	return useContext(SessionContext);
}

function redirectToLogin(): void {
	if (typeof window === "undefined") return;
	window.location.replace(
		buildLoginRedirectUrl(window.location.pathname, window.location.search),
	);
}

export function SessionBoot({
	children,
}: {
	children: (state: SessionState) => ReactNode;
}) {
	const [state, setState] = useState<SessionState | null>(null);
	const [phase, setPhase] = useState<
		"loading" | "retrying" | "unavailable" | "redirecting"
	>("loading");
	const cancelBoot = useRef<(() => void) | null>(null);

	const startBoot = useCallback(() => {
		cancelBoot.current?.();
		let cancelled = false;
		const abort = new AbortController();
		setPhase("loading");
		void (async () => {
			let retryConfigPromise: Promise<
				Awaited<ReturnType<typeof fetchProvidersInfo>>["bootRetry"]
			> | null = null;
			const boot = await refreshForBoot(
				abort.signal,
				() => {
					if (!cancelled) setPhase("retrying");
				},
				() => {
					retryConfigPromise ??= fetchProvidersInfo().then(
						(info) => info.bootRetry,
					);
					return retryConfigPromise;
				},
			);
			if (cancelled || boot.kind === "cancelled") return;
			if (boot.kind === "unavailable") {
				setPhase("unavailable");
				return;
			}
			const tokens = boot.kind === "tokens" ? boot.tokens : null;
			if (!tokens || tokens.provisional) {
				if (cancelled) return;
				setState(null);
				setPhase("redirecting");
				redirectToLogin();
				return;
			}

			let read = await readPrincipal(tokens.accessToken);
			if (cancelled) return;
			if (read.kind === "unavailable") {
				await new Promise((resolve) => setTimeout(resolve, 150));
				if (cancelled) return;
				read = await readPrincipal(tokens.accessToken);
				if (cancelled) return;
			}
			if (read.kind === "unavailable") {
				setPhase("unavailable");
				return;
			}
			const principal = read.kind === "ok" ? read.principal : null;
			if (!principal || principal.provisional) {
				setState(null);
				setPhase("redirecting");
				redirectToLogin();
				return;
			}
			// Ops hat belongs in web-app at /admin, not the member PWA.
			if (principal.role === "super-admin") {
				setState(null);
				setPhase("redirecting");
				window.location.replace("/admin/");
				return;
			}
			setState({
				signedIn: true,
				principal,
				tokens,
			});
		})();
		cancelBoot.current = () => {
			cancelled = true;
			abort.abort();
		};
	}, []);

	useEffect(() => {
		startBoot();
		return () => cancelBoot.current?.();
	}, [startBoot]);

	if (!state && phase === "loading") {
		return (
			<p
				role="status"
				className="flex min-h-dvh items-center justify-center p-6 text-sm text-muted"
			>
				Loading session…
			</p>
		);
	}
	if (!state && phase === "retrying") {
		return (
			<p
				role="status"
				className="flex min-h-dvh items-center justify-center p-6 text-sm text-muted"
			>
				Reconnecting…
			</p>
		);
	}
	if (!state && phase === "unavailable") {
		return (
			<div
				role="alert"
				className="flex min-h-dvh flex-col items-center justify-center p-6 text-sm text-text"
			>
				<p>We could not check your sign-in just now.</p>
				<button
					type="button"
					className="tap-row mt-4 rounded-2xl bg-accent px-5 font-semibold text-on-accent transition active:scale-[0.98]"
					onClick={() => startBoot()}
				>
					Try again
				</button>
			</div>
		);
	}
	if (!state) return null;

	const value: SessionState = state;
	return (
		<SessionContext.Provider value={value}>
			{children(value)}
		</SessionContext.Provider>
	);
}
