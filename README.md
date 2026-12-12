# STAGEFLOW — HACKSTAGE 2026 (Live & Festivals Track)

> **Own the night. Skip the chaos.** / *Trăiește festivalul. Sari peste cozi.*
>
> All festival data (LITORAL NIGHTS, artists, vendors, prices, timetables, and queues) is synthetic (`is_demo: true`). StageFlow is not affiliated with any real festival. The venue layout follows the real NIBIRU park in Costinești (public map data, © OpenStreetMap contributors, ODbL).

## Architecture at a Glance
- **`mobile/`** — Expo SDK 58 (Expo Go + web) + TypeScript strict + Zustand + offline Dijkstra & Smart Finder + optional Three.js 3D festival map (`mobile/components/map3d/`).
- **`backend/`** — Python 3.12 FastAPI monolith (`--workers 1`), `supabase-py`, `google-genai` (single intent call, deterministic solver & capacity-aware ranker).
- **`organizer-web/`** — React + Vite + Tailwind CSS organizer control panel (surge overrides, flash offers, clock pin, broadcast, load simulation, demo reset).
- **`supabase/`** — Postgres schema (`0001_schema.sql`), static seed (`0002_seed_static.sql`), and baseline reset (`0003_reset_baseline.sql`).
- **`shared/fixtures/`** — Canonical JSON fixtures matching `MAP.md §5`.
- **`docs/`** — Decisions (`DECISIONS.md`), DB diagnostics (`DB_CHEATSHEET.md`), QA checklist (`QA_CHECKLIST.md`), and stage runbook (`DEMO_RUNBOOK.md`).

## One-Command Local Startup (`MAP.md §8.1`)

| Command (from repo root) | Purpose |
|---|---|
| `npm run setup` | Create `backend/.venv`, install Python & Node dependencies in `mobile/` and `organizer-web/`. |
| `npm run dev` | Run backend (`:8000`) and organizer web (`:5173`) in parallel. |
| `npm run dev:backend` | Run FastAPI (`uvicorn app.main:app --reload --port 8000`). |
| `npm run dev:organizer` | Run Organizer Vite dev server. |
| `npm run dev:mobile` | Start Expo (`npx expo start` in `mobile/`); use `npm run dev:mobile:tunnel` on isolated Wi-Fi. |
| `npm run test` | Run `pytest backend/tests -q`. |
| `npm run smoke:gemini` | Run Gemini text/audio Gate G3/G4 smoke script. |

## Contract
`MAP.md` is the frozen contract for schemas, APIs, coordinates, colors, and agent fences.
