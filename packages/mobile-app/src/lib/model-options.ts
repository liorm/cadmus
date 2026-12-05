import type { ModelInfo } from "@cadmus/contract/types";
import { modelListRef } from "./model-ref";

const PROVIDER_LABELS: Readonly<Record<string, string>> = {
	google: "Google Gemini",
	anthropic: "Anthropic",
	openai: "OpenAI",
	xai: "xAI",
	openrouter: "OpenRouter",
	faux: "Faux (Offline)",
};

export function providerDisplayName(providerId: string): string {
	return PROVIDER_LABELS[providerId] ?? providerId;
}

export type ModelOption = {
	ref: string;
	label: string;
	provider: string;
	providerLabel: string;
	authenticated: boolean;
	tier: ModelInfo["tier"];
};

/** Flatten `account.models.list` into selectable bot.model refs. */
export function modelOptionsFromList(
	models: readonly ModelInfo[],
): ModelOption[] {
	const seen = new Set<string>();
	const options: ModelOption[] = [];
	for (const model of models) {
		const ref = modelListRef(model);
		if (seen.has(ref)) continue;
		seen.add(ref);
		options.push({
			ref,
			label: model.name,
			provider: model.provider,
			providerLabel: providerDisplayName(model.provider),
			authenticated: model.authenticated,
			tier: model.tier,
		});
	}
	return options;
}

/** Prefer authenticated frontier/fast models for new bots. */
export function pickDefaultModelRef(
	models: readonly ModelInfo[],
): string | undefined {
	const options = modelOptionsFromList(models).filter(
		(option) => option.authenticated,
	);
	const preferred =
		options.find(
			(option) => option.tier === "frontier" || option.tier === "fast",
		) ?? options[0];
	return preferred?.ref;
}

export function groupModelOptions(
	options: readonly ModelOption[],
): Array<{ provider: string; label: string; items: ModelOption[] }> {
	const byProvider = new Map<string, ModelOption[]>();
	for (const option of options) {
		const list = byProvider.get(option.provider);
		if (list) list.push(option);
		else byProvider.set(option.provider, [option]);
	}
	return Array.from(byProvider.entries()).map(([provider, items]) => ({
		provider,
		label: providerDisplayName(provider),
		items,
	}));
}
