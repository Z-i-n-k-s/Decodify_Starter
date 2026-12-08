# Decodify: Must-Keep Checklist

My personal checklist for the **Decode December: Online Preliminary Hackathon**.

**Sources**
- **PDF**: `Decodify_Problem_Statement.pdf` (13 pages). The copy in `E:\DOWNLOADS 5\` is byte-for-byte the same as `docs/Decodify_Problem_Statement.pdf` in the repo (same SHA-256).
- **Repo**: https://github.com/Forkship/Decodify_Starter, cloned to `E:\Decodify\Decodify_Starter` (latest commit `0e229a9`, 8 Dec 2026).
- Repo paths below are relative to `Decodify_Starter/`.
- Notes marked **(my note)** come from reading the code. They are not official rules.

---

## 1. The problem in short

- You get a **working 2-level platformer** called **Decodify**, built with Phaser 3, TypeScript and Vite. *(PDF p1, p2)*
- In **5 hours**, turn it into an **original, polished game**: add new levels, your own mechanic(s), polish, and optional AI features. *(PDF p1, p2)*
- The **top 50 teams** go to the **Onsite Final**. *(PDF p1, p2; `README.md`)*
- Already built for you: movement physics, level validation, unit tests, sprite rendering, the live tuning panel (`~`) and an optional AI wrapper. Spend your time on levels, mechanics, feel, UI or AI. *(PDF p2)*
- Scoring is out of **100%**, plus up to **+15% bonus** for AI. AI is **optional**, and a game without AI can still win. *(PDF p1, p7, p9)*

---

## 2. Setup before kickoff

- [ ] Node.js **22.12 or newer** (Vite 8 needs it). This PC has **v24.20.0**, so it is OK. *(PDF p2; `package.json` → `engines`)*
- [ ] A modern browser (Chrome, Edge or Firefox) and a code editor. *(PDF p2)*
- [ ] `npm install`, then `npm run dev`. Open the Vite URL and press **Enter twice** to reach Level 1. *(PDF p2)*
- [ ] On Windows PowerShell, if npm is blocked, use `npm.cmd install`, `npm.cmd run dev` and `npm.cmd run check`. *(PDF p2; `README.md`)*
- [ ] **Pull the starter again right before you start.** It was changed several times on 8 Dec 2026 (7 commits that day), so the rules or scripts could change again. *(my note, from `git log`)*
- [ ] Optional, only for the AI bonus: FreeLLMAPI (self-hosted, default `http://localhost:3001`) or any OpenAI-compatible `/v1` endpoint. *(PDF p2, p7; `docs/AI.md`)*

---

## 3. Mandatory requirements R1 to R7 *(PDF p3)*

| # | What you must do | Where it is checked |
|---|---|---|
| **R1** | Keep the name **Decodify** unchanged on the Title screen, the browser tab (`index.html`), `README.md` and `package.json`. | `npm run check` tests all four (see section 5). |
| **R2** | The game boots cleanly and plays from **Level 1 through every new or updated stage** with **zero crashes**. | Judges play it. |
| **R3** | At least **2 new playable levels**, OR a big rework of the starter levels with fresh layouts and pacing. | Judges. |
| **R4** | At least **1 custom entity, hazard or mechanic**. | Judges. |
| **R5** | Polish: better game feel, sound, visual clarity, HUD feedback, dialogue or progression flow. | Judges. |
| **R6** | `README.md` lists **added levels, custom mechanics, new controls, asset credits and offline AI behavior**. | Judges. |
| **R7** | A **clean repo** that passes `npm run check`, plus a **2 to 5 minute video** that shows gameplay **and** key code changes. | Check script + judges. |

---

## 4. Rules *(PDF p4; `README.md` "Hackathon rules and judging")*

**Allowed**
- AI coding assistants (Cursor, Copilot, Claude, ChatGPT, Codex and similar) for code, tests or assets. The README adds: **"test and understand every change you submit."**
- Changing **any** starter module, physics values, scenes, shaders, audio or UI.
- Self-made, free or open-licensed sprites, tiles, fonts and audio, **with attribution in `README.md`**.
- Local or remote LLMs for the AI track, **as long as there is a working offline fallback**.

**Not allowed**
- ❌ Renaming the game away from **Decodify**.
- ❌ Removing the **`U` judge shortcut** on Level Select.
- ❌ Hardcoding API keys in `src/`.
- ❌ Committing `.env.local` or `node_modules`.
- ❌ A game that **crashes, hangs or softlocks when the AI server is offline**.
- ❌ Copying another team's work.
- ❌ Submitting **unchanged starter levels as new work**.

**Originality rule** *(PDF p4; `README.md`; `docs/CHALLENGES.md`)*
- Copying the tutorial examples **unchanged** (`Bouncer`, `Gem`, `npc.keeper`) only meets the **minimum** for R3/R4.
- High **Creativity and Identity (25%)** scores need original entities, distinct level ideas, custom puzzles and a world that fits together.

---

## 5. What `npm run check` actually tests *(PDF p8, p11; `scripts/verify-submission.ts`)*

It must **exit with code 0**. It stops at the first failure. In order:

1. **Identity check**:
   - `package.json` `"name"` must contain `decodify`. The current name is `decodify-starter`.
   - `index.html` `<title>` must contain `Decodify`.
   - The **first heading** in `README.md` must contain `Decodify`.
   - `src/scenes/BootScene.ts` must contain the text `DECODIFY`. This is the Title screen.
2. **Secret scan**: looks in `src/` (`.ts/.tsx/.js/.json` files) for key patterns like `sk-…`, `gsk_…` and `AIza…`.
   - It only **warns** if `.env.local` exists. It does **not** check whether it is committed, so you must check that yourself.
3. `npm run validate`: every level JSON under `src/levels/`. Files that start with `_` are skipped.
4. `npm run typecheck` (`tsc --noEmit`, strict mode).
5. `npm test` (Vitest unit tests in `tests/unit/`).
6. `npm run build` (output goes to `dist/`).

> **(my note)** The Playwright E2E test (`npm run test:e2e`) is **not** part of `check`. It expects levels `1-1` and `1-2` to exist and `1-1` to unlock `1-2`. If you rename or delete those levels, `check` still passes, but the E2E test fails. Update `tests/e2e/smoke.spec.ts` if you care about it.

---

## 6. Starter repo files: keep, edit, or optional

### 🔒 KEEP (do not break, rename or remove)

| File / folder | Why |
|---|---|
| `package.json` → `"name"` must still contain `decodify`. Also keep the `check`, `validate`, `typecheck`, `test` and `build` scripts. | R1 + check gate *(PDF p3, p11; `scripts/verify-submission.ts`)* |
| `index.html` → `<title>` must still contain **Decodify** | R1 *(PDF p3)* |
| `README.md` → the **first heading** must still contain **Decodify** | R1 *(PDF p3; `scripts/verify-submission.ts`)* |
| `src/scenes/BootScene.ts` → `TitleScene` must still show **`DECODIFY`** | R1. Note: there is **no separate `TitleScene.ts` file**. The Title scene lives inside `BootScene.ts`. *(`scripts/verify-submission.ts`)* |
| `src/scenes/LevelSelectScene.ts` → the **`U` key** that calls `save.unlockAll(...)` | Judge shortcut *(PDF p4, p9, p10, p12)* |
| `src/systems/SaveManager.ts` → `unlockAll()` | `U` depends on it, and a unit test covers it *(`tests/unit/saveManager.test.ts`)* |
| `scripts/verify-submission.ts`, `scripts/validate-levels.ts` | They run `npm run check` / `validate` *(PDF p11)* |
| `src/utils/validateLevel.ts` | Used by validate, the tests and AI level generation *(`docs/LEVEL_FORMAT.md`)* |
| `tests/unit/*.test.ts` | Must pass inside `check`. Add tests rather than deleting them. Unit tests count for Technical Execution. *(PDF p9)* |
| `.gitignore` (it ignores `node_modules/`, `dist/`, `*.local`, `.env`, `.env.*`) | Stops you committing secrets and `node_modules` *(PDF p4, p8)* |
| `.env.example` (has no real keys) | Template only. Your real values go in `.env.local`, which is **never committed**. *(PDF p7; `docs/AI.md`)* |
| `src/ai/client.ts` (if you do AI) | Already returns `null` on errors or timeout (25 s), so the game cannot crash *(PDF p7; `docs/AI.md`)* |
| `tsconfig.json`, `vite.config.ts`, `vitest.config.ts` | Build and test setup. `vite.config.ts` holds the `/llm` proxy and `base: './'` for hosting. |

### ✏️ MUST FILL IN / EDIT

| File / folder | What to do |
|---|---|
| `src/levels/world1/*.json` (or a new `world2/`) | Add **≥ 2 new levels** (copy `_template.json`), or rework 1-1 and 1-2 a lot *(R3; `docs/LEVEL_FORMAT.md`)* |
| `src/levels/worlds.ts` | **Import and add every new level** to a world's `levels` array. Otherwise it will not show on Level Select and `U` will not unlock it. *(`docs/LEVEL_FORMAT.md`; `docs/CHALLENGES.md` "Common failures")* |
| `src/entities/` (+ `src/entities/enemies/`) | Your custom entity, hazard or mechanic *(R4; PDF p6 Track B)* |
| `src/content/index.ts` | Register new entity types in the "PARTICIPANT ZONE" *(`docs/EXTENDING.md`)* |
| `src/content/player.ts` | Hero texture and movement subclass (double jump, dash and so on) *(`docs/CHALLENGES.md` Ch. 4, 8)* |
| `src/scenes/*`, `src/ui/*`, `src/config/*` | Polish, HUD, menus and themes *(R5; PDF p6 Tracks C and D)* |
| **`README.md`** | Add: levels, mechanics, **new controls**, **asset credits**, **offline AI behavior**. Keep the heading with "Decodify". *(R6; PDF p8, p10, p12)* |
| Title screen text in `BootScene.ts` | Optional, but it still says "a platformer starter kit" and "Workshop build 0.1". You may want to change those lines and keep `DECODIFY`. *(my note)* |

### 🟢 OPTIONAL / SAFE TO CHANGE OR REMOVE

| File / folder | Note |
|---|---|
| `public/assets/demo-*.png` | Demo art only. You can replace them with your own. |
| `public/assets/README.md`, `public/audio/README.md` | Helper notes. |
| `public/audio/` | The game ships **silent**. Sound is optional (Challenge 11), but the game **must still work if every audio file is missing**. *(`docs/ASSETS.md`; `docs/CHALLENGES.md`)* |
| `docs/*` | Guides only. You can keep them, and it is safest to leave them. |
| `tests/e2e/`, `playwright.config.ts` | Not part of `check`. Keep them or update them. |
| `src/ui/TuningPanel.ts` (`~` key) | A dev tool, and it is allowed to stay. `docs/TUNING.md` says you can remove the key binding in `GameScene.bindKeys()`. **But** the PDF lists `~` as a default control and asks judges to try it (p5, p10), so I would **keep it**. |
| `.prettierrc` | Formatting only. |

---

## 7. Deliverables and submission steps *(PDF p8, p12; `README.md`)*

**Hand in all of these before the 5-hour deadline:**
- [ ] **01 Source repo**: a clean Git repo based on Decodify, **without `node_modules` and `.env.local`**. *(PDF p8)*
- [ ] **02 `npm run check` passes** with exit code 0. *(PDF p8)*
- [ ] **03 Updated `README.md`**: levels, mechanics, new controls, asset credits, offline AI behavior. *(PDF p8)*
- [ ] **04 Demo video, 2 to 5 minutes**: screen recording with **clear voiceover or captions**, showing **gameplay AND code**. *(PDF p3, p8)*
- [ ] **05 Live URL (optional)**: a static build on Vercel, Netlify or GitHub Pages. *(PDF p8; `README.md` "Deploying")*

**Suggested video plan (5 min)** *(PDF p8)*
- [ ] 0:00–2:00 Live gameplay: new stages, mechanics, audio, UI.
- [ ] 2:00–3:30 Code: key TypeScript files, custom entities, level data, unit tests.
- [ ] 3:30–4:30 AI proof (only if Track E): show AI working, then **turn the server off** to prove the fallback works.
- [ ] 4:30–5:00 Closing: what makes the game special, and anything subtle judges should check.

**Final 30–45 minutes: verification gate** *(PDF p5 step 04, p12)*
- [ ] **Stop adding features 45 minutes before the end.** *(PDF p5)*
- [ ] Name check: **Decodify** on the Title screen, browser tab, `package.json` and `README.md`.
- [ ] `npm.cmd run check` → exit code **0**.
- [ ] Full playthrough in a **fresh tab**: Level 1 → last level. Check jumps, checkpoints, restart (`R`) and pause.
- [ ] Press **`U` on Level Select** → **every added level** unlocks.
- [ ] Clean repo: no keys in `src/`, and `.env.local` and `node_modules` are **not committed** (`git ls-files | grep -E "env.local|node_modules"` prints nothing).
- [ ] If AI: stop the AI endpoint → the game still plays smoothly, with no crashes.
- [ ] README updated (levels, mechanics, controls, credits, AI behavior).
- [ ] Video plays cleanly with audio or captions, and **the sharing permissions let judges open it**.

**Suggested 5-hour plan** *(PDF p5)*
- Hour 1: play Level 1 and Level 2, try `~`, read `docs/CHALLENGES.md` and `docs/EXTENDING.md`, choose your scope, make a first small edit.
- Hours 2–4: build levels, entities, polish and AI fallbacks. Run `npm run validate` after **every** level JSON edit and keep `check` green at each milestone.
- Pick **2–3 tracks** (for example Levels + Mechanics, or Mechanics + AI). **Do not rewrite the engine.** *(PDF p5, p6)*
- Final 45 minutes: video, README, check gate.

---

## 8. Judging *(PDF p9; `README.md`)*

| Criterion | Weight | What judges want |
|---|---|---|
| Gameplay and Fun | **30%** | Responsive controls, fair pacing, clear difficulty curve, fun custom mechanics |
| Technical Execution | **25%** | Clean TypeScript, reliable collisions and restarts, green `npm run check`, unit tests, **zero console errors** (README) |
| Creativity and Identity | **25%** | Original mechanics and level ideas, an identity of its own, **not** copied from `docs/CHALLENGES.md` |
| Craft and Polish | **20%** | Visual cohesion, audio feedback, readable UI, **clear demo video and README** |
| AI Integration (optional) | **+15%** | A useful AI feature over an OpenAI-compatible `/v1` or FreeLLMAPI endpoint, **with a verified offline fallback** |

**Build tracks** *(PDF p6)*: A Levels/World · B Entities/Mechanics · C Polish/Audio/Juice · D UI/Flow/Accessibility · E AI (bonus).

---

## 9. AI track rules (only if you do it) *(PDF p7; `docs/AI.md`)*

- [ ] **Judges run the game WITHOUT your `.env.local` or API keys.** Every AI feature must handle timeouts and network errors and **fall back** to cached or authored lines, presets or templates.
- [ ] The game must be **complete without AI**. AI adds variety and must never block progress.
- [ ] **Never `await` the model inside the game loop.** Fire the request, keep playing, and apply the result later. Check `npc.active` before applying.
- [ ] **Validate every response.** Run generated levels through `validateLevel()` before `registerLevel()`.
- [ ] Keys only in `.env.local`. **Anything that starts with `VITE_` ends up public in the bundle**, so never put a real provider key there for a public build.
- [ ] The `/llm` proxy only works in `npm run dev`. A deployed static build has **no proxy**, so AI there needs a serverless proxy or must fall back.
- [ ] Make the feature easy to find in **under 10 seconds** (a button, a sign or a key). *(`docs/AI.md` §9)*
- [ ] Pick **one** demo (A dialogue, B generated level, or C cast). Do not do all three. *(`docs/CHALLENGES.md` Ch. 12)*

---

## 10. ⚠️ Top ways to get disqualified or lose points

1. **The name changed or is missing** (Title, tab, `package.json` name, README first heading) → `check` fails and the R1 rule is broken. *(PDF p3, p4)*
2. **The `U` shortcut was removed or broken**, or **a new level was not added to `src/levels/worlds.ts`**, so `U` cannot unlock it and judges cannot reach it. *(PDF p4, p9; `src/scenes/LevelSelectScene.ts`)*
3. **`npm run check` is not green**: a level JSON with uneven rows, an unknown legend character, a missing `goal` or a duplicate `id`; a type error; a failing test; a broken build. *(PDF p8; `docs/LEVEL_FORMAT.md`)*
4. **`.env.local`, `node_modules` or an API key is committed**, or there is a key in `src/`. *(PDF p4, p8)*
5. **The game crashes or softlocks when the AI server is off.** *(PDF p4, p7)*
6. **A crash anywhere between Level 1 and the last level**, or console errors. *(PDF p3 R2; `README.md`)*
7. **Starter levels submitted unchanged as "new"**, or `Bouncer`/`Gem` copied as-is (minimum score only). *(PDF p4)*
8. **No video, or the wrong length** (must be 2–5 min), no voice or captions, no code shown, or **judges cannot open it** because of permissions. *(PDF p3, p8, p12)*
9. **The README is missing** levels, controls, credits or AI behavior. *(PDF p3 R6)*
10. **Assets without a license or credit.** "Free" is not a license. CC-BY needs visible credit. *(PDF p4; `docs/ASSETS.md`)*
11. **Audio that breaks the game** when files are missing or autoplay is blocked. Guard with `sound.get(key)` and start music on the first key press. *(`docs/CHALLENGES.md` Ch. 11)*
12. **Late submission.** The 5-hour deadline is hard. *(PDF p8)*

**Code traps (my notes, from reading the code)**
- **The Level Select screen only fits about 3 level cards per world and about 1 world.** Each card is 230 px wide with a 34 px gap on a 960×540 canvas, so 4 cards in one row (1022 px) go off the screen edges. A second world is drawn near the bottom (y ≈ 486) and overlaps the footer. If you add many levels, fix `LevelSelectScene.ts` (smaller cards, scrolling or paging) **but keep the `U` key**. The quick-play keys `1-9` only reach the first 9 cards. *(`src/scenes/LevelSelectScene.ts`)*
- **Only level `1-1` is unlocked by default** (`DEFAULT_UNLOCKED = ['1-1']` in `src/systems/SaveManager.ts`). If you rename the first level's id, update this too, or the game starts with everything locked. Unit tests also use `'1-1'`.
- `U` unlocks only levels inside `WORLDS`. **Runtime or AI levels made with `registerLevel()` do not appear on Level Select** unless you add a button for them. *(`docs/LEVEL_FORMAT.md`)*
- A new enemy **must** call `scene.groups.enemies.add(this)`, or it falls through the floor. *(`docs/EXTENDING.md`)*
- Tuning-panel values live only in `localStorage` until you copy them into `src/config/physics.ts`. *(`docs/TUNING.md`)*
- New theme names must be added to **both** `ThemeName` in `src/types.ts` and `THEMES` in `src/config/theme.ts`. *(`docs/CHALLENGES.md` Ch. 7)*

---

## 11. ❓ Ambiguities and open questions (ask the organizers)

1. **Where and how do we submit?** Neither the PDF nor the repo gives a submission form, link or email. Ask for it.
2. **What is the exact deadline?** It only says "5 hours" and gives no start time, date or time zone. The repo commits are from 8 Dec 2026 (+06:00).
3. **Fork or new repo, public or private?** The PDF says "clean Git repository based on Decodify". The GitHub repo has about 84 forks and 4 open pull requests. Do **not** open a pull request to `Forkship/Decodify_Starter` unless they ask. Confirm whether the repo must be public and whether a GitHub fork is expected. The README also accepts a "project folder".
4. **Where should the video be hosted** (YouTube, Drive, other)? The PDF only says to check "accessible permissions" (p12).
5. **`package.json` "name"**: the PDF says "keep Decodify unchanged", but the starter's name is `decodify-starter` (lowercase, with a suffix). The check only needs it to contain `decodify`. Safest: **do not touch it**.
6. **The PDF names files that do not exist in the repo:**
   - `src/config/worlds.ts` (PDF p6). The real file is **`src/levels/worlds.ts`**.
   - `TitleScene.ts` (PDF p6). The Title scene is **inside `src/scenes/BootScene.ts`**.
   - `src/systems/LevelManager.ts` exists; the PDF calls it "LevelManager" (p11), which is fine.
7. **The PDF says a "sound synth" is already built (p2)**, but `docs/ASSETS.md` and `README.md` say the game **ships silent** with no audio manager. Expect to add sound yourself.
8. **The PDF mentions "checkpoints" in the final playthrough (p12) and Track A**, but the starter has **no checkpoint system**. That check only matters if you add checkpoints.
9. **"Substantially rework starter levels" (R3)** has no clear bar. Safest: add **2 brand-new levels** and also refresh 1-1 and 1-2.
10. **AI bonus "up to +15%"**: there is no rubric for how it is split. Is a live demo needed, or only the video?
11. **Repo license**: GitHub shows no license for the starter. You may want to ask whether you can publish or deploy the game publicly.
12. **README contradiction**: one line says "R twice on the title screen" erases progress (`README.md`), and the PDF says "R" (p10). The code needs **R twice** (`BootScene.ts`). Minor.

---

## 12. Default controls, for reference *(PDF p10; `README.md`)*

| Key | Action |
|---|---|
| ← → or A / D | Move (also moves on Level Select) |
| Space / Z / W / ↑ | Jump (also confirms on Title and Level Select) |
| ↓ or S | Duck / drop through one-way platforms |
| Enter | Start, launch level, next on Result screen |
| R | Restart level (R twice on Title = erase save) |
| Esc or P, then Q | Pause/resume; Q in the Pause menu = quit to Level Select |
| ~ / ` | Live tuning panel |
| **U (Level Select)** | **Unlock all levels. KEEP THIS.** |
| 1–9 (Level Select) | Quick-play a card |

➡️ **List every new key you add in `README.md`.** *(PDF p10)*
