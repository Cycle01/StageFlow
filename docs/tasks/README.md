# STAGEFLOW — Team split

> Contract: [`MAP.md`](../../MAP.md) (frozen, wins every disagreement). Overview: [`docs/ARCHITECTURE.md`](../ARCHITECTURE.md).

> **12 Dec 2026 — read before you continue:**
> - Bogdan built the whole backend core and deployed it: **`https://stageflow-production-82afcae4.up.railway.app`** (auto-deploys `main`).
> - The venue is now the **real NIBIRU park in Costinești** (`MAP.md` §4): names, coordinates and walking times changed, **ids did not**. The fixtures were regenerated and the live DB is waiting for David's re-seed.
> - Darius: food engine + AI only, on `feat/ai-engine` ([DARIUS_backend_core.md](DARIUS_backend_core.md)).
> - Pana: page specs in [`docs/frontend/`](../frontend/), updated for the new venue.
> - David: re-seed + QA ([DAVID_infra_data.md](DAVID_infra_data.md), top box).
> - Open asks per person: [`NEED.md`](../../NEED.md).
> - Commands: `npm run setup`, `npm test`, `npm run smoke:api -- <url>`, `npm run fixtures:regen`.

## Who is who

| Person | Role | MAP.md role | Branch | Task file |
|---|---|---|---|---|
| **Pana** | Frontend — mobile app | Agent 1 — Mobile & Design System | `feat/mobile` | [PANA_frontend.md](PANA_frontend.md) |
| **Darius** | Backend 1 — food engine + AI copilot (solver, ranker, `/food/search`, `/ai/chat`, `/ai/voice`, planner, simulation) | Agent 2, reduced to the food engine and AI | `feat/ai-engine` | [DARIUS_backend_core.md](DARIUS_backend_core.md) |
| **Bogdan** | Backend 2 — backend core (`main.py`, `core/`, `live`, `locations`, routed load), community backend, organizer web, deploy; team lead | Agent 3 plus the core part of Agent 2, plus Lead | `main` (core) · `feat/organizer` | [BOGDAN_backend_community.md](BOGDAN_backend_community.md) |
| **David** | Database owner (Supabase schema, seed, reset, verification), then fixtures, prompts, QA | Agent 4 — Data, Fixtures, Prompts, QA & Demo Ops | `feat/data` (merged into `main` when needed) | [DAVID_infra_data.md](DAVID_infra_data.md) |

## Who waits on whom

```mermaid
flowchart LR
  DAVID_DB["David: Supabase schema + seed (G5) ✅"] --> BOGDAN_CORE["Bogdan: core, pack, /bootstrap, /live-state,<br/>community modules ✅"]
  FIXTURES["shared/fixtures (9 files) ✅"] --> PANA_MOCKS["Pana: api.ts on mocks"]
  FIXTURES --> PANA_PARITY["Pana: parity tests, AI cards"]
  FIXTURES --> DARIUS_ENGINE["Darius: solver + ranker,<br/>/food/search golden test"]
  DAVID_PROMPTS["David: prompts/ (intent, phrasing) ✅"] --> DARIUS_AI["Darius: orchestrator, /ai/chat, /ai/voice"]
  DARIUS_ENGINE --> DARIUS_AI
  DARIUS_ENGINE --> DARIUS_SIM["Darius: ai/simulation.py"]
  DARIUS_SIM --> SIM_BTN["Organizer: Simulate 40 groups"]
  PANA_CLIP["Pana: .m4a clip (G2)"] --> G4["Bogdan: Gemini audio test (G4)"]
  G4 --> DARIUS_AI
  BOGDAN_CORE --> BOGDAN_DEPLOY["Bogdan: Railway deploy, public URL (G6)"]
  BOGDAN_DEPLOY --> PANA_LIVE["Pana: flip endpoints to live"]
  BOGDAN_DEPLOY --> BOGDAN_WEB["Bogdan: organizer panel → live API"]
  BOGDAN_DEPLOY --> DAVID_QA["David: QA pass 1"]
  DARIUS_AI --> MERGE["Bogdan: review + merge feat/ai-engine, deploy"]
  MERGE --> PANA_AI["Pana: flip aiChat / aiVoice to live"]
```

**Critical path now:** Bogdan's deploy (G6) unblocks Pana's live endpoints and David's QA. Darius's solver + ranker unblock `/food/search`, the AI copilot and the Simulate button. Pana's voice clip unblocks G4. Pana can build everything else on mocks meanwhile.

## Timeline (hours from start, §8.3)

| Wave | Hours | Pana | Darius | Bogdan | David |
|---|---|---|---|---|---|
| 0 | H0–H1 | SDK 58 scaffold, G1/G2, tokens, fonts, sync script | Clone, branch `feat/ai-engine`, `npm run setup`, `npm test` | Bootstrap commit on `main` ✅, G3 ✅, G4, G6 deploy, organizer scaffold ✅ | Supabase + key, schema, seed, G5, first 2 fixtures |
| 1 | H1–H6 | api.ts on mocks, tab shell, Live screen, Map v1 + Dijkstra | Solver, ranker, `/food/search` (tests first) | Pack, clock, cache, `/bootstrap`, `/live-state`, Dijkstra, routed load ✅; QueueService, OfferService, surge/offer/clock/reset, panel v1 ✅ | Remaining fixtures, all prompt files, reset SQL |
| 2 | H6–H12 | Live polling, Food Court, map sheet + route, AI tab + cards | Orchestrator, `/ai/chat`, `/ai/voice`, recommendation events | Wallet, news, broadcast, load bars, plans (P1) ✅; deploy panel; review + merge `feat/ai-engine` | QA pass 1, prompt tuning, runbook draft |
| 3 | H12–H18 | Voice, offline + Smart Finder, Emergency, Wallet | Emergency path, hardening, planner (P1), `ai/simulation.py` (P1) | Vouchers, projector polish, simulate button (P1) | Full QA on two phones, rehearsal 1 at H16 |
| 4 | H18–H24 | P0 fixes, final device check | P0 fixes | P0 fixes, code freeze H20, final deploy H21 | Rehearsals, backup video |

**Checkpoints:** C0 H1 · C1 H3 · C2 H6 (M1) · C3 H9 · C4 H12 (M2) · C5 H16 · C6 H18 feature freeze · C7 H20 code freeze.

- **M1 (H6):** deployed backend serves real `/bootstrap` + `/live-state`; a curl surge changes `/live-state`; phone runs on mocks on two devices.
- **M2 (H12):** on a real phone against the deployed backend: ask, surge, offer, ask again, end to end with chips.
- **H14 cut decision (Lead):** if behind, cut P1 in order: simulate button → Planner → `/news` screen → Settings editing → My Plan → Transport polish. Never cut: bootstrap/live loop, solver + ranker, AI chips path, surge + offer + reset, map with live pins, offline read mode, Emergency card.

## Team rules (short version)

1. Stay inside your fence (paths in your task file). Run your fence check before every merge; it must print nothing.
2. Nobody edits `MAP.md` or `backend/app/core/contracts.py` on a feature branch. Changes go to team chat with the exact diff, then a `contract: <summary>` PR.
3. Merge at checkpoints: fetch → rebase on `origin/main` → fence check → local smoke → PR → merge commit.
4. Never commit `.env` files or keys. Share secrets privately. Exception: `backend/.env` is on `main` at the team's request while the repo is private; rotate both keys before it is ever made public.
5. A red deploy on `main` is fixed or reverted within 15 minutes by whoever merged last.
6. If MAP.md is ambiguous or impossible, stop and ask in chat. Don't invent a contract.
