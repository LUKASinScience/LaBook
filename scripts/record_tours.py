#!/usr/bin/env python3
"""Record the guided tours of the LaBook app as sharp PNG frames (2x pixel density).

Starts its own backend on port 8091 (serving frontend/dist) with an isolated, temporary
LABOOK_HOME, seeds a demo project for user "Lukas" through the API, and saves one PNG per
tour step to OUT/<tour>/NN.png. Nothing is written into the repo; the servers stop at the end.

Requirements: playwright (`pip install playwright`; uses the installed Google Chrome),
`npm run build` done in frontend/, backend/labook_env.

Usage: python3 record_tours.py OUT_DIR [tour ...]     (tours: start lab wet cells cryo inventory analysis phone)
"""
import json, os, shutil, signal, socket, subprocess, sys, tempfile, time, urllib.request
from datetime import date, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BACKEND = ROOT / "backend"
PORT = 8091
API = f"http://127.0.0.1:{PORT}/api"
APP = f"http://127.0.0.1:{PORT}/"
USER = "Lukas"
LABELS = {  # card titles in the tour overview
    "start": "Getting started", "lab": "Lab: the daily workflow", "wet": "Wet lab: protocols and templates",
    "cells": "Cell culture setup", "cryo": "Cryo-EM: grids and provenance", "inventory": "Inventory, stocks, orders",
    "analysis": "Analysis and", "phone": "Phone: scanner",
}


def wait_http(url, timeout=40):
    end = time.time() + timeout
    while time.time() < end:
        try:
            urllib.request.urlopen(url, timeout=2); return
        except urllib.error.HTTPError:
            return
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
    pid = call("POST", f"/users/{USER}/projects", {"name": "Demo Project", "description": "Example project"})["id"]
    today = date.today()

    def act(kind, details, d=today):
        return {"type": kind, "date": d.isoformat(), "details": details, "files": [], "paper_ids": [],
                "protocol_id": None, "input_bundle_id": None, "start_time": None, "end_time": None, "status": None}

    call("POST", f"/projects/{pid}/entries", {
        "title": "Construct screening", "entry_date": (today - timedelta(days=2)).isoformat(),
        "experiment_id": "EXP-001", "conductors": USER,
        "activities": [act("PCR", {"Notes": "Annealing 58 °C, 30 cycles"}, today - timedelta(days=2)),
                       act("Cell Culture", {"Cell Line": "HEK293T", "Passage": "12", "Media": "DMEM", "Incubator": "37°C, 5% CO₂"}, today - timedelta(days=2))]})
    call("POST", f"/projects/{pid}/entries", {
        "title": "Purification test", "entry_date": (today - timedelta(days=1)).isoformat(),
        "experiment_id": "EXP-002", "conductors": USER, "activities": [act("Protein Purification", {"Notes": "Ni-NTA, imidazole gradient"}, today - timedelta(days=1))]})
    call("POST", f"/projects/{pid}/planned", {"title": "Cell culture passage", "planned_date": (today + timedelta(days=3)).isoformat(), "notes": "Split 1:5"})
    for n, sp, pas, loc in [("HEK293T", "Human", 12, "Incubator A"), ("Sf9", "Spodoptera frugiperda", 5, "Incubator B")]:
        call("POST", f"/projects/{pid}/cell-lines", {"name": n, "species": sp, "current_passage": pas, "storage_location": loc})
    for n, c, v, loc in [("1 M Tris pH 8.0", "1 M", "500 ml", "Shelf 2"), ("5 M NaCl", "5 M", "250 ml", "Shelf 2"), ("1 M DTT", "1 M", "10 ml", "Freezer -20")]:
        call("POST", "/stocks", {"name": n, "concentration": c, "solvent": "dH2O", "volume": v, "storage_location": loc, "owner": USER})
    for n in ["Centrifuge Avanti", "Plate reader"]:
        call("POST", f"/projects/{pid}/resources", {"name": n, "notes": ""})
    for n, t, loc in [("Pool A", "Protein", "Freezer -80, box 1"), ("Grid batch 1", "Cryo-EM grids", "Dewar 2")]:
        call("POST", f"/projects/{pid}/samples", {"name": n, "sample_type": t, "storage_location": loc})
    call("POST", f"/projects/{pid}/grid-boxes", {"box_name": "Box A", "puck_name": "Puck 1", "owner": USER})
    return user


def record(page, key, out):
    out.mkdir(parents=True, exist_ok=True)
    page.get_by_role("button", name="Tutorial", exact=True).click()
    page.get_by_text(LABELS[key], exact=False).first.click()
    page.wait_for_timeout(900)
    n = 0
    while True:
        n += 1
        page.wait_for_timeout(700)  # ring and card settle
        page.screenshot(path=str(out / f"{n:02d}.png"))
        nxt = page.get_by_role("button", name="Next", exact=True)
        if nxt.count() == 0:
            page.get_by_role("button", name="Done", exact=True).click()
            break
        nxt.click()
    page.wait_for_timeout(300)
    print(key, n, "frames")


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    out = Path(sys.argv[1]); tours = sys.argv[2:] or list(LABELS)
    s = socket.socket()
    if s.connect_ex(("127.0.0.1", PORT)) == 0:
        sys.exit(f"Port {PORT} is in use")
    from playwright.sync_api import sync_playwright
    py = str(BACKEND / "labook_env" / "bin" / "python3")
    tmp = Path(tempfile.mkdtemp(prefix="labook-tours-")); home = tmp / "home"; home.mkdir()
    env = dict(os.environ, LABOOK_HOME=str(home), LABOOK_PORT=str(PORT), LABOOK_DIST=str(ROOT / "frontend" / "dist"))
    proc = subprocess.Popen([py, "-m", "uvicorn", "main:app", "--host", "127.0.0.1", "--port", str(PORT)],
                            cwd=BACKEND, env=env, start_new_session=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        wait_http(f"{API}/setup/status")
        user = seed(tmp / "data")
        with sync_playwright() as p:
            browser = p.chromium.launch(channel="chrome")
            ctx = browser.new_context(viewport={"width": 1280, "height": 800}, device_scale_factor=2, color_scheme="light", locale="en-US", timezone_id="Europe/Berlin")
            page = ctx.new_page()
            page.add_init_script(f"sessionStorage.setItem('labook_user', {json.dumps(json.dumps(user))}); localStorage.setItem('labook_tour_{USER}', '1')")
            page.goto(APP)
            page.get_by_text("Demo Project", exact=False).first.wait_for(timeout=20000)
            page.get_by_text("Construct screening").first.click()
            page.wait_for_timeout(500)
            for key in tours:
                record(page, key, out / key)
            browser.close()
    finally:
        try:
            os.killpg(proc.pid, signal.SIGTERM); proc.wait(timeout=10)
        except Exception:
            try: os.killpg(proc.pid, signal.SIGKILL)
            except ProcessLookupError: pass
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    main()
