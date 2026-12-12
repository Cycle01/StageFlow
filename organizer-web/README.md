# STAGEFLOW organizer panel

The laptop/projector screen for the demo: queues, AI-routed load, Surge / Flash offer per stand, clock, broadcast, reset, simulate. React 19 + Vite + Tailwind v4. Talks only to the backend's `/api/v1/organizer/*`, `/live-state` and `/bootstrap`.

```bash
npm install
cp .env.example .env.local    # set VITE_API_URL and VITE_ORGANIZER_KEY
npm run dev                   # http://localhost:5173
npm run build                 # static files in dist/
```

Sized for a 1080p projector: everything scales with the screen and all 12 stands fit without scrolling. Use the browser's full screen (F11).

## Deploy (Railway)

Hosted as a second service, `organizer`, in the same Railway project as the backend.

1. Railway → project → **Add → GitHub Repository** → `Cycle01/StageFlow`.
2. **Settings → Root Directory:** `/organizer-web`. Railpack detects Vite, runs `npm run build` and serves `dist/` as a static site.
3. **Variables:**
   - `VITE_API_URL` = `https://${{StageFlow.RAILWAY_PUBLIC_DOMAIN}}` (a reference to the backend service)
   - `VITE_POLL_MS` = `2000`
   - Leave `VITE_ORGANIZER_KEY` **unset**.
4. **Settings → Networking → Generate Domain**, then **Deploy**. Vite bakes the variables in at build time, so redeploy after changing them.

With no `VITE_ORGANIZER_KEY` in the build, the panel asks for the organizer key on first open and keeps it in that browser (`localStorage`). The key never ships in the page's JavaScript; a rejected key sends you back to the prompt. For local dev, `.env.local` can still set `VITE_ORGANIZER_KEY` to skip the prompt.
