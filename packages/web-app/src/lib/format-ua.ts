const MAX_FALLBACK_LEN = 48;

function detectClient(ua: string): string | null {
	if (/\bcadmus[- ]cli\b/i.test(ua)) return "Cadmus CLI";
	if (/HeadlessChrome\//i.test(ua)) return "Headless Chrome";
	if (/\b(?:Edg|EdgiOS|EdgA|Edge)\//i.test(ua)) return "Edge";
	if (/\b(?:OPR|Opera)\//i.test(ua)) return "Opera";
	if (/\b(?:Chrome|CriOS|Chromium)\//i.test(ua)) return "Chrome";
	if (/\b(?:Firefox|FxiOS)\//i.test(ua)) return "Firefox";
	if (/\bSafari\//i.test(ua)) return "Safari";
	const curlMatch = /\b(curl\/[^\s]+)/i.exec(ua);
	if (curlMatch?.[1]) return curlMatch[1];
	if (/\bBun\/[^\s]+/i.test(ua) || /^bun\b/i.test(ua)) return "Bun";
	if (/\b(?:node|Node\.js|undici)\b/i.test(ua)) return "Node.js";
	return null;
}

function detectOs(ua: string): string | null {
	if (/\b(?:iPhone|iPad|iPod|iOS)\b/i.test(ua)) return "iOS";
	if (/\bAndroid\b/i.test(ua)) return "Android";
	if (/\b(?:Mac OS X|Macintosh|macOS|darwin)\b/i.test(ua)) return "macOS";
	if (/\b(?:Windows|Win32|Win64)\b/i.test(ua)) return "Windows";
	if (/\bLinux\b/i.test(ua)) return "Linux";
	return null;
}

/** Formats a raw User-Agent string into a concise human-readable device label. */
export function formatUserAgent(ua?: string | null): string {
	const trimmed = ua?.trim();
	if (!trimmed) return "Unknown device";

	const client = detectClient(trimmed);
	const os = detectOs(trimmed);

	if (client && os) return `${client} · ${os}`;
	if (client) return client;

	if (trimmed.length > MAX_FALLBACK_LEN) {
		return `${trimmed.slice(0, MAX_FALLBACK_LEN - 1)}…`;
	}
	return trimmed;
}
