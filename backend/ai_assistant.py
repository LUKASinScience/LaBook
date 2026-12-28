"""Multi-provider AI assistant (Part B) — one shared tool surface
(ai_tools.py), one active provider at a time, picked in labook.config.json.
Only the Anthropic path is implemented so far (build + verify one path
before replicating to OpenAI/Gemini, per the plan)."""

import functools, json

from database import _load_config
import ai_tools


def get_provider_config():
    cfg = _load_config()
    provider = cfg.get("ai_provider")
    key = cfg.get(f"{provider}_api_key") if provider else None
    return provider, key


SYSTEM = """You are the assistant inside LaBook, a lab notebook. Answer in English, briefly and concretely.
Rules: You only propose changes; the user confirms each one. Never enter, change or invent measured results, never sign off, lock or delete anything.
Never invent amounts, times, temperatures or concentrations. When you write a protocol from a paper, use only what the pasted text states, quote the passage for each step, and list every missing detail under 'gaps'.
A paper's methods text is stored with the paper (get_paper). If it describes more than one procedure (for example expression, lysis, purification, assays), first list them numbered with one line each and ask the user which one to draft; draft nothing until they answer. If the paper has no methods text, ask the user to paste it into the paper in the Literature tab or into the chat.
Use the read tools to look things up before you answer; say so when a tool returns nothing. When explaining a chromatography or purification deviation, base it on the run's alerts and the lysis comparison and name the test that would check it; do not claim a cause as certain.
Users, projects and entries are given by the tools; ask when an id is unclear."""


def _tool(fn, pending):
    """What the model gets to call. Write tools only record a proposal; the user runs it via /api/ai/confirm."""
    @functools.wraps(fn)
    def run(**kwargs):
        if fn.__name__ in ai_tools.WRITE_TOOLS:
            pending.append({"name": fn.__name__, "input": kwargs})
            return "Not executed yet: LaBook asks the user to confirm this change."
        return json.dumps(fn(**kwargs), default=str)  # tool results must be text
    return run


def _clean_history(history) -> list:
    """The client sends history back: keep only user/assistant text, never tool blocks or other roles."""
    out = []
    for m in history if isinstance(history, list) else []:
        if not isinstance(m, dict) or m.get("role") not in ("user", "assistant"):
            continue
        text = m.get("content")
        if isinstance(text, list):
            text = "\n".join(str(b.get("text", "")) for b in text if isinstance(b, dict) and b.get("type") == "text")
        if isinstance(text, str) and text.strip():
            out.append({"role": m["role"], "content": text})
    return out


def _chat_anthropic(api_key, message, history):
    import anthropic
    from anthropic import beta_tool

    client = anthropic.Anthropic(api_key=api_key)
    pending = []
    tools = [beta_tool(_tool(fn, pending)) for fn in ai_tools.TOOL_FUNCTIONS.values()]

    messages = list(history) + [{"role": "user", "content": message}]
    runner = client.beta.messages.tool_runner(
        model="claude-opus-5",
        max_tokens=16000,
        system=SYSTEM,
        tools=tools,
        messages=messages,
    )

    tool_calls = []
    reply_text = ""
    for m in runner:
        for block in m.content:
            if block.type == "tool_use":
                tool_calls.append({"name": block.name, "input": block.input})
            elif block.type == "text":
                reply_text = block.text

    new_history = messages + ([{"role": "assistant", "content": reply_text}] if reply_text else [])
    return reply_text, tool_calls, new_history, pending


def chat(message: str, history: list = None) -> dict:
    provider, api_key = get_provider_config()
    if not provider or not api_key:
        raise RuntimeError("No AI provider configured — set one in Settings first")

    if not isinstance(message, str) or not message.strip():
        raise RuntimeError("Empty message")
    history = _clean_history(history)
    if provider == "anthropic":
        import anthropic
        try:
            reply, tool_calls, new_history, pending = _chat_anthropic(api_key, message, history)
        except anthropic.APIStatusError as e:
            hint = {401: "The API key was rejected. Check it under Tools → Assistant.", 403: "This API key may not use that model.",
                    429: "Too many requests or no credit left. Try again later.", 529: "The Anthropic API is overloaded. Try again in a moment."}
            raise RuntimeError(hint.get(e.status_code) or f"Anthropic API error ({e.status_code}): {str(e.message)[:200]}")
        except anthropic.APIConnectionError:
            raise RuntimeError("Could not reach the Anthropic API — check your connection")
    elif provider == "openai":
        raise RuntimeError("OpenAI provider not implemented yet")
    elif provider == "gemini":
        raise RuntimeError("Gemini provider not implemented yet")
    else:
        raise RuntimeError(f"Unknown provider: {provider}")

    return {"reply": reply, "tool_calls": tool_calls, "history": new_history, "pending": pending}
