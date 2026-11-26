import OpenAI from "openai";

const targets = [
  ["Gemini", "GEMINI_API_KEY", "https://generativelanguage.googleapis.com/v1beta/openai/", "GEMINI_STANDARD_MODEL"],
  ["Groq", "GROQ_API_KEY", "https://api.groq.com/openai/v1", "GROQ_HEAVY_MODEL"],
  ["OpenRouter", "OPENROUTER_API_KEY", "https://openrouter.ai/api/v1", "OPENROUTER_FREE_MODEL"],
];

let failed = false;
for (const [name, keyName, baseURL, modelName] of targets) {
  const apiKey = process.env[keyName];
  const model = process.env[modelName];
  if (!apiKey || !model) {
    console.error(`${name}: missing ${!apiKey ? keyName : modelName}`);
    failed = true;
    continue;
  }
  try {
    const client = new OpenAI({ apiKey, baseURL, maxRetries: 0, timeout: 7_000 });
    const response = await client.chat.completions.create({ model, messages: [{ role: "user", content: "Say hello in five words." }] });
    console.log(`${name}: ${response.choices[0]?.message.content}`);
  } catch (error) {
    console.error(`${name}: ${error instanceof Error ? error.message : "request failed"}`);
    failed = true;
  }
}
if (failed) process.exitCode = 1;
