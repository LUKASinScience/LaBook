"""HTTPS for phone access in the desktop app: a self-signed cert for the LAN IP
and a second uvicorn listener (same app, same lockdown middleware) that only
runs while phone scanning is on. Needs the `openssl` CLI (present on macOS)."""
import os, subprocess, tempfile, threading, time
from pathlib import Path
from database import HOME, _load_config, get_lan_ip

TLS_PORT = int(os.environ.get("LABOOK_TLS_PORT", 8443))
running = False  # True once the watcher thread exists, i.e. frozen app (read by /api/lan-ip)
_DIR = HOME / "phone-tls"

def ensure_cert(ip: str) -> tuple[Path, Path]:
    """Self-signed cert (2 years) with SAN = ip + localhost; re-made if the IP changed."""
    _DIR.mkdir(parents=True, exist_ok=True)
    crt, key, ipf = _DIR / "phone.crt", _DIR / "phone.key", _DIR / "phone.ip"
    if crt.exists() and key.exists() and ipf.exists() and ipf.read_text() == ip \
            and time.time() - crt.stat().st_mtime < 700 * 86400:
        return crt, key
    old = os.umask(0o077)  # key is never group/world readable, not even briefly
    try:
        subprocess.run(
            ["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "730",
             "-subj", "/CN=LaBook", "-keyout", str(key), "-out", str(crt),
             "-addext", f"subjectAltName=DNS:localhost,IP:{ip},IP:127.0.0.1"],
            check=True, capture_output=True)
    finally:
        os.umask(old)
    key.chmod(0o600)
    ipf.write_text(ip)
    return crt, key

def serve_while_enabled(app):
    """Daemon thread: start/stop the HTTPS listener as phone scanning is toggled."""
    import uvicorn
    global running
    running = True
    def loop():
        srv = None; cur_ip = None
        while True:
            try:
                ip = get_lan_ip()["ip"] if _load_config().get("mobile_scanning_enabled") and _load_config().get("phone_secure") else None
                if srv and ip != cur_ip:  # turned off or IP changed
                    srv.should_exit = True; t.join(10); srv = None
                if ip and not srv:
                    crt, key = ensure_cert(ip)
                    srv = uvicorn.Server(uvicorn.Config(app, host="0.0.0.0", port=TLS_PORT,
                                                        ssl_certfile=str(crt), ssl_keyfile=str(key)))
                    srv.install_signal_handlers = lambda: None  # not the main thread
                    t = threading.Thread(target=srv.run, daemon=True); t.start()
                    cur_ip = ip
            except Exception as e:  # keep polling; HTTP listener is unaffected
                print("phone_tls:", e)
            time.sleep(2)
    threading.Thread(target=loop, daemon=True).start()
