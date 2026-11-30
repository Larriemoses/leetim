# Leetim knowledge and model implementation plan

## Product principle

Leetim keeps three data classes separate:

1. **Private knowledge** — user and client documents used only for retrieval.
2. **Conversation history** — operational chat context, deletable by the user.
3. **Training examples** — explicitly consented, reviewed, and redacted examples used for periodic fine-tuning.

Uploading a document or sending a message never grants training consent.

## Target request flow

```text
User request
  -> factual-risk classifier
  -> private workspace retrieval
  -> live research when facts may have changed
  -> selected answer model
  -> claim verification and repair
  -> cited response
```

## Phase 1 — secure data foundation

- [x] Define personal, client, and project workspaces.
- [x] Define workspace membership and roles.
- [x] Define private documents and document sections.
- [x] Define a separate, opt-in training-example store.
- [x] Add RLS policies for every exposed table.
- [x] Add a private `knowledge` Storage bucket and membership-aware policies.
- [x] Add indexes for ownership, membership, processing, and retrieval queries.
- [ ] Apply migration `0003_knowledge_foundation.sql` to the hosted Supabase project.
- [ ] Run Supabase security and performance advisors.
- [ ] Verify owner/member isolation with two authenticated test users.

## Phase 2 — attachments and ingestion

- [ ] Add workspace creation and selection to the interface.
- [ ] Add document upload in the composer and Knowledge view.
- [ ] Accept PDF, DOCX, Markdown, and plain text with size and MIME validation.
- [ ] Store originals in the private `knowledge` bucket.
- [ ] Extract text and preserve page/section provenance.
- [ ] Chunk documents deterministically and deduplicate by SHA-256.
- [ ] Generate embeddings asynchronously and expose processing status.
- [ ] Support document deletion, replacement, and re-indexing.

## Phase 3 — retrieval

- [ ] Select one embedding model and dimension for each vector collection.
- [ ] Add permission-aware semantic and keyword retrieval.
- [ ] Retrieve only from the selected workspace.
- [ ] Attach document title and page/section citations to answers.
- [ ] Add retrieval quality tests for leakage, relevance, and stale documents.

## Phase 4 — factual accuracy

- [ ] Replace keyword-only research detection with factual-risk classification.
- [ ] Build multi-query research plans for high-risk questions.
- [ ] Rank official and primary sources ahead of secondary sources.
- [ ] Extract claims from the draft and verify each against evidence.
- [ ] Repair or remove contradicted and unsupported claims.
- [ ] Distinguish `researched`, `cross-checked`, and `limited evidence` in the UI.

## Phase 5 — feedback and training dataset

- [ ] Add helpful, incorrect, outdated, and wrong-source feedback.
- [ ] Let users submit a corrected ideal response.
- [ ] Require explicit training consent for every example.
- [ ] Redact credentials, personal data, and client-confidential information.
- [ ] Add review states: pending, approved, rejected, and withdrawn.
- [ ] Export only approved and redacted examples into versioned datasets.

## Phase 6 — Leetim fine-tuning

- [ ] Establish baseline evaluations before training.
- [ ] Collect at least 500–1,000 high-quality approved examples.
- [ ] Fine-tune an open-weight 7B–14B model with LoRA/QLoRA on temporary cloud GPUs.
- [ ] Evaluate accuracy, formatting, tool selection, leakage, and regressions.
- [ ] Deploy the adapter behind an on-demand endpoint with model versioning.
- [ ] Use the Leetim model for routing and repeatable workflows first.
- [ ] Retain external frontier models for difficult reasoning and independent verification.

## Non-negotiable safeguards

- Client documents are not global training data.
- Training consent is opt-in, specific, revocable, and auditable.
- Deleting a document removes it from retrieval and schedules its derived chunks for deletion.
- Every retrieval is scoped to an authenticated workspace membership.
- Service-role credentials remain server-only and are never used by the browser.
- A fine-tuned model is never treated as a source of current facts.

