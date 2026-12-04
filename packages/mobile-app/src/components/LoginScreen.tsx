import { useNavigate } from "@tanstack/react-router";
import { LogIn, Shield } from "lucide-react";
import {
	HATS,
	MEMBER_APP_AUTO_ROLE,
	PROTOTYPE_HELD_ROLES,
	pickAutoRole,
} from "@/lib/mock-data";
import { usePrototype } from "@/lib/prototype-state";

/**
 * M2 login: primary CTA → shared `/login` with `next=/app` (server `autoRole`).
 * Secondary keeps the clickable prototype session without a worker.
 */
export function LoginScreen() {
	const { signInAs } = usePrototype();
	const navigate = useNavigate();

	const role =
		pickAutoRole(PROTOTYPE_HELD_ROLES, MEMBER_APP_AUTO_ROLE) ?? "account-admin";
	const hat = HATS.find((h) => h.role === role) ?? HATS[0];

	const signInWithWorker = () => {
		const next = encodeURIComponent("/app");
		window.location.href = `/login?next=${next}`;
	};

	const continuePrototype = () => {
		signInAs(role);
		void navigate({ to: "/" });
	};

	return (
		<div className="relative flex min-h-dvh flex-col justify-center px-5 py-10 sm:px-8">
			<div
				aria-hidden
				className="pointer-events-none absolute inset-0 bg-[radial-gradient(70%_50%_at_50%_0%,color-mix(in_oklab,var(--accent)_22%,transparent),transparent_60%)]"
			/>
			<div className="relative mx-auto w-full max-w-md">
				<p className="font-display text-sm font-semibold tracking-[0.18em] text-accent uppercase">
					Cadmus
				</p>
				<h1 className="font-display mt-3 text-3xl font-semibold tracking-tight text-text sm:text-4xl">
					Sign in
				</h1>
				<p className="mt-3 max-w-prose text-base text-muted">
					No hat picker. Login uses{" "}
					<code className="rounded bg-ink-wash px-1.5 py-0.5 text-sm text-text">
						autoRole
					</code>{" "}
					priority — highest matching role first (
					<code className="text-xs text-accent">
						autoRole: [{MEMBER_APP_AUTO_ROLE.join(", ")}]
					</code>
					). Same chrome for every hat; only settings changes.
				</p>

				<div className="mt-8 rounded-2xl border border-border bg-surface/90 px-4 py-4">
					<div className="flex items-start gap-3">
						<span className="mt-0.5 flex size-11 items-center justify-center rounded-xl bg-accent text-on-accent">
							<Shield className="size-5" aria-hidden />
						</span>
						<div className="min-w-0 flex-1">
							<p className="font-display text-base font-semibold text-text">
								{hat.accountName}
							</p>
							<p className="mt-1 text-sm text-muted">
								Boots as <span className="text-text">{hat.label}</span> when
								your principal holds that role.
							</p>
						</div>
					</div>
				</div>

				<button
					type="button"
					onClick={signInWithWorker}
					className="tap-row mt-8 flex w-full items-center justify-center gap-2 rounded-2xl bg-accent px-4 font-semibold text-on-accent transition hover:brightness-105 active:scale-[0.99]"
				>
					<LogIn className="size-5" aria-hidden />
					Sign in with Cadmus
				</button>
				<button
					type="button"
					onClick={continuePrototype}
					className="tap-row mt-3 flex w-full items-center justify-center rounded-2xl border border-border bg-surface/80 px-4 py-3 text-[15px] font-medium text-text transition hover:bg-surface-raised active:scale-[0.99]"
				>
					Continue with prototype session
				</button>
				<p className="mt-4 text-center text-sm text-muted">
					Shared login at <span className="text-text/80">/login</span> uses the
					same <code className="text-xs">autoRole</code> (not{" "}
					<code className="text-xs">chooseRole</code>). Prototype session works
					offline for UI review.
				</p>
			</div>
		</div>
	);
}
