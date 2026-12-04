import { describe, expect, it } from "bun:test";
import {
	createMemoryHistory,
	createRootRoute,
	createRoute,
	createRouter,
	isRedirect,
	redirect,
} from "@tanstack/react-router";

/**
 * Mirrors packages/mobile-app/src/router.tsx route shape (without React
 * components) so unknown `/app/*` paths stay covered by a unit test.
 */
function buildTestRouter(initialPath: string) {
	const rootRoute = createRootRoute({});
	const appRoute = createRoute({
		getParentRoute: () => rootRoute,
		id: "app",
	});
	const botsIndexRoute = createRoute({
		getParentRoute: () => appRoute,
		path: "/",
	});
	const botStreamRoute = createRoute({
		getParentRoute: () => appRoute,
		path: "/bots/$botId",
	});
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
	const history = createMemoryHistory({ initialEntries: [initialPath] });
	return createRouter({
		routeTree,
		history,
		basepath: "/app",
	});
}

describe("mobile-app unknown /app route fallback", () => {
	it("matches legacy /app/bot/:id on the catch-all and redirects to /", async () => {
		const router = buildTestRouter("/app/bot/team-leader");
		const [, , leaf] = router.getMatchedRoutes(
			router.state.location.pathname,
		);
		expect(leaf?.fullPath).toBe("/$");
		expect(leaf?.id).toBe("/app/$");

		let thrown: unknown;
		try {
			await leaf?.options.beforeLoad?.({
				params: { _splat: "bot/team-leader", "*": "bot/team-leader" },
			} as never);
		} catch (error) {
			thrown = error;
		}
		expect(isRedirect(thrown)).toBe(true);
		expect(
			thrown && typeof thrown === "object" && "options" in thrown
				? (thrown as { options: Record<string, unknown> }).options
				: null,
		).toMatchObject({ to: "/", replace: true });
	});

	it("still matches known /app/bots/:id routes", () => {
		const router = buildTestRouter("/app/bots/atlas");
		const [, , leaf] = router.getMatchedRoutes(
			router.state.location.pathname,
		);
		expect(leaf?.fullPath).toBe("/bots/$botId");
	});

	it("still matches /app home", () => {
		const router = buildTestRouter("/app/");
		const [, , leaf] = router.getMatchedRoutes(
			router.state.location.pathname,
		);
		expect(leaf?.fullPath).toBe("/");
	});
});
