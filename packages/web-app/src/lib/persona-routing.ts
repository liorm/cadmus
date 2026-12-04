export type PersonaRole = "user" | "account-admin" | "super-admin";

export function normalizePersonaRole(role: string | undefined): PersonaRole {
	if (role === "super-admin") return "super-admin";
	if (role === "account-admin") return "account-admin";
	return "user";
}

/**
 * Default in-router destination for super-admin ops routes. Non-super-admin
 * roles should hard-redirect to `/app/` in `PersonaRouteGuard`, not rely on this.
 */
export function defaultRouteForRole(_role: string | undefined): string {
	return "/system";
}

/**
 * Strips `/admin` or `/app` basepath prefixes so route-guard checks work on raw
 * router pathnames as well as full browser paths.
 */
function normalizePathname(pathname: string): string {
	let path = pathname.trim() || "/";
	for (const prefix of ["/admin", "/app"]) {
		if (path === prefix) return "/";
		if (path.startsWith(`${prefix}/`)) {
			path = path.slice(prefix.length);
			break;
		}
	}
	if (path.length > 1 && path.endsWith("/")) {
		path = path.slice(0, -1);
	}
	return path;
}

export function isRouteAllowedForRole(
	pathname: string,
	role: string | undefined,
): boolean {
	const path = normalizePathname(pathname);
	const persona = normalizePersonaRole(role);
	if (persona !== "super-admin") return false;
	if (path === "/") return true;
	return path === "/system" || path.startsWith("/system/");
}
