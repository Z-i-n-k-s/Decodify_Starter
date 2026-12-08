# Decodify: Pirate Islands (Decode December Online Preliminary)

Decodify is a 2D pirate platformer built with Phaser 3 + TypeScript for the **Decode December: Online Preliminary Hackathon**. We started from the official Decodify starter kit and turned it into a four-island treasure hunt with a story, new enemies, a boss and painted menus.

**Quick play:** `npm install`, `npm run dev`, open the URL, press **Enter** on the title, **Enter** on the level select, then **SKIP** (Esc) or click through the story. Judges: press **U** to unlock every level (press U again to lock them back).

## Our build: pirate islands

### Story
A young pirate is after a legendary treasure. Levels 1–3 each end with a **map piece**; picking one up opens the map screen, where the piece drops into its slot. Level 4 is the fortress vault where the **treasure chest** waits, guarded by a boss.

Picture stories tie it together, each with its own music (the game music pauses and comes back when you play):

| When | Pictures |
| :--- | :---: |
| Before Level 1 (intro) | 8 |
| Level 1 → 2 (after the map screen) | 3 |
| Level 2 → 3 | 3 |
| Level 3 → 4 | 6 |

Click **NEXT** (or Enter, Space or →) to move on; on the last picture the button becomes **PLAY**. **SKIP** (or Esc) jumps straight in. Story pictures load only when a story opens, so the first boot stays quick.

### Levels (each has its own background)
- **1-1 Rogue Isle** (sunset): hop between beaches, climb a high ledge for a gem, cross a spike island, and find the first map piece on the final stone pillar.
- **1-2 Shipwreck Shallows** (sunset over the sea): a half-sunk wreck lists in the background (scenery only). Sinking barrels bridge the water, spikes guard the islands, and pearl-spitting shells hold the way to the second map piece.
- **1-3 Flooded Hold** (inside a broken ship): no ground at all. You hop across wooden stands in the flooded hull, with three short sinking-barrel crossings that each end on a resting stand. Shells only open fire once you're off the barrels. The water kills. Crabs patrol the stands (never more than one per stand). Medium difficulty.
- **1-4 Treasure Vault** (pirate fortress by torchlight): stone floors, steps, pits, stands and a high gem ledge. Pokers and Tooths guard the halls; at the end **the Brute** guards the chest. The chest stays chained shut until the Brute falls; open it to win.

### Enemies
| Enemy | Where | Behaviour | Hits to kill | Points |
| :--- | :--- | :--- | :---: | ---: |
| **Shell** | 1-2, 1-3 | Turns to face you and spits a pearl at the spot where you stood. The pearl flies straight (no homing), then drops and pops on ground, wall or sea. One pearl at a time per shell. Killed shells flip and tumble into the sea. Slash a pearl to parry it (+25). | 1 (sword or stomp) | 150 |
| **Crab** | 1-3 | Waits on its plank looking around. When it sees you (or you land on its plank) it hops in surprise, scuttles slowly over, winds up and pinches. Never leaves its plank, so it never falls into the water. Uses all 10 of its animations. | 2 (any mix) | 300 |
| **Poker** | 1-4 | Spear pirate. Patrols slowly, jogs at you, plants its feet (lean back + white blink: the tell) and thrusts; the spear reaches past its body. | 1 | 200 |
| **Tooth** | 1-4 | Bounces in place, then scurries over and **grabs** you: you can't move while it chomps, then it bites (−1 life). Slash it while held to break free with no damage. | 1 | 200 |
| **The Brute** (boss) | 1-4 | Sleeps until you enter its hall, then a **boss health bar** drops in. Every swing is telegraphed (club raised, red glow); after its smash it pants — your opening. Gets angrier and faster at half health. Beating it unlocks the chest. | 4 | 1500 |

The fortress enemies have only 1–2 drawings per action, so each is drawn by a separate sprite that follows an invisible hitbox (the same split the hero uses). Code adds step bob, lean, wind-up crouches, attack stretches, hit flashes and staggers without ever changing the hitbox.

### Mechanics and feel
- **Pirate hero:** separate left and right animations (idle, run, jump, fall, attack) and a torso-only hitbox. The visual sprite is apart from the physics body, so squash and stretch never change collisions.
- **Movement juice:** landing squash scaled by fall speed, jump stretch, coyote time, jump buffer, variable jump height, run animation speed tied to velocity, air lean, dust puffs.
- **Sword:** a three-frame swing (9 fps) with a white slash arc and a short lunge. The hit lands after the wind-up, has a cooldown, freezes the action for 50 ms and shows a spark. The swish is synthesised (no sound file).
- **Sea and flooded hold (`water` tile):** animated surface; fall in and you splash, sink and lose a life.
- **Barrels:** float on the water, a bit bigger than the art so they're easy to land on. Land on one and it wobbles for about 1 s, then slowly sinks over about 2 s carrying you down; jump off before the lid goes under. It surfaces again about 2 s later.
- **Wooden stands:** only the plank top is solid, and only from above, so you can jump up through them.
- **Pickups:** silver coin 10, gold coin 50, gem 250. Hearts give +1 life up to 5 (then +100 points). Each pickup spins, plays a sound and shows a floating score.
- **Lives:** after losing a life you respawn **one block back on the last solid ground (or plank) you stood on**, with a short invulnerability window; the world isn't rebuilt, so pickups stay taken. `R` rolls coins and score back to the level start, so restarting can't farm pickups. HUD hearts pop out when lost and bounce in when gained.
- **Level end:** touching the map piece makes it fly toward the camera, then the map screen shows it dropping into its slot.
- **Island tiles:** a plain `#` in level JSON becomes a left cap, middle, right cap, floating rock or pillar depending on its neighbours. The fortress uses stone tiles cut from the stone art.

### Menus
All four menu screens are painted pixel-art scenes (`public/game/menu/`):
- **Title:** the Decodify logo, the controls, and the live hero sprite hopping in place.
- **Choose a Level:** one wooden card per level with a thumbnail, your best coins and score, and a PLAY or LOCKED button. It opens on the furthest unlocked level. Top right: the **Unlock all levels / Lock levels again** judge button.
- **Win** (after the Brute and the chest): "Congratulations! The treasure is yours!" with your score, confetti, **PLAY AGAIN** (starts over from the intro story) and **MAIN MENU**.
- **Game over:** **TRY AGAIN** (Enter or R) and **MAIN MENU** (Esc).

A click only counts when the press and release both land on the same button, so the release of a click on one screen (for example **Quit to level select** in the pause menu) can never press a button on the next screen.

### Controls
| Action | Keys |
| :--- | :--- |
| Move | `A` / `D` or Left / Right |
| Jump | `Space`, `W`, `Z`, or Up |
| Sword attack | Left mouse button, `J` or `X` |
| Pause | `Esc` or `P` (pause menu: resume, restart, quit) |
| Restart level | `R` |
| Sound on / off | `M` or the speaker button (saved between sessions) |
| Story: next / skip | Enter, Space or → / Esc |
| Level select: pick / play / quick play | Left / Right (or `A` / `D`), Enter, `1`–`4` |
| **Unlock all levels / lock them again (judges)** | `U` on the title or level select, or the top-right button on the level select |
| Erase saved progress | `R` twice on the title screen |
| Tuning panel | `~` (backtick) |

Touch devices get on-screen controls automatically.

**Unlock switch details:** the first U press opens every level. The next press locks them back to the progress the player really earned; levels beaten while everything was open stay unlocked, and best scores are always kept. The switch is saved, so it survives a reload.

### Audio
Background music starts on the first key press or click and keeps playing between levels. The stories have their own track ("Pirate Jolly Roger (loop)" by ebunny). Sound effects cover jumping, coins, gems, getting hurt, dying and running; the sword swish is synthesised.

### Asset credits
All art and audio live in `public/game/`.
- Story-intro music: "Pirate Jolly Roger (loop)" by ebunny (`public/game/sound/story.mp3`).
- Hero, enemies (shell, crab, poker, tooth, brute), terrain, barrels, stands, items and effects: pixel-art packs supplied to the team. _TODO: add each pack's author, source link and licence._
- Backgrounds, story pictures and painted menu screens (`public/game/background/`, `public/game/story/`, `public/game/menu/`): made by the team for this game. _TODO: confirm the tool and licence used._

### AI feature: "Old Crew, New Enemies" (Level 4 crew banter)
In **Level 4 (Treasure Vault)** Captain Rook finally meets the men who betrayed him. When he gets close to a spear guard, they trade insults in comic speech bubbles (*"Captain?! We left you for the sharks!"* / *"The sharks had better taste than you."*), while the fight carries on. Guards gloat when Rook gets hurt, beg when they fall, and the Brute and Rook trade lines when it wakes up, when it gets angry at half health, and when it falls.

- **What the AI decides:** the words. When Level 4 starts, one request asks an OpenAI-compatible model (we use Groq, `openai/gpt-oss-20b`) for the whole script. The prompt includes the player's run so far (coins, score, hearts left, and hearts lost in each earlier level), so the teasing is personal (*"You lost a heart for every splash!"*) and different every playthrough.
- **What the game guarantees:** when and where lines appear, who says them, and that every line is checked before it is shown (right speaker order, at most 14 words / 80 characters, no markup, no swear words). A section that fails a check is replaced by its hand-written version.
- **Find it in seconds:** press `U` on the level select, play Level 4, and the first guard talks within a few steps. The HUD under the level name shows **Crew voices: AI 🟢**, **asking AI… 🟡** or **Classic ⚪**.
- **Code:** `src/ai/banter.ts` (prompt, hand-written fallback, validation; pure and unit-tested in `tests/unit/banter.test.ts`), `src/systems/BanterSystem.ts` (triggers, request, timing), `src/ui/SpeechBubble.ts`.

**Setup (optional; the game is complete without it).** Create `.env.local` (never committed):

```dotenv
VITE_AI_BASE_URL=/llm/v1
VITE_AI_MODEL=openai/gpt-oss-20b
FREELLMAPI_URL=https://api.groq.com/openai
GROQ_API_KEY=your-groq-key
```

`GROQ_API_KEY` has no `VITE_` prefix: the Vite dev proxy (`vite.config.ts`) adds it to requests on the server side, so the key never reaches the browser or `dist/`. Restart `npm run dev` after editing the file. Any other OpenAI-compatible `/v1` endpoint works the same way (for example a local FreeLLMAPI gateway with `VITE_AI_MODEL=auto`).

### Offline AI behaviour
The game never depends on the AI. Level 4 loads its **hand-written banter instantly**, and the AI only upgrades it:

| What goes wrong | What happens |
| :--- | :--- |
| No `.env.local`, no key, no internet, or the server is down | The request fails, the HUD shows **Classic ⚪**, the hand-written banter plays. |
| Model is slow | The game never waits. The first guard holds his line for up to 4 s, then the hand-written lines play; the request times out after 25 s. |
| Model returns broken JSON, prose, or bad lines | Rejected by validation, retried once, then hand-written lines. |
| Rate limit or any HTTP error | Same as offline. |
| Player restarts or quits mid-request | Late replies are ignored; a restart reuses the first request instead of sending a new one. |
| Static deploy without a proxy | `/llm` returns 404, so the hand-written banter plays. |

The banter is decoration: its update is wrapped so that even a bug in it can only switch the banter off, never stop movement, combat, pause, restart or level completion. We tested all the cases above (network blocked, junk replies, a server that never answers, rapid restarts) with zero console errors.

### Change summary (vs. the starter)
- Pirate theme: new hero with sword combat, 4 new levels with their own backgrounds (island, sea, flooded ship, fortress).
- New enemies: Shell (pearls), Crab (2 hits), Poker (spear), Tooth (grab and bite), the Brute (boss with health bar).
- New hazards and platforms: sea water, sinking barrels, one-way wooden stands, stone fortress floors.
- Picture stories with their own music, a map screen between levels, a treasure finale.
- Painted title, level select, win and game-over screens; animated title hero.
- Smarter respawns, hearts, gems, sound effects and music with a mute toggle.
- `U` judge switch now unlocks *and* re-locks.
- AI bonus: Level 4 crew banter generated by an LLM from the player's run, with a hand-written offline fallback (see above).
- Unit tests for pearls, run state, the save/unlock switch and the AI banter validation (48 tests); `npm run check` passes.

## Prerequisites and quickstart

Install **Node 22.12+ LTS** (`node -v` to verify).

```bash
npm install
npm run dev
```

On Windows PowerShell, if `npm` fails with a script execution policy error, run `npm.cmd` (or use Command Prompt or Git Bash). Open the printed URL, press Enter twice, then skip or click through the story, and play.

## Keep the name

The game must remain named **Decodify** across the title screen, browser tab (`index.html`), this README heading, and `package.json`.

## Hackathon rules and judging

- **Time and cutoff:** 5 hours. The top 50 teams qualify for the Onsite Final.
- **AI coding assistants:** Cursor, Copilot, Claude, Codex, and similar tools are allowed. Test and understand every change you submit.
- **Originality rule:** Copying tutorial examples from [docs/CHALLENGES.md](docs/CHALLENGES.md) (`Bouncer`, `Gem`, `npc.keeper`) unchanged only meets the minimum `R3`/`R4` baseline. High Creativity scores require original mechanics, enemies, level design, or visual identity.
- **Deliverables:** Your GitHub repository (or project folder), a **2 to 5 minute demo or explanatory video** showing your changes and gameplay, and a short change summary in your README (plus offline AI proof if you implement the AI track; a live URL is optional).

### Scoring rubric (100% Base + Up to 15% Bonus)

| Criterion | Weight | What judges look for |
| :--- | :---: | :--- |
| Gameplay and Fun | 30% | Playable, readable, fair progression, enjoyable for a first-time player |
| Technical Execution | 25% | Clean data-driven code, zero console errors, passes `npm run check` |
| Creativity and Identity | 25% | Original mechanics, enemies, level ideas, art, or theme |
| Craft and Polish | 20% | Controls, visual readability, juice, feedback, audio |
| AI Integration (Optional Bonus) | Up to +15% | Runtime AI feature (dialogue, levels, cast) with graceful offline fallback |

A strong non-AI game competes at full 100% weight. If you add AI, the game must still boot and finish with the AI gateway switched off.

## What is in the box (starter kit tools we kept)

- **Four pirate levels** (`1-1` to `1-4`), plus `_template.json` for new levels.
- **Procedural canvas art** in `src/core/textures.ts`, plus ready-to-load PNG examples in `public/assets/`.
- **Live tuning panel** (`~`) to adjust gravity, jump height, and acceleration during play.
- **Level validator** (`npm run validate`) checking ragged maps, unknown legend characters, spawns inside walls, and missing goals.
- **Unit and E2E tests** via Vitest and Playwright (`tests/`).
- **Optional AI seam** in `src/ai/client.ts` (`ask`, `askJson`, `askLines`, `25 s` timeout) wired through Vite's `/llm` dev proxy for FreeLLMAPI or any OpenAI-compatible `/v1` endpoint. Read [docs/AI.md](docs/AI.md) before using it.

## Project map

```text
src/
  main.ts                 Phaser config + scene list
  types.ts                shared, Phaser-free data types
  ai/client.ts            optional OpenAI-compatible client (unused by default)
  config/                 game size, depth, physics tuning, themes
  core/                   event bus, entity registry, procedural art, animations
  content/                hero spec + custom entity registrations
  data/legend.ts          map character -> tile kind rules
  entities/               Player, Enemy, Coin, Heart, Goal, Barrel, Stand, Pearl, Wreck, Palm, Spikes, ...
  entities/enemies/       Shell, Crab, Poker, Tooth, Brute (+ Puppet base, Walker)
  levels/                 worlds.ts + world1/*.json
  scenes/                 Boot/Title, LevelSelect, Story, Game, HUD, Pause, Map, Result
  systems/                input, save, run state, level builder, audio
  ui/                     Button, SoundToggle, menu art helpers, TuningPanel, TouchControls
  utils/                  math, level validation
public/
  game/                   all game art and audio (player, enemies, levels, story, menu, sound)
  assets/                 starter example PNGs
scripts/
  validate-levels.ts      level JSON validator
  verify-submission.ts    one-command pre-submission check (npm run check)
docs/                     CHALLENGES.md, CHARACTERS.md, AI.md, EXTENDING.md, LEVEL_FORMAT.md, TUNING.md, ASSETS.md, Decodify_Problem_Statement.pdf
```

## Common tasks

| I want to... | Do this |
| :--- | :--- |
| Draw a character | Put art in `public/assets/`, load in `PreloadScene`, point a texture key at it |
| Change the hero's look | Draw a 256x32 sheet and point `PLAYER_SPEC.texture` at it |
| Change how the hero moves | Subclass `Player` and return it from `createPlayer` |
| Add an NPC | Add `"type": "npc.keeper"` in level JSON, or register a type in `src/content/index.ts` |
| Add an enemy | Copy `Walker`, change `tick()`, register in `src/content/index.ts` |
| Add a level | Copy `_template.json`, import and add it in `src/levels/worlds.ts` |
| Change physics feel | Press `~` and tune live, then copy values into `src/config/physics.ts` |
| Add sound | Follow [CHALLENGES.md](docs/CHALLENGES.md#challenge-11--give-it-a-voice) |
| Add runtime AI (Bonus) | Follow [docs/AI.md](docs/AI.md) |

## Scripts and submission check

Run `npm run check` before submitting. It verifies that the `Decodify` name is intact, checks `src/` for hardcoded API keys, and runs `validate`, `typecheck`, `test`, and `build`.

| Command | What it does |
| :--- | :--- |
| `npm run dev` | Start Vite dev server with hot reload |
| `npm run check` | Run Decodify identity check, secret scan, `validate`, `typecheck`, `test`, and `build` |
| `npm run build` | Type-check and build static files into `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run typecheck` | Run `tsc --noEmit` |
| `npm test` | Run Vitest unit tests |
| `npm run test:e2e` | Run Playwright smoke test (`npx playwright install chromium` once) |
| `npm run validate` | Validate every level JSON |
| `npm run format` | Run Prettier across the project |

## Deploying (optional)

`vite.config.ts` sets `base: './'`, so `dist/` works on Vercel, Netlify, or GitHub Pages. Never commit `.env.local` or put real provider keys in `VITE_` variables.

## Note for organizers and judges

Read [docs/Decodify_Problem_Statement.pdf](docs/Decodify_Problem_Statement.pdf) and [docs/CHALLENGES.md](docs/CHALLENGES.md) before kickoff. On Level Select, press **`U`** to unlock every level in a team's build immediately so you can reach custom levels in seconds. In this build U is a switch (title or level select, or the top-right button): press it again to lock the levels back to the player's real progress.
