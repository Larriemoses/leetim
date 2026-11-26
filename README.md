# Leetim

Leetim routes each job to an appropriate free-tier model while preserving one prompt package, one approval boundary, and one audit trail. It drafts content; it never sends email or publishes posts without a separate user approval action.

The browser interface includes a task composer, reusable brand and template library, structured flyer checks, and model-usage activity. Supabase Auth protects the workspace, while server-only routes store library and activity data in Supabase.

The Connections screen reports readiness for Gemini, Groq, OpenRouter, and Supabase without exposing credentials. Missing cloud keys are skipped safely and the router advances to the next configured cloud provider.

## Architecture

```mermaid
flowchart LR
  UI[Next.js task screens] --> API[Server-only task API]
  API --> P[Prompt package\nrequest + brand kit + template]
  P --> R{Tier router}
  R -->|Heavy| G[Gemini Flash]
  R -->|Standard fallback| Q[Groq GPT-OSS 120B]
  R -->|Light| L[Groq GPT-OSS 20B]
  R -->|Overflow| O[OpenRouter free router]
  R --> S[(Supabase usage and runs)]
  S --> D[Dashboard]
```

Model IDs live only in `config/models.ts` and environment variables. A task remains on its configured tier and falls back when a provider is not configured, rate-limited, or unavailable. The same instructions, brand kit, template, examples, and output contract go to every model.

Provider SDK retries are disabled because Leetim owns the fallback sequence. Each attempt has a 20-second ceiling, preventing one overloaded provider from blocking the rest of the route.

Current Gemini embeddings use `gemini-embedding-001`, the embedding model exposed by the connected Gemini project.

## Setup

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env.local` and add provider keys.
3. Add the Supabase project URL, publishable key (`sb_publishable_...`), secret key (`sb_secret_...`), and the comma-separated `LEETIM_ALLOWED_EMAILS` allowlist.
4. Create each allowed account under Supabase **Authentication → Users**. Leetim deliberately has no public sign-up route.
5. Run `npm run test:providers`; all configured providers should answer.
6. Apply the migrations in `supabase/migrations/`.
7. Start locally with `npm run dev`.

For Vercel, add the same variables to the Vercel project and redeploy. Supabase Edge Function Secrets are a separate environment and do not configure Next.js routes running on Vercel.

Google sign-in requires the Google provider under Supabase **Authentication → Sign In / Providers** and both `http://localhost:3000/auth/callback` and the production `/auth/callback` URL in Supabase's redirect allow list. The server still enforces `LEETIM_ALLOWED_EMAILS` after Google authentication.

Provider keys and the Supabase secret key are read only by server code. Do not put secrets in variables prefixed with `NEXT_PUBLIC_`; only the Supabase URL and publishable key are intended for the browser.

Flyer output is parsed as JSON and checked against its selected template. Product name, price, link, and phone must exactly match the selected brand kit, and blocked words trigger one automatic repair attempt before the draft is flagged for review.

## Commands

- `npm run dev` — local development
- `npm run build` — production build
- `npm test` — router behavior tests
- `npm run lint` — static checks
- `npm run test:providers` — live five-word response check for all providers

## Privacy

Free AI tiers may retain or use submitted content under their respective terms. Use synthetic or personal data during development, and review each provider's data policy before submitting real client documents. Incoming email is untrusted text and cannot trigger an action.

See [docs/BUILD_PLAN.md](docs/BUILD_PLAN.md) for milestones and decisions.
