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
- [ ] Railway → StageFlow → Deployments: verifică de ce nu s-a redeployat `main` după `d16e5a3` / `72cbf95` (build eșuat? auto-deploy oprit? alt branch setat?).
- [ ] Redeploy din `main` (`72cbf95` sau mai nou).
- [ ] Verifică variabilele Gemini în Railway (`/health` arată deja `llm_configured: true`).
- [ ] `npm run smoke:api -- https://stageflow-production-82afcae4.up.railway.app`: trebuie fără WARN.
- [ ] Test rapid: `POST /api/v1/ai/chat` cu mesajul "next shuttle to Constanta?" trebuie să răspundă 200 cu `reply`.
- [ ] Spune-i lui Pana **"AI e live"**: Pana creează `mobile/.env` cu `EXPO_PUBLIC_API_URL=<railway>` și `EXPO_PUBLIC_USE_MOCKS=false` (fără `.env`, aplicația rămâne în modul preview cu răspunsuri mostră).

## 🟠 2. Review + merge `feat/Frontend` → `main`

Commit `70c2008` (59 fișiere). Deschide PR `feat/Frontend` → `main`. Ce să verifici:

- [ ] **Dependențe noi în `mobile/package.json`:** `expo-screen-orientation` (harta full-screen în landscape) și `@expo-google-fonts/anton` (titluri). Ambele merg în Expo Go din store.
- [ ] **`mobile/app.json`:** `"orientation": "default"`. Aplicația se blochează în portrait din cod (`app/_layout.tsx`); doar harta full-screen se rotește.
- [ ] **Fișiere mari, generate:** `mobile/components/map3d/assets/threeBundle.ts` (~800 KB, three.js inclus în WebView, ca 3D-ul să meargă offline), `mobile/components/map/navGrid.generated.ts`, `mobile/assets/map/nibiru_official_2026.jpg` (610 KB). Comenzile de regenerare sunt în `docs/MAP_UPDATE_2026-12-12.md` §3.
- [ ] **Fișiere în afara fence-ului mobile** (le-a pus Pana, decizia e a ta): `supabase/migrations/0005_official_stores.sql`, `supabase/seed/0006_nibiru_official_stores.sql`, `shared/data/*.json`, `map3d/data/*.cjs`, `docs/**`, `NEED.md`. **Nimic nu e aplicat pe DB.**
- [ ] Verifică pe un telefon: harta (rute pe alei, modul urgență, full-screen landscape, 3D offline), Line-up, Wallet, Transport.
- [ ] Merge.

## 🟡 3. Contract (MAP.md): carduri AI pentru transport, știri, urgență

Darius a făcut motorul; contractul trebuie actualizat ca app-ul și AI-ul să vorbească la fel:

- [ ] **Urgență:** când AI-ul detectează o urgență trimite acțiunea `open_emergency`. **App-ul o tratează deja:** deschide harta în modul urgență (rute roșii spre ieșire, medici, poliție, pompieri, stewarzi). Documentează în MAP.md §6.6.
- [ ] **Transport:** card `transport` `{ route_id, departure_local, from_zone_id, walking_minutes, alternatives[] }` (propunere în `docs/tasks/DARIUS_backend_core.md`).
- [ ] **Știri:** card `news` `{ items: [{ id, source: "organizer"|"instagram"|"tiktok", text, url?, published_at }] }`.
- [ ] Regenerare fixtures după schimbare: `npm run fixtures:regen`, apoi anunță Pana și Darius.

## 🟢 4. Endpoint-uri noi (fence-ul tău: `news`, `organizer`)

- [ ] **Feed social** (Instagram @nibiru.universe + TikTok @nibiru): postări alese de organizator din panou **sau** API oficial. **Fără scraping.** Formă propusă: `GET /news?include=social`, cu itemi care au `source`, `url`, `image_url`, `published_at`. AI-ul îl folosește pentru "ce e nou?".
- [ ] **Poziții personal de urgență:** pompieri, stewarzi, help desk, editabile în panoul organizatorului (x, y pe grila 0..1000), expuse în `/live-state` sau `/bootstrap`. Până atunci app-ul folosește poziții demo (`mobile/data/emergencyStaff.ts`, marcate "Demo position").
- [ ] **Buton "Emergency broadcast"** în panoul organizatorului: toate telefoanele trec harta în modul urgență.

## 🔵 5. Lucruri mai vechi, încă deschise

- [ ] **Organizer panel pe Vercel** (`organizer-web/README.md`).
- [ ] **G4 audio:** când trimite Pana clipul `.m4a`: `npm run smoke:gemini -- clip.m4a`; setează `GEMINI_AUDIO_MIME` sau `VOICE_ENABLED=false`.
- [ ] **David și DB:** după review, dă-i OK lui David să aplice `0005` + `0006` (magazine, parteneri, prețuri NIBIRU). Toate prețurile au `verified=false`; David le confirmă cu standurile.

---

## Checklist rapid

- [ ] Railway redeployat, `/ai/chat` = 200
- [ ] Pana anunțat: setează `.env` și testează AI live
- [ ] PR `feat/Frontend` → `main` revizuit și merge-uit
- [ ] MAP.md: `open_emergency`, carduri `transport` + `news`
- [ ] Feed social + poziții staff + broadcast (organizer)
- [ ] Vercel
- [ ] G4 audio
- [ ] OK pentru David să aplice `0005`/`0006`
