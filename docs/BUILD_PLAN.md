# Build plan

## Milestone 1 — routing foundation

- [x] Next.js TypeScript application shell
- [x] Environment-backed provider and model configuration
- [x] Task-to-tier mapping
- [x] Fallback router for HTTP 429 and 5xx responses
- [x] Supabase schema for usage, runs, brand kits, and templates
- [x] Provider smoke-test script
- [x] Forced-429 router test
- [ ] Add the three API keys and run the live provider smoke test
- [ ] Create a Supabase project and apply the migration
- [ ] Reconsider an optional local inference route after the cloud product is deployed
- [x] Install and verify the local embedding model
- [ ] Install the local Qwen3 8B chat model

## Milestone 2 — daily workflow

- [x] Unified composer for email, brand, flyer, coding, and summary tasks
- [x] Optional brand-kit and output-template context
- [x] Draft-only approval language
- [x] Brand-kit and template management screens
- [x] Structured flyer output validation with exact-value checks and one repair attempt
- [x] Usage dashboard backed by Supabase when configured
- [ ] Gmail OAuth and draft creation

## Milestone 3 — retrieval and local privacy

- [x] Client-isolated document-store schema with pgvector and RLS
- [x] Separate private knowledge from opt-in training examples
- [ ] Apply and verify the knowledge-foundation migration in hosted Supabase
- [ ] Private attachment upload and ingestion pipeline
- [ ] One fixed Gemini embedding model per vector collection
- [ ] Relevant chunk retrieval before Standard-tier writing
- [ ] Optional local inference is deferred; the current product uses hosted cloud routes

See `docs/KNOWLEDGE_IMPLEMENTATION_PLAN.md` for the phased implementation and safeguards.

## Current model decisions — 25 November 2026

- Gemini heavy/standard: `gemini-3.8-flash`
- Gemini light: `gemini-3.5-flash-lite`
- Gemini embeddings: `gemini-embedding-2`
- Groq heavy/standard fallback: `openai/gpt-oss-120b`
- Groq light: `openai/gpt-oss-20b`
- OpenRouter overflow: `openrouter/free`

The former Groq light model `llama-3.1-8b-instant` was retired for free and developer use in August 2026. All identifiers remain configurable through environment variables.
