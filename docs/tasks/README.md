# STAGEFLOW — Team split

> Contract: [`MAP.md`](../../MAP.md) (frozen, wins every disagreement). Overview: [`docs/ARCHITECTURE.md`](../ARCHITECTURE.md).

> **12 Dec 2026:** Darius is offline (no Wi-Fi). Bogdan built the whole backend core (Wave 0, `core/`, `main.py`, `live`, `locations`, routed load, fixtures, G3) and owns the deploy. Darius restarts from zero on the food engine + AI copilot only: [DARIUS_backend_core.md](DARIUS_backend_core.md). Pana's per-tab page specs are in [`docs/frontend/`](../frontend/).

## Who is who

| Person | Role | MAP.md role | Branch | Task file |
|---|---|---|---|---|
| **Pana** | Frontend — mobile app | Agent 1 — Mobile & Design System | `feat/mobile` | [PANA_frontend.md](PANA_frontend.md) |
| **Darius** | Backend 1 — core, graph, AI | Agent 2 — Backend Core, Graph & AI Orchestrator | `feat/backend-core` | [DARIUS_backend_core.md](DARIUS_backend_core.md) |
| **Bogdan** | Backend 2 — community backend + organizer web, team lead | Agent 3 — Community Backend & Organizer Web, plus Lead | `feat/organizer` | [BOGDAN_backend_community.md](BOGDAN_backend_community.md) |
| **David** | Database owner (Supabase schema, seed, reset, verification), then fixtures, prompts, QA | Agent 4 — Data, Fixtures, Prompts, QA & Demo Ops | `feat/data` | [DAVID_infra_data.md](DAVID_infra_data.md) |

## Who waits on whom

```mermaid
flowchart LR
  DAVID_DB["David: Supabase schema + seed (G5)"] --> DARIUS_PACK["Darius: festival pack, /bootstrap, /live-state"]
  DAVID_KEY["David: Gemini API key"] --> DARIUS_AI["Darius: smoke G3/G4, AI orchestrator"]
  DAVID_FIX["David: bootstrap.json + live_state.json fixtures"] --> PANA_MOCKS["Pana: api.ts on mocks"]
  DAVID_FIX2["David: food_search_demo, ai_chat_demo, walking_matrix..."] --> PANA_PARITY["Pana: parity tests, AI cards"]
  DAVID_FIX2 --> DARIUS_TESTS["Darius: /food/search golden test"]
  DAVID_PROMPTS["David: prompts/ (intent, phrasing)"] --> DARIUS_AI
  DARIUS_W0["Darius: Wave 0 bootstrap commit<br/>(contracts.py, auth, errors, stubs)"] --> BOGDAN_BE["Bogdan: replace module stubs"]
  DARIUS_W0 --> DARIUS_DEPLOY["Darius: deploy, public URL (G6)"]
  DARIUS_DEPLOY --> PANA_LIVE["Pana: flip endpoints to live"]
  DARIUS_DEPLOY --> BOGDAN_WEB["Bogdan: organizer panel → live API"]
  BOGDAN_BE --> DARIUS_LIVE["/live-state shows queues, offers, news"]
```

**Critical path for the first hour:** David's Supabase + key → Darius's Wave 0 commit and deploy. Pana and Bogdan's web panel can build on mocks/fixtures meanwhile.

## Timeline (hours from start, §8.3)

| Wave | Hours | Pana | Darius | Bogdan | David |
|---|---|---|---|---|---|
| 0 | H0–H1 | SDK 58 scaffold, G1/G2, tokens, fonts, sync script | Bootstrap commit on `main`, G3/G4/G6 | Organizer Vite scaffold, branch after bootstrap | Supabase + key, schema, seed, G5, first 2 fixtures |
| 1 | H1–H6 | api.ts on mocks, tab shell, Live screen, Map v1 + Dijkstra | Pack, clock, cache, `/bootstrap`, `/live-state`, solver, ranker, `/food/search` | QueueService, OfferService, surge/offer/clock/reset, panel v1 | Remaining fixtures, all prompt files, reset SQL |
| 2 | H6–H12 | Live polling, Food Court, map sheet + route, AI tab + cards | Orchestrator, `/ai/chat`, `/ai/voice`, routed load | Wallet, news, broadcast, load bars, deploy panel, plans (P1) | QA pass 1, prompt tuning, runbook draft |
| 3 | H12–H18 | Voice, offline + Smart Finder, Emergency, Wallet | Emergency path, hardening, planner (P1) | Vouchers, projector polish, simulate (P1) | Full QA on two phones, rehearsal 1 at H16 |
| 4 | H18–H24 | P0 fixes, final device check | P0 fixes, final deploy H21 | P0 fixes, code freeze H20 | Rehearsals, backup video |

**Checkpoints:** C0 H1 · C1 H3 · C2 H6 (M1) · C3 H9 · C4 H12 (M2) · C5 H16 · C6 H18 feature freeze · C7 H20 code freeze.

- **M1 (H6):** deployed backend serves real `/bootstrap` + `/live-state`; a curl surge changes `/live-state`; phone runs on mocks on two devices.
- **M2 (H12):** on a real phone against the deployed backend: ask, surge, offer, ask again, end to end with chips.
- **H14 cut decision (Lead):** if behind, cut P1 in order: simulate button → Planner → `/news` screen → Settings editing → My Plan → Transport polish. Never cut: bootstrap/live loop, solver + ranker, AI chips path, surge + offer + reset, map with live pins, offline read mode, Emergency card.

## Team rules (short version)

1. Stay inside your fence (paths in your task file). Run your fence check before every merge; it must print nothing.
2. Nobody edits `MAP.md` or `backend/app/core/contracts.py` on a feature branch. Changes go to team chat with the exact diff, then a `contract: <summary>` PR.
3. Merge at checkpoints: fetch → rebase on `origin/main` → fence check → local smoke → PR → merge commit.
4. Never commit `.env` files or keys. Share secrets privately.
5. A red deploy on `main` is fixed or reverted within 15 minutes by whoever merged last.
6. If MAP.md is ambiguous or impossible, stop and ask in chat. Don't invent a contract.
