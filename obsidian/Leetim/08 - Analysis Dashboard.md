---
type: analysis
project: Leetim
status: active
updated: 2026-11-30
tags:
  - leetim/analysis
---

# Analysis dashboard

## Product health questions

- Does every factual answer show whether research was used?
- Can users tell which provider actually answered?
- Does a newly attached file always replace stale context?
- Can every cited source be opened and verified?
- Can one workspace ever retrieve another workspace's data?
- Does deleting Knowledge remove both the original and derived sections?

## Current strengths

- Clear privacy boundary and approval model.
- Multiple model providers reduce outage risk.
- Minimal interface with visible routing and research state.
- Private, workspace-isolated Knowledge foundation.
- Strong iteration history backed by tests and Git commits.

## Current risks

| Risk | Impact | Mitigation |
|---|---|---|
| Keyword-only research detection | A current claim may skip research | Add factual-risk classification |
| No claim-by-claim verification | Sources may not support every statement | Extract and verify claims |
| Direct excerpt context limits | Large documents may lose relevant sections | Add hybrid retrieval |
| Provider free-tier limits | Slow or failed responses | Health-aware Auto fallback |
| Single-user testing | RLS regressions may be missed | Add two-user isolation tests |

## Monthly review

1. Review [[04 - Release Timeline]].
2. Update [[03 - Current State]].
3. Convert repeated bugs into decisions or safeguards.
4. Reorder [[07 - Roadmap]] by user impact and risk.
5. Record measurable results in a new note from [[Templates/Review Template]].
