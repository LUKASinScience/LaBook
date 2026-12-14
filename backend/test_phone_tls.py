"""Phone HTTPS: cert (SAN, 0600 key) and a real TLS handshake against the 2nd listener."""
import os, tempfile, ssl, socket, stat, subprocess, threading, time
os.environ["LABOOK_HOME"] = tempfile.mkdtemp() + "/home"
import uvicorn, main, phone_tls

def test_phone_tls():
    crt, key = phone_tls.ensure_cert("192.168.1.50")
    if os.name != "nt":  # Windows has no POSIX file modes
        assert stat.S_IMODE(key.stat().st_mode) == 0o600
    txt = subprocess.run(["openssl", "x509", "-in", str(crt), "-noout", "-text"], capture_output=True, text=True).stdout
    assert "IP Address:192.168.1.50" in txt and "DNS:localhost" in txt
    assert phone_tls.ensure_cert("192.168.1.50")[0].read_bytes() == crt.read_bytes()  # reused
    old = crt.read_bytes(); phone_tls.ensure_cert("10.0.0.2"); assert crt.read_bytes() != old  # IP change
    with socket.socket() as s: s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]
    srv = uvicorn.Server(uvicorn.Config(main.app, host="127.0.0.1", port=port, ssl_certfile=str(crt), ssl_keyfile=str(key), log_level="error"))
    srv.install_signal_handlers = lambda: None
    t = threading.Thread(target=srv.run, daemon=True); t.start(); time.sleep(1.5)
    ctx = ssl.create_default_context(cafile=str(crt))
    with socket.create_connection(("127.0.0.1", port)) as raw, ctx.wrap_socket(raw, server_hostname="localhost") as tls:
        assert tls.version()
        tls.sendall(b"GET /api/lan-ip HTTP/1.0\r\n\r\n"); assert b"200" in tls.recv(100)
    srv.should_exit = True; t.join(5)

if __name__ == "__main__":
    test_phone_tls(); print("ok")
