# BOGDAN.md: taskurile lui Bogdan (Lead + Backend comunitate + Organizer)

> Actualizat: 12 dec 2026, seara. Ordinea = prioritatea. Bifează în următorul push și anunță pe chat.
> Context complet: `NEED.md`, `docs/tasks/BOGDAN_backend_community.md`, `docs/MAP_UPDATE_2026-12-12.md`, `docs/AUDIT_2026-12-12.md`.

## Ce s-a schimbat azi (pe scurt)

| Ce | Unde | Stare |
|---|---|---|
| Backend-ul lui Darius (food search, solver, ranker, chat, voice, planner, crowd sim) | `main` (PR #1, `d16e5a3`) | ✅ merge-uit |
| Tab-ul AI din aplicație (live chat, voice, My Plan, offline) | `main` (PR #2, `72cbf95`) | ✅ merge-uit |
| Harta refăcută + layout "Night Poster" + date magazine NIBIRU | `feat/Frontend` (`70c2008`) | ⏳ **așteaptă review + merge** |
| Railway | `https://stageflow-production-82afcae4.up.railway.app` | ❌ **rulează un build vechi** |

---

## 🔴 1. BLOCKER: redeploy Railway (primul lucru)

Railway încă servește un build de **dinainte** de merge-ul lui Darius:

- `POST /api/v1/ai/chat` → `503 "The AI copilot is not deployed yet."`. Mesajul ăsta **nu mai există în `main`**, deci build-ul e vechi.
- `POST /api/v1/food/search` → `405 Method Not Allowed` (tot build vechi).

Pași:
- [x] Railway → StageFlow → Deployments: verifică de ce nu s-a redeployat `main` după `d16e5a3` / `72cbf95`. **Cauza:** commit-urile din PR-urile altor colegi apar ca *"Deploy this commit from an external contributor?"* și așteaptă aprobare manuală (Deploy). Aprobat PR #3 pe 12 dec.
- [x] Redeploy din `main` (PR #3, `cbd212a`).
- [x] Verifică variabilele Gemini în Railway (`llm_configured: true`).
- [x] `npm run smoke:api -- https://stageflow-production-82afcae4.up.railway.app`: 11/11 PASS, fără WARN. (Notă: `food/search` e `GET`, deci `POST` → 405 era normal.)
- [x] Test rapid: `POST /api/v1/ai/chat` "next shuttle to Constanta?" → 200 cu `reply` și card `transport_departures`.
- [x] Spune-i lui Pana **"AI e live"** (`mobile/.env.example` are acum URL-ul Railway): Pana creează `mobile/.env` cu `EXPO_PUBLIC_API_URL=<railway>` și `EXPO_PUBLIC_USE_MOCKS=false` (fără `.env`, aplicația rămâne în modul preview cu răspunsuri mostră).

## 🟠 2. Review + merge `feat/Frontend` → `main`

Commit `70c2008` (59 fișiere). Deschide PR `feat/Frontend` → `main`. Ce să verifici:

- [x] **Dependențe noi în `mobile/package.json`:** `expo-screen-orientation` (harta full-screen în landscape) și `@expo-google-fonts/anton` (titluri). Ambele merg în Expo Go din store.
- [x] **`mobile/app.json`:** `"orientation": "default"`. Aplicația se blochează în portrait din cod (`app/_layout.tsx`); doar harta full-screen se rotește.
- [x] **Fișiere mari, generate:** `mobile/components/map3d/assets/threeBundle.ts` (~800 KB, three.js inclus în WebView, ca 3D-ul să meargă offline), `mobile/components/map/navGrid.generated.ts`, `mobile/assets/map/nibiru_official_2026.jpg` (610 KB). Comenzile de regenerare sunt în `docs/MAP_UPDATE_2026-12-12.md` §3.
- [x] **Fișiere în afara fence-ului mobile** (le-a pus Pana, decizia e a ta): `supabase/migrations/0005_official_stores.sql`, `supabase/seed/0006_nibiru_official_stores.sql`, `shared/data/*.json`, `map3d/data/*.cjs`, `docs/**`, `NEED.md`. **Nimic nu e aplicat pe DB.**
- [ ] Verifică pe un telefon: harta (rute pe alei, modul urgență, full-screen landscape, 3D offline), Line-up, Wallet, Transport.
- [x] Merge (PR #3, de Pana, 12 dec 16:49).

## 🟡 3. Contract (MAP.md): carduri AI pentru transport, știri, urgență

Darius a făcut motorul; contractul trebuie actualizat ca app-ul și AI-ul să vorbească la fel:

- [x] **Urgență:** când AI-ul detectează o urgență trimite acțiunea `open_emergency`. **App-ul o tratează deja:** deschide harta în modul urgență (rute roșii spre ieșire, medici, poliție, pompieri, stewarzi). Documentează în MAP.md §6.6.
- [x] **Transport:** contractul are deja cardul `transport_departures` (§6.6), cu `walking_minutes`, plecări și `open_transport`; nu mai e nevoie de un card nou. Propunerea veche: card `transport` `{ route_id, departure_local, from_zone_id, walking_minutes, alternatives[] }` (propunere în `docs/tasks/DARIUS_backend_core.md`).
- [x] **Știri:** card `news` (MAP.md §6.6 + acțiunea `open_news`; intent `news` în AI, "anything new?" / "ce e nou?"). Propunerea veche: card `news` `{ items: [{ id, source: "organizer"|"instagram"|"tiktok", text, url?, published_at }] }`.
- [x] Regenerare fixtures după schimbare (fără diferențe de conținut): `npm run fixtures:regen`, apoi anunță Pana și Darius.

## 🟢 4. Endpoint-uri noi (fence-ul tău: `news`, `organizer`)

- [x] **Feed social** (`/news?include=social`, `/social`, `/organizer/social`, upload în bucket-ul `social`; tab "Social feed" în panou; 12 postări oficiale NIBIRU + Beach, Please! din `shared/data/social_seed.json`, `npm run seed:social`). (Instagram @nibiru.universe + TikTok @nibiru): postări alese de organizator din panou **sau** API oficial. **Fără scraping.** Formă propusă: `GET /news?include=social`, cu itemi care au `source`, `url`, `image_url`, `published_at`. AI-ul îl folosește pentru "ce e nou?".
- [x] **Poziții personal de urgență** (`/organizer/staff`, hartă click-to-place în tab-ul "Emergency staff", în `/live-state.staff`; app-ul folosește pozițiile live): pompieri, stewarzi, help desk, editabile în panoul organizatorului (x, y pe grila 0..1000), expuse în `/live-state` sau `/bootstrap`. Până atunci app-ul folosește poziții demo (`mobile/data/emergencyStaff.ts`, marcate "Demo position").
- [x] **Buton "Emergency broadcast"** (`/organizer/emergency` → `/live-state.emergency`; telefoanele vibrează și deschid harta de urgență; Reset îl oprește). în panoul organizatorului: toate telefoanele trec harta în modul urgență.

## 🔵 5. Lucruri mai vechi, încă deschise

- [x] **Organizer panel pe Railway** (nu Vercel): serviciul `organizer` din același proiect, https://organizer-production-1c155f36.up.railway.app . Cheia de organizator nu mai e în JavaScript: panoul o cere o dată și o ține în browser (`organizer-web/README.md`).
- [x] **G4 audio:** testat cu un clip `.m4a` sintetic: transcriere corectă cu `gemini-3.5-flash-lite` + `audio/mp4`, dar azi Gemini audio e lent (28–40 s, 503 high demand). Am separat bugetul: `VOICE_BUDGET_SECONDS=13`, telefonul așteaptă 15 s. Propunere: recunoaștere vocală pe telefon în APK. când trimite Pana clipul `.m4a`: `npm run smoke:gemini -- clip.m4a`; setează `GEMINI_AUDIO_MIME` sau `VOICE_ENABLED=false`.
- [x] **David și DB:** `0005` + `0006` aplicate pe 12 dec (174 locuri, 37 parteneri, 86 prețuri, `verified=false`), plus `0007` (social, staff, emergency). după review, dă-i OK lui David să aplice `0005` + `0006` (magazine, parteneri, prețuri NIBIRU). Toate prețurile au `verified=false`; David le confirmă cu standurile.

---

## Checklist rapid

- [x] Railway redeployat, `/ai/chat` = 200
- [x] `.env` pentru Pana pregătit (`mobile/.env.example` → Railway)
- [x] PR `feat/Frontend` → `main` revizuit și merge-uit
- [x] MAP.md: `open_emergency`, carduri `transport` + `news`, §5.10
- [x] Feed social + poziții staff + broadcast (organizer)
- [x] Organizer panel hostat (Railway)
- [x] G4 audio (merge, dar lent azi)
- [x] `0005`/`0006`/`0007` aplicate
