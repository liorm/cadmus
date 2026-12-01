import type {
	AccountCredentialsTestResult,
	CredentialSummary,
	ModelInfo,
	OAuthFlowRecord,
	OAuthProviderInfo,
	ServerEvent,
} from "@cadmus/contract/types";
import {
	AlertCircle,
	Check,
	CheckCircle2,
	Copy,
	ExternalLink,
	FlaskConical,
	KeyRound,
	Loader2,
	Search,
	Trash2,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { AddEntityDialog } from "@/components/chrome/AddEntityDialog";
import { LoadGate } from "@/components/Skeleton";
import { useCadmus } from "@/context/CadmusContext";
import { useElevation } from "@/context/ElevationContext";
import { useScopedResource } from "@/hooks/useScopedResource";
import { groupModelsForSelect } from "@/lib/model-select";
import { AccountAdminShell } from "@/surfaces/account-admin/AccountAdminShell";

const KNOWN_PROVIDERS = [
	{ id: "xai", name: "xAI (Grok)", oauth: true },
	{ id: "anthropic", name: "Anthropic (Claude)", oauth: true },
	{ id: "openai", name: "OpenAI", oauth: true },
	{ id: "google", name: "Google Gemini", oauth: false },
	{ id: "groq", name: "Groq", oauth: false },
	{ id: "openrouter", name: "OpenRouter", oauth: true },
	{ id: "deepseek", name: "DeepSeek", oauth: false },
];

const PENDING_OAUTH_KEY = "cadmus:pending-oauth-flow";

export function AdminProvidersPage() {
	const { client, subscribeEvents } = useCadmus();
	const { runProtected } = useElevation();

	const [keys, setKeys] = useState<Record<string, string>>({});
	const [modelFilter, setModelFilter] = useState<"available" | "all">(
		"available",
	);
	const [testing, setTesting] = useState<Record<string, boolean>>({});
	const [testResults, setTestResults] = useState<
		Record<string, AccountCredentialsTestResult>
	>({});
	const [flow, setFlow] = useState<OAuthFlowRecord | null>(null);
	const [startingOAuth, setStartingOAuth] = useState<string | null>(null);
	const [copiedOAuth, setCopiedOAuth] = useState<"code" | "url" | null>(null);
	const [prompt, setPrompt] = useState("");
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [note, setNote] = useState<string | null>(null);
	const [modelQuery, setModelQuery] = useState("");
	const [showAllModels, setShowAllModels] = useState(false);

	const loaded = useScopedResource("admin-providers", async () => {
		const [creds, oauth, modelsRes] = await Promise.all([
			client.callRpc<{ credentials?: CredentialSummary[] }>(
				"account.credentials.list",
			),
			client.callRpc<{ providers?: OAuthProviderInfo[] }>(
				"account.credentials.oauth.providers",
			),
			client.callRpc<{ models?: ModelInfo[] }>("account.models.list"),
		]);
		if (!creds.ok || !oauth.ok || !modelsRes.ok) {
			throw new Error(
				creds.error?.message ??
					oauth.error?.message ??
					modelsRes.error?.message ??
					"Could not load AI providers",
			);
		}
		return {
			credentials: creds.result?.credentials ?? [],
			oauthProviders: oauth.result?.providers ?? [],
			models: modelsRes.result?.models ?? [],
		};
	});

	const retry = loaded.retry;

	useEffect(() => {
		return subscribeEvents((event: ServerEvent) => {
			if (event.type === "account.credentials.oauth.event") {
				setFlow((curr) =>
					curr && event.payload.flowId === curr.flowId ? event.payload : curr,
				);
				if (event.payload.status === "completed") retry();
			}
			if (
				event.type === "account.event" &&
				(event.payload.action === "credential.set" ||
					event.payload.action === "credential.deleted")
			) {
				retry();
			}
		});
	}, [retry, subscribeEvents]);

	useEffect(() => {
		const params = new URLSearchParams(window.location.search);
		const code = params.get("code")?.trim();
		if (!code) return;
		const rawPending = window.localStorage.getItem(PENDING_OAUTH_KEY);
		if (!rawPending) return;
		let pending: { flowId?: string; providerId?: string } | null = null;
		try {
			pending = JSON.parse(rawPending) as {
				flowId?: string;
				providerId?: string;
			};
		} catch {
			window.localStorage.removeItem(PENDING_OAUTH_KEY);
			return;
		}
		const flowId = pending?.flowId;
		if (!flowId) return;
		const callbackUrl = window.location.href;
		window.localStorage.removeItem(PENDING_OAUTH_KEY);
		window.history.replaceState(
			{},
			"",
			`${window.location.pathname}${window.location.hash}`,
		);
		setFlow({
			flowId,
			providerId: pending?.providerId ?? "openrouter",
			flowType: "browser_code",
			status: "progress",
			updatedAt: Date.now(),
			message: "Completing sign-in…",
		});
		setBusy(true);
		void client
			.callRpc<{ flow?: OAuthFlowRecord }>("account.credentials.oauth.submit", {
				flowId,
				input: callbackUrl,
			})
			.then((res) => {
				if (!res.ok) {
					const msg = res.error?.message ?? "Could not complete OAuth sign-in.";
					setError(msg);
					setFlow((curr) =>
						curr && curr.flowId === flowId
							? {
									...curr,
									status: "failed",
									message: msg,
									error: { code: "oauth_failed", message: msg },
								}
							: curr,
					);
					return;
				}
				if (res.result?.flow) {
					setFlow(res.result.flow);
					if (res.result.flow.status === "completed") retry();
				}
			})
			.finally(() => setBusy(false));
	}, [client, retry]);

	useEffect(() => {
		if (!flow || ["completed", "failed", "cancelled"].includes(flow.status)) {
			return;
		}
		const timer = setInterval(() => {
			void client
				.callRpc<{ flow?: OAuthFlowRecord }>(
					"account.credentials.oauth.status",
					{ flowId: flow.flowId },
				)
				.then((res) => {
					if (res.result?.flow) {
						setFlow(res.result.flow);
						if (res.result.flow.status === "completed") retry();
					}
				});
		}, 2000);
		return () => clearInterval(timer);
	}, [client, flow, retry]);

	const credentials = loaded.data?.credentials ?? [];
	const oauthProviders = loaded.data?.oauthProviders ?? [];
	const models = loaded.data?.models ?? [];

	const availableModels = useMemo(
		() =>
			models.filter(
				(m) =>
					Boolean(m.credentialConfigured ?? m.authenticated) ||
					credentials.some((c) => c.providerId === m.provider),
			),
		[models, credentials],
	);
	const scopedModels = modelFilter === "available" ? availableModels : models;

	const groupedModels = useMemo(
		() =>
			groupModelsForSelect(scopedModels, {
				query: modelQuery,
				showAll: showAllModels,
			}),
		[scopedModels, modelQuery, showAllModels],
	);

	const providerIds = Array.from(
		new Set([
			...KNOWN_PROVIDERS.map((p) => p.id),
			...oauthProviders.map((p) => p.providerId),
		]),
	);

	async function handleSaveKey(providerId: string) {
		const apiKey = keys[providerId]?.trim();
		if (!apiKey) return;
		setError(null);
		setNote(null);
		await runProtected(
			`save ${providerId} API key`,
			`Encrypts and stores a BYOK credential for ${providerId} across this account.`,
			async () => {
				setBusy(true);
				const res = await client.callRpc("account.credentials.set", {
					providerId,
					credential: { type: "api_key", apiKey },
				});
				setBusy(false);
				if (!res.ok) {
					setError(res.error?.message ?? "Could not save API key.");
					return;
				}
				setKeys((prev) => ({ ...prev, [providerId]: "" }));
				setTestResults((prev) => {
					const next = { ...prev };
					delete next[providerId];
					return next;
				});
				setNote(`API key saved for ${providerId}.`);
				retry();
			},
		);
	}

	async function handleTestCredential(providerId: string) {
		setError(null);
		setNote(null);
		await runProtected(
			`test ${providerId} credential`,
			`Sends a minimal test request to ${providerId} using its active credential.`,
			async () => {
				setTesting((prev) => ({ ...prev, [providerId]: true }));
				try {
					const res = await client.callRpc<AccountCredentialsTestResult>(
						"account.credentials.test",
						{ providerId },
					);
					if (!res.ok || !res.result) {
						setTestResults((prev) => ({
							...prev,
							[providerId]: {
								providerId,
								modelId: "",
								ok: false,
								latencyMs: 0,
								error: res.error?.message ?? "Could not test credential.",
							},
						}));
						return;
					}
					const result = res.result;
					setTestResults((prev) => ({ ...prev, [providerId]: result }));
				} finally {
					setTesting((prev) => ({ ...prev, [providerId]: false }));
				}
			},
		);
	}

	async function handleDeleteCredential(providerId: string) {
		setError(null);
		setNote(null);
		await runProtected(
			`remove ${providerId} credentials`,
			`Deletes the stored credential for ${providerId}. Bots using it will stop working until reconfigured.`,
			async () => {
				setBusy(true);
				const res = await client.callRpc("account.credentials.delete", {
					providerId,
				});
				setBusy(false);
				if (!res.ok) {
					setError(res.error?.message ?? "Could not remove credentials.");
					return;
				}
				setTestResults((prev) => {
					const next = { ...prev };
					delete next[providerId];
					return next;
				});
				setNote(`Credentials removed for ${providerId}.`);
				retry();
			},
		);
	}

	async function handleStartOAuth(providerId: string) {
		setError(null);
		setNote(null);
		setCopiedOAuth(null);
		await runProtected(
			`connect ${providerId} via OAuth`,
			`Starts an OAuth credential flow for ${providerId}.`,
			async () => {
				setBusy(true);
				setStartingOAuth(providerId);
				try {
					const redirectUri = `${window.location.origin}${window.location.pathname}`;
					const res = await client.callRpc<{ flow?: OAuthFlowRecord }>(
						"account.credentials.oauth.start",
						{ providerId, redirectUri },
					);
					if (!res.ok || !res.result?.flow) {
						setError(res.error?.message ?? "Could not start OAuth sign-in.");
						return;
					}
					if (res.result.flow.flowType === "browser_code") {
						window.localStorage.setItem(
							PENDING_OAUTH_KEY,
							JSON.stringify({
								flowId: res.result.flow.flowId,
								providerId,
							}),
						);
					}
					setFlow(res.result.flow);
				} finally {
					setBusy(false);
					setStartingOAuth(null);
				}
			},
		);
	}

	function handleCloseOAuthDialog() {
		if (!flow) return;
		const isActive = !["completed", "failed", "cancelled"].includes(
			flow.status,
		);
		if (isActive) {
			window.localStorage.removeItem(PENDING_OAUTH_KEY);
			void client
				.callRpc("account.credentials.oauth.cancel", {
					flowId: flow.flowId,
				})
				.finally(() => setFlow(null));
			return;
		}
		setFlow(null);
	}

	function copyOAuthText(kind: "code" | "url", text: string) {
		void navigator.clipboard?.writeText(text).then(() => {
			setCopiedOAuth(kind);
			setTimeout(() => {
				setCopiedOAuth((curr) => (curr === kind ? null : curr));
			}, 2000);
		});
	}

	const flowProviderName = flow
		? (KNOWN_PROVIDERS.find((p) => p.id === flow.providerId)?.name ??
			flow.providerId)
		: "";
	const flowAuthUrl =
		flow?.authorizationUrl ||
		flow?.verificationUriComplete ||
		flow?.verificationUri;

	return (
		<AccountAdminShell activeTab="providers" title="AI Providers & Credentials">
			<div className="space-y-6">
				{error ? (
					<p
						role="alert"
						className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
					>
						{error}
					</p>
				) : null}
				{note ? (
					<p
						role="status"
						className="inline-flex items-center gap-1.5 rounded-lg border border-status-done/40 bg-status-done/10 px-3 py-2 text-xs text-status-done"
					>
						<CheckCircle2 className="h-3.5 w-3.5" />
						{note}
					</p>
				) : null}

				<AddEntityDialog
					open={Boolean(flow)}
					onClose={handleCloseOAuthDialog}
					title={flow ? `Connect ${flowProviderName}` : "Connect provider"}
					description={flow?.message}
				>
					{flow ? (
						<div className="space-y-4">
							{flow.userCode ? (
								<div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-bg p-3">
									<div className="min-w-0">
										<p className="text-[11px] font-medium uppercase tracking-wide text-text-muted">
											Verification code
										</p>
										<p className="mt-0.5 font-mono text-lg font-bold tracking-wider text-accent">
											{flow.userCode}
										</p>
									</div>
									<button
										type="button"
										onClick={() => copyOAuthText("code", flow.userCode ?? "")}
										className="inline-flex min-h-tap shrink-0 items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-medium text-text hover:bg-surface-raised"
									>
										{copiedOAuth === "code" ? (
											<Check className="h-3.5 w-3.5 text-status-done" />
										) : (
											<Copy className="h-3.5 w-3.5" />
										)}
										{copiedOAuth === "code" ? "Copied" : "Copy code"}
									</button>
								</div>
							) : null}

							{flow.status === "completed" ? (
								<div
									role="status"
									className="flex items-center gap-2 rounded-lg border border-status-done/40 bg-status-done/10 px-3 py-2.5 text-xs text-status-done"
								>
									<CheckCircle2 className="h-4 w-4 shrink-0" />
									<span>Connected {flowProviderName}.</span>
								</div>
							) : null}

							{flow.status === "failed" || flow.status === "cancelled" ? (
								<div
									role="alert"
									className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2.5 text-xs text-destructive"
								>
									<AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
									<span className="break-words">
										{flow.error?.message ??
											flow.message ??
											"OAuth sign-in did not complete."}
									</span>
								</div>
							) : null}

							{flow.status === "progress" ? (
								<div
									role="status"
									aria-live="polite"
									className="flex items-center gap-2 rounded-lg border border-border bg-bg px-3 py-2.5 text-xs text-text-muted"
								>
									<Loader2 className="h-4 w-4 shrink-0 animate-spin text-accent" />
									<span>
										{flow.message ??
											`Completing sign-in with ${flowProviderName}…`}
									</span>
								</div>
							) : null}

							{flowAuthUrl &&
							!["completed", "failed", "cancelled", "progress"].includes(
								flow.status,
							) ? (
								<div className="flex flex-col gap-2 sm:flex-row">
									<a
										href={flowAuthUrl}
										target={
											flow.flowType === "browser_code" ? undefined : "_blank"
										}
										rel={
											flow.flowType === "browser_code"
												? undefined
												: "noreferrer"
										}
										className="inline-flex min-h-tap flex-1 items-center justify-center gap-2 rounded-lg bg-accent px-4 text-xs font-semibold text-on-accent hover:opacity-90"
									>
										<ExternalLink className="h-3.5 w-3.5" />
										{flow.authorizationUrl
											? `Continue to ${flowProviderName}`
											: "Open verification page"}
									</a>
									<button
										type="button"
										onClick={() => copyOAuthText("url", flowAuthUrl)}
										className="inline-flex min-h-tap items-center justify-center gap-1.5 rounded-lg border border-border px-3 text-xs font-medium text-text hover:bg-surface-raised"
									>
										{copiedOAuth === "url" ? (
											<Check className="h-3.5 w-3.5 text-status-done" />
										) : (
											<Copy className="h-3.5 w-3.5" />
										)}
										{copiedOAuth === "url" ? "Copied" : "Copy link"}
									</button>
								</div>
							) : null}

							{flow.flowType === "device_code" && flow.status === "pending" ? (
								<div
									role="status"
									aria-live="polite"
									className="flex items-center gap-2 text-xs text-text-muted"
								>
									<Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />
									<span>Waiting for approval on {flowProviderName}…</span>
								</div>
							) : null}

							{flow.status === "prompt" && flow.prompt ? (
								<form
									onSubmit={(e) => {
										e.preventDefault();
										setBusy(true);
										void client
											.callRpc<{ flow?: OAuthFlowRecord }>(
												"account.credentials.oauth.submit",
												{ flowId: flow.flowId, input: prompt.trim() },
											)
											.then((res) => {
												if (!res.ok) {
													setError(res.error?.message ?? "Submit failed.");
													return;
												}
												if (res.result?.flow) setFlow(res.result.flow);
												setPrompt("");
											})
											.finally(() => setBusy(false));
									}}
									className="space-y-2 border-t border-border pt-3"
								>
									<label
										htmlFor="oauth-prompt-input"
										className="block text-[11px] font-medium text-text-muted"
									>
										{flow.prompt.message}
									</label>
									<div className="flex flex-col gap-2 sm:flex-row">
										<input
											id="oauth-prompt-input"
											aria-label="OAuth verification code"
											placeholder={
												flow.prompt.placeholder ?? flow.prompt.message
											}
											value={prompt}
											onChange={(e) => setPrompt(e.target.value)}
											className="min-h-tap min-w-0 flex-1 rounded-lg border border-border bg-bg px-3 text-xs text-text outline-none focus:border-accent"
										/>
										<button
											type="submit"
											disabled={busy || !prompt.trim()}
											className="min-h-tap rounded-lg bg-accent px-4 text-xs font-semibold text-on-accent disabled:opacity-40"
										>
											Submit
										</button>
									</div>
								</form>
							) : null}

							<div className="flex flex-wrap justify-end gap-2 border-t border-border pt-3">
								{flow.status === "failed" || flow.status === "cancelled" ? (
									<>
										<button
											type="button"
											onClick={() => handleCloseOAuthDialog()}
											className="min-h-tap rounded-lg border border-border px-4 text-xs font-medium text-text hover:bg-surface-raised"
										>
											Close
										</button>
										<button
											type="button"
											disabled={busy}
											onClick={() => void handleStartOAuth(flow.providerId)}
											className="min-h-tap rounded-lg bg-accent px-4 text-xs font-semibold text-on-accent hover:opacity-90 disabled:opacity-40"
										>
											Try again
										</button>
									</>
								) : flow.status === "completed" ? (
									<button
										type="button"
										onClick={() => setFlow(null)}
										className="min-h-tap w-full rounded-lg bg-accent px-4 text-xs font-semibold text-on-accent hover:opacity-90 sm:w-auto"
									>
										Done
									</button>
								) : (
									<button
										type="button"
										onClick={() => handleCloseOAuthDialog()}
										className="min-h-tap rounded-lg border border-border px-4 text-xs font-medium text-text-muted hover:text-text"
									>
										Cancel
									</button>
								)}
							</div>
						</div>
					) : null}
				</AddEntityDialog>

				<LoadGate
					phase={loaded.phase}
					error={loaded.error}
					onRetry={retry}
					label="Loading providers"
				>
					<div className="grid gap-4 md:grid-cols-2">
						{providerIds.map((id) => {
							const known = KNOWN_PROVIDERS.find((p) => p.id === id);
							const oauth = oauthProviders.find((p) => p.providerId === id);
							const saved = credentials.find((c) => c.providerId === id);
							const canOAuth = Boolean(oauth) || Boolean(known?.oauth);
							const isTesting = Boolean(testing[id]);
							const testResult = testResults[id];
							return (
								<section
									key={id}
									className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-surface p-4"
								>
									<div>
										<div className="flex items-center justify-between gap-2">
											<h2 className="text-sm font-semibold text-text">
												{known?.name ?? id}
											</h2>
											<span
												className={
													saved
														? "inline-flex items-center gap-1 rounded-full bg-status-done/15 px-2 py-0.5 text-[10px] font-semibold text-status-done"
														: "rounded-full border border-border px-2 py-0.5 text-[10px] text-text-muted"
												}
											>
												{saved ? `${saved.type} active` : "Not configured"}
											</span>
										</div>

										<div className="mt-3 space-y-2">
											<input
												aria-label={`${id} API key`}
												type="password"
												placeholder="Paste API key…"
												value={keys[id] ?? ""}
												onChange={(e) =>
													setKeys((prev) => ({
														...prev,
														[id]: e.target.value,
													}))
												}
												className="min-h-tap w-full rounded-lg border border-border bg-bg px-3 text-xs text-text outline-none focus:border-accent"
											/>
											{testResult ? (
												testResult.ok ? (
													<p
														role="status"
														className="flex items-center gap-1.5 rounded-lg border border-status-done/40 bg-status-done/10 px-2.5 py-1.5 text-xs text-status-done"
													>
														<CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
														<span>
															Working ({testResult.modelId},{" "}
															{testResult.latencyMs} ms)
														</span>
													</p>
												) : (
													<p
														role="alert"
														className="flex items-start gap-1.5 rounded-lg border border-destructive/40 bg-destructive/10 px-2.5 py-1.5 text-xs text-destructive"
													>
														<AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
														<span className="break-words">
															Test failed
															{testResult.modelId
																? ` (${testResult.modelId})`
																: ""}
															: {testResult.error ?? "Unknown error"}
														</span>
													</p>
												)
											) : null}
										</div>
									</div>

									<div className="flex flex-wrap items-center gap-2">
										<button
											type="button"
											disabled={busy || !(keys[id] ?? "").trim()}
											onClick={() => void handleSaveKey(id)}
											className="inline-flex min-h-tap items-center gap-1 rounded-lg bg-accent px-3 text-xs font-semibold text-on-accent hover:opacity-90 disabled:opacity-40"
										>
											<KeyRound className="h-3.5 w-3.5" />
											Save key
										</button>
										{canOAuth ? (
											<button
												type="button"
												disabled={busy}
												onClick={() => void handleStartOAuth(id)}
												className="inline-flex min-h-tap items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-medium text-text hover:bg-surface-raised disabled:opacity-40"
											>
												{startingOAuth === id ? (
													<>
														<Loader2 className="h-3.5 w-3.5 animate-spin" />
														Starting…
													</>
												) : (
													"OAuth sign-in"
												)}
											</button>
										) : null}
										{saved ? (
											<>
												<button
													type="button"
													disabled={busy || isTesting}
													onClick={() => void handleTestCredential(id)}
													className="inline-flex min-h-tap items-center gap-1 rounded-lg border border-border px-3 text-xs font-medium text-text hover:bg-surface-raised disabled:opacity-40"
												>
													{isTesting ? (
														<Loader2 className="h-3.5 w-3.5 animate-spin" />
													) : (
														<FlaskConical className="h-3.5 w-3.5" />
													)}
													{isTesting ? "Testing…" : "Test key"}
												</button>
												<button
													type="button"
													disabled={busy || isTesting}
													onClick={() => void handleDeleteCredential(id)}
													className="inline-flex min-h-tap items-center gap-1 rounded-lg border border-destructive/40 px-2.5 text-xs font-medium text-destructive hover:bg-destructive/10 disabled:opacity-40"
												>
													<Trash2 className="h-3.5 w-3.5" />
													Remove
												</button>
											</>
										) : null}
									</div>
								</section>
							);
						})}
					</div>

					<section className="space-y-4 rounded-xl border border-border bg-surface p-4">
						<div className="flex flex-wrap items-center justify-between gap-2">
							<h2 className="text-xs font-semibold uppercase tracking-wide text-text-muted">
								Available Models ({groupedModels.visibleCount} of{" "}
								{groupedModels.totalCount})
							</h2>
							<div className="flex flex-wrap items-center gap-2">
								<fieldset
									aria-label="Filter models"
									className="inline-flex rounded-lg border border-border bg-bg p-0.5 text-xs"
								>
									<button
										type="button"
										aria-pressed={modelFilter === "available"}
										onClick={() => setModelFilter("available")}
										className={
											modelFilter === "available"
												? "rounded-md bg-accent px-2.5 py-1 font-medium text-on-accent"
												: "rounded-md px-2.5 py-1 text-text-muted hover:text-text"
										}
									>
										Show available
									</button>
									<button
										type="button"
										aria-pressed={modelFilter === "all"}
										onClick={() => setModelFilter("all")}
										className={
											modelFilter === "all"
												? "rounded-md bg-accent px-2.5 py-1 font-medium text-on-accent"
												: "rounded-md px-2.5 py-1 text-text-muted hover:text-text"
										}
									>
										Show all
									</button>
								</fieldset>
								<label className="relative flex items-center">
									<Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-text-muted" />
									<input
										type="text"
										aria-label="Search available models"
										placeholder="Search models…"
										value={modelQuery}
										onChange={(e) => setModelQuery(e.target.value)}
										className="h-8 rounded-lg border border-border bg-bg pl-8 pr-2.5 text-xs text-text outline-none focus:border-accent"
									/>
								</label>
								{!modelQuery.trim() &&
								(groupedModels.hiddenCount > 0 || showAllModels) ? (
									<button
										type="button"
										onClick={() => setShowAllModels((prev) => !prev)}
										className="h-8 rounded-lg border border-border px-2.5 text-xs font-medium text-accent hover:bg-surface-raised"
									>
										{showAllModels
											? "Show popular only"
											: `Show all (${groupedModels.totalCount})`}
									</button>
								) : null}
							</div>
						</div>
						{groupedModels.groups.length === 0 ? (
							<p className="text-xs text-text-muted">
								{models.length > 0 && modelFilter === "available"
									? "No models available yet. Configure a provider above or switch to Show all."
									: "No models listed."}
							</p>
						) : (
							<div className="space-y-4">
								{groupedModels.groups.map((group) => (
									<div key={group.provider} className="space-y-2">
										<div className="flex items-center justify-between">
											<h3 className="text-xs font-semibold text-text">
												{group.label}
											</h3>
											<span className="text-[11px] text-text-muted">
												{group.items.length}{" "}
												{group.items.length === 1 ? "model" : "models"}
												{group.authenticated ? "" : " · no key"}
											</span>
										</div>
										<div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
											{group.items.map((item) => (
												<div
													key={item.ref}
													className={
														group.authenticated
															? "rounded-lg border border-border bg-bg/50 px-3 py-2 text-xs"
															: "rounded-lg border border-border/60 bg-bg/30 px-3 py-2 text-xs opacity-50"
													}
												>
													<div className="flex items-center justify-between gap-1.5">
														<span className="truncate font-semibold text-text">
															{item.model.name}
														</span>
														{item.tier !== "other" ? (
															<span
																className={
																	item.tier === "frontier"
																		? "shrink-0 rounded bg-accent/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-accent"
																		: "shrink-0 rounded bg-surface-raised px-1.5 py-0.5 text-[10px] font-medium uppercase text-text-muted"
																}
															>
																{item.tier}
															</span>
														) : null}
													</div>
													<div className="truncate font-mono text-[11px] text-text-muted">
														{item.ref}
													</div>
												</div>
											))}
										</div>
									</div>
								))}
							</div>
						)}
					</section>
				</LoadGate>
			</div>
		</AccountAdminShell>
	);
}
