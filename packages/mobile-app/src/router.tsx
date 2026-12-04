import {
	createRootRoute,
	createRoute,
	createRouter,
	Outlet,
	redirect,
} from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { LoginScreen } from "@/components/LoginScreen";
import { PrototypeDock } from "@/components/PrototypeDock";
import { CadmusStubProvider } from "@/context/CadmusStubContext";
import { PrototypeProvider } from "@/lib/prototype-state";

const STORAGE_KEY = "cadmus.mobile-proto.v1";

function isSignedIn(): boolean {
	try {
		const raw = localStorage.getItem(STORAGE_KEY);
		if (!raw) return false;
		return Boolean((JSON.parse(raw) as { signedIn?: boolean }).signedIn);
	} catch {
		return false;
	}
}

function RootLayout() {
	return (
		<CadmusStubProvider>
			<PrototypeProvider>
				<Outlet />
				<PrototypeDock />
			</PrototypeProvider>
		</CadmusStubProvider>
	);
}

const rootRoute = createRootRoute({
	component: RootLayout,
});

const loginRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/login",
	beforeLoad: () => {
		if (isSignedIn()) {
			throw redirect({ to: "/" });
		}
	},
	component: LoginScreen,
});

const appRoute = createRoute({
	getParentRoute: () => rootRoute,
	id: "app",
	beforeLoad: () => {
		if (!isSignedIn()) {
			throw redirect({ to: "/login" });
		}
	},
	component: AppShell,
});

const botsIndexRoute = createRoute({
	getParentRoute: () => appRoute,
	path: "/",
});

const botStreamRoute = createRoute({
	getParentRoute: () => appRoute,
	path: "/bots/$botId",
});

const routeTree = rootRoute.addChildren([
	loginRoute,
	appRoute.addChildren([botsIndexRoute, botStreamRoute]),
]);

export const router = createRouter({
	routeTree,
	basepath: "/app",
	defaultPreload: "intent",
});

declare module "@tanstack/react-router" {
	interface Register {
		router: typeof router;
	}
}
