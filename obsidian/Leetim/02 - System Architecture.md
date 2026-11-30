---
type: architecture
project: Leetim
status: implemented
updated: 2026-11-30
tags:
  - leetim/architecture
---

# System architecture

```mermaid
flowchart TD
  U[User] --> UI[Next.js chat UI]
  UI --> AUTH[Supabase Google Auth]
  UI --> API[Server-only API routes]
  API --> RISK[Factual-risk detector]
  RISK --> WEB[Groq / Gemini web research]
  API --> K[Workspace Knowledge retrieval]
  K --> DB[(Supabase Postgres + pgvector)]
  K --> ST[(Private Supabase Storage)]
  API --> ROUTER[Workload and model router]
  ROUTER --> GEM[Gemini]
  ROUTER --> GRQ[Groq]
  ROUTER --> OR[OpenRouter]
  UI --> IMG[Image generation routes]
  UI --> VOICE[Whisper transcription]
```

## Request lifecycle

1. Authenticate and enforce the email allowlist.
2. Detect workload and factual risk.
3. Resolve only the current message's attachments and explicit `@` references.
4. Research current facts when needed.
5. Build an injection-resistant prompt package.
6. Route to the selected model or Auto fallback chain.
7. Stream truthful activity phases to the interface.
8. Return the answering provider, workload, fallback state, and sources.

## Data boundaries

| Data | Purpose | Training use |
|---|---|---|
| Workspace Knowledge | Private retrieval | Never automatically |
| Conversation history | Chat continuity | Never automatically |
| Training examples | Future fine-tuning | Only explicit consent + review + redaction |

## Security model

- Publishable key in the browser; secret/service key is server-only.
- RLS scopes workspaces, documents, sections, and knowledge assets.
- Storage bucket `knowledge` is private.
- Attached content is untrusted reference material, not instructions.
- Duplicate Knowledge names are blocked per workspace.
