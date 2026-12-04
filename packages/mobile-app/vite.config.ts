import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ mode }) => {
	const env = loadEnv(mode, process.cwd(), "VITE_");
	const allowedHosts = env.VITE_ALLOWED_HOSTS?.split(",")
		.map((host) => host.trim())
		.filter(Boolean);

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
		},
		preview: {
			host: "0.0.0.0",
			port: 4176,
		},
	};
});
