import { describe, expect, it } from "vitest";
import { isImageGenerationRequest } from "../lib/image-intent";

describe("image generation intent", () => {
  it.each([
    "Generate an image of a cat wearing glasses",
    "Create a cinematic photo of Lagos at night",
    "Design a poster for my coffee shop",
    "Design a Thanksgiving flyer for FaithCine",
    "Create a flier wishing our customers a happy anniversary",
    "Make an Instagram graphic for our product launch",
    "Design a YouTube thumbnail for this video",
    "Create a Christmas greeting card for our clients",
    "Draw an illustration of a green dragon",
  ])("detects %s", (request) => expect(isImageGenerationRequest(request)).toBe(true));

  it.each([
    "Can you generate an image?",
    "Describe this image",
    "How does image generation work?",
    "Write an image prompt for a cat",
  ])("does not misroute %s", (request) => expect(isImageGenerationRequest(request)).toBe(false));
});
