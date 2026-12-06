export type PersonaRole = "user" | "account-admin" | "super-admin";

export function normalizePersonaRole(role: string | undefined): PersonaRole {
	if (role === "super-admin") return "super-admin";
	if (role === "account-admin") return "account-admin";
	return "user";
}

/**
 * Default in-router destination for the active hat. The old `/admin` web-app is
 * the multi-persona debug shell: each role lands on its own surface.
 */
export function defaultRouteForRole(role: string | undefined): string {
	const persona = normalizePersonaRole(role);
	if (persona === "super-admin") return "/system";
	if (persona === "account-admin") return "/admin";
	return "/bots";
}

/**
 * Top-level segments that live under the `/admin` mount (browser paths).
 * Used to strip the mount once without collapsing the account-admin router
 * namespace (`/admin`, `/admin/members`, …) into `/`.
 */
const ADMIN_MOUNT_CHILDREN = new Set([
	"bots",
	"bot",
	"schedules",
	"envs",
	"skills",
	"search",
	"system",
	"admin",
]);

/**
 * Normalizes router pathnames and full browser paths under `/admin` or legacy
 * `/app` so persona checks share one table.
 *
 * Examples:
 * - `/bots` → `/bots` (router)
 * - `/admin/bots` → `/bots` (browser mount + user surface)
 * - `/admin` → `/admin` (account-admin home; not the mount root)
 * - `/admin/admin/members` → `/admin/members` (browser + account-admin)
 * - `/admin/members` → `/admin/members` (router account-admin)
 */
export function normalizePathname(pathname: string): string {
	let path = pathname.trim() || "/";
	if (path === "/app" || path === "/app/") return "/";
	if (path.startsWith("/app/")) {
		path = path.slice("/app".length) || "/";
	}
	if (path.startsWith("/admin/")) {
		const rest = path.slice("/admin/".length);
		const first = rest.split("/")[0] ?? "";
		if (ADMIN_MOUNT_CHILDREN.has(first)) {
			path = `/${rest}`;
		}
	}
	if (path.length > 1 && path.endsWith("/")) {
		path = path.slice(0, -1);
	}
	return path || "/";
}

/**
 * Persona surfaces inside the debug shell. Wrong-role deep links redirect to
 * that role's home — never bounce the browser out to `/app` (the member PWA).
 */
export function isRouteAllowedForRole(
	pathname: string,
	role: string | undefined,
): boolean {
	const path = normalizePathname(pathname);
	if (path === "/") return true;
	const persona = normalizePersonaRole(role);
	if (persona === "super-admin") {
		return path === "/system" || path.startsWith("/system/");
	}
	if (persona === "account-admin") {
		return path === "/admin" || path.startsWith("/admin/");
	}
	return (
		path === "/bots" ||
		path.startsWith("/bot/") ||
		path === "/schedules" ||
		path === "/envs" ||
		path === "/skills" ||
		path === "/search"
	);
}
