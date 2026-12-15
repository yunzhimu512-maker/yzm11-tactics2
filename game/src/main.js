// Fog Harbor Wardens — boot, input and the main loop. The game runs in a desktop browser offline:
// mouse click and keyboard (M to mute, R to restart) drive it; the world advances in whole turns, so
// there is no time step to lag behind. ?shot=title|battle|attack|victory (with &seed=N) stages that
// scene instead, paints it twice and sets window.__shotReady so a screenshot script can capture it.

import { BOARD_X, BOARD_Y, TILE, COLS, ROWS, WARDENS, MAPS } from './config.js';
import { createGame, moveRange, targetTiles, unitAt, currentUnit, moveUnit, doAttack, endUnitTurn, sideHasActing } from './state.js';
import { enemyStep } from './ai.js';
import { createRenderer } from './render.js';
import { actionRects } from './render.js';
import { sfx, isMuted, setMuted } from './audio.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 1;

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const renderer = createRenderer(canvas);

// The playable game wraps one state; reset swaps in a fresh map and keeps the screen.
const game = {
  state: null,
  screen: 'title',
  mapIndex: 0,
  reset(mapIndex, seedValue) {
    this.mapIndex = mapIndex ?? this.mapIndex;
    this.state = createGame(this.mapIndex, seedValue ?? 1);
    this.screen = 'battle';
  },
};

function announce(message) {
  statusEl.textContent = message;
}

function sceneFor(state) {
  if (state.winner === 'ally') return 'victory';
  if (state.winner === 'foe') return 'defeat';
  return 'battle';
}

// ---- input -------------------------------------------------------------

function tileFromEvent(e) {
  const rect = canvas.getBoundingClientRect();
  const x = (e.clientX - rect.left) * (canvas.width / rect.width);
  const y = (e.clientY - rect.top) * (canvas.height / rect.height);
  if (x < BOARD_X || y < BOARD_Y || x >= BOARD_X + COLS * TILE || y >= BOARD_Y + ROWS * TILE) return null;
  return { col: Math.floor((x - BOARD_X) / TILE), row: Math.floor((y - BOARD_Y) / TILE) };
}

function selectUnit(state, unit) {
  state.selected = unit.id;
  state.moveTiles = moveRange(state, unit);
  state.attackTiles = targetTiles(state, unit, state.moveTiles);
  sfx.select();
}

function handleClick(e) {
  const state = game.state;
  if (!state) return;
  if (game.screen !== 'battle') {
    game.reset(0, seed);
    announce('Fog Harbor. Hold the beacon or clear the tide.');
    return;
  }
  if (state.winner) return;

  // It is always the ally's move here: the enemy acts automatically after each warden.
  if (state.side !== 'ally') return;

  const tile = tileFromEvent(e);
  if (!tile) return;

  // Clicked an allied unit that can still act: select it.
  const clicked = unitAt(state, tile.col, tile.row);
  if (clicked && clicked.side === 'ally' && !clicked.acted) {
    selectUnit(state, clicked);
    return;
  }

  // No selection yet, or clicked a move tile for the selected unit.
  if (!state.selected) return;
  const sel = state.units.find((u) => u.id === state.selected);
  if (!sel || sel.acted) return;

  const isMove = state.moveTiles.some((t) => t.col === tile.col && t.row === tile.row);
  if (isMove) {
    moveUnit(state, sel, tile.col, tile.row);
    sfx.move();
    // After moving, the attack range recomputes from the new tile.
    state.attackTiles = targetTiles(state, sel, [{ col: tile.col, row: tile.row }]);
    state.moveTiles = [];
    return;
  }

  // Clicked an enemy within reach: attack.
  const isAttack = state.attackTiles.some((t) => t.col === tile.col && t.row === tile.row);
  if (isAttack) {
    const target = unitAt(state, tile.col, tile.row);
    if (target && target.side === 'foe') {
      doAttack(state, sel, target);
      sfx.hit();
      endUnitTurn(state, sel);
      if (state.winner) {
        sfx.victory();
        announce('Victory! The harbor is safe.');
      } else if (state.side === 'foe') {
        runEnemyTurns();
      }
    }
    return;
  }

  // Clicked the Wait button.
  const rect = canvas.getBoundingClientRect();
  const sx = (e.clientX - rect.left) * (canvas.width / rect.width);
  const sy = (e.clientY - rect.top) * (canvas.height / rect.height);
  const waitBtn = actionRects([{ kind: 'wait', label: 'Wait', enabled: true }])[0];
  if (sx >= waitBtn.x && sx <= waitBtn.x + waitBtn.w && sy >= waitBtn.y && sy <= waitBtn.y + waitBtn.h) {
    sfx.move();
    endUnitTurn(state, sel);
    if (!state.winner && state.side === 'foe') runEnemyTurns();
    return;
  }

  // Clicked empty space or an invalid tile: clear the selection.
  state.selected = null;
  state.moveTiles = [];
  state.attackTiles = [];
}

/** The enemy AI acts unit by unit, with a short pause so its movement is visible. */
let enemyTimer = null;
function runEnemyTurns() {
  if (enemyTimer) return;
  const state = game.state;
  const step = () => {
    // The enemy turn ends when the side has handed back to the allies.
    if (state.winner || state.side !== 'foe') {
      enemyTimer = null;
      announce('Your turn.');
      return;
    }
    const foe = currentUnit(state);
    if (!foe || foe.side !== 'foe' || foe.acted) {
      enemyTimer = null;
      announce('Your turn.');
      return;
    }
    enemyStep(state);
    if (state.winner) {
      sfx.defeat();
      announce('Defeat. The harbor goes dark.');
      enemyTimer = null;
      return;
    }
    enemyTimer = window.setTimeout(step, 380);
  };
  enemyTimer = window.setTimeout(step, 420);
}

function restart() {
  game.mapIndex = (game.mapIndex + 1) % MAPS.length;
  game.reset(game.mapIndex, seed);
  announce(`Map: ${game.state.mapName}. Hold the beacon or clear the tide.`);
}

// ---- keyboard ----------------------------------------------------------

window.addEventListener('keydown', (e) => {
  const key = e.key.toLowerCase();
  if (key === 'm') {
    setMuted(!isMuted());
    announce(isMuted() ? 'Sound muted.' : 'Sound on.');
  } else if (key === 'r') {
    restart();
  } else if (key === 'escape') {
    if (game.state) {
      game.state.selected = null;
      game.state.moveTiles = [];
      game.state.attackTiles = [];
    }
  }
});

// ---- mouse -------------------------------------------------------------

canvas.addEventListener('click', handleClick);
canvas.addEventListener('mousemove', (e) => {
  if (!game.state) return;
  const tile = tileFromEvent(e);
  game.state.hover = tile;
});
canvas.addEventListener('mouseleave', () => {
  if (game.state) game.state.hover = null;
});

// ---- loop --------------------------------------------------------------

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const state = game.state;
  if (state) {
    // Advance floating numbers, strike projectiles, the move glide, hit flashes and shake.
    state.floaters = state.floaters.filter((f) => {
      f.born += dt;
      return f.born < 0.9;
    });
    state.strikes = state.strikes.filter((s) => {
      s.t += dt * 2.4;
      return s.t < 1;
    });
    for (const u of state.units) {
      if (u.flash > 0) u.flash -= dt;
    }
    if (state.shake > 0) state.shake -= dt * 20;
    if (state.anim) {
      state.anim.t += dt * 4;
      if (state.anim.t >= 1) state.anim = null;
    }
  }
  const scene = game.screen === 'title' ? 'title' : state ? sceneFor(state) : 'battle';
  const ui = {};
  if (state && state.selected != null) {
    const sel = state.units.find((u) => u.id === state.selected);
    if (sel && sel.side === 'ally' && !sel.acted) {
      const hasMove = state.moveTiles.length > 0;
      const hasAttack = state.attackTiles.length > 0;
      ui.actions = [
        { label: hasMove ? 'Move' : 'Moved', kind: 'move', enabled: hasMove },
        { label: hasAttack ? 'Attack' : 'No target', kind: 'attack', enabled: hasAttack },
        { label: 'Wait', kind: 'wait', enabled: true },
      ];
      ui.hint = hasAttack ? 'Click a red enemy to attack, or a blue tile to move.' : 'Click a blue tile to move into position.';
    }
  }
  renderer.draw(state ?? game.state ?? createGame(0, seed), scene, ui);
  requestAnimationFrame(frame);
}

// ---- boot --------------------------------------------------------------

function runShot(name) {
  game.reset(0, seed);
  game.screen = 'battle';
  const result = stageShot(name, game);
  const scene = result.scene ?? 'battle';
  let painted = 0;
  const ui = { hint: result.hint ?? 'Click a warden, then a blue tile to move, then a red enemy to attack.' };
  function paint() {
    renderer.draw(game.state, scene, ui);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

if (shot) {
  runShot(shot);
} else {
  game.reset(0, seed);
  game.screen = 'title';
  announce('Fog Harbor Wardens. Click to begin.');
  requestAnimationFrame(frame);
}
