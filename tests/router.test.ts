import OpenAI from "openai";
import { beforeEach, describe, expect, it } from "vitest";
import { clearRestingModels, routeCompletion, type CompletionCaller } from "@/lib/router";

describe("model router", () => {
  beforeEach(() => clearRestingModels());

  it("falls back after a 429 and reports the answering model", async () => {
    let calls = 0;
    const caller: CompletionCaller = async () => {
      calls += 1;
      if (calls === 1) throw new OpenAI.APIError(429, { message: "limited" }, "limited", new Headers());
      return { content: "backup answer", tokens: 12 };
    };
    const result = await routeCompletion({ tier: "standard", task: "email_draft", system: "rules", user: "write", temperature: 0.2 }, caller);
    expect(result.content).toBe("backup answer");
    expect(result.fallbackUsed).toBe(true);
    expect(calls).toBe(2);
  });
});
