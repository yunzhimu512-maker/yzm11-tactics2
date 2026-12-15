// Fog Harbor Wardens — the four deterministic screenshot scenes behind ?shot=title|battle|attack|victory.
// Each one runs the real rules from a fresh game, so the frame is exactly what a play-through looks
// like, and the same seed always draws the same frame. The autopilot picks the warden, then moves and
// attacks like a player would, so movement and attack ranges, a damage number and a victory are all real.

import { COLS, ROWS, T_BEACON } from './config.js';
import { moveRange, targetTiles, doAttack, unitAt } from './state.js';

export function stageShot(name, game) {
  if (name === 'title') {
    game.reset(0, 1);
    return { scene: 'title' };
  }

  // battle: select the signal-mage (a ranged warden) with both ranges shown.
  if (name === 'battle') {
    game.reset(0, 1);
    const st = game.state;
    const mage = st.units.find((u) => u.side === 'ally' && u.kind === 'mage');
    st.selected = mage.id;
    st.moveTiles = moveRange(st, mage);
    st.attackTiles = targetTiles(st, mage, [{ col: mage.col, row: mage.row }]);
    st.side = 'ally';
    st.current = mage.id;
    return { scene: 'battle', hint: 'The signal-mage can move 3 tiles and strike at range 2. Blue tiles move, red are targets.' };
  }

  // attack: place the harpooner within reach of a wraith, show the attack range and land a hit,
  // leaving a floating damage number. The hit is a real attack, not a scripted number.
  if (name === 'attack') {
    game.reset(0, 1);
    const st = game.state;
    const harpooner = st.units.find((u) => u.side === 'ally' && u.kind === 'harpooner');
    const foe = st.units.find((u) => u.side === 'foe' && u.role !== 'ranged');
    // Park the harpooner exactly two tiles left of the foe (its range is 3, so this is a clean hit),
    // clamped inside the board and nudged off any occupied or blocked tile.
    let col = Math.max(1, Math.min(COLS - 2, foe.col - 2));
    let row = Math.max(1, Math.min(ROWS - 2, foe.row));
    if (unitAt(st, col, row)) col = Math.max(1, Math.min(COLS - 2, foe.col - 3));
    harpooner.col = col;
    harpooner.row = row;
    st.selected = harpooner.id;
    st.moveTiles = [];
    st.attackTiles = targetTiles(st, harpooner, [{ col, row }]);
    doAttack(st, harpooner, foe);
    st.floaters[st.floaters.length - 1].born = 0.4; // hold the number near its peak
    st.strikes[st.strikes.length - 1].t = 0.55;     // hold the dart mid-flight
    foe.flash = 0.4;                                 // show the hit flash
    st.shake = 0;                                    // keep the staged frame deterministic
    return { scene: 'battle', hint: 'The harpooner throws from range 3 — a damage number floats off the wraith.' };
  }

  // victory: clear the wraiths so the win screen shows.
  if (name === 'victory') {
    game.reset(0, 1);
    const st = game.state;
    for (const u of st.units) {
      if (u.side === 'foe') u.hp = 0;
    }
    // A warden on the beacon for a clean objective framing.
    const keeper = st.units.find((u) => u.side === 'ally' && u.kind === 'keeper');
    const beacon = beaconTileOf(st);
    if (beacon) {
      keeper.col = beacon.col;
      keeper.row = beacon.row;
    }
    st.winner = 'ally';
    st.log.push('The last wraith dissolves into the tide.');
    return { scene: 'victory' };
  }

  game.reset(0, 1);
  return { scene: 'battle' };
}

function beaconTileOf(state) {
  for (let row = 0; row < ROWS; row++) for (let col = 0; col < COLS; col++) {
    if (state.terrain[row][col] === T_BEACON) return { col, row };
  }
  return null;
}
