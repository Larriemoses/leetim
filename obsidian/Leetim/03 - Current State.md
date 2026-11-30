---
type: status
project: Leetim
status: active
updated: 2026-11-30
tags:
  - leetim/status
---

# Current state

## Working

- Production deployment at `https://leetim.vercel.app`.
- Google authentication and protected API routes.
- General chat, exact model selection, Auto fallback, workload detection.
- Adaptive Markdown rendering and chat history.
- Live web research with cited sources.
- Image generation model selection.
- Voice recording and transcription.
- Private document ingestion and text extraction.
- Knowledge notes, prompts, skills, links, image references, and documents.
- Approval, editing, deletion, duplicate-name protection, and `@` references.
- Clickable document cards and side preview.
- One-message attachment scoping to prevent stale-file reuse.

## Partially implemented

- Retrieval uses direct approved references and extracted text; semantic embeddings are not yet the primary retrieval path.
- Live research is grounded, but claim-by-claim verification and repair remain future work.
- Image references can store descriptions; full multimodal Knowledge analysis needs a vision-capable route.

## Not implemented

- Gmail draft integration.
- Facebook/social OAuth actions.
- General MCP connection marketplace.
- Fine-tuned Leetim model.
- Multi-user isolation test suite using two authenticated accounts.
