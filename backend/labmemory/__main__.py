import sys
from . import adapters, core

def main(a):
    import os; db = os.environ.get("LABMEMORY_DB", "labmemory.db")
    if a[:1] == ["index"] and len(a) == 3 and a[1] in adapters.ADAPTERS:
        print(core.index(db, a[1], adapters.ADAPTERS[a[1]](a[2])), "records indexed")
    elif a[:1] == ["search"] and len(a) == 2:
        for s, k, t, ts, p, sn, _meta in core.search(db, a[1]): print(f"{s}/{k} {ts} {t}\n    {sn}")
    else: print('usage: python -m labmemory index <labook|reliontree> <path> | search "<query>"\n(db: ./labmemory.db, override with LABMEMORY_DB)')

if __name__ == "__main__": main(sys.argv[1:])
