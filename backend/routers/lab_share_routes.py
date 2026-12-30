from fastapi import APIRouter, HTTPException
import lab_share
from database import _load_config, _save_config, get_lan_ip

router = APIRouter()

@router.post("/api/lab-share/host/enable")
def lab_share_host_enable():
    cfg = _load_config()
    cfg.pop("lab_db_remote", None)
    if not cfg.get("lab_share_token"):
        cfg["lab_share_token"] = lab_share.new_share_token()
    _save_config(cfg)
    return {"token": cfg["lab_share_token"], "ip": get_lan_ip()["ip"]}

@router.post("/api/lab-share/host/disable")
def lab_share_host_disable():
    cfg = _load_config()
    cfg.pop("lab_share_token", None)
    _save_config(cfg)
    return {"ok": True}

@router.get("/api/lab-share/status")
def lab_share_status():
    cfg = _load_config()
    if cfg.get("lab_db_remote"):
        return {"role": "client", "remote": cfg["lab_db_remote"]}
    if cfg.get("lab_share_token"):
        return {"role": "host", "token": cfg["lab_share_token"], "ip": get_lan_ip()["ip"]}
    return {"role": "none"}

@router.post("/api/lab-share/client/connect")
async def lab_share_client_connect(body: dict):
    url = (body.get("url") or "").strip().rstrip("/")
    token = (body.get("token") or "").strip()
    if not url or not token:
        raise HTTPException(400, "URL and token are required")
    from urllib.parse import urlsplit
    u = urlsplit(url)  # plain http(s)://host[:port] only: no path/query/fragment/credentials, so the check below can't be aimed at another service
    if u.scheme not in ("http", "https") or not u.hostname or u.path or u.query or u.fragment or u.username or u.password or "#" in url:
        raise HTTPException(400, "Use the plain address of the host, e.g. http://192.168.1.20:8080")
    import httpx
    try:
        async with httpx.AsyncClient(timeout=5.0, verify=False) as client:
            r = await client.get(f"{url}/api/inventory", headers={"x-lab-token": token})
        if r.status_code != 200:
            raise HTTPException(400, f"Host rejected the connection ({r.status_code}) — check the token")
    except httpx.HTTPError:
        raise HTTPException(400, "Could not reach that host — check the address")
    cfg = _load_config()
    cfg.pop("lab_share_token", None)
    cfg["lab_db_remote"] = {"url": url, "token": token}
    _save_config(cfg)
    return {"ok": True}

@router.post("/api/lab-share/client/disconnect")
def lab_share_client_disconnect():
    cfg = _load_config()
    cfg.pop("lab_db_remote", None)
    _save_config(cfg)
    return {"ok": True}

@router.get("/api/lan-ip")
def get_lan_ip_route():
    import phone_tls
    return {**get_lan_ip(), "token": _load_config().get("phone_token"),
            "tls_port": phone_tls.TLS_PORT if phone_tls.running else None,
            "secure": _load_config().get("phone_secure", False)}
