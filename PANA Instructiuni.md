# PANA Instrucțiuni

## Ce ai de făcut

**Repară integrarea vocală din chat-ul AI (tab-ul AI).** Butonul de microfon nu funcționează cum trebuie: întrebarea spusă cu vocea trebuie să ajungă la AI și să primești răspuns, exact ca atunci când scrii.

Nu trebuie să o repari de mână: **dă-i AI-ului tău promptul de mai jos** (copiază tot blocul) și lasă-l să o facă să meargă. Lucrează pe un branch nou din `main`, de exemplu `fix/ai-voice`.

---

## Prompt pentru AI-ul tău (copiază tot)

```text
Fix the voice integration in the AI chat tab of this Expo / React Native app (folder `mobile/`), with the
FastAPI backend in `backend/`. Goal: I tap or hold the mic on the AI tab, speak a question (English or
Romanian), and get the same answer I would get by typing it. It must work in the Android APK / dev build,
on iOS, and in the web preview (Chrome). Make it actually work end to end; don't just add error messages.

How voice is wired today:
- `mobile/app/(tabs)/ai.tsx`: picks the mic. `speechAvailable()` = on-device speech-to-text
  (`SpeechButton`); otherwise, if `pack.constants.voice_enabled` and not web, the hold-to-talk
  `VoiceRecorder` that uploads audio. The mic is hidden when offline, in mock mode
  (EXPO_PUBLIC_USE_MOCKS) and in emergency mode. `send('', null, uri)` sends the voice clip.
- `mobile/components/voice/SpeechButton.tsx`: on-device recognition via `expo-speech-recognition`
  (native module: missing in Expo Go; uses the Web Speech API in the browser). The transcript should
  fill the input and be sent as a normal typed message when you stop talking.
- `mobile/components/voice/VoiceRecorder.tsx`: `expo-audio` recorder (HIGH_QUALITY preset, m4a), at
  least 0.6 s and at most 15 s, then calls onClip(uri).
- `mobile/services/api.ts` -> `aiVoice()`: multipart POST to `/ai/voice` with field `audio`
  (clip.m4a, audio/mp4), 15 s timeout. Throws in mock mode.
- Backend: `backend/app/ai/router.py` (`POST /ai/voice`), `backend/app/ai/audio.py` (checks the m4a/aac
  duration and type), `backend/app/ai/orchestrator.py` + `llm.py` (Gemini transcribes and answers).
  Config in `backend/app/core/config.py`: GEMINI_API_KEY, GEMINI_AUDIO_MIME, VOICE_ENABLED,
  VOICE_MAX_BYTES (2 MB), VOICE_MAX_SECONDS (15), VOICE_BUDGET_SECONDS (13).

What to do:
1. Reproduce first. Run the backend and the app (web + Android dev build if possible). Find out exactly
   where it breaks: mic not shown, permission, recognition never returning a result, transcript not being
   sent, upload rejected (content type / duration / size), Gemini error or timeout, or the answer not
   shown in the chat. Read the console / Metro / backend logs.
2. Fix the root cause(s), keeping the current UI and design (no new animations or glass effects).
   - On-device speech: a final result must send the question once (no double send, no lost words).
     Respect the persona language (ro-RO / en-US). Clear messages for blocked mic / no speech.
   - Recorder fallback: the multipart upload must work on Android and iOS (correct uri, name, MIME),
     and the backend must accept what expo-audio really produces. The transcript must show in the
     user's chat bubble.
   - Web: the Web Speech API path must work in Chrome over localhost.
3. Keep the voice answer identical to the typed answer for the same question (same orchestrator).
4. Tests: `cd mobile; npx tsc --noEmit; npm test` and `cd backend; python -m pytest`. All must pass
   (one old Supabase-credentials test is already known to fail; leave it). Add a backend test for a
   valid m4a upload to /ai/voice if there isn't one.
5. Tell me exactly what was broken, what you changed, and what needs a rebuild (the APK has to be
   rebuilt for native module changes; the backend has to be redeployed for server changes).
```

---

## Când e gata

1. Testează pe telefon (APK nou) și în browser: întreabă cu vocea „Where can I eat something vegan?” și „Cum ajung la autobuz?”.
2. Rulează testele (vezi pasul 4 din prompt).
3. Fă commit pe branch-ul tău, push, și deschide un Pull Request spre `main`.
