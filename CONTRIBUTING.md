# Contributing

Thanks for helping. LaBook is a small project, so a short note before you start is welcome: open an issue describing the change, especially for anything larger than a bug fix.

- Backend (Python/FastAPI): run all tests with `cd backend && for t in test_*.py; do python "$t"; done`.
- Frontend (React/Vite): `cd frontend && npm ci && npm run build`; the JS tests are `src/utils/*.test.mjs` (run with `node`).
- Keep changes small and add a test that fails without your fix.
- Example data, docs and tests must not contain real people, real lab data or institution-specific paths and hostnames.
- By contributing you agree that your contribution is licensed under the Apache License 2.0 (section 5 of the license).
