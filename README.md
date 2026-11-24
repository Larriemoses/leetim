# Local AI Operations & Client Assistant

A private, local-first AI workspace for drafting emails, creating social content,
running approved workflows, and eventually grounding responses in isolated client
knowledge bases with retrieval-augmented generation (RAG).

## Target environment

- macOS on Apple Silicon (tested target: M1 Pro, 16 GB unified memory)
- Ollama for local inference
- Python and FastAPI for the control layer
- Human approval before external actions such as sending email

## Roadmap

1. Connect to Ollama and expose a small local API.
2. Add reusable email and social-writing personas.
3. Add draft-only email and task integrations.
4. Add isolated RAG workspaces for each client or project.

## Repository layout

```text
src/local_ai_assistant/   Application package
data/                     Local client data (ignored by Git)
.env.example              Safe configuration template
```

## Local setup

1. Install Python 3.11 or newer and Ollama.
2. Create and activate a virtual environment:

   ```bash
   python3 -m venv .venv
   source .venv/bin/activate
   ```

3. Install the project:

   ```bash
   pip install -e .
   ```

4. Copy `.env.example` to `.env`, then start the API:

   ```bash
   uvicorn local_ai_assistant.main:app --reload
   ```

The API will be available at `http://127.0.0.1:8000`. Ollama is expected at
`http://127.0.0.1:11434` by default.

## Privacy defaults

Local documents, vector databases, credentials, generated output, and environment
files are excluded from Git. Client workspaces should remain separate at both the
storage and retrieval layers.
