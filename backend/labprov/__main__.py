import argparse
import json
import sys

from .core import dump, from_relion, validate
from .methods import methods


def main(argv=None):
    ap = argparse.ArgumentParser(prog="labprov")
    sub = ap.add_subparsers(dest="cmd", required=True)
    f = sub.add_parser("from-relion"); f.add_argument("project_dir"); f.add_argument("-o", "--out")
    f.add_argument("--hash", action="store_true", help="compute sha256 of existing files (slow on big maps)")
    m = sub.add_parser("methods"); m.add_argument("record"); m.add_argument("--target", help="e.g. job:Refine3D/job020")
    v = sub.add_parser("validate"); v.add_argument("record")
    a = ap.parse_args(argv)
    if a.cmd == "from-relion":
        rec = from_relion(a.project_dir, a.hash)
        if a.out:
            open(a.out, "w").write(dump(rec))
        else:
            print(dump(rec))
        return 0
    rec = json.load(open(a.record))
    if a.cmd == "validate":
        errs = validate(rec)
        print("\n".join(errs) if errs else "ok")
        return 1 if errs else 0
    errs = validate(rec)
    if errs:
        print("invalid record:\n" + "\n".join(errs), file=sys.stderr)
        return 1
    print(methods(rec, a.target))
    return 0


if __name__ == "__main__":
    sys.exit(main())
