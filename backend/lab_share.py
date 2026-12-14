"""Shared Inventory/Stock Solutions across independent LaBook installations.

One install acts as HOST (serves its own local lab.db over HTTP), others as
CLIENT (proxy /api/inventory* and /api/stocks* requests to the host instead
of touching their own lab.db). No shared-file SQLite access between
machines — that's unreliable for concurrent writers. See claude_progress.md
for the design rationale.
"""
import secrets
import httpx
from starlette.requests import Request
from starlette.responses import Response, JSONResponse

SHARED_PATH_PREFIXES = ("/api/inventory", "/api/stocks")


def new_share_token() -> str:
    return secrets.token_urlsafe(24)


async def proxy_to_host(request: Request, remote: dict) -> Response:
    """Forward one request byte-for-byte to the host and return its response
    unchanged. Raw-bytes passthrough (not re-parsed/re-encoded) so this
    works identically for JSON bodies and the multipart .xlsx import."""
    url = remote["url"].rstrip("/") + request.url.path + (f"?{request.url.query}" if request.url.query else "")
    headers = {k: v for k, v in request.headers.items() if k.lower() not in ("host", "content-length")}
    headers["x-lab-token"] = remote["token"]
    body = await request.body()
    try:
        async with httpx.AsyncClient(timeout=httpx.Timeout(15.0, connect=3.0), verify=False) as client:
            resp = await client.request(request.method, url, content=body, headers=headers)
        return Response(content=resp.content, status_code=resp.status_code,
                         media_type=resp.headers.get("content-type"))
    except httpx.ConnectError:
        return JSONResponse({"detail": "Shared inventory host unreachable"}, status_code=503)
    except httpx.TimeoutException:
        return JSONResponse({"detail": "Shared inventory host timed out"}, status_code=503)
    except httpx.HTTPError as e:
        return JSONResponse({"detail": f"Shared inventory host error: {e}"}, status_code=502)
