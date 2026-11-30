---
type: product
project: Leetim
status: active
updated: 2026-11-30
tags:
  - leetim/product
---

# Product overview

Leetim is a private, cloud-routed AI workspace with a minimal chat interface. It routes text and image tasks to configured providers, researches time-sensitive claims, reads private workspace documents, and keeps external actions behind explicit approval.

## Product principles

- Open-ended chat instead of hard-coded task categories.
- Exact manual model selection; fallback only in Auto mode.
- Automatic workload detection.
- Current claims trigger live web research and citations.
- Files are private, workspace-scoped, and used only for the active message unless referenced again.
- Saved Knowledge must be approved before `@` references can use it.
- Nothing sends or publishes without user approval.

## Main capabilities

- General chat with Gemini, Groq, and OpenRouter routing.
- Image generation through configured image providers.
- PDF, DOCX, Markdown, and text ingestion.
- Notes, prompts, skills, links, image references, and documents in Knowledge.
- `@Knowledge name` references and `/` quick commands.
- Voice recording and Groq Whisper transcription.
- Google authentication through Supabase.
- Research status, provider identity, citations, and usage reporting.

## Related notes

- [[02 - System Architecture]]
- [[03 - Current State]]
- [[07 - Roadmap]]
