import type { RawTranscriptEntry } from "@cadmus/contract/types";
import { useState } from "react";
import {
	type RawEntryView,
	type RawSection,
	rawEntryViews,
} from "@/lib/raw-transcript";
import { cn } from "@/lib/utils";

function SectionBlock({ section }: { section: RawSection }) {
	const [open, setOpen] = useState(!(section.defaultCollapsed ?? false));
	const collapsible = Boolean(section.collapsible);
	const bodyClass = cn(
		"whitespace-pre-wrap break-words text-[length:var(--fs-sm)]",
		section.mono ? "font-mono" : null,
		section.tone === "danger"
			? "text-destructive"
			: section.tone === "accent"
				? "text-accent"
				: section.tone === "muted"
					? "text-text-muted"
					: "text-text",
	);

	if (!collapsible) {
		return (
			<div className="mt-1.5">
				<div className="text-[10px] font-semibold tracking-wide text-text-muted uppercase">
					{section.label}
				</div>
				<pre className={cn("mt-0.5", bodyClass)}>{section.body}</pre>
			</div>
		);
	}

	return (
		<details
			className="mt-1.5"
			open={open}
			onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}
		>
			<summary className="cursor-pointer text-[10px] font-semibold tracking-wide text-text-muted uppercase select-none">
				{section.label}
			</summary>
			<pre className={cn("mt-0.5", bodyClass)}>{section.body}</pre>
		</details>
	);
}

function EntryCard({ view }: { view: RawEntryView }) {
	const boundary = view.badge === "compaction" || view.badge === "reset";
	return (
		<li
			data-entry-id={view.entryId}
			data-entry-kind={view.kind}
			className={cn(
				"mb-3 rounded-md border px-2.5 py-2",
				boundary
					? "border-accent/30 bg-accent/8"
					: view.unknown
						? "border-border border-dashed bg-bg/40"
						: "border-border bg-bg/30",
			)}
		>
			<p className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 font-mono text-[length:var(--fs-sm)]">
				<span
					className={cn(
						"font-semibold",
						boundary || view.badge === "system"
							? "text-accent"
							: view.badge === "error"
								? "text-destructive"
								: "text-accent",
					)}
				>
					{view.badge}
				</span>
				<span className="text-text">{view.title}</span>
			</p>
			{view.meta.length > 0 ? (
				<p className="mt-0.5 font-mono text-[10px] text-text-muted">
					{view.meta.join(" · ")}
				</p>
			) : null}
			{view.sections.map((section) => (
				<SectionBlock key={`${view.id}-${section.label}`} section={section} />
			))}
		</li>
	);
}

export function RawTranscript({ entries }: { entries: RawTranscriptEntry[] }) {
	const views = rawEntryViews(entries);
	if (views.length === 0) {
		return (
			<p className="py-8 text-center text-[length:var(--fs-sm)] text-text-muted">
				No transcript entries yet.
			</p>
		);
	}
	return (
		<ol
			aria-label="Raw transcript entries"
			className="rounded-lg border border-border bg-surface px-3 py-2"
		>
			{views.map((view) => (
				<EntryCard key={view.id} view={view} />
			))}
		</ol>
	);
}
