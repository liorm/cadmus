import { describe, expect, it } from "bun:test";
import { imagesFromMessage } from "./message-images";

describe("imagesFromMessage", () => {
	it("builds data URLs from base64 image blocks", () => {
		expect(
			imagesFromMessage({
				blocks: [
					{ type: "text", text: "hi" },
					{
						type: "image",
						mimeType: "image/png",
						data: "abc123",
					},
				],
			}),
		).toEqual([{ src: "data:image/png;base64,abc123" }]);
	});

	it("keeps https and existing data: URLs", () => {
		expect(
			imagesFromMessage({
				blocks: [
					{
						type: "image",
						mimeType: "image/jpeg",
						data: "https://cdn.example/x.jpg",
					},
					{
						type: "image",
						mimeType: "image/png",
						data: "data:image/png;base64,zzz",
					},
				],
			}),
		).toEqual([
			{ src: "https://cdn.example/x.jpg" },
			{ src: "data:image/png;base64,zzz" },
		]);
	});

	it("drops unsafe schemes", () => {
		expect(
			imagesFromMessage({
				blocks: [
					{
						type: "image",
						mimeType: "image/png",
						data: "javascript:alert(1)",
					},
				],
			}),
		).toEqual([]);
	});
});
