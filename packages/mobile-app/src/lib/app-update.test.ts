import { describe, expect, it, mock } from "bun:test";
import { checkForAppUpdate, isUpdateAvailable } from "./app-update";

describe("isUpdateAvailable", () => {
	it("is true when either signal fires", () => {
		expect(
			isUpdateAvailable({ versionMismatch: false, waitingWorker: false }),
		).toBe(false);
		expect(
			isUpdateAvailable({ versionMismatch: true, waitingWorker: false }),
		).toBe(true);
		expect(
			isUpdateAvailable({ versionMismatch: false, waitingWorker: true }),
		).toBe(true);
	});
});

describe("checkForAppUpdate", () => {
	it("detects a remote buildId mismatch without requiring a SW", async () => {
		const fetchImpl = mock(
			async () =>
				new Response(
					JSON.stringify({
						version: "0.1.0",
						buildId: "remote-build",
						builtAt: "2026-01-01T00:00:00.000Z",
					}),
					{ status: 200, headers: { "Content-Type": "application/json" } },
				),
		) as unknown as typeof fetch;

		const result = await checkForAppUpdate(null, fetchImpl);
		// Client build id comes from Vite define (dev → "dev" in unit tests).
		expect(result.versionMismatch).toBe(true);
		expect(result.waitingWorker).toBe(false);
		expect(fetchImpl).toHaveBeenCalled();
		const call = (fetchImpl as unknown as ReturnType<typeof mock>).mock
			.calls[0] as unknown[];
		expect(call[0]).toBe("/app/version.json");
		expect((call[1] as RequestInit).cache).toBe("no-store");
	});

	it("reports a waiting worker when registration.waiting is set", async () => {
		const fetchImpl = mock(
			async () =>
				new Response(
					JSON.stringify({ version: "0.1.0", buildId: "dev", builtAt: "" }),
					{ status: 200 },
				),
		) as unknown as typeof fetch;

		const registration = {
			waiting: {},
			update: mock(async function update(this: {
				waiting: object | null;
			}) {
				return this;
			}),
		} as unknown as ServiceWorkerRegistration;

		const result = await checkForAppUpdate(registration, fetchImpl);
		expect(result.waitingWorker).toBe(true);
	});
});
