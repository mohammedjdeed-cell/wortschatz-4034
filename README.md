# Wortschatz 4034

Ten German words a day from *A Frequency Dictionary of German* (Jones & Tschirner), most common first. It is a spaced-repetition flashcard trainer (FSRS) with multiple accounts, cloud sync, pictures for each word, and AI example sentences (one everyday sentence and one clinical sentence). It is built for Fachsprachprüfung preparation.

| Layer | Tech | Role |
|---|---|---|
| Frontend | Vite + vanilla JS (ES modules), PWA | Installable app; works offline |
| Accounts + DB | Firebase Auth (Google, email) + Firestore | Each user has their own progress; leaderboard; shared sentence cache |
| Hosting | Firebase Hosting (primary) **and** Vercel (Git-connected previews) | Same static build on both |
| AI | Vercel Serverless Function `api/sentences.js` → Claude API | Writes example sentences, emoji, plural, conjugation, synonyms and antonyms. Each word is generated **once** and cached in Firestore for all users |

## Features
- **Heute (Today):** your daily words, each with a visual tile. Tick a word you already know ("Kenne ich"): it stays in today's list marked as known and skips the card box, so the day keeps its size (5/10/15/20/30 words); untick to undo. "+ N Wörter" adds more.
- **Karten (Flashcards):** 3D flip cards in three modes: DE → EN, EN → DE, and **Bild → DE** (picture to German). Rate each card **Nochmal / Schwer / Gut / Leicht** (keys 1–4, ← / →, or swipe); each button shows when the card comes back. Scheduling is **FSRS** (`ts-fsrs`, target retention 90 %, fuzz on): every word has its own stability and difficulty. Existing Leitner boxes were migrated on first review (stability = old box interval). Learning steps (1–10 min) keep a card in today's deck; due dates are day-based.
- **Wörter (Dictionary):** search all 4034 words in German, English or Arabic, or by `#rank`. The search (`src/search.js`, in the browser) finds words from any form (Bücher → Buch, ging → gehen, verstand → verstehen; ~110 irregular verbs incl. prefixed ones), accepts ue/ae/oe for umlauts and small typos, and ranks exact → form → prefix → meaning → typo, then by frequency; a badge says why a word matched. Filter by part of speech and learning status. Each word opens in a detail sheet. Synonyms and opposites are tappable wherever word details are shown (`src/related.js`): a pop-up shows the word, "Alle Details" opens its sheet. Words outside the dictionary are looked up by the AI once, kept on the device, and can be added to the card box.
- **Heute** opens with a daily plan (progress ring, steps: new words → due cards → lesson/quiz, one "Weiter" button); word rows are compact and expand to their sentences. On phones every practice screen keeps its answer buttons at the bottom (thumb zone).
- **FSP-Bereitschaft** on Fortschritt (`src/readiness.js`) counts only what was checked: Teil 1–3 = 35 % words (held ≥ 4 days after ≥ 2 reviews, or a confirmed "Kenne ich"), 15 % Satzmuster (right twice), 50 % the latest three patient simulations. The talk with colleagues is not trained in the app, so Teil 3 stops at 50 %. Fachbegriffe = atlas terms answered right in the quiz (`S.atlas[id] = 2`; a tick is 1 and doesn't count).
- **"Kenne ich" check** (`#pruefen`, `src/recheck.js`): up to 5 known words a day are asked once, never on the day they were ticked. Right → `S.known[r] = 2`; wrong → card box.
- **Levels:** the learner's own level (`LEVELS` in `state.js`) sets the start word. Word bands (`BANDS` in `themes.js`) follow Tschirner's vocabulary sizes: 2000 ≈ A2, 3000 ≈ B1, 5000 ≈ C1, so the 4034 words reach about B2.
- Atlas pictures open full screen with zoom (⤢). Install hint on Heute (once). Answers animate (off with reduced motion) and are announced to screen readers. **Ctrl/⌘+K** or **/** opens the dictionary search from anywhere.
- **Einstellungen** (`#einstellungen`, from the profile sheet or Fortschritt): Sprache · Lernen · Aussehen · Aussprache & Ton · Erinnerung · Hilfe & Daten.
- **Finish screens:** every exercise ends with the same screen (`src/ui.js` → `resultHTML`): score bar, mistakes, actions and an "Als Nächstes" suggestion.
- **Fortschritt (Progress):** a 4034-cell dictionary map, memory chart (cards by FSRS stability), activity heatmap, streak, XP, an opt-in leaderboard (editable display name, top 20 plus your own rank), settings, and JSON backup/restore.
- **Visuals:**
  - About 980 hand-picked emoji, plus AI emoji for the remaining words.
  - Wikipedia photos for nouns.
  - Spatial diagrams for prepositions, with a case badge (Akk / Dat / Wechsel / Gen).
  - Dot grids for numbers.
  - Colour coding for der, die and das.
  - A frequency meter.
- German text-to-speech for words and sentences (`src/voice.js`): uses the most natural German voice the device offers (Edge "Natural", Google, Apple "Premium/Enhanced" ranked above compact voices), changeable under Fortschritt → Einstellungen → Stimme, with a tip on how to install better voices. The first text waits up to 1.5 s for the browser's voice list; if a picked online voice fails or does not start within 6 s, a local voice speaks and a message says so (the choice is kept). Chrome on Android ignores the picked voice: the system setting decides there.
- **Built-in natural voices** (`src/neural.js`, `src/tts-worker.js`): five female and five male German AI voices that sound the same in every browser and in the Windows app. Picking one downloads about 150 MB once (npm packages `@3sln/donki-lle-voice-multi*` 0.1.1, a compressed copy of Supertonic 3, via jsDelivr or unpkg; only read as data and checked by SHA-256) into Cache Storage; after that it works offline. The device voice speaks until then and whenever the built-in one fails. A failed download is repeated by itself. The samples in Einstellungen are ready-made files (`public/stimmen/`). The worker runs in a hidden frame (`public/voice-frame.html`) with the header `Document-Isolation-Policy`, which allows several processor cores; browsers without it use one. Model: [Supertonic 3](https://huggingface.co/Supertone/supertonic-3) by Supertone, [OpenRAIL-M](https://huggingface.co/Supertone/supertonic-3/blob/main/LICENSE): its use limits apply, among them no medical advice and no hiding that the speech is machine generated.
- **Meine Wörter (own words):**
  - Type your own words (any spelling, with or without article). Each word is matched against the 4034-word dictionary first; the AI fills in the rest.
  - Or ask for a topic ("Körper", "Kardiologie", "Technik") and the AI suggests words at your level. Words already in the dictionary are linked to it rather than duplicated.
- **Lektionen:** "Lernen" in a theme opens the lesson in place: the ~10 words one by one (picture, word, meaning, 🔊, sentence), then a mini-quiz in two rounds mixed with a few earlier words, then **Nächste Lektion →**. With a theme as learning path, Heute shows "Weiter mit Lektion N".
- **Quiz types:** meaning, listening (TTS), sentence gap (cloze), article + plural, typed recall; look-alike distractors (edit distance ≤ 2 or same prefix). A word answered right twice is asked as typing from then on.
- **FSP Begriffe-Atlas** (`#atlas`, card in Themen → Prüfungsvorbereitung): 65 terms in 9 body regions (`src/data/atlas.json`), each in four steps – Patient sagt (Teil 1) → Laienbegriff (Teil 1/3) → Fachbegriff (Teil 3) → Arztbrief (Teil 2), with 🔊 per step and EN/AR. "Gelernt" syncs with the account (`S.atlas`), quiz (patient phrase → Fachbegriff, Fachbegriff → Laienbegriff), "In den Karteikasten". Each region (and "Alle") shows its picture as an infographic: numbered markers on the anatomy (73 labels in `atlas.json` → `labels`, x/y in % of the picture) with a legend (article in colour, 🔊, EN/AR) and a "Wo ist …?" quiz where you tap the right marker. Region pictures: `public/atlas/<region>.webp` (kopf, hals, brust, bauch, ruecken, becken, glieder, haut, psyche, koerper); emoji until a file exists.
- **Themen:** 22 situational themes with level-ordered lessons, the pack **Alltag in Deutschland** (84 everyday words missing from the frequency list), two exam packs (**FSP Arzt** and **FSP Zahnarzt**, Düsseldorf, `src/data/packs.json`, ordered by exam part), and **own themes built by the AI** from any request (e.g. "Fach Zahnarzt – Prothetik").
- **Sätze** (in Üben): from word to sentence. **Satzbau** (tap the words of the example sentence into order, your word highlighted), **Artikel & Kasus** (fill the article gap: der/den/dem/des …), **Eigener Satz** (write a sentence with the word; the AI corrects it and explains each mistake in EN/AR, API mode `check`), and **Satzmuster** (`src/data/patterns.json`: verb + preposition + case, Nebensätze, Passiv, Konjunktiv II, FSP Anamnese, Aufklärung, Arztbrief). Per word it tracks "sicher im Satz" (`S.used`, 2 points = can use it); the word sheet has "Satz bilden".
- **Patientengespräch** (`#patient`, Üben → Prüfung): FSP Teil 1 + 2 as a simulation (`src/patient.js`). Six invented patients (`src/data/patients.js`: facts, mood, own questions). You ask aloud (`src/speech.js`, Web Speech API), the AI patient answers with a voice of the right sex and the text stays hidden until you reveal it; then you fill in the Anamnesebogen (headings of the ÄkNo sample form) without seeing the conversation, and both parts are corrected: mistakes with the rule in EN/AR, missed questions, jargon ↔ lay words, contradictions, corrected version. API modes `patient`, `reviewTalk`, `reviewDoc`. The level is an AI estimate. The running case stays on the device (`wz-patient`); a finished one adds a small entry to `S.sim`. In the Windows app the recognition service often refuses (WebView2), so the screen then offers Windows + H or opening the case in the normal browser.
- **Üben:** flashcards, typed recall, quick quiz, der/die/das trainer, Sätze; for two people: Erklär's! (one phone) and Wort-Duell (online).
- **Erinnerung (daily reminder):** web push via Firebase Cloud Messaging. Fortschritt → Erinnerung: on/off and hour of day. One message a day, only when cards are due or the streak is at risk. On iPhone it only works in the installed app (home screen).
- **Tutorial:** first-visit welcome with the choice of English, Arabic or German, a guided spotlight tour, and a "?" help page for every screen (`src/tour.js`).
- **App language:** menus, buttons, hints and help in German, English or Arabic (DE/EN/ع in the sidebar, in the profile sheet on phones, and in the settings); Arabic is mirrored. Words, sentences and exam phrases stay German. The German text in the code is the key: `tt("Heute")` in `src/i18n.js`, translations in `src/data/ui.json`; `tests/i18n.mjs` fails when one is missing. Saved as `S.ui`; until someone chooses, the translation language decides.
- **Translation language:** German ↔ English or German ↔ Arabic (`S.lang`; choosing English or Arabic for the app sets it too, the settings change it alone). All 4034 words have an Arabic meaning (`src/data/ar.json`); new AI example sentences come with Arabic translations. The dictionary search also accepts Arabic.

---

## 1 · Firebase (accounts, database, hosting)
1. Go to <https://console.firebase.google.com> and click **Add project** (Google Analytics is optional).
2. **Build → Authentication → Get started.** Enable **Google** and **Email/Password**.
   - Under **Settings → Authorized domains**, add your Vercel domain (e.g. `wortschatz-4034.vercel.app`).
3. **Build → Firestore Database → Create database.** Choose production mode and the `eur3` region (Europe).
4. **Settings → General → Your apps → Web app (</>).** Register it. The public config for this project is already committed in `.env.production` and `.env.development`; this config is not secret.
5. Deploy the rules and hosting from your machine:
   ```bash
   npm i -g firebase-tools
   firebase login
   cp .firebaserc.example .firebaserc   # put your project id inside
   npm install
   npm run deploy:firebase             # builds, then deploys hosting + firestore.rules
   ```
   The app goes live at `https://<project-id>.web.app`.

### Automatic Firebase deploys from GitHub (optional)
The workflow `.github/workflows/firebase-hosting.yml` deploys every push to `main` and posts a preview URL on pull requests. To set it up:
1. Run `firebase init hosting:github`. This creates the `FIREBASE_SERVICE_ACCOUNT` secret for you. Answer **No** when it asks to overwrite the workflow.
2. In the GitHub repo, go to **Settings → Secrets and variables → Actions** and add the following.
   - **Variables:**
     - `FIREBASE_PROJECT_ID`
     - `VITE_API_BASE` (your Vercel URL)
   - **Secrets:**
     - `VITE_FIREBASE_API_KEY`
     - `VITE_FIREBASE_MESSAGING_SENDER_ID`
     - `VITE_FIREBASE_APP_ID`

The workflow skips itself until `FIREBASE_PROJECT_ID` is set.

## 2 · Vercel (Git connection + AI endpoint)
1. Go to <https://vercel.com/new> and import this GitHub repo. Vercel detects the framework (Vite) and reads `vercel.json`.
2. Under **Settings → Environment Variables**, add:

   | Name | Value |
   |---|---|
   | `ANTHROPIC_API_KEY` | your Claude API key (server-only) |
   | `FIREBASE_PROJECT_ID` | your Firebase project id. The function only accepts signed-in users, by verifying their Firebase ID token |
   | `VITE_FIREBASE_*` | the same six values as in `.env.local` |
   | `ALLOWED_ORIGINS` *(optional)* | `https://<id>.web.app,https://<id>.firebaseapp.com,https://<app>.vercel.app` |
   | `ANTHROPIC_MODEL_REVIEW` *(optional)* | stronger model for the two corrections after a patient conversation; defaults to `ANTHROPIC_MODEL` |
   | `ANTHROPIC_MODEL` *(optional)* | defaults to `claude-haiku-5-5` (about $0.50 for the whole dictionary). Set `claude-opus-5-5` for the highest quality (about $13) |

3. Redeploy. Every push to `main` now deploys to production, and every branch or PR gets a preview URL.

### Daily reminders (optional)
1. Firebase console → **Project settings → Cloud Messaging → Web Push certificates → Generate key pair**. Copy the public key and set it as `VITE_FIREBASE_VAPID_KEY` (Vercel env var, or in `.env.production`; it is public).
2. Firebase console → **Project settings → Service accounts → Generate new private key**. Paste the whole JSON as the Vercel env var `FIREBASE_SERVICE_ACCOUNT` (secret, server only).
3. Pick a random string and set it as Vercel env var `CRON_SECRET` **and** as GitHub repo secret `CRON_SECRET`.
4. Publish the latest `firestore.rules` (they contain `push/{uid}`), then redeploy.

`.github/workflows/remind.yml` calls `POST /api/remind` every hour (Vercel Hobby crons run at most once a day). The function sends to learners whose chosen hour (in their own time zone) is now (or up to two hours ago, because GitHub often runs late) and who were not reminded today, writes in the learner's app language, and drops dead tokens. GitHub pauses scheduled workflows after 60 days without repo activity; re-enable it under Actions if reminders stop.
4. For the Firebase-hosted build, set `VITE_API_BASE=https://<app>.vercel.app` so that build calls the Vercel AI endpoint.

**AI cost:** sentences are cached in Firestore (`sentences/{rank}`), so all 4034 words are generated at most once in total, not once per user. The function runs at `effort: "low"`, sends up to 12 words per request, and is rate-limited to 30 requests per user per 10 minutes.

## 3 · Local development
```bash
npm install
cp .env.example .env.local   # fill in the Firebase values (optional)
npm run dev
```
Without Firebase values, the app runs in local-only mode: progress is kept in localStorage and there is no login. Use `vercel dev` to run the AI function locally as well.

### Tests (Playwright)
`npm test` runs all suites against the preview server below and stops at the first failure.

#### Smoke test
```bash
npx vite build --mode test --outDir /tmp/dist-test
npx vite preview --port 4173 --outDir /tmp/dist-test &
node tests/smoke.mjs
```
`node tests/sync.mjs` (no browser) and `node tests/sync-app.mjs` (starts its own server) check that two devices never overwrite each other's progress. `node tests/bugs.mjs` covers the fixed bugs of the December 2026 check. `node tests/atlas.mjs` covers the atlas. `node tests/related.mjs` covers the synonym/opposite pop-up with a mocked AI. `node tests/search.mjs` checks search quality on the real word list. `node tests/voice.mjs` checks the voice choice, `node tests/neural.mjs` the built-in voices with a fake worker (`MODEL=<folder>` runs the real model). `node tests/layout.mjs` checks phone, laptop and wide desktop for sideways overflow and stretched cards. `node tests/known.mjs` checks "Kenne ich" (word stays, undo). `node tests/saetze.mjs` covers the Sätze modes with a mocked AI. `node tests/patient.mjs` walks a patient conversation with a mocked AI and a fake microphone, `node tests/patient-api.mjs` checks its API modes. `node tests/fsrs.mjs` and `node tests/remind.mjs` check scheduling and reminder logic without a browser. `node tests/lesson.mjs` walks a lesson (intro → all quiz types → next lesson → Heute link → typing) with a mocked AI. `tests/smoke.mjs` opens every view on a phone (412×915) and a laptop (1440×900), clicks every visible button once and fails on page errors or an empty page. `VIEWS=quiz,artikel node tests/smoke.mjs` limits it to some views.

## Windows app (.exe)
`src-tauri/` is a minimal [Tauri 2](https://tauri.app) shell: a native Windows window (WebView2) that shows the live app, so it always has the newest version, the same account, sync and AI. The installer (~1.5 MB) is built on GitHub Actions (`.github/workflows/desktop.yml`): **Actions → Windows desktop app → Run workflow**, enter a version (e.g. `2.0.1`) to publish a GitHub Release with `…_x64-setup.exe` and `.msi`; leave it empty to only build. Google blocks sign-in inside embedded windows, so in the Windows app "Mit Google anmelden" opens the normal browser (`#desktop-login/<port>~<state>`); after signing in there, the page passes the Google credential to the app through a one-off local listener (127.0.0.1, origin-checked) and the app signs in with it. Links to other sites also open in the browser. Only changes to `src-tauri/` need a new installer; app changes arrive by themselves. The installer is unsigned, so SmartScreen shows "Unbekannter Herausgeber" → "Weitere Informationen" → "Trotzdem ausführen".

## Design system (`src/style.css`)
- **Accent colour:** `--ink` (+ `--ink-fg`, `--ink-soft`) carries primary actions and active states; default *Petrol*, switchable to *Violett* or *Tinte* (Fortschritt → Einstellungen → Akzentfarbe, `[data-accent]` on `<html>`, stored in `wz-accent`). It never uses the der/die/das hues. No gradients, no glow.
- **Tokens** on `:root` (light) with dark overrides: colours (`--bg --surface --sunk --fg --muted --line --ink`), der/die/das (`--der --die --das`, the only decorative colour), status (`--good --bad --accent`), spacing `--s1…--s6` (4-pt), radii `--r --r-sm`, fonts `--f-ui --f-word --f-mono`, `--tap` (44 px). No hex values outside the token blocks.
- **Components:** `.page-head`, `.section > h2` (+ `.h-sub`), `.panel(.pad)`, `.modes/.mode` (menu cards), `.themes/.theme`, `.deck` + `.deckbar` (every practice screen), `.qcard` + `.opts/.opt` (questions), `.seg` (segmented control), `.filters` (chips), `.badge`, `.meter`, `.stats/.stat`, `.empty`, `.note`.
- **Icons:** one set only, Lucide outline (`src/icons.js`, ISC). `icon(name)` for chrome, `glyph(x)` turns emoji stored in data (themes, Sätze categories, finish screens) into the matching outline icon. Emoji appear only as word pictures.
- **App shell:** phones get a bottom tab bar with an active pill and a slim top row (help, profile; the app language is in the profile sheet); desktops ≥1024 px get a left sidebar. Menus on phones are grouped lists (one card, rows with icon tile, one-line subtitle, chevron); Heute has one primary button.
- **Utilities** instead of inline styles: `.row.center/.between`, `.gap-*`, `.m0 .mt-*`, `.fill`, `.strong`, `.empty-line`.
- Hover effects only under `@media (hover: hover)`; touch targets grow on `pointer: coarse`.
- Shared JS helpers in `src/util.js` (`$`, `shuffle`, `vib`); text normalising in `src/search.js` (`norm`).
- `node tests/screens.mjs <dir>` screenshots every main screen (phone light, phone dark, laptop) for visual review.

## Data model (Firestore)
| Path | Who | Content |
|---|---|---|
| `users/{uid}` | owner only | full learning state (FSRS memory per card `learn[r].f`, known words, daily queue, history, streak, XP) |
| `profiles/{uid}` | read: owner, or signed-in users when `visible`; write: owner | leaderboard card, **only while the learner opted in** (Fortschritt → Rangliste → "Auf der Rangliste zeigen"): display name, photo, known/learning counts, streak, XP, `visible: true`. Switching off deletes it |
| `sentences/{rank}` | read: anyone; create-once: signed-in users | AI example sentences + visual hints |
| `push/{uid}` | owner only (server reads with the Admin SDK) | reminder on/off, hour, time zone, FCM tokens of the learner's devices, last reminder date |

Rules are in `firestore.rules`.

## Notes
- The word list comes from the original single-file app. In that file, 41 entries had duplicate rank numbers, which made those words unreachable. The list was already in frequency order, so the ranks were renumbered by position and all 4034 words are now reachable.
- The state format of the old app (v1) is still accepted. When the new app runs on the same origin, it upgrades that data automatically. Backup import also accepts v1 JSON.
- Photos come from Wikipedia/Wikimedia Commons via the public REST API. They can be turned off under **Fortschritt → Einstellungen**.
