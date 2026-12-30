#!/usr/bin/env python3
"""Reproducible screenshots for the LaBook guide (1500x900).

Starts its own backend (port 8091) and Vite dev server (port 5191) against an
isolated, temporary LABOOK_HOME, seeds a demo project for user "Lukas" via the
API, and writes PNGs to docs-site/docs/assets/screenshots/. Nothing is written
into the repo except those PNGs; both servers are stopped at the end.

Requirements:
  - Python: playwright (`pip install playwright`, then `playwright install chromium`)
  - Backend Python with requirements installed: backend/labook_env, or set LABOOK_PYTHON
  - Frontend deps: frontend/node_modules (`npm install` in frontend/)

Usage: python3 scripts/guide_screenshots.py
"""
import json, os, re, shutil, signal, socket, subprocess, sys, tempfile, time, urllib.request
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BACKEND = ROOT / "backend"
FRONTEND = ROOT / "frontend"
OUT = ROOT / "docs-site" / "docs" / "assets" / "screenshots"
BACKEND_PORT, VITE_PORT = 8091, 5191
API = f"http://127.0.0.1:{BACKEND_PORT}/api"
APP = f"http://127.0.0.1:{VITE_PORT}/"
USER = "Lukas"


def port_free(port):
    with socket.socket() as s:
        return s.connect_ex(("127.0.0.1", port)) != 0


def wait_http(url, timeout=40):
    end = time.time() + timeout
    while time.time() < end:
        try:
            urllib.request.urlopen(url, timeout=2)
            return
        except urllib.error.HTTPError:
            return  # server answers (e.g. 404 on the root) = up
        except OSError:
            time.sleep(0.5)
    raise RuntimeError(f"server at {url} did not start")


def call(method, path, body=None):
    req = urllib.request.Request(f"{API}{path}", method=method,
                                 data=json.dumps(body).encode() if body is not None else None,
                                 headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=10) as r:
        return json.loads(r.read() or b"null")


def seed(data_dir):
    user = call("POST", "/auth/register", {"name": USER, "pin": "", "data_dir": str(data_dir)})
    pid = call("POST", f"/users/{USER}/projects",
               {"name": "Demo Project", "description": "Example project for the guide"})["id"]
    today = date.today()

    def act(kind, notes):
        return {"type": kind, "date": today.isoformat(), "details": {"Notes": notes}, "files": [],
                "paper_ids": [], "protocol_id": None, "input_bundle_id": None,
                "start_time": None, "end_time": None, "status": None}

    call("POST", f"/projects/{pid}/entries", {
        "title": "Construct screening", "entry_date": (today - timedelta(days=2)).isoformat(),
        "experiment_id": "EXP-001", "conductors": USER,
        "activities": [act("PCR", "Annealing 58 °C, 30 cycles"),
                       act("Western Blot", "Anti-His, 1:2000")]})
    call("POST", f"/projects/{pid}/entries", {
        "title": "Purification test", "entry_date": (today - timedelta(days=1)).isoformat(),
        "experiment_id": "EXP-002", "conductors": USER,
        "activities": [act("Protein Purification", "Ni-NTA, imidazole gradient")]})
    call("POST", f"/projects/{pid}/planned", {
        "title": "Cell culture passage", "planned_date": (today + timedelta(days=3)).isoformat(),
        "notes": "Split 1:5"})
    seed_areas(pid, today)
    return user


def seed_areas(pid, today):
    """Invented records so every tab has something to show."""
    d = today.isoformat()
    for body in ({"name": "His-GFP lysate", "sample_type": "Protein", "storage_location": "-80 rack 2"},
                 {"name": "pET28-GFP", "sample_type": "Plasmid", "storage_location": "-20 box A"}):
        call("POST", f"/projects/{pid}/samples", body)
    for name, conc in (("1 M Tris pH 8.0", "1 M"), ("5 M NaCl", "5 M")):
        call("POST", "/stocks", {"name": name, "concentration": conc, "solvent": "water",
                                 "storage_location": "Shelf 3", "prepared_date": d})
    call("POST", f"/projects/{pid}/cell-lines", {"name": "HEK293T", "species": "Human", "current_passage": 12})
    call("POST", f"/projects/{pid}/grid-boxes", {"puck_name": "Puck 1", "box_name": "Box A"})
    call("POST", f"/projects/{pid}/inbox/text", {"text": "Gel looks fine, repeat lane 3 tomorrow"})
    call("POST", f"/projects/{pid}/bench-log", {"text": "Induced culture with IPTG", "title": "Induction"})
    call("POST", f"/projects/{pid}/papers", {"title": "Green fluorescent protein", "authors": "R. Y. Tsien",
                                             "journal": "Annu. Rev. Biochem.", "year": "1998"})
    call("POST", f"/users/{USER}/protocols", {"title": "Ni-NTA purification", "activity_type": "Protein Purification"})


# (file name, tab group, tab). "Files" is left out on purpose: it shows real folder paths.
TAB_SHOTS = [("log", "Lab", "Timestamps & Logs"), ("inbox", "Lab", "Inbox"), ("literature", "Lab", "Literature"),
             ("protocols", "Wet lab", "Protocols"), ("cell-lines", "Wet lab", "Cell Lines"),
             ("grids", "Cryo-EM", "Grids"), ("materials", "Inventory", "Materials"),
             ("samples", "Inventory", "Samples"), ("devices", "Inventory", "Devices"),
             ("analysis", "Computational & analysis", "Analysis"), ("tools", "Computational & analysis", "Tools")]


def shoot(page, name, action=None, wait_for=None):
    if action:
        action(page)
    if wait_for:
        page.get_by_text(wait_for, exact=False).first.wait_for(timeout=15000)
    page.wait_for_timeout(600)  # let transitions settle
    page.screenshot(path=str(OUT / f"{name}.png"))
    print("wrote", OUT / f"{name}.png")


def main():
    if not port_free(BACKEND_PORT) or not port_free(VITE_PORT):
        sys.exit(f"Port {BACKEND_PORT} or {VITE_PORT} is already in use; free it first.")
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        sys.exit("playwright missing: pip install playwright && playwright install chromium")

    py = os.environ.get("LABOOK_PYTHON") or str(BACKEND / "labook_env" / "bin" / "python3")
    if not Path(py).exists():
        py = sys.executable
    tmp = Path(tempfile.mkdtemp(prefix="labook-guide-"))
    home = tmp / "home"
    home.mkdir()
    # Vite config lives outside the repo; it reuses frontend/vite.config.js and only
    # redirects the /api proxy to the demo backend and sets port 5191.
    vite_cfg = tmp / "vite.guide.config.mjs"
    vite_cfg.write_text(f"""
import {{ mergeConfig }} from '{FRONTEND}/node_modules/vite/dist/node/index.js'
import base from '{FRONTEND}/vite.config.js'
export default mergeConfig(base, {{
  root: '{FRONTEND}',
  server: {{ port: {VITE_PORT}, strictPort: true, host: '127.0.0.1',
    proxy: {{ '/api': {{ target: 'http://127.0.0.1:{BACKEND_PORT}', changeOrigin: true, secure: false }} }} }},
}})
""")
    env = dict(os.environ, LABOOK_HOME=str(home))
    procs = []
    OUT.mkdir(parents=True, exist_ok=True)
    try:
        procs.append(subprocess.Popen(
            [py, "-m", "uvicorn", "main:app", "--host", "127.0.0.1", "--port", str(BACKEND_PORT)],
            cwd=BACKEND, env=env, start_new_session=True))
        wait_http(f"http://127.0.0.1:{BACKEND_PORT}/api/setup/status")
        user = seed(tmp / "data")

        procs.append(subprocess.Popen(
            ["node", str(FRONTEND / "node_modules/vite/bin/vite.js"), "--config", str(vite_cfg)],
            cwd=FRONTEND, env=env, start_new_session=True))
        wait_http(APP)

        with sync_playwright() as p:
            # LABOOK_CHROMIUM: optional path to a Chrome binary when the installed Playwright
            # browser does not match its version (`playwright install chromium` fixes that).
            browser = p.chromium.launch(executable_path=os.environ.get("LABOOK_CHROMIUM") or None)
            page = browser.new_context(viewport={"width": 1500, "height": 900}).new_page()
            # The app keeps the logged-in user in sessionStorage; set it directly instead of typing a PIN.
            page.add_init_script(f"sessionStorage.setItem('labook_user', {json.dumps(json.dumps(user))})")
            page.add_init_script(f"localStorage.setItem('labook_tour_{USER}', '1')")
            page.goto(APP)
            page.get_by_text("Demo Project", exact=False).first.wait_for(timeout=20000)

            shoot(page, "dashboard")

            def open_entry(pg):
                pg.get_by_text("Construct screening").first.click()
                pg.get_by_role("button", name="Experiment", exact=True).click()

            shoot(page, "experiment", open_entry, wait_for="Western Blot")

            def open_calendar(pg):
                pg.get_by_role("button", name="Calendar", exact=True).click()
                pg.get_by_text(str((date.today() + timedelta(days=3)).day), exact=True).last.click()  # the planned experiment's day

            shoot(page, "calendar", open_calendar, wait_for="Cell culture passage")

            def open_palette(pg):
                pg.keyboard.press("Control+k")
                pg.get_by_placeholder("Jump to a tab").wait_for(timeout=10000)

            shoot(page, "command-palette", open_palette)
            page.keyboard.press("Escape")

            def open_add_activity(pg):
                open_entry(pg)
                pg.get_by_role("button", name="+ Add activity").first.click()
                pg.locator(".modal-overlay select").nth(1).select_option("PCR")

            shoot(page, "add-activity", open_add_activity, wait_for="Planned: not done yet")
            page.get_by_role("button", name="Cancel").click()

            page.goto(APP)  # fresh page: no dialog left over
            page.get_by_text("Demo Project", exact=False).first.wait_for(timeout=20000)
            if "--phone-only" in sys.argv:
                TAB_SHOTS[:] = []
            for name, group, tab in TAB_SHOTS:
                page.get_by_role("tab", name=group, exact=True).click()
                page.get_by_role("button", name=re.compile("^" + re.escape(tab))).first.click()
                shoot(page, name)

            # Phone start page (390x844, 2x): the tile overview
            phone = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, is_mobile=True, has_touch=True).new_page()
            phone.add_init_script(f"sessionStorage.setItem('labook_user', {json.dumps(json.dumps(user))})")
            phone.add_init_script(f"localStorage.setItem('labook_tour_{USER}', '1')")
            phone.goto(APP)
            phone.get_by_role("button", name="Open menu").or_(phone.locator(".mobile-topbar-btn").first).first.click()
            phone.get_by_text("Demo Project", exact=False).first.click()
            phone.get_by_text("Timestamps & Logs", exact=False).first.wait_for(timeout=15000)
            shoot(phone, "phone-home")
            browser.close()
    finally:
        for proc in procs:
            try:
                os.killpg(proc.pid, signal.SIGTERM)
                proc.wait(timeout=10)
            except (ProcessLookupError, subprocess.TimeoutExpired):
                try:
                    os.killpg(proc.pid, signal.SIGKILL)
                except ProcessLookupError:
                    pass
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    main()
