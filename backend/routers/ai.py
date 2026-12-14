from fastapi import APIRouter, HTTPException
import ai_assistant, ai_tools
from database import _load_config, _save_config

router = APIRouter()

# ── AI assistant ─────────────────────────────────────────────────────────────
@router.get("/api/ai/status")
def ai_status():
    provider, key = ai_assistant.get_provider_config()
    return {"provider": provider, "configured": bool(provider and key)}

@router.post("/api/ai/provider")
def ai_set_provider(body: dict):
    provider = body.get("provider")
    api_key = body.get("api_key")
    if provider not in ("anthropic", "openai", "gemini"):
        raise HTTPException(400, "Unknown provider")
    if not api_key:
        raise HTTPException(400, "Missing api_key")
    cfg = _load_config()
    cfg["ai_provider"] = provider
    cfg[f"{provider}_api_key"] = api_key
    _save_config(cfg)
    return {"ok": True}

@router.post("/api/ai/chat")
def ai_chat(body: dict):
    try:
        return ai_assistant.chat(body.get("message", ""), body.get("history", []))
    except RuntimeError as e:
        raise HTTPException(400, str(e))

@router.post("/api/ai/confirm")
def ai_confirm(body: dict):
    """Run one write action the assistant proposed, after the user clicked Allow."""
    name, args = body.get("name"), body.get("input")
    if name not in ai_tools.WRITE_TOOLS or not isinstance(args, dict):
        raise HTTPException(400, "Not a confirmable action")
    try:
        return ai_tools.TOOL_FUNCTIONS[name](**args)
    except (TypeError, ValueError) as e:
        raise HTTPException(400, f"Invalid action: {e}")
