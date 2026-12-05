import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type Plugin } from "vite";

const packageDir = path.dirname(fileURLToPath(import.meta.url));

type AppVersionPayload = {
	version: string;
	buildId: string;
	builtAt: string;
};

function resolveAppVersion(): AppVersionPayload {
	const pkg = JSON.parse(
		readFileSync(path.join(packageDir, "package.json"), "utf8"),
	) as { version?: string };
	const version = pkg.version ?? "0.0.0";
	const builtAt =
		process.env.CADMUS_BUILT_AT?.trim() || new Date().toISOString();
	const fromEnv = process.env.CADMUS_BUILD_ID?.trim();
	if (fromEnv) {
		return { version, buildId: fromEnv, builtAt };
	}
	let sha = "unknown";
	try {
		sha = execSync("git rev-parse --short HEAD", {
			cwd: packageDir,
			stdio: ["ignore", "pipe", "ignore"],
			encoding: "utf8",
		}).trim();
	} catch {
		/* non-git CI snapshot */
	}
	const stamp = builtAt.replace(/[-:TZ.]/g, "").slice(0, 14);
	return { version, buildId: `${sha}-${stamp}`, builtAt };
}

/** Injects VITE_APP_* defines and emits `/version.json` (assembled as `/app/version.json`). */
function cadmusAppVersionPlugin(info: AppVersionPayload): Plugin {
	const body = `${JSON.stringify(info, null, "\t")}\n`;
	return {
		name: "cadmus-app-version",
		config() {
			return {
				define: {
					"import.meta.env.VITE_APP_VERSION": JSON.stringify(info.version),
					"import.meta.env.VITE_APP_BUILD_ID": JSON.stringify(info.buildId),
					"import.meta.env.VITE_APP_BUILT_AT": JSON.stringify(info.builtAt),
				},
			};
		},
		configureServer(server) {
			server.middlewares.use((req, res, next) => {
				const url = req.url?.split("?")[0] ?? "";
				if (url === "/app/version.json" || url === "/version.json") {
					res.statusCode = 200;
					res.setHeader("Content-Type", "application/json; charset=utf-8");
					res.setHeader("Cache-Control", "no-store");
					res.end(body);
					return;
				}
				next();
			});
		},
		generateBundle() {
			this.emitFile({
				type: "asset",
				fileName: "version.json",
				source: body,
			});
		},
	};
}

export default defineConfig(({ mode }) => {
	const env = loadEnv(mode, process.cwd(), "VITE_");
	const allowedHosts = env.VITE_ALLOWED_HOSTS?.split(",")
		.map((host) => host.trim())
		.filter(Boolean);
	const appVersion = resolveAppVersion();

	return {
		base: "/app/",
		plugins: [
			{
				name: "redirect-root-to-app",
				configureServer(server) {
					server.middlewares.use((req, res, next) => {
						if (req.url === "/" || req.url?.startsWith("/?")) {
							const query = req.url.slice(1);
							res.statusCode = 302;
							res.setHeader("Location", `/app/${query}`);
							res.end();
							return;
						}
						next();
					});
				},
			},
			cadmusAppVersionPlugin(appVersion),
			react(),
			tailwindcss(),
		],
		resolve: {
			alias: {
				"@": path.resolve(__dirname, "src"),
			},
		},
		build: {
			outDir: "dist",
			emptyOutDir: true,
		},
		server: {
			host: "0.0.0.0",
			port: 5176,
			// Allow MagicDNS / Tailscale hostnames when opening from a phone.
			...(allowedHosts?.length ? { allowedHosts } : { allowedHosts: true }),
			proxy: {
				"^/(health|protocol/schema|ws|events|rpc|api(?:/.*)?|auth(?:/.*)?|tools-env(?:/.*)?)":
					{
						target: "http://localhost:8787",
						ws: true,
					},
				"^/(?:login|sign-in)(?:/.*)?$": {
					target: "http://localhost:5175",
				},
				"^/admin(?:/.*)?$": {
					target: "http://localhost:5174",
				},
			},
		},
		preview: {
			host: "0.0.0.0",
			port: 4176,
		},
	};
});
