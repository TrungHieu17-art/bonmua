# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

"Trung Thu 3D" — a Mid-Autumn Festival WebGL scene (floating cherry-blossom island under a full moon, lanterns, rabbits, koi, fireworks) plus a Spring Boot backend that lets logged-in users send anonymous letters "into the sky" for strangers to read. UI text is Vietnamese. Two parts:

- **Frontend** (repo root): React 18 + Vite 5 + three.js r160, plain JavaScript (no TypeScript, no linter, no frontend tests).
- **Backend** (`backend/`): Spring Boot 4 + Java (compiled `--release 21`, JDK 25 installed locally), JPA, H2 file DB in dev, JWT auth, Maven.

## Commands

Frontend (repo root):

```powershell
npm install
npm run dev        # Vite dev server on http://localhost:5173
npm run build      # production build into dist/
npm run preview    # serve dist/
```

Backend (run from `backend/`):

```powershell
mvn spring-boot:run                       # API on http://localhost:8080/api/v1 (Swagger at /swagger-ui.html)
mvn test                                  # all tests (182)
mvn test -Dtest=UnitTestSuite             # unit only: Mockito, no Spring/DB
mvn test -Dtest=IntegrationTestSuite      # Spring + H2 (profile "test"): MockMvc through the real security chain + JPA queries
mvn test -Dtest=AllTestsSuite             # everything via the JUnit suite
mvn test -Dtest=LetterApiTest#sky_honoursSizeParameter_andCapsIt   # single test
```

Surefire only picks `*Test` classes, so the `*Suite` classes (package `com.tthu3d.suite`) never double-run under plain `mvn test`. Test env = `src/test/resources/application-test.properties` (in-memory H2, fixed JWT secret, admin `admin-test`, **no Claude key**). Integration tests extend `api/ApiTestBase`, which wipes letters/non-admin users before each test; MockMvc paths have **no** `/api/v1` prefix.

### Configuration (env vars)

- Backend: `JWT_SECRET` (≥32 bytes), `ADMIN_USERNAME`/`ADMIN_PASSWORD` (seeded at startup, defaults `admin`/`admin12345` with a warning), `DB_URL`/`DB_USERNAME`/`DB_PASSWORD`, `CORS_ORIGINS` (default allows `localhost:*`, `127.0.0.1:*`, `null`), `ANTHROPIC_API_KEY` (enables the live Claude call), `ANTHROPIC_MODEL` (default `claude-opus-5`), `AZURE_SPEECH_KEY` (enables Azure TTS), `AZURE_SPEECH_REGION` (default `southeastasia`), `AZURE_SPEECH_VOICE` (default `vi-VN-HoaiMyNeural`), `AZURE_SPEECH_RATE` (default `-15%`), `AZURE_SPEECH_PITCH` (default `-2%`). Dev DB lives in `backend/data/` (gitignored).
- Frontend: `VITE_API_BASE` (default `http://localhost:8080/api/v1`), see `.env.example`.

## Frontend architecture (`src/`)

- `main.jsx` → `App.jsx`. `App` owns the scene instance (`createScene(container, handlers)` returns an API: `startExperience`, `toggleAudio`, `resetCamera`, `closeWish`, `companionSetTalking`, `companionFocusCamera`, `companionRelease`, `dispose`) and the UI state (`wishOpen`, `mailboxOpen`, `companionOpen`, intro/hint/audio).
- `three/scene.js` (~2900 lines) is the whole 3D app, in numbered sections: Core → Sky → Island → Tree → Rabbits → **5b Companion (Chú Cuội NPC: walking arc near the tree, click hit-mesh)** → Lanterns → Effects → Interaction → Loop. Island objects use `islandGroup` local coords; `groundHeight`, `isWalkable`, `obstacles` keep things on the ground. New animated objects must be called from the animate loop. Scene → React bridge is the `handlers` object (`onWishOpen`, `onCompanionOpen`, `onIntroFlightDone`, `onAudioChange`). `onPointerUp` ignores clicks inside `.top-bar/.wish-modal/.intro/.cc-panel`, so those class names matter.
- `api/client.js`: `api()` (JWT Bearer, 8 s timeout, `ApiError` with Vietnamese messages, clears the session on 401), `useSession()` (`useSyncExternalStore`, token in localStorage), `fetchOptions()` (cached `GET /companion/options`), `drawSkyLetter()` (queue from `GET /letters/sky?size=10`, `null` on any failure).
- `components/MailboxModal.jsx`: login/register; composer with a purpose `<select>` (options and question text come from the backend `purposes` / `composerQuestion`); draft → confirm → send; edit/delete own letters; MODERATOR tab (hide with required reason / restore, no author shown); ADMIN tab (all letters with author, users, role dropdown). Reuses `.wish-modal/.wish-card`; overrides the `h3`/`p` reveal animations so re-renders don't flicker.
- `components/CompanionPanel.jsx` (root class `cc-panel`): dialogue flow driven by `/companion/options`: greeting + menu → mood (buttons or free text) → `POST /companion/read-letters` (`{purpose}` or `{mood}`) → AI intro + letters → read aloud (Azure MP3 via `/companion/speak` with next-letter prefetch, else Web Speech `vi-VN`; highlights the letter being read, watchdog timeout, Stop button) or read yourself → more / change mood / goodbye. Menu, mood and purpose choices come from the backend — change them there, not in the frontend.
- `WishModal.jsx`: tapping a lantern calls `drawSkyLetter()` in `App`; a real letter is shown with `plain: true` (rendered as text); otherwise the 6 built-in wishes are shown, which are the **only** content allowed to use `dangerouslySetInnerHTML`.
- **User-written text (letters, AI replies) must always be rendered as React text, never HTML.**
- Static assets (images, music) live in `public/assets/`. Font Awesome and Google Fonts are loaded from CDNs in `index.html`.

## Backend architecture (`backend/src/main/java/com/tthu3d`)

Flat layered layout: `controller → service → repository → model`, DTO records in `dto/`, one `ApiException(status, message)` handled by `GlobalExceptionHandler`, everything wrapped in `ApiResponse{success,message,data}`. Entities use String UUID ids and plain FK strings (no `@ManyToOne`).

- **Auth** (`config/`, `AuthService`, `JwtService`): BCrypt + JWT HS256 (24 h); roles `USER`, `MODERATOR`, `ADMIN` (role is inside the token → a role change needs re-login). `JwtAuthFilter` is deliberately *not* a `@Component` (built in `SecurityConfig`). **All route authorization lives in `SecurityConfig`** and is first-match-wins. Register always creates `USER`.
- **Letters** (`LetterService`): `DRAFT → SENT` (owner confirms) `→ HIDDEN` (moderator, reason required, reversible). Only the owner edits/deletes (HIDDEN: delete only). `Letter.authorId` is internal — public/moderator DTOs (`SkyLetterResponse`, `ModerationLetterResponse`) must never expose the author; only `AdminLetterResponse` shows the username. `GET /letters/sky` is public: random letters via id-shuffle (DB-agnostic), optional `purpose` filter, excludes the viewer's own letters when a valid token is sent. Every letter has a required `LetterPurpose` (`ENCOURAGE/COMFORT/COMPANY/CELEBRATE/GRATITUDE`) — the single source for the composer dropdown and the AI's mood buttons (older DB rows may have a null purpose and are never returned by the sky queries).
- **Companion AI** (`CompanionService`, `CompanionAi`, `RuleBasedMood`, `RateLimiter`, `CompanionController`; public `/companion/**`): maps a mood (button or free text) to a purpose, writes a warm intro, returns up to 3 letters (falls back to any purpose when none match, `matched=false`). Uses the official Anthropic Java SDK only when `ANTHROPIC_API_KEY` is set; otherwise (and on any Claude error/refusal) it falls back to keyword classification + canned intros. Claude only sees the mood text, never letter contents. Crisis phrases always get a fixed supportive message without calling the AI. Endpoint is rate-limited per IP (in-memory). The live Claude call has **not** been exercised (tests run key-less); only parsing/enable logic is unit-tested.
- **Speech** (`SpeechService`, `POST /companion/speak`, public, own per-IP rate limit): turns text (max 600 chars) into MP3 via the Azure Speech REST API; SSML text is XML-escaped. Returns 503 when `AZURE_SPEECH_KEY` is unset — the frontend (`fetchSpeech` in `api/client.js`, `CompanionPanel`) then falls back to the browser's Web Speech voice; it also falls back on any Azure error. The key stays in the backend only. The live Azure call has **not** been exercised (tests use a local fake HTTP server).
- **Admin** (`AdminService`): view all letters (with author) and users, set roles (not one's own).
