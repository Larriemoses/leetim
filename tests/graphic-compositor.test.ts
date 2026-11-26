import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { compositeGraphicText, extractExactHeadline, stripQuotedWording } from "../lib/graphic-compositor";

describe("graphic typography extraction", () => {
  it("extracts an explicitly labelled headline", () => {
    const prompt = "Use the exact headline “Happy Thanksgiving from FaithCine”.";
    expect(extractExactHeadline(prompt)).toBe("Happy Thanksgiving from FaithCine");
  });

  it("removes quoted wording from the diffusion prompt", () => {
    const prompt = "Design a flyer with “Happy Thanksgiving from FaithCine”.";
    expect(stripQuotedWording(prompt)).toBe("Design a flyer with the supplied headline.");
  });

  it("composites exact typography onto a portrait image", async () => {
    const background = await sharp({ create: { width: 64, height: 64, channels: 3, background: "#d9772a" } }).jpeg().toBuffer();
    const output = await compositeGraphicText(background.toString("base64"), "Use the exact headline “Happy Thanksgiving from FaithCine” at https://faithcine.com", 768, 1024);
    const metadata = await sharp(Buffer.from(output, "base64")).metadata();
    expect(metadata).toMatchObject({ format: "jpeg", width: 768, height: 1024 });
  });
});
