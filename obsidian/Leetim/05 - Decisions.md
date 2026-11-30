---
type: decision-log
project: Leetim
status: active
updated: 2026-11-30
tags:
  - leetim/decisions
---

# Decision log

## Cloud-first inference

**Decision:** Use cloud routes instead of requiring a local Mac to remain online.

**Reason:** Leetim is a hosted product; local Ollama would make the user's computer part of production infrastructure.

## External models remain

**Decision:** Do not train a foundation model from scratch.

**Reason:** Use RAG for private facts, live research for current facts, and later fine-tune a smaller model only for repeatable behavior after a consented evaluation dataset exists.

## Knowledge is not training consent

**Decision:** Separate private Knowledge from training examples.

**Reason:** Client documents and conversations must never silently become model-training data.

## Exact manual model routing

**Decision:** A named model never silently falls back; Auto may fall back.

**Reason:** Provider labels must accurately identify the model that generated the response.

## One-message attachment scope

**Decision:** Files in the composer apply to the next message only.

**Reason:** Persistent attachments caused new questions to use stale documents. Old cards remain previewable, and users can deliberately reuse files through `@`.

## Deterministic flyer text

**Decision:** Render important flyer copy in code rather than trusting diffusion models to spell it.

**Reason:** Image models repeatedly produced malformed or unreadable text.
