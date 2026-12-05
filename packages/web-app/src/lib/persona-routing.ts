export type PersonaRole = "user" | "account-admin" | "super-admin";

export function normalizePersonaRole(role: string | undefined): PersonaRole {
	if (role === "super-admin") return "super-admin";
	if (role === "account-admin") return "account-admin";
	return "user";
}

/**
 * Default in-router destination for the admin/debug shell. Any authenticated
 * role may browse here; privileged RPCs still refuse without the right grant.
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

/**
 * Ops shell UI routes. Role does not gate navigation — the admin app is also
 * a debug UI, so every signed-in role may stay on `/admin` and see forbidden
 * API states instead of being bounced to `/app`.
 */
export function isRouteAllowedForRole(
	pathname: string,
	_role: string | undefined,
): boolean {
	const path = normalizePathname(pathname);
	if (path === "/") return true;
	return path === "/system" || path.startsWith("/system/");
}
