---
type: lessons
project: Leetim
status: active
updated: 2026-11-30
tags:
  - leetim/lessons
---

# Problems and lessons

## Models can confidently provide outdated information

**Lesson:** Model memory is not evidence. Time-sensitive and high-risk topics need live research, source links, and eventually claim verification.

## Provider identity can become misleading

**Lesson:** Report the provider that actually answered, not the provider first requested.

## Generated flyer typography is unreliable

**Lesson:** Generate the visual background, then composite exact text deterministically.

## RLS policies can recurse

**Lesson:** Policies on `workspaces` and `workspace_members` must not query each other directly. Use a private, audited helper function.

## Duplicate Knowledge names make `@` ambiguous

**Lesson:** Enforce case-insensitive uniqueness per workspace and preserve old duplicates with safe suffixes.

## Attachment persistence creates wrong answers

**Lesson:** Composer state must be an exact declaration of the current turn. Previous files must not remain silently active.

## Model capability statements need prompt grounding

**Lesson:** When research or document excerpts are supplied, explicitly tell the answering model it has those capabilities for the current request.
