import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Check, Shield, UserRound } from "lucide-react";
import { HATS, type Role } from "@/lib/mock-data";
import { usePrototype } from "@/lib/prototype-state";
import { cn } from "@/lib/cn";

export function LoginScreen() {
	const { signInAs } = usePrototype();
	const navigate = useNavigate();
	const [picked, setPicked] = useState<Role>("account-admin");

	const continueAs = () => {
		signInAs(picked);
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
					Choose your role
				</h1>
				<p className="mt-3 max-w-prose text-base text-muted">
					Highest role first. Session starts on the hat you pick — same app
					chrome either way; only settings changes.
				</p>

				<ul className="mt-8 space-y-3" role="listbox" aria-label="Available roles">
					{HATS.map((hat) => {
						const selected = picked === hat.role;
						const Icon = hat.role === "account-admin" ? Shield : UserRound;
						return (
							<li key={hat.role}>
								<button
									type="button"
									role="option"
									aria-selected={selected}
									onClick={() => setPicked(hat.role)}
									className={cn(
										"tap-row flex w-full items-start gap-3 rounded-2xl border px-4 py-4 text-left transition",
										selected
											? "border-accent/60 bg-surface-raised shadow-[0_0_0_1px_color-mix(in_oklab,var(--accent)_35%,transparent)]"
											: "border-border bg-surface/80 hover:border-border hover:bg-surface-raised",
									)}
								>
									<span
										className={cn(
											"mt-0.5 flex size-11 items-center justify-center rounded-xl",
											selected
												? "bg-accent text-on-accent"
												: "bg-ink-wash text-muted",
										)}
									>
										<Icon className="size-5" aria-hidden />
									</span>
									<span className="min-w-0 flex-1">
										<span className="flex items-center gap-2">
											<span className="font-display text-base font-semibold text-text">
												{hat.label}
											</span>
											{hat.role === "account-admin" ? (
												<span className="rounded-md bg-accent/15 px-1.5 py-0.5 text-xs font-medium text-accent">
													Highest
												</span>
											) : null}
										</span>
										<span className="mt-1 block text-sm text-muted">
											{hat.accountName} · {hat.hint}
										</span>
									</span>
									{selected ? (
										<Check className="mt-1 size-5 shrink-0 text-accent" aria-hidden />
									) : (
										<span className="mt-1 size-5" />
									)}
								</button>
							</li>
						);
					})}
				</ul>

				<button
					type="button"
					onClick={continueAs}
					className="tap-row mt-8 flex w-full items-center justify-center rounded-2xl bg-accent px-4 font-semibold text-on-accent transition hover:brightness-105 active:scale-[0.99]"
				>
					Continue as {HATS.find((h) => h.role === picked)?.label}
				</button>
				<p className="mt-4 text-center text-sm text-muted">
					Prototype login — no real auth. Prod stays on{" "}
					<span className="text-text/80">/login</span>.
				</p>
			</div>
		</div>
	);
}
