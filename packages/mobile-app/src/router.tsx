import {
	createRootRoute,
	createRoute,
	createRouter,
	Outlet,
} from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { PrototypeDock } from "@/components/PrototypeDock";

function RootLayout() {
	return (
		<>
			<Outlet />
			{import.meta.env.DEV ? <PrototypeDock /> : null}
		</>
	);
}

const rootRoute = createRootRoute({
	component: RootLayout,
});

const appRoute = createRoute({
	getParentRoute: () => rootRoute,
	id: "app",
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
