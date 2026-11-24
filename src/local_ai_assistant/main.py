from fastapi import FastAPI

from local_ai_assistant.config import settings

app = FastAPI(
    title="Local AI Operations & Client Assistant",
    version="0.1.0",
)


@app.get("/health")
async def health() -> dict[str, str]:
    """Report API readiness without loading a model."""
    return {
        "status": "ok",
        "ollama_base_url": settings.ollama_base_url,
        "chat_model": settings.ollama_chat_model,
    }
