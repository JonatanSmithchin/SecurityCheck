# SecurityCheck

FastAPI backend MVP for the local security inspection tool described in `design.md`.

## Current scope

- System information API
- Device log API with Linux-safe fallback
- Software whitelist check API
- Config persistence API
- Async file scan API for `txt` and `docx`
- Electron + React desktop frontend shell

## Run

```bash
uvicorn app.main:app --reload
```

## Desktop frontend

```bash
npm install
npm run dev
```

Production build scaffold:

```bash
npm run dist
```

Notes:

- Electron main process lives in `electron/`
- React renderer lives in `frontend/src/`
- Electron will try to start the bundled Python backend with `python3 -m app.server`
- On this Linux workspace, `node`/`npm` were not preinstalled, so the desktop app structure is prepared but not executed locally yet

## Test

```bash
pytest
```
