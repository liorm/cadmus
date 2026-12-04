const SAFE_HREF = /^(https?:|mailto:)/i;
const SAFE_DATA_IMAGE = /^data:image\/[a-z0-9.+-]+(;|,)/i;
const ICON_URL = /^(?:icon|lucide):([a-zA-Z0-9_-]+)$/;

export function safeHref(href: string | undefined): string | undefined {
	if (!href) return undefined;
	const trimmed = href.trim();
	if (SAFE_HREF.test(trimmed)) return trimmed;
	if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return trimmed;
	return undefined;
}

/** Image/src allowlist: http(s), rooted paths, and data:image payloads. */
export function safeImageSrc(src: string | undefined): string | undefined {
	if (!src) return undefined;
	const trimmed = src.trim();
	const href = safeHref(trimmed);
	if (href) return href;
	if (SAFE_DATA_IMAGE.test(trimmed)) return trimmed;
	return undefined;
}

/**
 * Lucide dynamic icon name from `icon:check` / `lucide:CheckCircle` URLs.
 * Returns kebab-case name or undefined when the URL is not an icon reference.
 */
export function parseIconName(src: string | undefined): string | undefined {
	if (!src) return undefined;
	const match = ICON_URL.exec(src.trim());
	if (!match?.[1]) return undefined;
	return toKebabIconName(match[1]);
}

export function toKebabIconName(name: string): string {
	return name
		.replaceAll(/([a-z0-9])([A-Z])/g, "$1-$2")
		.replaceAll(/_/g, "-")
		.toLowerCase();
}

export function closeUnclosedFences(source: string): string {
	const lines = source.replaceAll("\r\n", "\n").split("\n");
	let open = false;
	for (const line of lines) {
		if (line.startsWith("```")) open = !open;
	}
	if (!open) return source;
	return source.endsWith("\n") ? `${source}\`\`\`\n` : `${source}\n\`\`\`\n`;
}

export function markdownUrlTransform(url: string): string {
	if (parseIconName(url)) return url.trim();
	return safeImageSrc(url) ?? safeHref(url) ?? "";
}
