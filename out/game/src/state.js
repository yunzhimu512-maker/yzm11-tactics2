// Fog Harbor Wardens — the game state and its rules. A `state` object holds everything the renderer
// paints and the input mutates; every rule (movement, cover, light, the beacon, victory and defeat)
// is a pure function here, so the AI and the screenshot autopilot share the exact logic a human plays.

import { COLS, ROWS, T_DOCK, T_WATER, T_CRATE, T_LIGHTHOUSE, T_BEACON, COVER_DEFENSE, LIGHT_RADIUS, LIGHT_ATTACK_BONUS, LIGHT_ENEMY_PENALTY, BEACON_TURNS, WARDENS, WRAITH_KINDS, MAPS } from './config.js';

let nextId = 1;

/** A unit placed on the grid. `side` is 'ally' or 'foe'; `acted` marks it done for the turn. */
function makeUnit(kind, side, col, row) {
  return {
    id: nextId++,
    kind: kind.id,
    side,
    name: kind.name,
    icon: kind.icon,
    role: kind.role ?? (side === 'ally' ? 'hero' : 'melee'),
    maxHp: kind.hp,
    hp: kind.hp,
    atk: kind.atk,
    range: kind.range,
    move: kind.move,
    speed: kind.speed,
    ability: kind.ability ?? '',
    col, row,
    acted: false,
    flash: 0,
  };
}

export function createGame(mapIndex = 0, seed = 1) {
  nextId = 1;
  const map = MAPS[mapIndex % MAPS.length];
  const terrain = map.terrain.map((line) => [...line].map((ch) => {
    if (ch === '.') return T_DOCK;
    if (ch === '~') return T_WATER;
    if (ch === '#') return T_CRATE;
    if (ch === 'L') return T_LIGHTHOUSE;
    if (ch === 'B') return T_BEACON;
    return T_DOCK;
  }));
  const allies = map.allies.map((s) => makeUnit(WARDENS.find((w) => w.id === s.kind), 'ally', s.col, s.row));
  const foes = map.foes.map((s) => makeUnit(WRAITH_KINDS[s.kind], 'foe', s.col, s.row));

  const units = [...allies, ...foes];
  const state = {
    mapIndex: mapIndex % MAPS.length,
    mapName: map.name,
    terrain,
    units,
    turn: 1,
    side: 'ally',             // whose turn it is
    selected: null,           // unit id currently selected by the player
    moveTiles: [],            // tiles the selected unit may move to
    attackTiles: [],          // tiles the selected unit may attack into
    hover: null,              // {col,row} under the mouse
    log: ['Fog Harbor, night. Hold the beacon or clear the tide.'],
    winner: null,             // 'ally' | 'foe' once the battle ends
    beaconHeld: 0,            // consecutive allied turns a warden stood on the beacon
    floaters: [],             // {col,row,text,color,born} damage numbers
    anim: null,               // {from:{col,row}, to:{col,row}, t} a short move glide
    strikes: [],              // {from:{col,row}, to:{col,row}, t} a short attack projectile
    shake: 0,                 // screen shake timer for hits
    seed,
  };
  orderTurns(state);
  return state;
}

/** Distance in tiles between two tiles, Chebyshev (diagonals count one step). */
export function dist(a, b) {
  return Math.max(Math.abs(a.col - b.col), Math.abs(a.row - b.row));
}

export function tileAt(state, col, row) {
  if (col < 0 || col >= COLS || row < 0 || row >= ROWS) return T_WATER;
  return state.terrain[row][col];
}

export function walkable(state, col, row) {
  const t = tileAt(state, col, row);
  return t !== T_WATER && t !== T_LIGHTHOUSE;
}

export function unitAt(state, col, row) {
  return state.units.find((u) => u.hp > 0 && u.col === col && u.row === row) ?? null;
}

export function isLit(state, col, row) {
  return dist({ col, row }, lighthouseOf(state)) <= LIGHT_RADIUS;
}

export function lighthouseOf(state) {
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      if (state.terrain[row][col] === T_LIGHTHOUSE) return { col, row };
    }
  }
  return { col: 0, row: 0 };
}

function beaconTile(state) {
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      if (state.terrain[row][col] === T_BEACON) return { col, row };
    }
  }
  return null;
}

/** Defense of a unit standing on its tile: crate cover adds, the lighthouse light lowers a foe. */
export function defenseOf(state, unit) {
  let d = 0;
  if (tileAt(state, unit.col, unit.row) === T_CRATE) d += COVER_DEFENSE;
  if (unit.side === 'foe' && isLit(state, unit.col, unit.row)) d -= LIGHT_ENEMY_PENALTY;
  return d;
}

/** Effective attack of a unit, counting the lighthouse light bonus for allies inside it. */
export function attackOf(state, unit) {
  let a = unit.atk;
  if (unit.side === 'ally' && isLit(state, unit.col, unit.row)) a += LIGHT_ATTACK_BONUS;
  return a;
}

/** The tiles a unit could reach by moving: a flood fill over walkable, unoccupied dock tiles. */
export function moveRange(state, unit) {
  const seen = new Set([`${unit.col},${unit.row}`]);
  const frontier = [{ col: unit.col, row: unit.row, left: unit.move }];
  const out = [];
  while (frontier.length > 0) {
    const cur = frontier.shift();
    if (cur.left <= 0) continue;
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const col = cur.col + dc;
      const row = cur.row + dr;
      const key = `${col},${row}`;
      if (col < 0 || col >= COLS || row < 0 || row >= ROWS || seen.has(key)) continue;
      if (!walkable(state, col, row)) continue;
      if (unitAt(state, col, row)) continue;
      seen.add(key);
      out.push({ col, row });
      frontier.push({ col, row, left: cur.left - 1 });
    }
  }
  return out;
}

/** The tiles the unit could attack this turn, from its current tile or any tile it could move to. */
export function attackRange(state, unit, fromTiles) {
  const bases = fromTiles && fromTiles.length > 0 ? fromTiles : [{ col: unit.col, row: unit.row }];
  const out = new Set();
  for (const base of bases) {
    for (let row = 0; row < ROWS; row++) {
      for (let col = 0; col < COLS; col++) {
        if (dist(base, { col, row }) <= unit.range) out.add(`${col},${row}`);
      }
    }
  }
  return [...out].map((key) => {
    const [col, row] = key.split(',').map(Number);
    return { col, row };
  });
}

function targetTiles(state, unit, fromTiles) {
  return attackRange(state, unit, fromTiles).filter((t) => {
    const u = unitAt(state, t.col, t.row);
    return u && u.side !== unit.side;
  });
}

/** A unit's place in the initiative order: by speed, then by id for a stable tie-break. */
function initiativeSort(a, b) {
  if (b.speed !== a.speed) return b.speed - a.speed;
  return a.id - b.id;
}

/** Rebuild the acting order for the current side, fastest first, and wake that side's units. */
export function orderTurns(state) {
  state.turnOrder = state.units
    .filter((u) => u.hp > 0 && u.side === state.side)
    .sort(initiativeSort)
    .map((u) => u.id);
  for (const u of state.units) u.acted = false;
  state.current = state.turnOrder[0] ?? null;
}

export function currentUnit(state) {
  if (state.current == null) return null;
  return state.units.find((u) => u.id === state.current) ?? null;
}

export function sideHasActing(state, side) {
  return state.units.some((u) => u.side === side && u.hp > 0 && !u.acted);
}

/** Move to the next unit of the current side; when the side is spent, hand the turn over. */
export function advanceTurn(state) {
  if (state.winner) return;
  const idx = state.turnOrder.indexOf(state.current);
  for (let i = idx + 1; i < state.turnOrder.length; i++) {
    const u = state.units.find((x) => x.id === state.turnOrder[i]);
    if (u && u.hp > 0 && !u.acted) {
      state.current = u.id;
      return;
    }
  }
  // This side is done: score the beacon for the allies, then hand over.
  if (state.side === 'ally') {
    const beacon = beaconTile(state);
    const holder = beacon ? unitAt(state, beacon.col, beacon.row) : null;
    if (holder && holder.side === 'ally' && holder.hp > 0) {
      state.beaconHeld += 1;
      state.log.push(`Beacon held (${state.beaconHeld}/${BEACON_TURNS}).`);
      if (state.beaconHeld >= BEACON_TURNS) {
        state.winner = 'ally';
        state.log.push('The beacon flares. The wraiths scatter into the fog.');
        return;
      }
    } else if (state.beaconHeld > 0) {
      state.beaconHeld = 0;
    }
    state.turn += 1;
    state.side = 'foe';
  } else {
    state.side = 'ally';
  }
  orderTurns(state);
}

/** End one unit's turn and advance; when the ally side empties, the enemy turn begins. */
export function endUnitTurn(state, unit) {
  unit.acted = true;
  state.selected = null;
  state.moveTiles = [];
  state.attackTiles = [];
  checkVictory(state);
  if (!state.winner) advanceTurn(state);
}

/** Apply damage to a target, spawn a floating number and check for death. */
export function dealDamage(state, attacker, target, amount) {
  target.hp = Math.max(0, target.hp - amount);
  state.floaters.push({ col: target.col, row: target.row, text: String(amount), color: target.side === 'foe' ? '#ffd97a' : '#ff7b7b', born: 0 });
  // A visible attack: a projectile darting from attacker to target, and a hit flash.
  state.strikes.push({ from: { col: attacker.col, row: attacker.row }, to: { col: target.col, row: target.row }, t: 0 });
  if (target.hp > 0) {
    target.flash = 0.5; // seconds of white hit-flash
  }
  state.shake = 6;
  if (target.hp <= 0) {
    state.log.push(`${target.name} falls.`);
  }
}

/** Resolve one attack: attacker deals attackOf - defenseOf, floored at 1. Returns damage dealt. */
export function doAttack(state, attacker, target) {
  const amount = Math.max(1, attackOf(state, attacker) - defenseOf(state, target));
  dealDamage(state, attacker, target, amount);
  return amount;
}

/** Move a unit to a tile (assumed walkable and empty) and record the glide animation. */
export function moveUnit(state, unit, col, row) {
  state.anim = { from: { col: unit.col, row: unit.row }, to: { col, row }, t: 0 };
  state.animUnitId = unit.id;
  unit.col = col;
  unit.row = row;
}

/** Check the two losing conditions after every action. */
export function checkVictory(state) {
  const foesAlive = state.units.some((u) => u.side === 'foe' && u.hp > 0);
  if (!foesAlive) {
    state.winner = 'ally';
    state.log.push('The last wraith dissolves into the tide.');
    return;
  }
  const alliesAlive = state.units.some((u) => u.side === 'ally' && u.hp > 0);
  if (!alliesAlive) {
    state.winner = 'foe';
    state.log.push('The wardens fall, and the harbor goes dark.');
    return;
  }
}

export { targetTiles };
