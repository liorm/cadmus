import type { Message } from "@earendil-works/pi-ai";

const PROVIDER_TOOL_SINK = Symbol.for("cadmus.providerToolCapture");

export interface ProviderToolCapture {
	botId: string;
	tools: string[];
}

/**
 * Test seam. Production leaves the sink unset, and the request path
 * records nothing. E2E installs it on `globalThis` for one turn.
 */
export function installProviderToolCapture(): ProviderToolCapture[] {
	const sink: ProviderToolCapture[] = [];
	(globalThis as Record<symbol, ProviderToolCapture[]>)[PROVIDER_TOOL_SINK] =
		sink;
	return sink;
}

export function clearProviderToolCapture(): void {
	delete (globalThis as Record<symbol, ProviderToolCapture[] | undefined>)[
		PROVIDER_TOOL_SINK
	];
}

export function noteProviderTools(
	botId: string,
	tools: readonly string[],
): void {
	const sink = (
		globalThis as Record<symbol, ProviderToolCapture[] | undefined>
	)[PROVIDER_TOOL_SINK];
	sink?.push({ botId, tools: [...tools] });
}

const PROVIDER_REQUEST_SINK = Symbol.for("cadmus.providerRequestCapture");

export interface ProviderRequestCapture {
	botId: string;
	messages: Message[];
}

/**
 * Test seam. Production leaves the sink unset, and the request path
 * records nothing. Tests install it to read the messages sent to the model.
 */
export function installProviderRequestCapture(): ProviderRequestCapture[] {
	const sink: ProviderRequestCapture[] = [];
	(globalThis as Record<symbol, ProviderRequestCapture[]>)[
		PROVIDER_REQUEST_SINK
	] = sink;
	return sink;
}

export function clearProviderRequestCapture(): void {
	delete (globalThis as Record<symbol, ProviderRequestCapture[] | undefined>)[
		PROVIDER_REQUEST_SINK
	];
}

export function noteProviderRequest(
	botId: string,
	messages: readonly Message[],
): void {
	const sink = (
		globalThis as Record<symbol, ProviderRequestCapture[] | undefined>
	)[PROVIDER_REQUEST_SINK];
	if (!sink) return;
	sink.push({
		botId,
		messages: JSON.parse(JSON.stringify(messages)) as Message[],
	});
}

/** Drop named tools from the provider-visible tool list. The registry still has them. */
export function omitProviderTools(
	messages: readonly Message[],
	names: readonly string[],
): readonly Message[] {
	if (names.length === 0) return messages;
	const blocked = new Set(names);
	let changed = false;
	const next = messages.map((message) => {
		if (message.role !== "system" || !message.toolsAdded) return message;
		if (!message.toolsAdded.some((tool) => blocked.has(tool.name))) {
			return message;
		}
		changed = true;
		return {
			...message,
			toolsAdded: message.toolsAdded.filter((tool) => !blocked.has(tool.name)),
		};
	});
	return changed ? next : messages;
}

/** Tool names in effect after replaying system-message tool deltas. */
export function providerToolNames(messages: readonly Message[]): string[] {
	const tools = new Map<string, true>();
	for (const message of messages) {
		if (message.role !== "system") continue;
		for (const tool of message.toolsRemoved ?? []) tools.delete(tool.name);
		for (const tool of message.toolsAdded ?? []) tools.set(tool.name, true);
	}
	return [...tools.keys()];
}
