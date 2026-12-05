/**
 * Assembles independent web build artifacts into `./dist/web` for Cloudflare
 * Workers Static Assets (`wrangler.jsonc`).
 *
 * Layout (issue #52 M2 hard cutover):
 *   dist/web/_headers
 *   dist/web/login/index.html     ← @cadmus/login-app
 *   dist/web/login/assets/*
 *   dist/web/app/index.html       ← @cadmus/mobile-app (member + account-admin)
 *   dist/web/app/assets/*
 *   dist/web/admin/index.html     ← @cadmus/web-app (super-admin ops)
 *   dist/web/admin/assets/*
 */
import {
	copyFileSync,
	cpSync,
	existsSync,
	mkdirSync,
	readFileSync,
	rmSync,
} from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const loginDist = resolve(root, "packages/login-app/dist");
const mobileDist = resolve(root, "packages/mobile-app/dist");
const adminDist = resolve(root, "packages/web-app/dist");
const headersSrc = resolve(root, "packages/web-app/public/_headers");
const outDir = resolve(root, "dist/web");

if (!existsSync(resolve(loginDist, "index.html"))) {
	throw new Error(
		"Missing packages/login-app/dist/index.html. Run `bun run login-app:build` first.",
	);
}
if (!existsSync(resolve(mobileDist, "index.html"))) {
	throw new Error(
		"Missing packages/mobile-app/dist/index.html. Run `bun run mobile-app:build` first.",
	);
}
if (!existsSync(resolve(adminDist, "index.html"))) {
	throw new Error(
		"Missing packages/web-app/dist/index.html. Run `bun run web-app:build` first.",
	);
}

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

cpSync(loginDist, resolve(outDir, "login"), { recursive: true });
cpSync(mobileDist, resolve(outDir, "app"), { recursive: true });
cpSync(adminDist, resolve(outDir, "admin"), { recursive: true });

// Keep a single canonical _headers at the root of the assets directory.
rmSync(resolve(outDir, "app/_headers"), { force: true });
rmSync(resolve(outDir, "admin/_headers"), { force: true });
copyFileSync(headersSrc, resolve(outDir, "_headers"));

const loginHtml = readFileSync(resolve(outDir, "login/index.html"), "utf8");
const appHtml = readFileSync(resolve(outDir, "app/index.html"), "utf8");
const adminHtml = readFileSync(resolve(outDir, "admin/index.html"), "utf8");

if (
	loginHtml.includes("/app/assets/") ||
	loginHtml.includes("/admin/assets/")
) {
	throw new Error("Login artifact must not reference /app or /admin assets/");
}
if (!loginHtml.includes("/login/assets/")) {
	throw new Error("Login artifact must load assets from /login/assets/");
}
if (appHtml.includes("/login/assets/") || appHtml.includes("/admin/assets/")) {
	throw new Error(
		"App (mobile) artifact must not reference /login or /admin assets/",
	);
}
if (!appHtml.includes("/app/assets/")) {
	throw new Error("App (mobile) artifact must load assets from /app/assets/");
}
if (!existsSync(resolve(outDir, "app/version.json"))) {
	throw new Error(
		"App (mobile) artifact must include version.json for PWA update checks.",
	);
}
if (!existsSync(resolve(outDir, "app/sw.js"))) {
	throw new Error("App (mobile) artifact must include sw.js.");
}
if (
	adminHtml.includes("/login/assets/") ||
	adminHtml.includes("/app/assets/")
) {
	throw new Error("Admin artifact must not reference /login or /app assets/");
}
if (!adminHtml.includes("/admin/assets/")) {
	throw new Error("Admin artifact must load assets from /admin/assets/");
}

process.stdout.write("Assembled dist/web (login + app + admin).\n");
