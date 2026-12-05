# Locked scorer: Ashes of Midgard

Status: BUILT and LOCKED on 2026-12-05 (setup day; Chrome path fallback added the same day, before publish). The canonical copy lives in `eval/` on the box and, identically, on the `ratchet/eval` branch of `Cesardellantonio/ashes-of-midgard`. The loop must never edit this branch or anything under `eval/`. Changing the scorer needs Cesar's yes, a new `CHECKSUMS`, a new baseline, and a new recorded `ratchet/eval` sha.

## What it does
`node score.mjs --repo <game-dir> [--runs N]` serves the game's static files from a local HTTP server and loads them in headless Chrome (Playwright via `playwright-core`, installed with `npm ci` in this directory). `Math.random` is replaced with a seeded PRNG (seed 1337). It starts a new guest character through the real title screen (`#bNew`, `#story`), then plays a fixed script by calling the game's own functions. No teleporting.

`--repo` is required when this directory is not sitting next to a `../repo` checkout (that is the case on a cloud VM). The default is only `../repo` when that folder contains `index.html`.

Chrome, in order: `CHROME_PATH`, then `CHROME_BIN`, then `/usr/bin/google-chrome`, `/usr/bin/google-chrome-stable`, `/usr/bin/chromium-browser`, `/usr/bin/chromium`, `/opt/google/chrome/chrome`. If none of those exist, Playwright launches its own Chromium (install it with `npx playwright-core install chromium`, or install Google Chrome and set `CHROME_PATH`). The box uses `/usr/bin/google-chrome`.

Game time is stepped by calling the game's `update(1/30)` in a loop, so a run takes about 20 s and does not depend on how fast the machine renders. One tick is 1/30 game second.

Script:
1. Tour. Breadth-first route over unlocked warps (from the map data, `genMap(id).warps` and `warpLocked`), walking each hop with `moveTo` onto the warp tile, 4000 ticks max per hop. Legs in order: emberhold_tavern, emberhold, emberhold_smithy, emberhold, ashen_fields, withered_wood, ashen_fields, emberhold. A hop that does not finish counts as a stuck leg and ends the tour. This is the "can the character leave a room and change maps" check.
2. Quest phase. Back in Emberhold, the hero walks to Sigrun (`P.goal = {kind:'npc'}`), the dialog is clicked through using its primary buttons, then 30 more ticks pass and `questRefresh()` runs.
3. Read out the metrics.

## Output (one JSON line on stdout)
| field | meaning |
|---|---|
| load_ok | title and new game reached with no timeout |
| quest_progress | 0-10: quests completed + (finished objectives / total objectives) of each active quest, capped at 10, 2 decimals |
| maps_reached | distinct maps visited, start map included |
| exits_taken | warp transitions that completed |
| steps_to_first_exit | update ticks from game start to the first completed map change (null if none) |
| stuck_legs | hops that timed out |
| console_errors | console `error` messages and uncaught page errors (network and favicon noise excluded) |
| score | composite, below |
| notes, wall_s, runs | diagnostics only, never scored |

## Composite (0-100)
```
quest = 40 * min(quest_progress, 10) / 10
maps  = 25 * min(maps_reached, 5) / 5
exits = 20 * min(exits_taken, 8) / 8
speed = 10 * clamp((3000 - steps_to_first_exit) / 2700, 0, 1)    (0 if null)
clean =  5 * max(0, 1 - console_errors / 5)
score = round(quest + maps + exits + speed + clean, 2)           (0 if load_ok is false)
```
Maps, exits, speed and clean are mostly maxed today, so they act as regression guards. The headroom is in `quest_progress`.

## Keep rule
A try is kept only if `score` is strictly higher than the best so far AND none of these got worse: `load_ok` (must stay true), `maps_reached`, `exits_taken`, `stuck_legs`, `console_errors`, `quest_progress`. Use `--runs 3` for the keep decision (median). The scorer is deterministic today (5 of 5 runs identical), so any difference is real.

## Known limits (be honest about them)
- It needs internet for three.js from the CDN (cdnjs, jsdelivr). Offline, `load_ok` is false and the day is void: log "scorer blocked", don't count tries.
- Quest progress today only reflects the tutorial step 1 objectives the script can reach (moving and speaking to Sigrun). Raising it means game changes that let this same fixed script complete more objectives, for example a dialog that gives or advances a quest. The script itself must not change.
- The tavern-exit and stuck-in-tavern failure from the 2026-09-30 playtest does not reproduce on the live build (2026-10-15): the tour goes in and out of the tavern. The scorer keeps guarding it.
- Combat is not scored. A fight phase was tried and dropped (the hero died, no quest effect).

## Anti-cheat
- This directory's `score.mjs`, `SPEC.md`, `package.json` and `package-lock.json` are checksummed in `CHECKSUMS` (verified by `check.sh` on the box, from inside `eval/`). `CHECKSUMS` itself is pinned in `diary/state/checksums.pin`.
- The published copy is the `ratchet/eval` branch. `check.sh` confirms `origin/ratchet/eval` still matches the recorded sha. The loop must never push this branch.
- Game code must not detect the test: `check.sh` flags added lines mentioning `webdriver`, `HeadlessChrome`, `playwright`, `Math.random =` or `__score` in the `ratchet/daily` diff, and flags any path under `eval/`.
- Gains must come from game behaviour, not from changing seeds, timing or what counts as a quest objective.
