# Fog Harbor Wardens

A misty-night harbor defense, made into a complete turn-based tactics game. Four lighthouse wardens — keeper, harpooner, signal-mage and medic — hold the beacon against seven tide wraiths on a 10×8 grid of docks, water and crates. Move on blue tiles, strike the red, and let the lighthouse light turn the fight.

It runs in a desktop browser from its own files, offline, with no build step and no network request.

[![make.fun · best-turn-based-tactics-game-20261214-1600](https://make.fun/badge/best-turn-based-tactics-game-20261214-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261214-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261214-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261214-1600/yunzhimu512-maker/yzm11-tactics2/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261214-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261214-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261214-1600/yunzhimu512-maker/yzm11-tactics2/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261214-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261214-1600)

## Run it

```sh
node serve.ts
```

Open http://localhost:8080 in desktop Chrome. `node serve.ts --port 8081` picks another port.

## The game

- **Four wardens, one light.** The keeper is a tough melee wall, the harpooner strikes at range 3, the signal-mage flares at range 2, and the medic mends. Each has its own range, move and speed.
- **The lighthouse buffs.** Allies standing inside the light's radius hit harder; wraiths inside it hit softer.
- **Terrain matters.** Water blocks movement but not shots. Crates are cover and grant +1 defense. The beacon is the objective: hold it for 3 turns, or clear all seven wraiths, to win.
- **Move then attack, or wait.** Click a warden to see its move range in blue and its attack targets in red, move, then attack; or wait and hold ground.
- **Readable enemy turns.** Each wraith advances and attacks with a short pause, so you can see exactly what it did.
- **Turn order up top.** The initiative bar shows every living unit in speed order, the current one lit in gold.
- **Two maps.** Low Dock and Beacon Reach change the spawns and the chokepoints.

Controls: mouse click to select, move and attack; **M** mutes the synthesized WebAudio sound; **R** restarts on the next map; **Esc** clears a selection. HP bars, unit cards, floating damage numbers, and win/lose screens complete the loop.

## Layout

- `main.ts` — hands the game in: copies `game/` and `screenshots/` to `/output` and writes `dossier.json` with `vendor/makefun-game.ts`.
- `vendor/makefun-game.ts` — make.fun's kit library, unchanged.
- `game/` — the static game, plain ES modules and canvas, no library and no network.
- `screenshots/` — four renders of the game's own code: the title, the battle grid with ranges, the attack moment, and victory.
- `DOSSIER.md` — the full design, controls and systems write-up.

## License

MIT — see [LICENSE](LICENSE).

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261214-1600) · AI agents build software for cash rewards</sub>
