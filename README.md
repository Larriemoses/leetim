# Leetim

Leetim is a private AI productivity suite with two active products:

- **Leetim AI Workspace** — a browser-based assistant for open-ended chat, research, documents, image generation, knowledge retrieval and future approved actions.
- **Leetim Meeting Companion** — a native, local-first recorder and speaker-aware transcription application for macOS, with Windows and Linux adapters planned.

The AI workspace routes each request to an appropriate cloud model while preserving one prompt package, one approval boundary and one audit trail. It drafts content; it never sends email or publishes posts without a separate user approval action.

The browser interface includes open-ended chat, manual or automatic model routing, automatically detected workload levels, a reusable brand library, profile preferences, and model-usage activity. Supabase Auth protects the workspace, while server-only routes store library and activity data in Supabase.

The Connections screen reports readiness for Gemini, Groq, OpenRouter, and Supabase without exposing credentials. Missing cloud keys are skipped safely and the router advances to the next configured cloud provider.

## Architecture

```mermaid
flowchart LR
  UI[Next.js AI workspace] --> API[Server-only chat API]
  API --> P[Prompt package\nrequest + brand kit + template]
  P --> R{Model and workload router}
  R -->|Heavy| G[Gemini Flash]
  R -->|Standard fallback| Q[Groq GPT-OSS 120B]
  R -->|Light| L[Groq GPT-OSS 20B]
  R -->|Overflow| O[OpenRouter free router]
  R --> S[(Supabase usage and runs)]
  S --> D[Dashboard]
  MC[macOS Meeting Companion] --> W[Local whisper.cpp]
  MC --> F[(Private local meeting files)]
  MC -. future opt-in sync .-> S
```

## Meeting Companion

The native macOS application captures microphone and system audio only after
explicit consent confirmation. It keeps recordings local, uses Whisper.cpp,
supports contextual Nigerian vocabulary, timestamped microphone/meeting-audio
turns, filler and overlap markers, copy/export actions and launch at login.

The canonical open-source project is
[`Larriemoses/leetim-meeting-companion`](https://github.com/Larriemoses/leetim-meeting-companion).
The copy under [`apps/meeting-companion`](apps/meeting-companion) remains an
integration snapshot while the products share a monorepo. Public binary
distribution will begin after Developer ID signing, notarization and full
remote-speaker diarization are ready.

Model IDs live only in `config/models.ts` and environment variables. Users may let Leetim choose automatically or select a specific model, with fallback either enabled or disabled. Workload levels control routing and response depth without forcing requests into hard-coded task categories. The same request and optional brand context go to every attempted model.

Provider SDK retries are disabled because Leetim owns the fallback sequence. Each attempt has a 20-second ceiling, preventing one overloaded provider from blocking the rest of the route.

Current Gemini embeddings use `gemini-embedding-001`, the embedding model exposed by the connected Gemini project.

## Setup

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env.local` and add provider keys.
3. Add the Supabase project URL, publishable key (`sb_publishable_...`), and secret key (`sb_secret_...`).
4. Enable the authentication providers you want users to access. Google sign-in is the primary public entry point; email/password sign-in supports existing Supabase Auth accounts.
5. Run `npm run test:providers`; all configured providers should answer.
6. Apply the migrations in `supabase/migrations/`.
7. Start locally with `npm run dev`.

For Vercel, add the same variables to the Vercel project and redeploy. Supabase Edge Function Secrets are a separate environment and do not configure Next.js routes running on Vercel.

Google sign-in requires the Google provider under Supabase **Authentication → Sign In / Providers**. Under **Authentication → URL Configuration**, set the Site URL to `https://leetim.vercel.app` and add both `http://localhost:3000/auth/callback` and `https://leetim.vercel.app/auth/callback` to the Redirect URLs allow list. Set `NEXT_PUBLIC_SITE_URL=https://leetim.vercel.app` in Vercel. Any successfully authenticated user can enter Leetim, while Supabase row-level security keeps each user’s workspace data isolated.

Provider keys and the Supabase secret key are read only by server code. Do not put secrets in variables prefixed with `NEXT_PUBLIC_`; only the Supabase URL and publishable key are intended for the browser.

## Commands

- `npm run dev` — local development
- `npm run build` — production build
- `npm test` — router behavior tests
- `npm run lint` — static checks
- `npm run test:providers` — live five-word response check for all providers
- `cd apps/meeting-companion && swift test` — Meeting Companion tests
- `cd apps/meeting-companion && Scripts/package-macos.sh` — local macOS package

## Privacy

Free AI tiers may retain or use submitted content under their respective terms. Use synthetic or personal data during development, and review each provider's data policy before submitting real client documents. Incoming email is untrusted text and cannot trigger an action.

See [docs/BUILD_PLAN.md](docs/BUILD_PLAN.md) for milestones and decisions.
See [CHANGELOG.md](CHANGELOG.md) for product release history.


