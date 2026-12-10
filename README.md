# When the Mountain Calls — an ASCII roguelike

[![make.fun](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/Nghyuu/mountain-roguelike-entry-1/rank.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/Nghyuu/mountain-roguelike-entry-1/reward.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

An original desktop browser ASCII roguelike, drawn entirely in code — no
itch.io assets, no libraries, no network. One `@` adventurer crosses a
seeded mountain pass of nine connected regions, one keyboard turn at a time.

Each seed sets exactly one quest — recover the Sunstone Relic, break the
Shrine Curse, or drive out the Frostmaw Beast — and the clue on screen is
true: it names the region the quest lives in and what it asks of you. Gear
found in the pass gates the danger: a torch for the dark depths, a climbing
rope for the cliff face, a warm cloak for the frozen heights, sturdy boots
for the icy bridge. Ordinary encounters are a real choice: bump to attack,
`F` to defend and maybe riposte, `R` to retreat at the risk of a parting
swipe, `.` to wait. Once the quest objective is done, the pass changes
behind you — new foes, collapsed passages, shifted items — and the way home
is never the way up. Death ends the run, and the end screen reports its
outcome: cause, turns, regions visited, quest status.

## Play

Serve `game/` with any static server (`node serve.ts`, then open
http://localhost:8080) and play with the keyboard:

- Move: arrows / WASD — bump a foe to attack
- `F`: defend (halve the next blow, chance to riposte)
- `R`: retreat (break away, may take a parting swipe)
- `.`: wait a turn
- `U`: use the shrine (with all three ward-stones)
- `Enter`: start, or a new run after the end

`?seed=N` picks the pass; `?shot=start|play|return|end&seed=N` stages a
deterministic scene for screenshots.

## Layout

- `game/index.html` — the page shell
- `game/src/rng.js` — seeded random source (mulberry32)
- `game/src/map.js` — the nine-region pass generator
- `game/src/encounter.js` — combat: attack, defend, retreat, foe turns
- `game/src/game.js` — run state, quest, gear, hazards, the changing pass
- `game/src/render.js` — canvas drawing: map, HUD, quest/clue/gear panels
- `game/src/main.js` — bootstrap, keyboard input, shot staging
- `main.ts` — hands the game in (copies `game/` + `screenshots/`, writes `dossier.json`)
- `serve.ts` — tiny static server for local play
- `shots.json` — the four screenshot scenes
