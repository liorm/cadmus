import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { AppUpdateProvider } from "@/context/AppUpdateContext";
import { ConnectionStatusProvider } from "@/context/ConnectionStatusContext";
import { MemberWorkspaceProvider } from "@/context/MemberWorkspaceContext";
import { SessionBoot } from "@/context/SessionContext";
import { PrototypeProvider } from "@/lib/prototype-state";
import { registerMobileServiceWorker } from "@/lib/register-sw";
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
						<ConnectionStatusProvider>
							<AppUpdateProvider>
								<RouterProvider router={router} />
							</AppUpdateProvider>
						</ConnectionStatusProvider>
					</PrototypeProvider>
				</MemberWorkspaceProvider>
			)}
		</SessionBoot>
	</StrictMode>,
);

void registerMobileServiceWorker();
