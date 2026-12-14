# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

"Trạm gửi lời nhắn" — a Christmas-night WebGL scene (floating snowy island with a giant Christmas tree, glowing letters orbiting it, Santa's sleigh and reindeer circling as the AI companion) plus a Spring Boot backend that lets logged-in users send anonymous letters up to the tree's star for strangers to read. UI text is Vietnamese; always address the user as "bạn" and speak as "mình". Two parts:

- **Frontend** (repo root): React 18 + Vite 5 + three.js r160, plain JavaScript (no TypeScript, no linter, no frontend tests).
- **Backend** (`backend/`): Spring Boot 4 + Java (compiled `--release 21`, JDK 25 installed locally), JPA, H2 file DB in dev, JWT auth, Maven. Java package is still `com.tthu3d`.

History: the Mid-Autumn version is on git branch `snapshot/trung-thu-react`; the winter/Christmas redesign is on `redesign/tram-gui-loi-nhan`.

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
mvn test                                  # all tests (185)
mvn test -Dtest=UnitTestSuite             # unit only: Mockito, no Spring/DB
mvn test -Dtest=IntegrationTestSuite      # Spring + H2 (profile "test"): MockMvc through the real security chain + JPA queries
mvn test -Dtest=AllTestsSuite             # everything via the JUnit suite
mvn test -Dtest=LetterApiTest#sky_honoursSizeParameter_andCapsIt   # single test
```

Surefire only picks `*Test` classes, so the `*Suite` classes (package `com.tthu3d.suite`) never double-run under plain `mvn test`. Test env = `src/test/resources/application-test.properties` (in-memory H2, fixed JWT secret, admin `admin-test`, **no Claude key**). Integration tests extend `api/ApiTestBase`, which wipes letters/non-admin users before each test; MockMvc paths have **no** `/api/v1` prefix.

### Configuration (env vars)

- Backend: `JWT_SECRET` (≥32 bytes), `ADMIN_USERNAME`/`ADMIN_PASSWORD` (seeded at startup, defaults `admin`/`admin12345` with a warning), `DB_URL`/`DB_USERNAME`/`DB_PASSWORD`, `CORS_ORIGINS` (default allows `localhost:*`, `127.0.0.1:*`, `null`), `ANTHROPIC_API_KEY` (enables the live Claude call), `ANTHROPIC_MODEL` (default `claude-haiku-5-5`), `AZURE_SPEECH_KEY` (enables Azure TTS), `AZURE_SPEECH_REGION` (default `southeastasia`), `AZURE_SPEECH_VOICE` (default `vi-VN-HoaiMyNeural`), `AZURE_SPEECH_RATE` (default `-15%`), `AZURE_SPEECH_PITCH` (default `-2%`). Dev DB lives in `backend/data/` (gitignored).
- Frontend: `VITE_API_BASE` (default `http://localhost:8080/api/v1`), see `.env.example`.

## Frontend architecture (`src/`)

- `main.jsx` → `App.jsx`. `App` owns the scene instance (`createScene(container, handlers)` returns an API: `startExperience`, `toggleAudio`, `resetCamera`, `closeWish`, `launchLetter`, `companionSetTalking`, `companionFocusCamera`, `companionRelease`, `dispose`) and the UI state (`wishOpen`, `mailboxOpen`, `companionOpen`, intro/hint/audio).
- `three/scene.js` is the whole 3D app, in numbered sections: Core → Sky (gradient dome, stars, moon, aurora, 3 snowy mountain ridges + village lights, mist, snow) → Island (rock + snow top, **giant Christmas tree** with twinkling light garland, ornaments, golden star on top, gifts, small pines, snowman, mailbox, lamp, cocoa steam, a bird) → Letters (glowing envelopes orbiting the tree **in one direction**) → Santa (the AI companion, orbiting: **GLB models** `public/models/santa.glb` ("Surprised Santa", Matt Connors, Sketchfab) and `public/models/stag.glb` ("Stag", Quaternius; 4 clones via `SkeletonUtils.clone`, `Gallop` animation, lead one gets a glowing red nose on bone `Head_end`) loaded with `GLTFLoader`; the **sleigh is hand-built** and the 4 **reins are tube meshes rebuilt every frame** with sag + travelling waves — never a straight line; Santa is a rigid 30-part mesh with no skeleton, so he is made to SIT by regrouping the leg/boot parts (`SANTA_LEG_PARTS`, GLB node indices) and rotating them at the hip (`SANTA_HIP_Y`); the model natively faces -z so `SANTA_MODEL_YAW = Math.PI`; per-frame bob/yaw is applied to a separate `pivot` node so it never overwrites the fitted offset; tweak `SANTA_SCALE`/`STAG_MODEL_YAW`/`STAG_HEIGHT` if a model is mis-sized or faces the wrong way). In dev builds `window.__tt` exposes `{THREE, scene, camera, controls, santa, SANTA_ORBIT}` for console debugging (set `SANTA_ORBIT.speed = 0` to freeze the sleigh and move the camera next to it) → Effects (particle pool, letter flights) → Interaction → Loop. Constants: `CENTER` (orbit centre), `STAR_POS` (target of letters). Scene → React bridge is the `handlers` object (`onLetterOpen`, `onCompanionOpen`, `onMailboxOpen`, `onIntroFlightDone`, `onAudioChange`). `onPointerUp` ignores clicks inside `.top-bar/.wish-modal/.intro/.cc-panel`, so those class names matter. Lights use physical units (point-light intensity is large; decay 2). Santa's team heads along +z; when talking (`companionSetTalking(true)`) the whole team glides in front of the camera, side-on, and Santa waves.
- **Letter ↔ visuals contract:** tapping an envelope calls `onLetterOpen` → `App` calls `drawSkyLetter()` and shows a real stranger's letter in `WishModal`; tapping the mailbox opens the mailbox modal; tapping Santa opens the dialogue. Sending a letter closes the mailbox and calls `launchLetter()`: an envelope flies from the viewer to the tree's star, then joins the orbit (capped by `MAX_ORBITERS`). Santa also drops a letter up to the star now and then (decorative).
- `api/client.js`: `api()` (JWT Bearer, 8 s timeout, `ApiError` with Vietnamese messages, clears the session on 401), `useSession()` (`useSyncExternalStore`, token in localStorage), `fetchOptions()` (cached `GET /companion/options`), `drawSkyLetter()` (queue from `GET /letters/sky?size=10`, `null` on any failure), `fetchSpeech()` (Azure MP3 via backend, `null` when unavailable).
- `components/MailboxModal.jsx`: login/register; composer with a purpose `<select>` (options and question text come from the backend `purposes` / `composerQuestion`); draft → confirm → send (the panel folds into an envelope via CSS, then `onLetterSent`); edit/delete own letters; MODERATOR tab (hide with required reason / restore, no author shown); ADMIN tab (all letters with author, users, role dropdown). Reuses `.wish-modal/.wish-card`; overrides the `h3`/`p` reveal animations so re-renders don't flicker.
- `components/CompanionPanel.jsx` (root class `cc-panel`): dialogue flow driven by `/companion/options`: greeting ("Có ai đó muốn nói gì đó với bạn, bạn có muốn nghe không?") + menu → mood (buttons or free text) → `POST /companion/read-letters` (`{purpose}` or `{mood}`) → AI intro + letters → read aloud (Azure MP3 via `/companion/speak` with next-letter prefetch, else Web Speech `vi-VN` with a soft rate, sentence-by-sentence; highlights the letter being read; watchdog timeout; Stop button) or read yourself → more / change mood / goodbye. Menu, mood and purpose choices come from the backend — change them there, not in the frontend.
- `WishModal.jsx`: letters and AI text render **as plain text**. The 6 wishes written by the project owner are seeded into the DB by the backend `WishSeeder` (SENT letters of the system user `tram_thu`, each with a purpose/vibe: ENCOURAGE, CELEBRATE, COMFORT×2, COMPANY, GRATITUDE; plain text with `\n`, no HTML) so the Santa AI can read them by mood. `App.jsx` keeps the same 6 as `WISHES` (with `<br>`/`<strong>`, shown with `html: true`) only as an offline fallback (or mixed in when `WISH_CHANCE` > 0). Never invent or reword replacement letters; `dangerouslySetInnerHTML` is allowed only for these source constants.
- **User-written text (letters, AI replies) must always be rendered as React text, never HTML.**
- Credits for the 3D models are shown by the `.credits` line in `App.jsx` — keep it in sync if models change (check each model's licence). Static assets: `public/assets/1.mp3` is the background music (unchanged from the old version — replace with a calm winter track if wanted). Font Awesome and Google Fonts are loaded from CDNs in `index.html`. Design tokens (cream-gold / peach on blue-violet) are CSS variables in `styles/index.css`.

## Backend architecture (`backend/src/main/java/com/tthu3d`)

Flat layered layout: `controller → service → repository → model`, DTO records in `dto/`, one `ApiException(status, message)` handled by `GlobalExceptionHandler`, everything wrapped in `ApiResponse{success,message,data}`. Entities use String UUID ids and plain FK strings (no `@ManyToOne`).

- **Auth** (`config/`, `AuthService`, `JwtService`): BCrypt + JWT HS256 (24 h); roles `USER`, `MODERATOR`, `ADMIN` (role is inside the token → a role change needs re-login). `JwtAuthFilter` is deliberately *not* a `@Component` (built in `SecurityConfig`). **All route authorization lives in `SecurityConfig`** and is first-match-wins. Register always creates `USER`.
- **Letters** (`LetterService`): `DRAFT → SENT` (owner confirms) `→ HIDDEN` (moderator, reason required, reversible). Only the owner edits/deletes (HIDDEN: delete only). `Letter.authorId` is internal — public/moderator DTOs (`SkyLetterResponse`, `ModerationLetterResponse`) must never expose the author; only `AdminLetterResponse` shows the username. `GET /letters/sky` is public: random letters via id-shuffle (DB-agnostic), optional `purpose` filter, excludes the viewer's own letters when a valid token is sent. Every letter has a required `LetterPurpose` (`ENCOURAGE/COMFORT/COMPANY/CELEBRATE/GRATITUDE`) — the single source for the composer dropdown and the AI's mood buttons (older DB rows may have a null purpose and are never returned by the sky queries).
- **Companion AI** (`CompanionService`, `CompanionAi`, `RuleBasedMood`, `RateLimiter`, `CompanionController`; public `/companion/**`): maps a mood (button or free text) to a purpose, writes a warm intro, returns up to 3 letters (falls back to any purpose when none match, `matched=false`). Uses the official Anthropic Java SDK only when `ANTHROPIC_API_KEY` is set; otherwise (and on any Claude error/refusal) it falls back to keyword classification + canned intros. Claude only sees the mood text, never letter contents. Crisis phrases always get a fixed supportive message without calling the AI. Endpoint is rate-limited per IP (in-memory). The live Claude call has **not** been exercised (tests run key-less); only parsing/enable logic is unit-tested.
- **Speech** (`SpeechService`, `POST /companion/speak`, public, own per-IP rate limit): turns text (max 600 chars) into MP3 via the Azure Speech REST API; SSML text is XML-escaped. Returns 503 when `AZURE_SPEECH_KEY` is unset — the frontend (`fetchSpeech` in `api/client.js`, `CompanionPanel`) then falls back to the browser's Web Speech voice; it also falls back on any Azure error. The key stays in the backend only. The live Azure call has **not** been exercised (tests use a local fake HTTP server).
- **Seed** (`WishSeeder`, `app.seed.wishes` / env `SEED_WISHES`, default on, off in the test profile): idempotent, adds only the owner's 6 wishes (skips ones that already exist, even if hidden by a moderator).
- **Admin** (`AdminService`): view all letters (with author) and users, set roles (not one's own).
