// Fog Harbor Wardens — the renderer. One canvas at 1280x720, painted top to bottom every frame:
// the harbor board, the unit cards and actions on the right, the initiative turn-order bar on top,
// floating damage numbers, a lighthouse light wash, and the title / win / lose screens. Everything
// is drawn from vector shapes and canvas paths, so the game ships as code with no image assets.

import {
  COLS, ROWS, TILE, BOARD_X, BOARD_Y, PANEL_X, TURN_BAR_H,
  T_DOCK, T_WATER, T_CRATE, T_LIGHTHOUSE, T_BEACON,
  LIGHT_RADIUS, BEACON_TURNS, MAPS,
} from './config.js';
import {
  tileAt, unitAt, isLit, attackOf, defenseOf, moveRange, attackRange, targetTiles,
} from './state.js';

const W = 1280;
const H = 720;

// The palette: deep navy and lantern gold, with one warm accent for the player's side.
const C = {
  bg: '#070d18',
  bgDeep: '#04070f',
  dock: '#14263e',
  dockAlt: '#162a44',
  water: '#0a2036',
  waterEdge: '#123a5a',
  crate: '#6b4a2a',
  crateEdge: '#3a2814',
  lighthouse: '#e8b64a',
  beacon: '#ffd97a',
  ally: '#7fd0ff',
  allyGlow: 'rgba(127,208,255,0.18)',
  foe: '#5be0c2',
  foeGlow: 'rgba(91,224,194,0.16)',
  move: '#3d8bff',
  attack: '#ff6b6b',
  text: '#e8eef7',
  dim: '#8aa0bd',
  panel: '#0d1626',
  panelEdge: '#1c2c44',
  gold: '#e8b64a',
};

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function fillText(ctx, text, x, y, font, color, align = 'left') {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
}

function tileToXY(col, row) {
  return { x: BOARD_X + col * TILE, y: BOARD_Y + row * TILE };
}

function drawBoard(ctx, state) {
  // Seawater backdrop, then each tile.
  ctx.fillStyle = C.bgDeep;
  ctx.fillRect(0, 0, W, H);

  // Light wash: a soft radial glow centered on the lighthouse.
  const lh = { col: 0, row: 0 };
  outer: for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    if (state.terrain[r][c] === T_LIGHTHOUSE) { lh.col = c; lh.row = r; break outer; }
  }
  const lc = tileToXY(lh.col, lh.row);
  const glow = ctx.createRadialGradient(lc.x + TILE / 2, lc.y + TILE / 2, 6, lc.x + TILE / 2, lc.y + TILE / 2, LIGHT_RADIUS * TILE + 30);
  glow.addColorStop(0, 'rgba(232,182,74,0.32)');
  glow.addColorStop(1, 'rgba(232,182,74,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(BOARD_X - 30, BOARD_Y - 30, COLS * TILE + 60, ROWS * TILE + 60);

  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const { x, y } = tileToXY(col, row);
      const t = state.terrain[row][col];
      ctx.fillStyle = t === T_WATER ? C.water : t === T_DOCK || t === T_LIGHTHOUSE || t === T_BEACON ? ((col + row) % 2 === 0 ? C.dock : C.dockAlt) : C.dock;
      ctx.fillRect(x, y, TILE, TILE);
      ctx.strokeStyle = 'rgba(70,105,150,0.22)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, TILE - 1, TILE - 1);

      if (t === T_WATER) {
        // Water reads as deep and rippling: a darker fill and a moving sine line hint.
        ctx.fillStyle = C.water;
        ctx.fillRect(x, y, TILE, TILE);
        ctx.strokeStyle = C.waterEdge;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x + 6, y + TILE / 2);
        ctx.quadraticCurveTo(x + TILE / 2, y + TILE / 2 - 4, x + TILE - 6, y + TILE / 2);
        ctx.stroke();
      } else if (t === T_CRATE) {
        // A stacked-crate cover tile.
        ctx.fillStyle = C.crate;
        roundRect(ctx, x + 8, y + 14, TILE - 16, TILE - 28, 3);
        ctx.fill();
        ctx.strokeStyle = C.crateEdge;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.strokeStyle = C.crateEdge;
        ctx.beginPath();
        ctx.moveTo(x + 8, y + TILE / 2);
        ctx.lineTo(x + TILE - 8, y + TILE / 2);
        ctx.stroke();
      } else if (t === T_LIGHTHOUSE) {
        // A striped lighthouse tower; its light is the wash above.
        const cx = x + TILE / 2;
        ctx.fillStyle = C.lighthouse;
        ctx.beginPath();
        ctx.moveTo(cx, y + 8);
        ctx.lineTo(cx + 10, y + TILE - 8);
        ctx.lineTo(cx - 10, y + TILE - 8);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#5a3d12';
        for (let s = 0; s < 3; s++) ctx.fillRect(cx - 10 + 1, y + 14 + s * 10, 18, 4);
        ctx.fillStyle = '#fff6d8';
        ctx.beginPath();
        ctx.arc(cx, y + 9, 4, 0, Math.PI * 2);
        ctx.fill();
      } else if (t === T_BEACON) {
        // The objective beacon: a gold brazier with a flame.
        const cx = x + TILE / 2;
        const cy = y + TILE / 2;
        ctx.fillStyle = C.beacon;
        ctx.beginPath();
        ctx.arc(cx, cy, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#7a4a0e';
        ctx.beginPath();
        ctx.arc(cx, cy, 9, 0, Math.PI * 2);
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.fillStyle = '#fff3c0';
        ctx.beginPath();
        ctx.moveTo(cx, cy - 9);
        ctx.quadraticCurveTo(cx - 5, cy - 2, cx, cy + 1);
        ctx.quadraticCurveTo(cx + 5, cy - 2, cx, cy - 9);
        ctx.fill();
      }
    }
  }
}

/** A stylized top-down unit token: body, facing notch, and a role glyph. */
function drawUnit(ctx, state, unit) {
  const { x, y } = tileToXY(unit.col, unit.row);
  const cx = x + TILE / 2;
  const cy = y + TILE / 2;
  const ally = unit.side === 'ally';
  const base = ally ? C.ally : C.foe;

  // Selection ring.
  if (state.selected === unit.id) {
    ctx.strokeStyle = C.gold;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 24, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 3, 17, 13, 0, 0, Math.PI * 2);
  ctx.fill();

  // Body.
  ctx.fillStyle = ally ? '#2c5f8a' : '#17604f';
  ctx.beginPath();
  ctx.arc(cx, cy, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = base;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Facing notch toward the nearest enemy, for readability.
  const enemy = state.units.find((u) => u.hp > 0 && u.side !== unit.side);
  const ang = enemy ? Math.atan2(enemy.row - unit.row, enemy.col - unit.col) : 0;
  ctx.fillStyle = ally ? C.ally : C.foe;
  ctx.beginPath();
  ctx.moveTo(cx + Math.cos(ang) * 16, cy + Math.sin(ang) * 16);
  ctx.lineTo(cx + Math.cos(ang + 0.5) * 7, cy + Math.sin(ang + 0.5) * 7);
  ctx.lineTo(cx + Math.cos(ang - 0.5) * 7, cy + Math.sin(ang - 0.5) * 7);
  ctx.closePath();
  ctx.fill();

  // Role glyph letter.
  const glyph = unit.side === 'ally' ? unit.icon[0].toUpperCase() : (unit.role === 'ranged' ? 'R' : 'W');
  fillText(ctx, glyph, cx, cy + 1, 'bold 14px "Segoe UI", system-ui, sans-serif', '#0b1520', 'center');
}

/** Blue move tiles and red attack tiles, drawn beneath the units. */
function drawRanges(ctx, state) {
  if (!state.selected) return;
  const unit = state.units.find((u) => u.id === state.selected);
  if (!unit) return;

  // Move tiles.
  for (const t of state.moveTiles) {
    const { x, y } = tileToXY(t.col, t.row);
    ctx.fillStyle = 'rgba(61,139,255,0.30)';
    ctx.fillRect(x + 3, y + 3, TILE - 6, TILE - 6);
    ctx.strokeStyle = 'rgba(61,139,255,0.8)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x + 6, y + 6, TILE - 12, TILE - 12);
  }
  // Attack tiles (targets), only those holding an enemy.
  for (const t of state.attackTiles) {
    const { x, y } = tileToXY(t.col, t.row);
    ctx.fillStyle = 'rgba(255,107,107,0.30)';
    ctx.fillRect(x + 3, y + 3, TILE - 6, TILE - 6);
  }
}

function drawUnits(ctx, state) {
  for (const u of state.units) {
    if (u.hp <= 0) continue;
    drawUnit(ctx, state, u);
  }
}

function drawHealth(ctx, state) {
  for (const u of state.units) {
    if (u.hp <= 0 || u.hp >= u.maxHp) continue;
    const { x, y } = tileToXY(u.col, u.row);
    const w = TILE - 10;
    const frac = u.hp / u.maxHp;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(x + 5, y - 8, w, 5);
    ctx.fillStyle = frac > 0.5 ? '#7fd08a' : frac > 0.25 ? '#e8c64a' : '#ff6b6b';
    ctx.fillRect(x + 5, y - 8, w * frac, 5);
  }
}

function drawFloaters(ctx, state) {
  for (const f of state.floaters) {
    const { x, y } = tileToXY(f.col, f.row);
    const lift = Math.min(1, f.born / 0.8);
    const alpha = 1 - lift;
    ctx.globalAlpha = Math.max(0, alpha);
    fillText(ctx, f.text, x + TILE / 2, y + TILE / 2 - 18 - lift * 18, 'bold 20px "Segoe UI", system-ui, sans-serif', f.color, 'center');
    ctx.globalAlpha = 1;
  }
}

/** The initiative bar: one chip per living unit in speed order, the current one highlighted. */
function drawTurnBar(ctx, state) {
  ctx.fillStyle = C.panel;
  ctx.fillRect(0, 0, W, TURN_BAR_H);
  ctx.strokeStyle = C.panelEdge;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, TURN_BAR_H - 0.5);
  ctx.lineTo(W, TURN_BAR_H - 0.5);
  ctx.stroke();

  fillText(ctx, state.side === 'ally' ? 'Wardens — your turn' : 'Tide Wraiths — enemy turn', 20, TURN_BAR_H / 2 - 10, 'bold 15px "Segoe UI", system-ui, sans-serif', C.text);

  let x = 20;
  const order = state.turnOrder ?? [];
  for (const id of order) {
    const u = state.units.find((z) => z.id === id);
    if (!u || u.hp <= 0) continue;
    const current = state.current === id;
    const w = 34;
    const y = TURN_BAR_H - 30;
    ctx.fillStyle = current ? (u.side === 'ally' ? '#2c5f8a' : '#17604f') : 'rgba(30,46,72,0.6)';
    roundRect(ctx, x, y, w, 24, 4);
    ctx.fill();
    if (current) {
      ctx.strokeStyle = C.gold;
      ctx.lineWidth = 2;
      roundRect(ctx, x + 1, y + 1, w - 2, 22, 4);
      ctx.stroke();
    }
    ctx.strokeStyle = u.side === 'ally' ? C.ally : C.foe;
    ctx.lineWidth = 1;
    roundRect(ctx, x + 2.5, y + 2.5, w - 5, 19, 3);
    ctx.stroke();
    fillText(ctx, u.icon[0].toUpperCase(), x + w / 2, y + 12, 'bold 12px "Segoe UI", system-ui, sans-serif', u.acted ? C.dim : '#e8eef7', 'center');
    x += w + 6;
  }

  // Beacon progress.
  fillText(ctx, `Beacon ${state.beaconHeld}/${BEACON_TURNS}`, W - 16, TURN_BAR_H / 2 - 10, 'bold 15px "Segoe UI", system-ui, sans-serif', state.beaconHeld > 0 ? C.gold : C.dim, 'right');
}

function drawUnitCard(ctx, state, unit) {
  const x = PANEL_X;
  const y = TURN_BAR_H + 10;
  const w = W - PANEL_X - 16;
  const h = 128;
  ctx.fillStyle = C.panel;
  roundRect(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = C.panelEdge;
  ctx.lineWidth = 1;
  roundRect(ctx, x + 0.5, y + 0.5, w - 1, h - 1, 8);
  ctx.stroke();

  // Portrait.
  const px = x + 12;
  const py = y + 12;
  ctx.fillStyle = unit.side === 'ally' ? '#2c5f8a' : '#17604f';
  roundRect(ctx, px, py, 56, 56, 6);
  ctx.fill();
  ctx.strokeStyle = unit.side === 'ally' ? C.ally : C.foe;
  ctx.lineWidth = 2;
  roundRect(ctx, px + 1, py + 1, 54, 54, 6);
  ctx.stroke();
  fillText(ctx, unit.icon[0].toUpperCase(), px + 28, py + 30, 'bold 30px "Segoe UI", system-ui, sans-serif', '#0b1520', 'center');

  const tx = px + 70;
  fillText(ctx, unit.name, tx, py + 14, 'bold 17px "Segoe UI", system-ui, sans-serif', C.text);
  fillText(ctx, `${unit.side === 'ally' ? 'Warden' : 'Wraith'} · ${unit.ability}`, tx, py + 34, '12px "Segoe UI", system-ui, sans-serif', C.dim);
  fillText(ctx, `HP ${unit.hp}/${unit.maxHp}`, tx, py + 52, 'bold 13px "Segoe UI", system-ui, sans-serif', '#e8eef7');
  fillText(ctx, `ATK ${attackOf(state, unit)}  ·  DEF ${defenseOf(state, unit)}  ·  RNG ${unit.range}  ·  MOV ${unit.move}`, tx, py + 72, '12px "Segoe UI", system-ui, sans-serif', C.dim);

  // HP bar.
  const bw = w - tx + px - 20;
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.fillRect(tx, py + 82, bw, 9);
  const frac = unit.hp / unit.maxHp;
  ctx.fillStyle = frac > 0.5 ? '#7fd08a' : frac > 0.25 ? '#e8c64a' : '#ff6b6b';
  ctx.fillRect(tx, py + 82, bw * frac, 9);
}

function drawActions(ctx, state, unit, actions) {
  for (const a of actionRects(actions)) {
    const enabled = a.enabled;
    ctx.fillStyle = enabled ? (a.kind === 'attack' ? 'rgba(255,107,107,0.18)' : a.kind === 'wait' ? 'rgba(232,182,74,0.16)' : '#1c3a66') : 'rgba(30,46,72,0.4)';
    roundRect(ctx, a.x, a.y, a.w, a.h, 6);
    ctx.fill();
    ctx.strokeStyle = enabled ? (a.kind === 'attack' ? C.attack : a.kind === 'wait' ? C.gold : '#3d8bff') : C.panelEdge;
    ctx.lineWidth = 1.5;
    roundRect(ctx, a.x + 0.5, a.y + 0.5, a.w - 1, a.h - 1, 6);
    ctx.stroke();
    fillText(ctx, a.label, a.x + a.w / 2, a.y + a.h / 2, 'bold 15px "Segoe UI", system-ui, sans-serif', enabled ? '#e8eef7' : C.dim, 'center');
  }
}

/** The panel button layout, shared with the click handler so a tap lands where the button draws. */
export function actionRects(actions) {
  const gap = 8;
  const total = W - PANEL_X - 16;
  const w = actions.length ? (total - gap * (actions.length - 1)) / actions.length : 0;
  const y = TURN_BAR_H + 150;
  let x = PANEL_X;
  return actions.map((a) => {
    const rect = { ...a, x, y, w, h: 40 };
    x += w + gap;
    return rect;
  });
}

function drawHint(ctx, state, text) {
  const x = PANEL_X;
  const y = TURN_BAR_H + 208;
  const w = W - PANEL_X - 16;
  ctx.fillStyle = C.panel;
  roundRect(ctx, x, y, w, 56, 8);
  ctx.fill();
  ctx.strokeStyle = C.panelEdge;
  roundRect(ctx, x + 0.5, y + 0.5, w - 1, 55, 8);
  ctx.stroke();
  // Wrap to a few lines.
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    if ((line + ' ' + word).trim().length > 34) { lines.push(line.trim()); line = word; }
    else line += ' ' + word;
  }
  if (line.trim()) lines.push(line.trim());
  lines.slice(0, 2).forEach((ln, i) => {
    fillText(ctx, ln, x + 14, y + 16 + i * 18, '13px "Segoe UI", system-ui, sans-serif', C.dim);
  });
}

function drawTitle(ctx, state) {
  // Darken the board for the title, then overlay the name and a start prompt.
  ctx.fillStyle = 'rgba(4,7,15,0.82)';
  ctx.fillRect(0, 0, W, H);

  fillText(ctx, 'FOG HARBOR', W / 2, 208, 'bold 64px "Georgia", "Times New Roman", serif', C.gold, 'center');
  fillText(ctx, 'WARDENS', W / 2, 268, 'bold 40px "Georgia", "Times New Roman", serif', '#cfe4ff', 'center');
  fillText(ctx, 'Four keepers hold the beacon against the rising tide.', W / 2, 330, '18px "Segoe UI", system-ui, sans-serif', C.dim, 'center');
  fillText(ctx, 'Move and attack with the mouse. M mutes. Hold the beacon 3 turns or clear the wraiths.', W / 2, 360, '14px "Segoe UI", system-ui, sans-serif', C.dim, 'center');
  fillText(ctx, 'Click to begin', W / 2, 470, 'bold 22px "Segoe UI", system-ui, sans-serif', '#e8eef7', 'center');
  fillText(ctx, 'Map 1 · Low Dock    —    Map 2 · Beacon Reach', W / 2, 520, '13px "Segoe UI", system-ui, sans-serif', C.dim, 'center');
}

function drawOverlay(ctx, state, title, subtitle, tone) {
  ctx.fillStyle = 'rgba(4,7,15,0.78)';
  ctx.fillRect(0, 0, W, H);
  fillText(ctx, title, W / 2, 300, `bold 60px "Georgia", "Times New Roman", serif`, tone, 'center');
  fillText(ctx, subtitle, W / 2, 360, '18px "Segoe UI", system-ui, sans-serif', C.dim, 'center');
  fillText(ctx, 'Click to play again', W / 2, 470, 'bold 20px "Segoe UI", system-ui, sans-serif', '#e8eef7', 'center');
}

export function createRenderer(canvas) {
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  return {
    /** Draw a full frame. `scene` is one of title|battle|victory|defeat; `ui` carries extra text. */
    draw(state, scene, ui = {}) {
      ctx.clearRect(0, 0, W, H);
      drawBoard(ctx, state);
      drawRanges(ctx, state);
      drawUnits(ctx, state);
      drawHealth(ctx, state);
      drawFloaters(ctx, state);
      drawTurnBar(ctx, state);

      if (scene === 'title') {
        drawTitle(ctx, state);
        return;
      }

      if (scene === 'victory') {
        drawOverlay(ctx, state, 'HARBOR HELD', 'The wraiths have scattered. Fog Harbor is safe.', C.gold);
        return;
      }
      if (scene === 'defeat') {
        drawOverlay(ctx, state, 'HARBOR FALLS', 'The wardens are gone. The light goes out.', C.foe);
        return;
      }

      // Battle: right panel with the selected unit, actions and hint.
      const unit = state.selected != null ? state.units.find((u) => u.id === state.selected) : currentUnitOf(state);
      if (unit && unit.side === 'ally') {
        drawUnitCard(ctx, state, unit);
        const actions = ui.actions ?? [];
        drawActions(ctx, state, unit, actions);
      }
      drawHint(ctx, state, ui.hint ?? 'Click a warden, then a blue tile to move, then a red enemy to attack.');
    },
  };
}

function currentUnitOf(state) {
  if (state.current == null) return null;
  return state.units.find((u) => u.id === state.current) ?? null;
}

export { C, W, H, fillText };
