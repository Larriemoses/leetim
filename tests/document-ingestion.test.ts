import { describe, expect, it } from "vitest";
import { chunkText, safeStorageName } from "@/lib/document-ingestion";

describe("document ingestion", () => {
  it("creates bounded, ordered chunks", () => {
    const chunks = chunkText("First paragraph.\n\nSecond paragraph is longer.\n\nThird paragraph.", 35);
    expect(chunks.join("\n\n")).toContain("First paragraph.");
    expect(chunks.every((chunk) => chunk.length <= 35)).toBe(true);
  });

  it("sanitises uploaded filenames", () => {
    expect(safeStorageName("Client brief (final) #2.pdf")).toBe("Client-brief-final-2.pdf");
  });
});
