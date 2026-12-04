import {
	createRootRoute,
	createRoute,
	createRouter,
	Navigate,
	Outlet,
	redirect,
	useNavigate,
	useRouterState,
} from "@tanstack/react-router";
import { useEffect } from "react";
import { AccountResetNotice } from "@/components/AccountResetNotice";
import { CadmusProvider } from "@/context/CadmusContext";
import { ElevationProvider } from "@/context/ElevationContext";
import { useSession } from "@/context/SessionContext";
import {
	defaultRouteForRole,
	isRouteAllowedForRole,
	normalizePersonaRole,
} from "@/lib/persona-routing";
import { SystemAuditPage } from "@/surfaces/super-admin/SystemAuditPage";
import { SystemMetricsPage } from "@/surfaces/super-admin/SystemMetricsPage";
import { SystemTenantDetailPage } from "@/surfaces/super-admin/SystemTenantDetailPage";
import { SystemTenantsPage } from "@/surfaces/super-admin/SystemTenantsPage";

function PersonaRouteGuard() {
	const session = useSession();
	const navigate = useNavigate();
	const pathname = useRouterState({
		select: (state) => state.location.pathname,
	});

	useEffect(() => {
		if (!session.principal) return;
		const role = session.principal.role;
		const persona = normalizePersonaRole(role);
		if (persona !== "super-admin") {
			window.location.replace("/app/");
			return;
		}
		if (pathname === "/" || !isRouteAllowedForRole(pathname, role)) {
			void navigate({
				to: defaultRouteForRole(role),
				replace: true,
			});
		}
	}, [navigate, pathname, session.principal]);

	if (!session.principal) {
		return (
			<div className="flex h-[100dvh] w-full items-center justify-center bg-bg text-xs text-text-muted">
				Loading session…
			</div>
		);
	}

	return <Outlet />;
}

function RootComponent() {
	const session = useSession();
	if (!session.signedIn || !session.tokens || session.principal?.provisional) {
		return null;
	}
	return (
		<CadmusProvider
			key="signed-in"
			sessionMode
			skipTenantSync
			initialConfig={{
				token: session.tokens.accessToken,
				accountId:
					session.principal?.accountId ?? session.tokens.accountId ?? "",
				userId: session.principal?.userId ?? session.tokens.userId ?? "",
			}}
		>
			<ElevationProvider>
				{session.notice ? (
					<AccountResetNotice message={session.notice} />
				) : null}
				<PersonaRouteGuard />
			</ElevationProvider>
		</CadmusProvider>
	);
}

const rootRoute = createRootRoute({
	component: RootComponent,
});

const indexRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/",
	component: function RoleIndexPage() {
		return null;
	},
});

const systemRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/system",
	component: SystemMetricsPage,
});

const systemTenantsRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/system/tenants",
	component: SystemTenantsPage,
});

const systemTenantDetailRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/system/tenants/$accountId",
	component: function SystemTenantDetailRoutePage() {
		const { accountId } = systemTenantDetailRoute.useParams();
		return <SystemTenantDetailPage accountId={accountId} />;
	},
});

const systemAuditRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/system/audit",
	component: SystemAuditPage,
});

/** Unknown `/admin/*` client paths → ops home (PersonaRouteGuard sends `/` → `/system`). */
const unknownAdminRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/$",
	beforeLoad: () => {
		throw redirect({ to: "/", replace: true });
	},
});

const routeTree = rootRoute.addChildren([
	indexRoute,
	systemRoute,
	systemTenantsRoute,
	systemTenantDetailRoute,
	systemAuditRoute,
	unknownAdminRoute,
]);

export const router = createRouter({
	routeTree,
	basepath: "/admin",
	defaultPreload: "intent",
	defaultNotFoundComponent: () => <Navigate to="/" replace />,
});

declare module "@tanstack/react-router" {
	interface Register {
		router: typeof router;
	}
}
