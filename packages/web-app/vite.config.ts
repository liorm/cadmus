import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";
import istanbul from "vite-plugin-istanbul";

const coverage = process.env.CADMUS_COVERAGE === "1";

export default defineConfig(({ mode }) => {
	const env = loadEnv(mode, process.cwd(), "VITE_");
	const allowedHosts = env.VITE_ALLOWED_HOSTS?.split(",")
		.map((host) => host.trim())
		.filter(Boolean);

	return {
		base: "/admin/",
		plugins: [
			{
				name: "redirect-root-to-admin",
				configureServer(server) {
					server.middlewares.use((req, res, next) => {
						if (req.url === "/" || req.url?.startsWith("/?")) {
							const query = req.url.slice(1);
							res.statusCode = 302;
							res.setHeader("Location", `/admin/${query}`);
							res.end();
							return;
						}
						next();
					});
				},
			},
			react(),
			tailwindcss(),
			...(coverage
				? [
						istanbul({
							cwd: path.resolve(__dirname),
							include: ["src/**"],
							exclude: ["**/*.test.ts", "tests/**", "node_modules/**"],
							extension: [".ts", ".tsx"],
							requireEnv: false,
							forceBuildInstrument: true,
							checkProd: false,
						}),
					]
				: []),
		],
		resolve: {
			alias: {
				"@": path.resolve(__dirname, "src"),
			},
		},
		build: {
			outDir: "dist",
			emptyOutDir: true,
			sourcemap: coverage,
		},
		server: {
			port: 5174,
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
				"^/app(?:/.*)?$": {
					target: "http://localhost:5176",
				},
			},
		},
	};
});
