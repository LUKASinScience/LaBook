"""labprov core: tiny STAR reader, RELION project -> provenance record, validator. stdlib only."""
import datetime
import hashlib
import json
import re
import shlex
from pathlib import Path

SCHEMA_VERSION = 1
FAMILIES = ("Import", "MotionCorr", "CtfFind", "ManualPick", "AutoPick", "Extract", "Select", "Class2D",
            "InitialModel", "Class3D", "Refine3D", "MultiBody", "CtfRefine", "Polish", "MaskCreate",
            "JoinStar", "Subtract", "PostProcess", "LocalRes", "External")


def parse_star(text):
    """-> {block: {"kv": {}, "loops": [[{col: val}, ...]]}}. Handles key/value lines and loop_ tables."""
    blocks, cur, lines, i = {}, None, text.splitlines(), 0
    while i < len(lines):
        s = lines[i].strip()
        if s.lower().startswith("data_"):
            cur = blocks.setdefault(s[5:], {"kv": {}, "loops": []})
        elif s.lower() == "loop_" and cur is not None:
            cols = []
            i += 1
            while i < len(lines) and lines[i].lstrip().startswith("_"):
                cols.append(lines[i].split()[0]); i += 1
            rows = []
            while i < len(lines) and lines[i].strip() and not lines[i].lstrip().startswith(("_", "data_", "#")) \
                    and lines[i].strip().lower() != "loop_":
                try:
                    p = shlex.split(lines[i])
                except ValueError:
                    p = lines[i].split()
                if len(p) >= len(cols):
                    rows.append(dict(zip(cols, p)))
                i += 1
            cur["loops"].append(rows)
            continue
        elif s.startswith("_") and cur is not None:
            p = s.split(None, 1)
            cur["kv"][p[0]] = p[1].strip().strip('"') if len(p) > 1 else ""
        i += 1
    return blocks


def _read(p):
    try:
        return Path(p).read_text(encoding="utf-8", errors="ignore")
    except OSError:
        return ""


def job_options(jobdir):
    """Parameters: job.star (RELION >=3.1/4) else run.job ('key == value', RELION <=3.0)."""
    opts = {}
    for blk in parse_star(_read(jobdir / "job.star")).values():
        for rows in blk["loops"]:
            for r in rows:
                if "_rlnJobOptionVariable" in r:
                    opts[r["_rlnJobOptionVariable"]] = r.get("_rlnJobOptionValue", "")
    if not opts:
        for ln in _read(jobdir / "run.job").splitlines():
            if " == " in ln:
                k, v = ln.split(" == ", 1)
                opts[k.strip()] = v.strip()
    return opts


def relion_version(jobdir):
    # ponytail: only run.out / note.txt text is scanned; RELION may not write the version there. Falls back to None.
    for fn in ("run.out", "note.txt", "run.err"):
        m = re.search(r"RELION[^\n]{0,20}?version[: ]+\s*([0-9][^\s,;)]*)", _read(jobdir / fn), re.I)
        if m:
            return m.group(1)
    return None


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for ch in iter(lambda: f.read(1 << 20), b""):
            h.update(ch)
    return h.hexdigest()


def _iso(ts):
    return datetime.datetime.fromtimestamp(ts, datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def from_relion(project, do_hash=False):
    project = Path(project)
    ps = project / "default_pipeline.star"
    if not ps.is_file():
        raise SystemExit("no default_pipeline.star in %s" % project)
    blocks = parse_star(ps.read_text(encoding="utf-8", errors="ignore"))
    procs, nodes, e_in, e_out = [], {}, [], []
    for blk in blocks.values():
        for rows in blk["loops"]:
            if not rows:
                continue
            c = rows[0]
            if "_rlnPipeLineProcessName" in c:
                procs += rows
            elif "_rlnPipeLineNodeName" in c:
                for r in rows:
                    nodes[r["_rlnPipeLineNodeName"]] = r
            elif "_rlnPipeLineEdgeFromNode" in c:
                e_in += rows
            elif "_rlnPipeLineEdgeToNode" in c:
                e_out += rows
    ent, used, gen = {}, {}, {}

    def entity(name):
        if name not in ent:
            f = project / name
            e = {"id": "file:" + name, "path": name, "size": f.stat().st_size if f.is_file() else None,
                 "sha256": None}
            if nodes.get(name, {}).get("_rlnPipeLineNodeTypeLabel"):
                e["role"] = nodes[name]["_rlnPipeLineNodeTypeLabel"]
            if do_hash and f.is_file():
                e["sha256"] = sha256(f)
            ent[name] = e
        return ent[name]["id"]

    for r in e_in:
        used.setdefault(r["_rlnPipeLineEdgeProcess"].rstrip("/"), []).append(entity(r["_rlnPipeLineEdgeFromNode"]))
    for r in e_out:
        gen.setdefault(r["_rlnPipeLineEdgeProcess"].rstrip("/"), []).append(entity(r["_rlnPipeLineEdgeToNode"]))
    acts, links, sw = [], [], {}
    for p in procs:
        name = p["_rlnPipeLineProcessName"].rstrip("/")
        jd = project / name
        fam = name.split("/")[0]
        label = p.get("_rlnPipeLineProcessTypeLabel") or p.get("_rlnPipeLineProcessType", "")
        status = (p.get("_rlnPipeLineProcessStatusLabel") or p.get("_rlnPipeLineProcessStatus", "")).lower()
        ver = relion_version(jd)
        sid = "sw:relion@" + (ver or "unknown")
        sw[sid] = {"id": sid, "name": "RELION", "version": ver}
        a = {"id": "job:" + name, "type": fam, "type_label": label, "status": status,
             "software": sid, "params": job_options(jd)}
        alias = p.get("_rlnPipeLineProcessAlias", "")
        if alias and alias != "None":
            a["alias"] = alias.rstrip("/").split("/")[-1]
        done = jd / "RELION_JOB_EXIT_SUCCESS"
        if done.is_file():
            a["ended"] = _iso(done.stat().st_mtime)
        acts.append(a)
        links.append({"activity": a["id"], "used": sorted(set(used.get(name, []))),
                      "generated": sorted(set(gen.get(name, [])))})
    acts.sort(key=lambda a: int(re.search(r"job(\d+)", a["id"]).group(1)) if re.search(r"job(\d+)", a["id"]) else 0)
    # ponytail: RO-Crate-like shape only (no @context/@graph); upgrade by wrapping entities/activities in a @graph
    return {"schema_version": SCHEMA_VERSION, "kind": "labprov-record", "source": "relion",
            "created": _iso(datetime.datetime.now().timestamp()), "software": list(sw.values()),
            "entities": list(ent.values()), "activities": acts, "links": links}


def validate(rec):
    """-> list of error strings (empty = ok)."""
    err = []
    if not isinstance(rec, dict):
        return ["record is not an object"]
    if rec.get("schema_version") != SCHEMA_VERSION:
        err.append("schema_version must be %d, got %r" % (SCHEMA_VERSION, rec.get("schema_version")))
    bad = [k for k in ("software", "entities", "activities", "links") if not isinstance(rec.get(k), list)]
    if bad:
        return err + ["%s must be a list" % k for k in bad]
    for k in ("software", "entities", "activities", "links"):
        if not all(isinstance(x, dict) for x in rec[k]):
            return err + ["%s items must be objects" % k]
    ids = {}
    for kind in ("software", "entities", "activities"):
        for x in rec[kind]:
            i = x.get("id")
            if not isinstance(i, str) or not i:  # also keeps unhashable ids (list/dict) from crashing the lookups below
                err.append("%s item without id" % kind)
                continue
            if i in ids:
                err.append("duplicate id %s" % i)
            else:
                ids[i] = kind
    for e in rec["entities"]:
        h = e.get("sha256")
        if h is not None and not re.fullmatch(r"[0-9a-f]{64}", str(h)):
            err.append("%s: bad sha256" % e.get("id"))
        if not e.get("path"):
            err.append("%s: missing path" % e.get("id"))
    for a in rec["activities"]:
        if not isinstance(a.get("software"), str):
            a = {**a, "software": None}
        if not isinstance(a.get("type"), str) or not a["type"]:
            err.append("%s: missing type" % a.get("id"))
        if ids.get(a.get("software")) != "software":
            err.append("%s: unknown software %r" % (a.get("id"), a.get("software")))
        if not isinstance(a.get("params", {}), dict):
            err.append("%s: params must be an object" % a.get("id"))
    for l in rec["links"]:
        if not isinstance(l.get("activity"), str) or ids.get(l["activity"]) != "activities":
            err.append("link to unknown activity %r" % l.get("activity"))
        if not isinstance(l.get("used", []), list) or not isinstance(l.get("generated", []), list):
            err.append("link %s: used/generated must be lists" % l.get("activity"))
            continue
        for e in l.get("used", []) + l.get("generated", []):
            if not isinstance(e, str) or ids.get(e) != "entities":
                err.append("link %s refers to unknown entity %r" % (l.get("activity"), e))
    return err


def upstream(rec, target):
    """Activity ids that (transitively) produced the inputs of `target`, inclusive."""
    prod = {}
    for l in rec["links"]:
        for e in l.get("generated", []):
            prod.setdefault(e, set()).add(l["activity"])
    used = {l["activity"]: l.get("used", []) for l in rec["links"]}
    keep, todo = set(), [target]
    while todo:
        a = todo.pop()
        if a in keep:
            continue
        keep.add(a)
        for e in used.get(a, []):
            todo += list(prod.get(e, ()))
    return keep


def dump(rec):
    return json.dumps(rec, indent=1, sort_keys=False)
