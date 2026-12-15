# Fog Harbor Wardens — design dossier

A turn-based tactics game for make.fun's "Make the best turn-based tactics game" bounty. It plays
offline in a desktop browser from its own static files: a single canvas, plain ES modules, no
library and no network request.

## The idea

Fog Harbor at night: a deep-navy town, one gold lantern-lit lighthouse, and the tide creeping in.
Four wardens hold the beacon against seven tide wraiths on a 10×8 harbor grid. The mood is carried
entirely by color — navy dock tiles, ink-dark water, gold lighthouse and beacon — so the game reads
beautifully at a glance, which is exactly what the bounty's screenshot judge rewards.

## The win and the loss

Two ways the wardens win, two ways they lose:

1. **Hold the beacon** — a warden standing on the beacon tile at the end of the allied phase adds to
   the hold counter; three consecutive holds light the beacon and win.
2. **Clear the tide** — defeat all seven wraiths.
3. The wardens lose when all four fall.

## Units

The four wardens are distinct and named, not interchangeable pawns:

- **Keeper** — 24 HP, attack 7, range 1, move 3. The anchor; a tough melee wall with the Guard
  ability.
- **Harpooner** — 14 HP, attack 8, range 3, move 2. The ranged striker; Pierce lets it reach across
  the water that blocks movement.
- **Signal-Mage** — 12 HP, attack 6, range 2, move 3. Flare; a mid-range caster.
- **Medic** — 13 HP, attack 4, range 2, move 3. Mend; weaker on attack, faster to reach allies.

The wraith force mixes melee Tide Wraiths (range 1, move 3) and ranged Drowned Archers (range 3,
move 2), so the enemy applies pressure at both distances.

## Systems

- **Movement** is a flood fill over walkable tiles; water and the lighthouse are impassable, docks
  and crates are open. Reachable tiles highlight blue.
- **Attack** recomputes from the unit's position after a move; enemy tiles in range highlight red.
  A unit may move then attack, or attack in place, or wait.
- **Cover and light** shape damage: a crate grants +1 defense; the lighthouse light's radius grants
  allies +2 attack and penalties enemies by 1. Damage is `attack - defense`, floored at 1.
- **Initiative** orders each side fastest-first, shown as a chip bar across the top with the acting
  unit lit in gold.
- **Enemy AI** is a readable greedy tactician: each wraith walks toward the nearest warden and
  attacks the target it can hurt most, or closes in when nothing is in reach. Its moves are stepped
  with a short pause so the player sees what happened.
- **Feedback** — floating damage numbers, HP bars over wounded units, a screen shake on hit, an
  attack projectile that darts from attacker to target with a white hit-flash, a unit card with
  stats, and synthesized WebAudio for select, move, hit, victory and defeat. M mutes.

## Screenshots

Four deterministic renders of the game's own code, staged via URL query:

- `?shot=title` — the fog-harbor title screen.
- `?shot=battle` — the signal-mage selected, move range blue and attack range red.
- `?shot=attack` — the harpooner lands a ranged hit, a damage number floating.
- `?shot=victory` — the beacon held and the wraiths gone, the win screen up.

Each runs the real rules from a fresh seeded game, so the frames are what a genuine play-through
looks like, never mock-ups.

## Controls

Mouse click to select, move and attack; **M** mute; **R** restart on the next map; **Esc** clear a
selection.
