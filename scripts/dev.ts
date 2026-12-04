/**
 * Starts the local worker only when `.dev.vars` enables dev-password login.
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
	DEV_VARS_FILE,
	detectTailscaleDevHost,
	devLoginProblems,
	mergeAllowedHosts,
	parseDevVars,
} from "./dev-login.ts";

const rootDir = join(dirname(fileURLToPath(import.meta.url)), "..");
const bunBin = process.execPath;

function readVars(): string | null {
	try {
		return readFileSync(join(rootDir, DEV_VARS_FILE), "utf8");
	} catch {
		return null;
	}
}

// Auto-bootstrap default local dev credentials if `.dev.vars` is missing or incomplete.
if (devLoginProblems(readVars()).length > 0) {
	const setup = spawnSync(bunBin, ["scripts/setup-dev.ts", "--default"], {
		cwd: rootDir,
		stdio: "inherit",
	});
	if (setup.status !== 0) {
		process.exit(setup.status ?? 1);
	}
}

// Ensure any active Tailscale hostname is allowlisted in CADMUS_DEV_ALLOWED_HOSTS
// so dev-password login works over Tailscale HTTPS (`*.ts.net`).
const tsHost = detectTailscaleDevHost();
const currentVarsText = readVars();
if (tsHost && currentVarsText !== null) {
	const parsed = parseDevVars(currentVarsText);
	const currentAllowed = parsed.get("CADMUS_DEV_ALLOWED_HOSTS");
	const merged = mergeAllowedHosts(currentAllowed, tsHost);
	if (merged !== (currentAllowed ?? "")) {
		const lines = currentVarsText
			.split("\n")
			.filter((line) => !line.trim().startsWith("CADMUS_DEV_ALLOWED_HOSTS="))
			.join("\n")
			.replace(/\n+$/, "");
		writeFileSync(
			join(rootDir, DEV_VARS_FILE),
			`${lines}${lines ? "\n" : ""}CADMUS_DEV_ALLOWED_HOSTS=${merged}\n`,
		);
	}
}

// Ensure `dist/web` exists for `wrangler dev` assets binding.
if (!existsSync(join(rootDir, "dist", "web", "index.html"))) {
	const build = spawnSync(bunBin, ["run", "web:build"], {
		cwd: rootDir,
		stdio: "inherit",
	});
	if (build.status !== 0) {
		process.exit(build.status ?? 1);
	}
}

const wrangler = join(rootDir, "node_modules", ".bin", "wrangler");

const children = [
	spawn(wrangler, ["dev", "--var", "CADMUS_DEPLOY_ENV:development"], {
		cwd: rootDir,
		stdio: "inherit",
	}),
	spawn(bunBin, ["run", "--cwd", "packages/web-app", "dev"], {
		cwd: rootDir,
		stdio: "inherit",
	}),
	spawn(bunBin, ["run", "--cwd", "packages/mobile-app", "dev"], {
		cwd: rootDir,
		stdio: "inherit",
	}),
	spawn(bunBin, ["run", "--cwd", "packages/login-app", "dev"], {
		cwd: rootDir,
		stdio: "inherit",
	}),
];

let exiting = false;
function shutdown(code = 0) {
	if (exiting) return;
	exiting = true;
	for (const child of children) {
		if (!child.killed) {
			child.kill("SIGTERM");
		}
	}
	process.exit(code);
}

for (const signal of ["SIGINT", "SIGTERM"] as const) {
	process.on(signal, () => shutdown(0));
}

for (const child of children) {
	child.on("exit", (code, signal) => {
		if (exiting) return;
		if (signal) {
			shutdown(1);
			return;
		}
		shutdown(code ?? 1);
	});
}
