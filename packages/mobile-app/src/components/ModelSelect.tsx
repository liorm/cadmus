import type { ModelInfo, ModelTier } from "@cadmus/contract/types";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { providerDisplayName } from "@/lib/model-options";
import { modelListRef } from "@/lib/model-ref";
import { groupModelsForSelect } from "@/lib/model-select";

function TierBadge({ tier }: { tier: ModelTier }) {
	if (tier === "other") return null;
	return (
		<span
			className={
				tier === "frontier"
					? "rounded bg-accent/15 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-accent uppercase"
					: "rounded bg-ink-wash px-1.5 py-0.5 text-[10px] font-medium tracking-wide text-muted uppercase"
			}
		>
			{tier}
		</span>
	);
}

export function ModelSelect({
	ariaLabel,
	models,
	value,
	onChange,
	disabled = false,
	placeholder = "Select a model…",
}: {
	ariaLabel: string;
	models: readonly ModelInfo[];
	value: string;
	onChange: (modelRef: string) => void;
	disabled?: boolean;
	placeholder?: string;
}) {
	const [open, setOpen] = useState(false);
	const [query, setQuery] = useState("");
	const [showAll, setShowAll] = useState(false);
	const searchInputRef = useRef<HTMLInputElement>(null);

	const selectedModel = useMemo(
		() => models.find((m) => modelListRef(m) === value),
		[models, value],
	);

	const grouped = useMemo(
		() =>
			groupModelsForSelect(models, {
				query,
				showAll,
				selectedRef: value || undefined,
			}),
		[models, query, showAll, value],
	);

	useEffect(() => {
		if (!open) return;
		const timer = setTimeout(() => {
			searchInputRef.current?.focus();
		}, 0);
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape") {
				setOpen(false);
			}
		};
		document.addEventListener("keydown", onKeyDown);
		return () => {
			clearTimeout(timer);
			document.removeEventListener("keydown", onKeyDown);
		};
	}, [open]);

	const triggerLabel = selectedModel
		? selectedModel.name
		: value || placeholder;
	const triggerMeta = selectedModel
		? providerDisplayName(selectedModel.provider)
		: null;

	return (
		<div className="relative">
			<button
				type="button"
				aria-label={ariaLabel}
				aria-haspopup="listbox"
				aria-expanded={open}
				disabled={disabled}
				onClick={() => {
					if (disabled) return;
					setOpen((prev) => !prev);
				}}
				className={cn(
					"tap-row flex w-full items-center justify-between gap-2 rounded-2xl border border-border bg-ink-wash px-3.5 py-2.5 text-left text-[15px] text-text outline-none transition-colors",
					"hover:border-accent/60 focus-visible:border-accent disabled:cursor-not-allowed disabled:opacity-60",
					open ? "border-accent/60" : "",
				)}
			>
				<span className="min-w-0 flex-1">
					<span className="block truncate font-medium">{triggerLabel}</span>
					{triggerMeta ? (
						<span className="mt-0.5 block truncate text-xs text-muted">
							{triggerMeta}
							{value ? (
								<span className="font-mono text-muted/80"> · {value}</span>
							) : null}
						</span>
					) : null}
				</span>
				<ChevronDown
					className={cn(
						"size-4 shrink-0 text-muted transition-transform",
						open ? "rotate-180" : "",
					)}
					aria-hidden
				/>
			</button>

			{open ? (
				<div className="mt-2 overflow-hidden rounded-2xl border border-border bg-surface shadow-lg">
					<div className="flex items-center gap-2 border-b border-border px-3 py-2.5">
						<Search className="size-4 shrink-0 text-muted" aria-hidden />
						<input
							ref={searchInputRef}
							type="search"
							aria-label="Search models"
							placeholder="Search models or providers…"
							value={query}
							onChange={(e) => setQuery(e.target.value)}
							className="w-full bg-transparent text-sm text-text outline-none placeholder:text-muted"
						/>
						{query ? (
							<button
								type="button"
								aria-label="Clear model search"
								onClick={() => setQuery("")}
								className="rounded-lg p-1 text-muted hover:text-text"
							>
								<X className="size-4" aria-hidden />
							</button>
						) : null}
					</div>

					<div
						role="listbox"
						aria-label={ariaLabel}
						className="max-h-56 overflow-y-auto p-1 sm:max-h-72"
					>
						{grouped.groups.length === 0 ? (
							<p className="px-3 py-4 text-center text-sm text-muted">
								{query.trim()
									? `No models match "${query}".`
									: "No models available."}
							</p>
						) : (
							grouped.groups.map((group) => (
								<div key={group.provider} className="mb-1 last:mb-0">
									<div className="sticky top-0 z-10 flex items-center justify-between bg-surface/95 px-2.5 py-1.5 text-[10px] font-semibold tracking-wider text-muted uppercase backdrop-blur-sm">
										<span>{group.label}</span>
										{!group.authenticated ? (
											<span className="font-normal normal-case">no key</span>
										) : null}
									</div>
									{group.items.map((item) => {
										const isSelected = item.ref === value;
										const isDisabled = !item.model.authenticated;
										return (
											<button
												key={item.ref}
												type="button"
												role="option"
												aria-selected={isSelected}
												disabled={isDisabled}
												onClick={() => {
													if (isDisabled) return;
													onChange(item.ref);
													setOpen(false);
													setQuery("");
												}}
												className={cn(
													"tap-row flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-sm transition-colors",
													isSelected
														? "bg-accent/15 text-text"
														: "text-text hover:bg-ink-wash",
													isDisabled ? "cursor-not-allowed opacity-45" : "",
												)}
											>
												<div className="min-w-0 flex-1">
													<div className="flex items-center gap-1.5">
														<span className="truncate font-medium">
															{item.model.name}
														</span>
														<TierBadge tier={item.tier} />
													</div>
													<div className="truncate font-mono text-[11px] text-muted">
														{item.ref}
													</div>
												</div>
												{isSelected ? (
													<Check
														className="size-4 shrink-0 text-accent"
														aria-hidden
													/>
												) : null}
											</button>
										);
									})}
								</div>
							))
						)}
					</div>

					{!query.trim() && (grouped.hiddenCount > 0 || showAll) ? (
						<div className="border-t border-border bg-ink-wash/50 px-2.5 py-2">
							<button
								type="button"
								onClick={() => setShowAll((prev) => !prev)}
								className="w-full text-center text-xs font-medium text-accent hover:underline"
							>
								{showAll
									? "Show popular only"
									: `Show all models (${grouped.totalCount})`}
							</button>
						</div>
					) : null}
				</div>
			) : null}
		</div>
	);
}
