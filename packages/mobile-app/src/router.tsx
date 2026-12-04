import {
	createRootRoute,
	createRoute,
	createRouter,
	Navigate,
	Outlet,
	redirect,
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

/**
 * Catch-all under `/app`: unknown client paths (e.g. legacy `/app/bot/:id`)
 * replace-navigate to the member home instead of TanStack's "Not Found".
 * Worker already SPA-serves `/app/index.html` for these URLs.
 */
const unknownAppRoute = createRoute({
	getParentRoute: () => appRoute,
	path: "/$",
	beforeLoad: () => {
		throw redirect({ to: "/", replace: true });
	},
});

const routeTree = rootRoute.addChildren([
	appRoute.addChildren([botsIndexRoute, botStreamRoute, unknownAppRoute]),
]);

export const router = createRouter({
	routeTree,
	basepath: "/app",
	defaultPreload: "intent",
	defaultNotFoundComponent: () => <Navigate to="/" replace />,
});

declare module "@tanstack/react-router" {
	interface Register {
		router: typeof router;
	}
}
