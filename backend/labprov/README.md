# labprov

Record which inputs, parameters and software versions produced a result, then export a Methods paragraph and a
machine-readable JSON record. Python 3 stdlib only. Reads RELION projects (read-only). It powers the **Provenance**
tab (`routers/provenance.py`).

```
cd backend
python -m labprov from-relion <project_dir> [--hash] [-o record.json]
python -m labprov methods record.json [--target job:Refine3D/job020]
python -m labprov validate record.json
```

Record (`schema_version: 1`): `software[]`, `entities[]` (files: path, size, sha256 or null, role),
`activities[]` (jobs: type, status, params, software, ended), `links[]` (activity -> used/generated entity ids).
RO-Crate-like in spirit (entities/activities/used/generated), but not a valid RO-Crate.

## Limits
- `--hash` is off by default (maps and movies are big); missing files get `sha256: null`.
- Methods covers import (incl. tomography import), motion correction, CTF, picking, extraction, subtomogram extraction,
  2D/3D classification, initial model, refinement and post-process. Other job types are skipped. Only parameters present
  in `job.star` / `run.job` are written; a value of `-1` is treated as "unset".
- The RELION version is read from `run.out` / `note.txt`; otherwise the text says "version not recorded".
- Resolution and particle counts are not read from results. The validator checks structure and references, not that
  hashes match the files on disk.
- The output is a draft to check against what was actually done, not citation-ready text.
