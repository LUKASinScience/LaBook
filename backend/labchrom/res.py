# Script by Lukas W. Bauer and Claude (Anthropic), 2026. No success guaranteed.
"""Reader for UNICORN 3.10 .res files (clean-room, from our own spec/PoC). Stdlib only."""
import math
import struct

MAGIC = 0x47114711
SLOT = 344
MAX_ENTRIES = 4096
MAX_POINTS = 2_000_000
MAX_EVENTS = 200_000
MAX_NOTES = 1_000_000
DESC = 78
CURVE_HDR = 6 + 3 * DESC   # 240: head + time/volume/data descriptors
EVENT_HDR = 552
EVENT_REC = 180


def _bad(msg="unsupported .res version"):
    return ValueError(msg)


def _cstr(b):
    return b.split(b"\0")[0].decode("latin1").strip()


def _entries(d):
    if len(d) < 48:
        raise _bad("not a UNICORN .res (too short)")
    magic, _hsz, dir_off, data_off, fsize, _ = struct.unpack_from("<6I", d, 0)
    if magic != MAGIC or fsize != len(d):
        raise _bad("not a UNICORN .res (magic/size mismatch)")
    ver = _cstr(d[24:48])
    if ver != "UNICORN 3.10":
        raise _bad()
    if not (48 <= dir_off <= data_off <= len(d)) or (data_off - dir_off) // SLOT > MAX_ENTRIES:
        raise _bad("corrupt .res directory")
    out = []
    for o in range(dir_off, data_off - SLOT + 1, SLOT):
        e = d[o:o + SLOT]
        name = _cstr(e[6:302])
        size, _alloc, off, hl = struct.unpack_from("<4I", e, 302)
        if not name and not size:
            continue
        if off > len(d) or size > len(d) - off or hl > size:
            raise _bad("corrupt .res entry bounds")
        out.append((name, off, size, hl))
    return ver, out


def _curve(d, off, size, hl):
    b = d[off:off + size]
    if hl != CURVE_HDR:
        return None
    ds = []
    for p in range(6, hl, DESC):
        r = b[p:p + DESC]
        ds.append((struct.unpack_from("<H", r, 2)[0], _cstr(r[44:60]), struct.unpack_from("<d", r, 62)[0]))
    n, rem = divmod(size - hl, 8)
    if rem or n > MAX_POINTS:
        raise _bad("corrupt .res curve")
    raw = struct.unpack_from("<%di" % (2 * n), b, hl)
    tscale = ds[0][2] if math.isfinite(ds[0][2]) and ds[0][2] > 0 else 1 / 15
    vs, ys = ds[1][2], ds[2][2]
    if not (math.isfinite(vs) and math.isfinite(ys)):
        raise _bad("corrupt .res curve scale")
    return ds[2][1], [raw[2 * i] * vs for i in range(n)], [i * tscale for i in range(n)], [raw[2 * i + 1] * ys for i in range(n)]


def _records(d, off, size, hl):
    b = d[off:off + size]
    n = (size - hl) // EVENT_REC
    if n > MAX_EVENTS:
        raise _bad("corrupt .res event table")
    out = []
    for i in range(n):
        p = hl + i * EVENT_REC
        t, v = struct.unpack_from("<2d", b, p)
        out.append((t if math.isfinite(t) else None, v if math.isfinite(v) else None, _cstr(b[p + 16:p + 160])))
    return out


def parse_res(data):
    """Parse UNICORN 3.10 .res bytes into the shared run dict. Raises ValueError otherwise."""
    if not isinstance(data, (bytes, bytearray)):
        raise ValueError("data must be bytes")
    data = bytes(data)
    ver, ents = _entries(data)
    run = {"source_format": "res",
           "meta": {"run_name": "", "run_date": "", "instrument": "", "software": ver, "method_text": ""},
           "channels": {}, "fractions": [], "events": []}
    try:
        for name, off, size, hl in ents:
            short = name.split("_", 1)[-1]
            if name == "CreationNotes":
                run["meta"]["method_text"] = data[off:off + min(size, MAX_NOTES)].decode("latin1")
            elif hl == CURVE_HDR:
                c = _curve(data, off, size, hl)
                run["channels"][short] = {"unit": c[0], "x_ml": c[1], "x_min": c[2], "y": c[3]}
            elif hl == EVENT_HDR:
                rows = _records(data, off, size, hl)
                if short == "Fractions":
                    run["fractions"] = [{"name": t, "ml": v, "min": m} for m, v, t in rows if v is not None]
                elif short == "Logbook":
                    run["events"] = [{"min": m, "ml": v, "text": t} for m, v, t in rows]
    except struct.error:
        raise _bad("corrupt .res data")
    if not run["channels"]:
        raise _bad("no curves found in .res")
    first = run["meta"]["method_text"].splitlines()
    run["meta"]["run_name"] = first[0].strip() if first else ""
    return run
