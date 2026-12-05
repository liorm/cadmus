import { describe, expect, it } from "bun:test";
import type { ModelInfo } from "@cadmus/contract/types";
import {
	groupModelOptions,
	modelOptionsFromList,
	pickDefaultModelRef,
	providerDisplayName,
} from "./model-options";

function model(
	partial: Pick<ModelInfo, "id" | "provider" | "name"> & Partial<ModelInfo>,
): ModelInfo {
	return {
		authenticated: true,
		credentialConfigured: true,
		...partial,
	};
}

describe("model-options", () => {
	it("builds unique bot.model refs from account.models.list", () => {
		const options = modelOptionsFromList([
			model({ id: "claude-sonnet", provider: "anthropic", name: "Sonnet" }),
			model({
				id: "anthropic/claude-sonnet",
				provider: "anthropic",
				name: "Sonnet dup",
			}),
			model({
				id: "echo",
				provider: "faux",
				name: "Echo",
				authenticated: false,
			}),
		]);
		expect(options.map((o) => o.ref)).toEqual([
			"anthropic/claude-sonnet",
			"faux/echo",
		]);
		expect(providerDisplayName("anthropic")).toBe("Anthropic");
	});

	it("prefers authenticated frontier/fast models as the create default", () => {
		const models = [
			model({
				id: "echo",
				provider: "faux",
				name: "Echo",
				tier: "other",
				authenticated: false,
			}),
			model({
				id: "gpt-4o",
				provider: "openai",
				name: "GPT-4o",
				tier: "other",
			}),
			model({
				id: "claude-sonnet",
				provider: "anthropic",
				name: "Sonnet",
				tier: "frontier",
			}),
		];
		expect(pickDefaultModelRef(models)).toBe("anthropic/claude-sonnet");
		expect(
			groupModelOptions(modelOptionsFromList(models)).map((g) => g.provider),
		).toEqual(["faux", "openai", "anthropic"]);
	});
});
