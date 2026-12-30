import os, secrets, sqlite3
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from pathlib import Path
from urllib.parse import unquote, urlsplit
from database import _load_config, init_db_for_user, get_all_known_users, get_user_data_dir, request_user, request_conns, close_request_conns
import lab_share

from routers import (
    auth, setup, projects, papers, protocols, inventory, stocks, orders,
    templates, import_, entries, planned, samples, vaults, ai,
    lab_share_routes, cell_lines, cluster_log, grids, bench_log,
    entry_extras, relion_import, inbox, booking, memory, provenance, chromatography, purification,
)

app = FastAPI(title="LaBook API", version="0.8.2", description="Local API of the LaBook lab notebook")

@app.on_event("startup")
def _migrate_known_users():
    # A restored browser session skips login, so migrate every known DB at start.
    for u in get_all_known_users():
        try:
            if get_user_data_dir(u) and get_user_data_dir(u).exists(): init_db_for_user(u)  # unmounted drive: do not create an empty DB
        except Exception as e: print(f"[startup] migration skipped for {u}: {e}")

app.add_middleware(CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True, allow_methods=["*"], allow_headers=["*"])

def _phone_ok(request: Request) -> bool:
    tok = _load_config().get("phone_token")
    given = request.query_params.get("t") or request.cookies.get("lb_t") or ""
    return bool(tok) and secrets.compare_digest(given.encode(), tok.encode())

@app.middleware("http")
async def lan_lockdown_middleware(request: Request, call_next):
    """The backend binds 0.0.0.0 (not just 127.0.0.1) so Shared Inventory
    hosts/clients can reach each other over the LAN — but nothing else
    should become newly LAN-reachable just because of that wider bind.
    Every route stays loopback-only, except /api/inventory*/api/stocks*
    which get proxied (client role) or token-checked (host role) below."""
    client_host = request.client.host if request.client else None
    is_local = client_host in ("127.0.0.1", "::1", None)
    path = request.url.path
    if not is_local and _phone_ok(request):
        # Phone paired via the sidebar QR code: full access, like the desktop.
        # ponytail: skips the shared-inventory client proxy below; add if a
        # client-role install needs the phone to see the host's inventory.
        resp = await call_next(request)
        resp.set_cookie("lb_t", _load_config()["phone_token"], httponly=True, samesite="lax", secure=request.url.scheme == "https")
        return resp
    if path.startswith(lab_share.SHARED_PATH_PREFIXES):
        cfg = _load_config()
        remote = cfg.get("lab_db_remote")
        if remote and is_local:
            # Client role: our own frontend's inventory calls always proxy
            # out to the host — never touch our own local lab.db.
            return await lab_share.proxy_to_host(request, remote)
        if is_local:
            # Our own frontend, host role or not — always allowed straight
            # through to the local lab.db. Enabling host mode must not lock
            # the host itself out of its own Inventory tab.
            return await call_next(request)
        # Non-local request to inventory/stocks: only a LAN peer with the
        # right token gets in; otherwise treated like any other endpoint.
        token = cfg.get("lab_share_token")
        if token and request.headers.get("x-lab-token") == token:
            return await call_next(request)
        status = 401 if token else 404
        detail = "Invalid or missing lab share token" if token else "Not Found"
        return JSONResponse({"detail": detail}, status_code=status)
    if not is_local:
        return JSONResponse({"detail": "Not Found"}, status_code=404)
    return await call_next(request)

@app.middleware("http")
async def revalidate_html(request: Request, call_next):
    """index.html names the hashed JS bundle; if a webview caches it, an updated app keeps showing the old UI."""
    resp = await call_next(request)
    if request.url.path in ("/", "/index.html"):
        resp.headers["Cache-Control"] = "no-cache"
        # 'unsafe-eval': 3Dmol needs it. Inline scripts and foreign script hosts stay blocked, so injected HTML can't run code.
        resp.headers["Content-Security-Policy"] = (
            "default-src 'self'; script-src 'self' 'unsafe-eval'; "
            "style-src 'self' 'unsafe-inline'; font-src 'self' data:; "
            "img-src 'self' data: blob:; connect-src 'self' https://rest.uniprot.org; worker-src 'self' blob:; "
            "frame-src 'self' blob:; media-src 'self' blob:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'")
    return resp

LOCAL_HOSTS = {"127.0.0.1", "localhost", "::1"}
_hostname = lambda v: urlsplit("//" + v).hostname or ""

@app.middleware("http")
async def per_request_db_scope(request: Request, call_next):
    """Reject DNS-rebinding (loopback request with a foreign Host) and cross-site writes (foreign Origin),
    scope id lookups to the logged-in user (cookie lb_user) and close this request's DB connections."""
    host = _hostname(request.headers.get("host", ""))
    if host and (request.client is None or request.client.host in ("127.0.0.1", "::1")) and host not in LOCAL_HOSTS:
        return JSONResponse({"detail": "Bad host"}, status_code=403)
    origin = request.headers.get("origin")
    if origin and request.method not in ("GET", "HEAD", "OPTIONS"):
        oh = urlsplit(origin).hostname or ""
        if oh not in LOCAL_HOSTS and oh != host:
            return JSONResponse({"detail": "Cross-site request refused"}, status_code=403)
    # Desktop app: the shell starts this backend with LABOOK_TOKEN and opens the page with ?t=<token>.
    # Loopback requests then need the cookie set from that first visit, so other local programs,
    # other users of the machine and web pages in other browsers can't use the API.
    token = os.environ.get("LABOOK_TOKEN")
    if token and (request.client is None or request.client.host in ("127.0.0.1", "::1")):
        if secrets.compare_digest(request.query_params.get("t", "").encode(), token.encode()):
            resp = RedirectResponse(request.url.path, status_code=303)
            resp.set_cookie("lb_auth", token, httponly=True, samesite="strict")
            return resp
        if not secrets.compare_digest(request.cookies.get("lb_auth", "").encode(), token.encode()):
            return JSONResponse({"detail": "Unauthorized"}, status_code=401)
    conns = []
    request_conns.set(conns)
    request_user.set(unquote(request.cookies.get("lb_user", "")) or None)
    try:
        return await call_next(request)
    finally:
        close_request_conns(conns)

@app.exception_handler(RequestValidationError)
async def invalid_input(request: Request, exc: RequestValidationError):
    """422 without echoing the input back (a NaN in it cannot be written as JSON)."""
    return JSONResponse({"detail": [{"loc": list(e["loc"]), "msg": e["msg"]} for e in exc.errors()]}, status_code=422)

@app.exception_handler(sqlite3.IntegrityError)
async def integrity_error(request: Request, exc: sqlite3.IntegrityError):
    """A reference to a row that does not exist, or a duplicate: a clear 400 instead of a crash (the open transaction is rolled back)."""
    return JSONResponse({"detail": "This refers to something that does not exist, or it duplicates an existing entry."}, status_code=400)

app.include_router(auth.router)
app.include_router(setup.router)
app.include_router(projects.router)
app.include_router(papers.router)
app.include_router(protocols.router)
app.include_router(inventory.router)
app.include_router(stocks.router)
app.include_router(orders.router)
app.include_router(templates.router)
app.include_router(import_.router)
app.include_router(entries.router)
app.include_router(planned.router)
app.include_router(samples.router)
app.include_router(cell_lines.router)
app.include_router(cluster_log.router)
app.include_router(grids.router)
app.include_router(bench_log.router)
app.include_router(entry_extras.router)
app.include_router(relion_import.router)
app.include_router(memory.router)
app.include_router(provenance.router)
app.include_router(inbox.router)
app.include_router(booking.router)
app.include_router(vaults.router)
app.include_router(ai.router)
app.include_router(lab_share_routes.router)
app.include_router(chromatography.router)
app.include_router(purification.router)

# ── Static frontend ───────────────────────────────────────────────────────────
_dist = Path(os.environ.get("LABOOK_DIST") or Path(__file__).parent.parent / "frontend" / "dist")
if _dist.exists():
    app.mount("/", StaticFiles(directory=str(_dist), html=True), name="static")

if __name__ == "__main__":  # frozen sidecar entry point (PyInstaller)
    import uvicorn, phone_tls
    phone_tls.serve_while_enabled(app)
    uvicorn.run(app, host="0.0.0.0", port=int(os.environ.get("LABOOK_PORT", 8080)))
