# Decodify: The Betrayed Captain — AI Feature Plan

**Feature:** "Old Crew, New Enemies": live AI banter in **Level 4 (The Traitors' Fortress)**
**AI provider:** Groq free tier (OpenAI-compatible)
**Bonus track:** AI Integration, worth **up to +15%** on top of the core score. Optional, but the offline rules are **mandatory**.

---

## 1. The idea

In Levels 1–3, Rook only faces animals and traps (snakes, pearl-spitting shells, spikes). In **Level 4** he meets **his own crew**, the men who betrayed him. When Rook gets close to a traitor guard, they **trade insults in speech bubbles**: the guard speaks first, Rook answers, and so on.

> 🏴‍☠️ **Patch (spear pirate):** "Blimey! Captain?! We left you for the sharks!"
> 🧔 **Rook:** "The sharks had better taste than you, Patch."
> 🏴‍☠️ **Patch:** "Fang'll gut you twice for this!"
> 🧔 **Rook:** "Then he can wait in line behind you."

**The game never pauses while they talk.** The guard keeps attacking and the player keeps fighting.

### When lines are spoken

| Moment | Who talks | Example |
|---|---|---|
| Rook gets close to a guard | Guard, then Rook (2–4 lines) | "Oh no… the captain's alive!" / "Surprised? I float better than your loyalty." |
| Rook gets hit | The guard taunts | "Still slow as ever, old man!" |
| Rook stomps a guard | Guard, then Rook | "Mercy, Captain! Fang made me do it!" / "Fang won't save you either." |
| Boss room | Fang and Rook | "You should've stayed drowned, Rook." / "You should've checked if I could swim." |
| Fang is beaten | Rook | "Tie them to the mast. We sail home." |

### What makes it "smart"

The AI is told **how the player did in Levels 1–3** (deaths, coins, time, map pieces), so the insults are personal:

- Many deaths in the Sea level → *"Heard the barrels beat you, Captain. Barrels!"*
- Every coin collected → *"He picked up every coin we dropped… like a beggar!"*
- Fast run → *"How'd he get here so fast?!"*

Each playthrough gets different banter.

---

## 2. `.env.local`

Create this file in the **starter repo root** (`Decodify_Starter/.env.local`, next to `package.json`).
It is already ignored by git (`.gitignore` has `*.local` and `.env.*`). **Never commit it.**

```dotenv
# ── Decodify AI track: Groq free tier ─────────────────────────────
# Get a free key at https://console.groq.com/keys

# Browser calls /llm/v1/... and the Vite dev proxy forwards it to Groq.
VITE_AI_BASE_URL=/llm/v1

# Fast and good for short dialogue. Check https://console.groq.com/docs/models
# if this model is renamed or retired.
VITE_AI_MODEL=llama-3.1-8b-instant

# Leave EMPTY. Anything starting with VITE_ ends up public in the built game.
VITE_AI_API_KEY=

# Where the dev proxy sends /llm requests ("/llm" is removed, so
# /llm/v1/chat/completions → https://api.groq.com/openai/v1/chat/completions).
FREELLMAPI_URL=https://api.groq.com/openai

# Your secret Groq key. NO "VITE_" prefix, so it stays on the dev server
# and never reaches the browser or dist/. Read by vite.config.ts (section 3).
GROQ_API_KEY=paste-your-groq-key-here
```

After editing `.env.local`, **restart `npm run dev`**. Vite only reads env files when it starts.

---

## 3. Required code change: the proxy adds the key

`GROQ_API_KEY` only works if the dev proxy attaches it. In **`vite.config.ts`**, add one `headers` line to the `/llm` proxy:

```ts
proxy: {
  '/llm': {
    target: env.FREELLMAPI_URL || 'http://localhost:3001',
    changeOrigin: true,
    rewrite: (path) => path.replace(/^\/llm/, ''),
    // Groq key is added here on the dev server, never in the browser bundle.
    headers: env.GROQ_API_KEY ? { Authorization: `Bearer ${env.GROQ_API_KEY}` } : undefined,
  },
},
```

**Quick but less safe alternative (for local testing only):** skip this change, leave `GROQ_API_KEY` out, and put the key in `VITE_AI_API_KEY=` instead. It works, but `npm run build` then copies the key into `dist/`. Don't use this for anything you publish.

### Check the connection in 10 seconds

Run `npm run dev`, open the game, open DevTools → Console, and run:

```js
const r = await fetch('/llm/v1/models');
console.log(r.status, await r.text());
```

- `200` → Groq is connected.
- `401` → wrong or missing key (check `GROQ_API_KEY`, then restart the dev server).
- `404` → wrong `FREELLMAPI_URL` or `VITE_AI_BASE_URL`.

---

## 4. How it works (technical)

1. **Hand-written banter loads first.** When Level 4 starts, the banter system loads the hand-written lines immediately. The game **never depends on Groq**.
2. **One Groq request per Level 4 load.** `askJson()` from `src/ai/client.ts` asks for the whole set of banter at once, which stays well within the free-tier limits and avoids delays in the middle of a fight:
   - one exchange for each enemy type (spear pirate, bomb thrower, brute)
   - "player got hit" taunts and "guard stomped" lines
   - Fang's boss exchange and Rook's victory line
3. **Context sent in the prompt:** level name, crew names, the player's deaths, coins, time and map pieces from Levels 1–3, plus the instruction *playful pirate insults, PG-13, max 12 words per line, JSON only*.
4. **Every reply is checked:** `speaker` must be `crew`, `rook` or `fang`; each line must be 12 words or fewer, contain no profanity, and not be empty. If any check fails, the whole AI reply is thrown away and the hand-written banter stays.
5. **Groq lines replace the hand-written ones only if they pass the checks.** If the reply arrives late, guards that already spoke keep their hand-written lines, and later guards use the AI lines.
6. **The game never waits for Groq.** The request runs in the background, so movement, combat, pause and restart are never blocked.

### Code to add

| File | What |
|---|---|
| `src/ui/SpeechBubble.ts` (new) | Shared speech bubble so **Rook and enemies** can talk, based on the bubble in `src/entities/Npc.ts` |
| `src/systems/BanterSystem.ts` (new) | Loads banter, asks Groq, checks the reply, notices when Rook is near a guard, plays exchanges in order |
| `src/content/banter.ts` (new) | **Hand-written fallback banter** (2–3 exchanges per enemy type, plus Fang) |
| `src/scenes/GameScene.ts` | Start `BanterSystem` in Level 4; hooks for "player hit" and "enemy stomped" |
| `src/scenes/HudScene.ts` | Small tag: **"Crew voices: AI 🟢 / Classic ⚪"**, so judges can see right away whether AI is on |
| `vite.config.ts` | The `headers` line from section 3 |
| `README.md` | "AI feature" and "Offline AI behavior" sections (requirement **R6**) |

---

## 5. Offline: why it can't crash the game

Every function in `src/ai/client.ts` (`ask`, `askJson`, `askLines`) returns `null` on **any** failure instead of throwing an error.

| What goes wrong | What the code does | What the player sees |
|---|---|---|
| No internet / Groq down | `fetch` fails → caught → `null` | Hand-written banter |
| Judge has no API key | Groq replies 401 → `null` | Hand-written banter |
| Groq is slow | Request cancelled after 25 s → `null`; the game never waits | Hand-written banter immediately |
| Rate limit reached | Groq replies 429 → `null` | Hand-written banter |
| Broken JSON or plain-text reply | JSON check fails → `null` | Hand-written banter |
| Too long / bad word / wrong speaker | Our own check rejects it | Hand-written banter |
| Built game (`dist/`) has no proxy | `/llm` → 404 → `null` | Hand-written banter |
| Restart mid-request / guard already dead | `active` checked before using lines | No effect |

**The only real risk is a bug in the new code itself** (for example, a bubble over a guard that was already destroyed). Guard every callback with `active` checks.

---

## 6. Must-do checklist

### Setup
- [ ] Free Groq key from https://console.groq.com/keys
- [ ] `.env.local` created (section 2), key pasted into `GROQ_API_KEY`
- [ ] `vite.config.ts` `headers` line added (section 3)
- [ ] `npm run dev` restarted; `fetch('/llm/v1/models')` returns `200`

### Rules (from the problem statement and `docs/AI.md`)
- [ ] Game is **complete and playable with Groq off**
- [ ] **Never `await`** the model inside the game loop
- [ ] **Every reply is checked** before use
- [ ] **No key in `src/`**: `npm run check` scans for `gsk_…` and fails if it finds one
- [ ] **`.env.local` is never committed** (check `git status` before every commit)
- [ ] Feature is **easy to find in under 10 seconds**: a guard near the Level 4 start, plus the HUD tag
- [ ] **Only one** AI feature (this one)
- [ ] `README.md` has an **"Offline AI behavior"** section (R6), for example:
      *"Level 4 crew banter is generated by Groq when `.env.local` is set. Without a key or internet, hand-written banter plays instead. The game never waits for the AI and cannot crash because of it."*

### Test with Groq OFF (do all of these)
- [ ] `GROQ_API_KEY` blank → Level 4 plays, hand-written banter shows, HUD says **Classic ⚪**
- [ ] Wi-Fi off → same result
- [ ] `npm run build` + `npm run preview` → same result, and **search `dist/` for `gsk_`: it must find nothing**
- [ ] Restart Level 4 quickly several times → no errors in the console
- [ ] `npm run check` → exits with code 0

### For the video (2–5 min)
- [ ] Show the AI banter working (HUD **AI 🟢**), playing twice with different lines
- [ ] **Turn Groq off live**, replay Level 4, and show it still works (HUD **Classic ⚪**). Judges value this most.
- [ ] Show the key code: `BanterSystem.ts`, the reply check, and the fallback

---

## 7. Build order (5-hour limit)

1. Core first: 2 new levels plus 1 custom mechanic (requirements R3 and R4)
2. Hand-written banter and speech bubbles in Level 4 (this already improves Craft and Creativity, even without AI)
3. Groq connection plus reply checks
4. Offline tests (section 6)
5. README and video
