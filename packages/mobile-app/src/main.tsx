import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { MemberWorkspaceProvider } from "@/context/MemberWorkspaceContext";
import { SessionBoot } from "@/context/SessionContext";
import { postOfflineSnapshotToSw } from "@/lib/offline-cache";
import { PrototypeProvider } from "@/lib/prototype-state";
import { router } from "@/router";
import "@/styles/app.css";

const rootEl = document.getElementById("root");
if (!rootEl) throw new Error("Missing #root");

createRoot(rootEl).render(
	<StrictMode>
		<SessionBoot>
			{() => (
				<MemberWorkspaceProvider>
					<PrototypeProvider>
						<RouterProvider router={router} />
					</PrototypeProvider>
				</MemberWorkspaceProvider>
			)}
		</SessionBoot>
	</StrictMode>,
);

if ("serviceWorker" in navigator) {
	window.addEventListener("load", () => {
		void navigator.serviceWorker
			.register(`${import.meta.env.BASE_URL}sw.js`)
			.then(() => navigator.serviceWorker.ready)
			.then(() => {
				postOfflineSnapshotToSw();
				navigator.serviceWorker.addEventListener("controllerchange", () => {
					postOfflineSnapshotToSw();
				});
			})
			.catch(() => {
				/* best-effort */
			});
	});
}
