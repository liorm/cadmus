import { DynamicIcon, type IconName } from "lucide-react/dynamic";
import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/cn";
import {
	closeUnclosedFences,
	markdownUrlTransform,
	parseIconName,
	safeHref,
	safeImageSrc,
} from "@/lib/markdown";

function MarkdownIcon({ name, title }: { name: string; title?: string }) {
	return (
		<DynamicIcon
			name={name as IconName}
			className="cadmus-md-icon"
			aria-label={title || name}
			aria-hidden={title ? undefined : true}
		/>
	);
}

function MarkdownImage({ src, alt }: { src?: string; alt?: string }) {
	const icon = parseIconName(src);
	if (icon) {
		return <MarkdownIcon name={icon} title={alt || undefined} />;
	}
	const safe = safeImageSrc(src);
	if (!safe) return alt ? <span>{alt}</span> : null;
	return (
		<img
			src={safe}
			alt={alt ?? ""}
			className="cadmus-md-img"
			loading="lazy"
			decoding="async"
		/>
	);
}

const components: Components = {
	h1: ({ children }) => <h1 className="cadmus-md-h1">{children}</h1>,
	h2: ({ children }) => <h2 className="cadmus-md-h2">{children}</h2>,
	h3: ({ children }) => <h3 className="cadmus-md-h3">{children}</h3>,
	h4: ({ children }) => <h4 className="cadmus-md-h3">{children}</h4>,
	p: ({ children }) => <p className="cadmus-md-p">{children}</p>,
	blockquote: ({ children }) => (
		<blockquote className="cadmus-md-quote">{children}</blockquote>
	),
	ul: ({ children }) => <ul className="cadmus-md-ul">{children}</ul>,
	ol: ({ children }) => <ol className="cadmus-md-ol">{children}</ol>,
	li: ({ children }) => <li className="cadmus-md-li">{children}</li>,
	table: ({ children }) => (
		<div className="cadmus-md-table-wrap">
			<table className="cadmus-md-table">{children}</table>
		</div>
	),
	a: ({ href, children }) => {
		const safe = safeHref(href);
		if (!safe) return <span>{children}</span>;
		return (
			<a href={safe} target="_blank" rel="noopener noreferrer">
				{children}
			</a>
		);
	},
	img: ({ src, alt }) => <MarkdownImage src={src} alt={alt} />,
	pre: ({ children }) => <pre className="cadmus-md-pre">{children}</pre>,
	code: ({ className, children }) => {
		const raw = String(children);
		const isBlock = Boolean(className) || raw.endsWith("\n");
		const text = raw.replace(/\n$/, "");
		if (isBlock) {
			return <code className="font-mono text-[0.9em]">{text}</code>;
		}
		return <code className="cadmus-md-inline-code">{text}</code>;
	},
};

export function Markdown({
	source,
	variant = "default",
	className,
}: {
	source: string;
	variant?: "default" | "onAccent";
	className?: string;
}) {
	const markdown = closeUnclosedFences(source);
	return (
		<div
			className={cn(
				"cadmus-md text-[15px]",
				variant === "onAccent" && "cadmus-md--on-accent",
				className,
			)}
		>
			<ReactMarkdown
				remarkPlugins={[remarkGfm]}
				skipHtml
				urlTransform={markdownUrlTransform}
				components={components}
			>
				{markdown}
			</ReactMarkdown>
		</div>
	);
}
