---
type: dashboard
project: Leetim
status: active
updated: 2026-11-30
tags:
  - leetim
  - dashboard
---

# Leetim project vault

This vault records what Leetim is, why decisions were made, what has shipped, and what remains.

## Start here

- [[01 - Product Overview]]
- [[02 - System Architecture]]
- [[03 - Current State]]
- [[04 - Release Timeline]]
- [[05 - Decisions]]
- [[06 - Problems and Lessons]]
- [[07 - Roadmap]]
- [[08 - Analysis Dashboard]]
- [[09 - Meeting Companion]]

## Current focus

1. Validate one-message attachment scoping in production.
2. Improve permission-aware retrieval with embeddings and citations.
3. Add evidence verification after live research.
4. Build Gmail and other approval-gated connections.

## Source material

- [[../../docs/BUILD_PLAN|Build plan]]
- [[../../docs/KNOWLEDGE_IMPLEMENTATION_PLAN|Knowledge implementation plan]]
- `supabase/migrations/` — deployed database history
- Git history — shipped implementation history

> [!important]
> Private client documents, chat history, and consented training examples are separate data classes. Uploading a file never grants training consent.
