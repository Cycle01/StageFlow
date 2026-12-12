# STAGEFLOW organizer panel

The laptop/projector screen for the demo: queues, AI-routed load, Surge / Flash offer per stand, clock, broadcast, reset, simulate. React 19 + Vite + Tailwind v4. Talks only to the backend's `/api/v1/organizer/*`, `/live-state` and `/bootstrap`.

```bash
npm install
cp .env.example .env.local    # set VITE_API_URL and VITE_ORGANIZER_KEY
npm run dev                   # http://localhost:5173
npm run build                 # static files in dist/
```

Sized for a 1080p projector: everything scales with the screen and all 12 stands fit without scrolling. Use the browser's full screen (F11).

## Deploy (Vercel, free)

1. Vercel → **Add New → Project** → import `Cycle01/StageFlow`.
2. **Root Directory:** `organizer-web` · Framework: **Vite** (build `npm run build`, output `dist`, detected automatically).
3. **Environment Variables:**
   - `VITE_API_URL` = `https://stageflow-production-82afcae4.up.railway.app` (no trailing slash)
   - `VITE_ORGANIZER_KEY` = `ORGANIZER_KEY` from `backend/.env`
   - `VITE_POLL_MS` = `2000`
4. **Deploy**. Vite bakes the variables in at build time, so redeploy after changing them.

The organizer key ends up in the page's JavaScript. That's acceptable for a demo with synthetic data, but don't share the panel URL publicly.
