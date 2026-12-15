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
const UR = Math.round(TILE * 0.30); // unit token radius, scaled to the tile
// Right-panel geometry, shared by the renderer and the click handler so taps land on the buttons.
const PX = PANEL_X;
const PW = W - PANEL_X - 16;
const PTOP = TURN_BAR_H + 8;
const GAP = 8;
const OBJ_H = 72;
const CARD_H = 116;
const CARD_Y = PTOP + OBJ_H + GAP;
const ACT_Y = CARD_Y + CARD_H + GAP;
const ACT_H = 40;

// The palette: deep navy and lantern gold, with one warm accent for the player's side.
const C = {
  bg: '#081020',
  bgDeep: '#04070f',
  dock: '#1c3a5c',
  dockAlt: '#214363',
  water: '#06202f',
  waterEdge: '#1e6a8f',
  crate: '#8a5f33',
  crateEdge: '#4a3018',
  lighthouse: '#f3c04a',
  beacon: '#ffd97a',
  ally: '#8fe0ff',
  allyGlow: 'rgba(143,224,255,0.35)',
  foe: '#6df0d2',
  foeGlow: 'rgba(109,240,210,0.30)',
  move: '#4d9dff',
  attack: '#ff7b7b',
  text: '#eef4fb',
  dim: '#9db2cc',
  panel: '#0d1626',
  panelEdge: '#243650',
  gold: '#f3c04a',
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
      ctx.strokeStyle = 'rgba(90,135,180,0.42)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x + 0.75, y + 0.75, TILE - 1.5, TILE - 1.5);

      if (t === T_WATER) {
        // Water reads as deep and rippling: a darker fill and a moving sine line hint.
        ctx.fillStyle = C.water;
        ctx.fillRect(x, y, TILE, TILE);
        ctx.strokeStyle = C.waterEdge;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(x + 6, y + TILE / 2);
        ctx.quadraticCurveTo(x + TILE / 2, y + TILE / 2 - 4, x + TILE - 6, y + TILE / 2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(30,106,143,0.5)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x + 10, y + TILE / 2 + 9);
        ctx.quadraticCurveTo(x + TILE / 2, y + TILE / 2 + 5, x + TILE - 10, y + TILE / 2 + 9);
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

/** A unit on the board: a team-colored pedestal, a soft glow, and a drawn character. */
function drawUnit(ctx, state, unit, px, py) {
  const cx = (px ?? unit.col) * TILE + BOARD_X + TILE / 2;
  const cy = (py ?? unit.row) * TILE + BOARD_Y + TILE / 2;
  const ally = unit.side === 'ally';
  const base = ally ? C.ally : C.foe;
  const R = UR; // the token radius, so units grow with the tiles

  // Gold selection ring, wide enough to read at a glance.
  if (state.selected === unit.id) {
    ctx.strokeStyle = C.gold;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(cx, cy, R + 6, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 5, R * 1.05, R * 0.82, 0, 0, Math.PI * 2);
  ctx.fill();

  // Soft side glow so each unit pops off the dock.
  const glow = ctx.createRadialGradient(cx, cy, 4, cx, cy, R + 6);
  glow.addColorStop(0, ally ? 'rgba(143,224,255,0.5)' : 'rgba(109,240,210,0.45)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, R + 6, 0, Math.PI * 2);
  ctx.fill();

  // Pedestal in the team color, so the side reads at a glance.
  ctx.fillStyle = ally ? '#2c5f8a' : '#17604f';
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = base;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Hit flash: the unit whites out briefly when struck.
  if (unit.flash > 0) {
    ctx.fillStyle = `rgba(255,255,255,${Math.min(1, unit.flash * 3)})`;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fill();
  }

  // The drawn character standing on the pedestal.
  drawCharacter(ctx, unit, cx, cy - 1, R * 0.92);
}

/** A procedurally drawn character — head, cloak and a role prop — so each unit reads as a distinct
 *  figure rather than a letter in a circle. Centered at (cx, cy), about `R` tall. */
function drawCharacter(ctx, unit, cx, cy, R) {
  const ally = unit.side === 'ally';
  const skin = ally ? '#e8cfa6' : '#b8ece4';   // wardens warm-skinned, wraiths spectral
  const cloak = ally ? '#2b5f8f' : '#1c6a58';  // torso / cloak
  const cloakHi = ally ? '#3d7cb8' : '#2f9c83';
  const steel = '#e6eef7';
  const wood = '#6b4a26';

  // Cloak: shoulders up top, hem flaring to the base.
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(cx - R * 0.50, cy - R * 0.10);
  ctx.quadraticCurveTo(cx, cy - R * 0.46, cx + R * 0.50, cy - R * 0.10);
  ctx.lineTo(cx + R * 0.55, cy + R * 0.52);
  ctx.quadraticCurveTo(cx, cy + R * 0.72, cx - R * 0.55, cy + R * 0.52);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = cloakHi;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Head above the shoulders.
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(cx, cy - R * 0.44, R * 0.20, 0, Math.PI * 2);
  ctx.fill();

  const kind = unit.kind;
  if (kind === 'keeper') {
    // Tower shield on the front with a gold edge.
    ctx.fillStyle = '#7c9cc0';
    roundRect(ctx, cx - R * 0.30, cy - R * 0.26, R * 0.60, R * 0.78, R * 0.14);
    ctx.fill();
    ctx.strokeStyle = C.gold;
    ctx.lineWidth = 1.5;
    roundRect(ctx, cx - R * 0.30, cy - R * 0.26, R * 0.60, R * 0.78, R * 0.14);
    ctx.stroke();
    ctx.strokeStyle = steel;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx + R * 0.42, cy - R * 0.50);
    ctx.lineTo(cx + R * 0.60, cy - R * 0.14);
    ctx.stroke();
  } else if (kind === 'harpooner') {
    // Harpoon shaft with a barbed head.
    ctx.strokeStyle = wood;
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx + R * 0.28, cy + R * 0.46);
    ctx.lineTo(cx + R * 0.82, cy - R * 0.46);
    ctx.stroke();
    ctx.fillStyle = steel;
    ctx.beginPath();
    ctx.moveTo(cx + R * 0.82, cy - R * 0.46);
    ctx.lineTo(cx + R * 0.62, cy - R * 0.52);
    ctx.lineTo(cx + R * 0.74, cy - R * 0.68);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'mage') {
    // Staff topped with a glowing orb.
    ctx.strokeStyle = wood;
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx + R * 0.46, cy + R * 0.50);
    ctx.lineTo(cx + R * 0.46, cy - R * 0.56);
    ctx.stroke();
    const g = ctx.createRadialGradient(cx + R * 0.46, cy - R * 0.64, 1, cx + R * 0.46, cy - R * 0.64, R * 0.28);
    g.addColorStop(0, '#fff3c0');
    g.addColorStop(1, 'rgba(243,192,74,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx + R * 0.46, cy - R * 0.64, R * 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = C.gold;
    ctx.beginPath();
    ctx.arc(cx + R * 0.46, cy - R * 0.64, R * 0.13, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'medic') {
    // A red-bordered white cross on the chest.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx - R * 0.15, cy - R * 0.24, R * 0.30, R * 0.48);
    ctx.fillRect(cx - R * 0.24, cy - R * 0.15, R * 0.48, R * 0.30);
    ctx.strokeStyle = '#d94b4b';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(cx - R * 0.15, cy - R * 0.24, R * 0.30, R * 0.48);
    ctx.strokeRect(cx - R * 0.24, cy - R * 0.15, R * 0.48, R * 0.30);
  } else if (kind === 'archer') {
    // A recurve bow with its string.
    ctx.strokeStyle = wood;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx + R * 0.34, cy - R * 0.08, R * 0.56, -Math.PI * 0.42, Math.PI * 0.42);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(230,238,247,0.75)';
    ctx.lineWidth = 1;
    const a1 = -Math.PI * 0.42;
    const a2 = Math.PI * 0.42;
    ctx.beginPath();
    ctx.moveTo(cx + R * 0.34 + Math.cos(a1) * R * 0.56, cy - R * 0.08 + Math.sin(a1) * R * 0.56);
    ctx.lineTo(cx + R * 0.34 + Math.cos(a2) * R * 0.56, cy - R * 0.08 + Math.sin(a2) * R * 0.56);
    ctx.stroke();
  } else {
    // Tide Wraith: a pointed hood and clawed fingers.
    ctx.fillStyle = '#155348';
    ctx.beginPath();
    ctx.moveTo(cx - R * 0.42, cy - R * 0.06);
    ctx.quadraticCurveTo(cx, cy - R * 0.78, cx + R * 0.42, cy - R * 0.06);
    ctx.lineTo(cx, cy + R * 0.02);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = skin;
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const a = -Math.PI / 2 + (i - 1) * 0.5;
      ctx.beginPath();
      ctx.moveTo(cx + R * 0.30, cy + R * 0.34);
      ctx.lineTo(cx + R * 0.30 + Math.cos(a) * R * 0.42, cy + R * 0.34 + Math.sin(a) * R * 0.42);
      ctx.stroke();
    }
  }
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
  // The moving unit glides between its old and new tile for a quarter-second.
  let moving = null;
  if (state.anim) {
    moving = state.units.find((u) => u.id === state.animUnitId);
    if (moving) {
      const a = state.anim.from;
      const b = state.anim.to;
      const t = Math.min(1, state.anim.t);
      moving = { unit: moving, col: a.col + (b.col - a.col) * t, row: a.row + (b.row - a.row) * t };
    }
  }
  for (const u of state.units) {
    if (u.hp <= 0) continue;
    if (moving && moving.unit.id === u.id) {
      drawUnit(ctx, state, u, moving.col, moving.row);
    } else {
      drawUnit(ctx, state, u);
    }
  }
}

function drawHealth(ctx, state) {
  for (const u of state.units) {
    if (u.hp <= 0) continue;
    const { x, y } = tileToXY(u.col, u.row);
    const frac = u.hp / u.maxHp;
    // A full-width HP bar above every unit, with a white border and the number inside.
    const w = TILE - 8;
    const by = y + 2;
    ctx.fillStyle = 'rgba(0,0,0,0.78)';
    ctx.fillRect(x + 4, by, w, 10);
    ctx.fillStyle = frac > 0.5 ? '#63e07e' : frac > 0.25 ? '#f3c94a' : '#ff7b7b';
    ctx.fillRect(x + 5, by + 1, (w - 2) * frac, 8);
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 4.5, by + 0.5, w - 1, 9);
    fillText(ctx, `${u.hp}/${u.maxHp}`, x + 4 + w / 2, by + 6, 'bold 8px "Segoe UI", system-ui, sans-serif', '#ffffff', 'center');
  }
}

function drawFloaters(ctx, state) {
  for (const f of state.floaters) {
    const { x, y } = tileToXY(f.col, f.row);
    const lift = Math.min(1, f.born / 0.8);
    const alpha = 1 - lift;
    const fy = y + TILE / 2 - 20 - lift * 22;
    ctx.globalAlpha = Math.max(0, alpha);
    // A dark outline so the number pops on any tile, then the bright fill.
    ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    ctx.lineWidth = 5;
    ctx.strokeText(f.text, x + TILE / 2, fy);
    fillText(ctx, f.text, x + TILE / 2, fy, 'bold 26px "Segoe UI", system-ui, sans-serif', f.color, 'center');
    ctx.globalAlpha = 1;
  }
}

/** The attack projectile: a glowing dart that flies from attacker to target over a fraction of a second. */
function drawStrikes(ctx, state) {
  for (const s of state.strikes) {
    const t = s.t;
    const a = tileToXY(s.from.col, s.from.row);
    const b = tileToXY(s.to.col, s.to.row);
    const ax = a.x + TILE / 2;
    const ay = a.y + TILE / 2;
    const bx = b.x + TILE / 2;
    const by = b.y + TILE / 2;
    const px = ax + (bx - ax) * t;
    const py = ay + (by - ay) * t;
    // A trail fading behind the dart.
    ctx.strokeStyle = 'rgba(255,217,122,0.55)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(px, py);
    ctx.stroke();
    // The dart head.
    const glow = ctx.createRadialGradient(px, py, 0, px, py, 9);
    glow.addColorStop(0, '#fff3c0');
    glow.addColorStop(1, 'rgba(255,217,122,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(px, py, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff6d8';
    ctx.beginPath();
    ctx.arc(px, py, 4, 0, Math.PI * 2);
    ctx.fill();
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

function drawUnitCard(ctx, state, unit, x, y) {
  const w = PW;
  const h = CARD_H;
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
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(tx, py + 82, bw, 13);
  const frac = unit.hp / unit.maxHp;
  ctx.fillStyle = frac > 0.5 ? '#63e07e' : frac > 0.25 ? '#f3c94a' : '#ff7b7b';
  ctx.fillRect(tx + 1, py + 83, (bw - 2) * frac, 11);
  ctx.strokeStyle = 'rgba(255,255,255,0.4)';
  ctx.lineWidth = 1;
  ctx.strokeRect(tx + 0.5, py + 82.5, bw - 1, 12);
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

/** The action-button layout, shared with the click handler so a tap lands where the button draws. */
export function actionRects(actions) {
  const gap = 8;
  const w = actions.length ? (PW - gap * (actions.length - 1)) / actions.length : 0;
  let x = PX;
  return actions.map((a) => {
    const rect = { ...a, x, y: ACT_Y, w, h: ACT_H };
    x += w + gap;
    return rect;
  });
}

/** The right column, filled panel-to-floor so no dead black area remains. */
function drawPanelBackground(ctx) {
  ctx.fillStyle = '#0c1522';
  ctx.fillRect(PX, TURN_BAR_H, W - PX, H - TURN_BAR_H);
  ctx.strokeStyle = C.panelEdge;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(PX + 0.5, TURN_BAR_H);
  ctx.lineTo(PX + 0.5, H);
  ctx.stroke();
}

/** Objective + beacon progress, the top card of the panel. */
function drawObjective(ctx, state) {
  const x = PX + 12;
  const w = PW - 24;
  fillText(ctx, 'OBJECTIVE', x, PTOP + 14, 'bold 13px "Segoe UI", system-ui, sans-serif', C.gold);
  fillText(ctx, 'Hold the beacon 3 turns, or clear all wraiths.', x, PTOP + 34, '12px "Segoe UI", system-ui, sans-serif', C.dim);
  const frac = Math.min(1, state.beaconHeld / BEACON_TURNS);
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(x, PTOP + 46, w, 12);
  ctx.fillStyle = '#f3c04a';
  ctx.fillRect(x + 1, PTOP + 47, (w - 2) * frac, 10);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, PTOP + 46.5, w - 1, 11);
  fillText(ctx, `Beacon ${state.beaconHeld}/${BEACON_TURNS}`, x + w / 2, PTOP + 53, 'bold 11px "Segoe UI", system-ui, sans-serif', '#ffffff', 'center');
}

/** Every living unit in initiative order, two columns (wardens and wraiths), the current one lit in gold.
 *  Returns the y just below its last row so the log can fill the space beneath. */
function drawTurnOrderPanel(ctx, state) {
  const x = PX + 12;
  const colW = (PW - 30) / 2;
  const allies = state.units.filter((u) => u.hp > 0 && u.side === 'ally').sort((a, b) => b.speed - a.speed || a.id - b.id);
  const foes = state.units.filter((u) => u.hp > 0 && u.side === 'foe').sort((a, b) => b.speed - a.speed || a.id - b.id);
  let y = ACT_Y + ACT_H + GAP;
  fillText(ctx, 'TURN ORDER', x, y, 'bold 13px "Segoe UI", system-ui, sans-serif', C.gold);
  y += 14;
  const rows = Math.max(allies.length, foes.length);
  const rh = 18;

  const col = (units, cx, label) => {
    fillText(ctx, label, cx, y, '11px "Segoe UI", system-ui, sans-serif', C.dim);
    let ry = y + 10;
    for (const u of units) {
      const current = state.current === u.id;
      ctx.fillStyle = current ? (u.side === 'ally' ? 'rgba(44,95,138,0.9)' : 'rgba(23,96,79,0.9)') : 'rgba(30,46,72,0.4)';
      roundRect(ctx, cx, ry - 2, colW - 2, rh - 3, 4);
      ctx.fill();
      if (current) {
        ctx.strokeStyle = C.gold;
        ctx.lineWidth = 1.5;
        roundRect(ctx, cx + 0.5, ry - 1.5, colW - 3, rh - 4, 4);
        ctx.stroke();
      }
      fillText(ctx, u.name, cx + 8, ry + (rh - 3) / 2, current ? 'bold 12px "Segoe UI", system-ui, sans-serif' : '12px "Segoe UI", system-ui, sans-serif', u.acted ? C.dim : '#e8eef7');
      fillText(ctx, `${u.hp}`, cx + colW - 10, ry + (rh - 3) / 2, 'bold 11px "Segoe UI", system-ui, sans-serif', u.acted ? C.dim : '#e8eef7', 'right');
      ry += rh;
    }
  };

  col(allies, x, 'WARDENS');
  col(foes, x + colW + 14, 'WRAITHS');
  return y + 10 + rows * rh;
}

/** The battle log, filling the space from the turn order down to the hint so no dead area remains. */
function drawBattleLog(ctx, state, fromY) {
  const x = PX + 12;
  const HINT_H = 58;
  const hintTop = H - 14 - HINT_H;
  const top = fromY + GAP;
  fillText(ctx, 'BATTLE LOG', x, top + 10, 'bold 13px "Segoe UI", system-ui, sans-serif', C.gold);
  const entries = state.log.slice().reverse();
  const room = Math.floor((hintTop - GAP - top - 24) / 16);
  entries.slice(0, Math.max(3, room)).forEach((ln, i) => {
    fillText(ctx, ln.length > 62 ? ln.slice(0, 61) + '…' : ln, x, top + 28 + i * 16, '11px "Segoe UI", system-ui, sans-serif', C.dim);
  });
}

function drawHint(ctx, state, text) {
  const x = PX + 12;
  const w = PW - 24;
  const HINT_H = 58;
  const y = H - 14 - HINT_H;
  ctx.fillStyle = '#101d30';
  roundRect(ctx, x - 6, y - 6, w + 12, HINT_H + 8, 8);
  ctx.fill();
  ctx.strokeStyle = C.panelEdge;
  ctx.lineWidth = 1;
  roundRect(ctx, x - 5.5, y - 5.5, w + 11, HINT_H + 7, 8);
  ctx.stroke();
  // Wrap the whole text so nothing is cut off mid-sentence.
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    if ((line + ' ' + word).trim().length > 58) { lines.push(line.trim()); line = word; }
    else line += ' ' + word;
  }
  if (line.trim()) lines.push(line.trim());
  lines.slice(0, 3).forEach((ln, i) => {
    fillText(ctx, ln, x + 4, y + 8 + i * 16, '12px "Segoe UI", system-ui, sans-serif', C.dim);
  });
}

function drawTitle(ctx, state) {
  // A striking title: the board glows faintly behind a dark veil, a lighthouse beam sweeps the
  // scene, and the wordmark sits large and gold over a harbor-blue gradient.
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#06101f');
  grad.addColorStop(0.55, '#081a30');
  grad.addColorStop(1, '#04070f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Mist bands drifting across the harbor.
  ctx.globalAlpha = 0.10;
  ctx.fillStyle = '#9db2cc';
  for (let i = 0; i < 5; i++) {
    const my = 90 + i * 60 + Math.sin(i * 1.7) * 12;
    ctx.beginPath();
    ctx.ellipse(W / 2 + Math.cos(i) * 260, my, 520, 26, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // A lighthouse tower on the horizon, its beam sweeping down across the title.
  const bx = W / 2;
  const by = 620;
  const beam = ctx.createLinearGradient(bx, by, bx - 300, 80);
  beam.addColorStop(0, 'rgba(243,192,74,0.55)');
  beam.addColorStop(1, 'rgba(243,192,74,0)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(bx - 4, by);
  ctx.lineTo(bx + 4, by);
  ctx.lineTo(bx - 260, 40);
  ctx.lineTo(bx - 340, 40);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(bx - 4, by);
  ctx.lineTo(bx + 4, by);
  ctx.lineTo(bx + 260, 40);
  ctx.lineTo(bx + 340, 40);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f3c04a';
  ctx.fillRect(bx - 8, by - 90, 16, 90);
  ctx.fillStyle = '#5a3d12';
  for (let s = 0; s < 5; s++) ctx.fillRect(bx - 8, by - 88 + s * 16, 16, 6);
  ctx.fillStyle = '#fff6d8';
  ctx.beginPath();
  ctx.arc(bx, by - 94, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(243,192,74,0.9)';
  ctx.beginPath();
  ctx.arc(bx, by - 94, 14, 0, Math.PI * 2);
  ctx.globalAlpha = 0.4;
  ctx.fill();
  ctx.globalAlpha = 1;

  // The wordmark, with a soft drop shadow and a gold underline.
  ctx.shadowColor = 'rgba(243,192,74,0.55)';
  ctx.shadowBlur = 26;
  fillText(ctx, 'FOG HARBOR', W / 2, 200, 'bold 78px "Georgia", "Times New Roman", serif', C.gold, 'center');
  ctx.shadowBlur = 0;
  fillText(ctx, 'WARDENS', W / 2, 266, 'bold 46px "Georgia", "Times New Roman", serif', '#d9ecff', 'center');
  ctx.fillStyle = C.gold;
  ctx.fillRect(W / 2 - 170, 296, 340, 3);

  fillText(ctx, 'Four keepers hold the beacon against the rising tide.', W / 2, 344, '20px "Segoe UI", system-ui, sans-serif', '#c6d7ea', 'center');
  fillText(ctx, 'Move and attack with the mouse. M mutes. Hold the beacon 3 turns or clear the wraiths.', W / 2, 376, '14px "Segoe UI", system-ui, sans-serif', C.dim, 'center');

  // A pulsing start prompt so the call to action is unmissable.
  const pulse = 0.55 + 0.45 * Math.sin(performance.now() / 360);
  ctx.fillStyle = `rgba(232,183,74,${0.35 + 0.3 * pulse})`;
  roundRect(ctx, W / 2 - 130, 430, 260, 52, 26);
  ctx.fill();
  ctx.strokeStyle = C.gold;
  ctx.lineWidth = 2;
  roundRect(ctx, W / 2 - 130 + 1, 431, 258, 50, 26);
  ctx.stroke();
  fillText(ctx, 'Click to begin', W / 2, 457, 'bold 22px "Segoe UI", system-ui, sans-serif', '#fff3d6', 'center');

  fillText(ctx, 'Map 1 · Low Dock    —    Map 2 · Beacon Reach', W / 2, 536, '13px "Segoe UI", system-ui, sans-serif', C.dim, 'center');
}

/** A translucent harbor mist over the board, so the win and lose screens keep the board's texture
 *  instead of dropping to flat black. */
function drawFogVeil(ctx) {
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, 'rgba(6,16,31,0.55)');
  grad.addColorStop(0.5, 'rgba(8,22,42,0.34)');
  grad.addColorStop(1, 'rgba(4,7,15,0.62)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = 0.10;
  ctx.fillStyle = '#9db2cc';
  for (let i = 0; i < 6; i++) {
    const my = 70 + i * 110 + Math.sin(i * 2.1) * 14;
    ctx.beginPath();
    ctx.ellipse(W / 2 + Math.cos(i * 1.3) * 300, my, 560, 30, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawStat(ctx, x, y, w, label, value, color) {
  fillText(ctx, label, x, y, '12px "Segoe UI", system-ui, sans-serif', C.dim);
  fillText(ctx, value, x + w, y, 'bold 20px "Segoe UI", system-ui, sans-serif', color, 'right');
  ctx.strokeStyle = 'rgba(36,54,80,0.6)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, y + 12);
  ctx.lineTo(x + w, y + 12);
  ctx.stroke();
}

/** The win and lose screens: the harbor stays visible under a mist veil, the left holds the verdict
 *  over the board, and the right panel is filled with the results so nothing sits empty. */
function drawResults(ctx, state, victory) {
  drawPanelBackground(ctx);
  const x = PX + 12;
  const w = PW - 24;
  let y = PTOP;

  fillText(ctx, victory ? 'VICTORY' : 'DEFEAT', x, y + 16, 'bold 30px "Georgia", "Times New Roman", serif', victory ? C.gold : C.foe);
  y += 46;
  fillText(ctx, victory ? 'The harbor is held.' : 'The harbor goes dark.', x, y, '13px "Segoe UI", system-ui, sans-serif', C.dim);
  y += 30;

  const allies = state.units.filter((u) => u.side === 'ally');
  const foes = state.units.filter((u) => u.side === 'foe');
  const allyAlive = allies.filter((u) => u.hp > 0);
  const foeAlive = foes.filter((u) => u.hp > 0);

  drawStat(ctx, x, y, w, 'Turns', String(state.turn), '#e8eef7');
  y += 44;
  drawStat(ctx, x, y, w, 'Beacon held', `${state.beaconHeld}/${BEACON_TURNS}`, state.beaconHeld >= BEACON_TURNS ? C.gold : C.dim);
  y += 44;
  drawStat(ctx, x, y, w, 'Wardens standing', `${allyAlive.length}/${allies.length}`, allyAlive.length > 0 ? '#63e07e' : '#ff7b7b');
  y += 44;
  drawStat(ctx, x, y, w, 'Wraiths remaining', String(foeAlive.length), foeAlive.length === 0 ? '#63e07e' : '#ff7b7b');
  y += 54;

  fillText(ctx, 'WARDENS', x, y, 'bold 13px "Segoe UI", system-ui, sans-serif', C.gold);
  y += 20;
  for (const u of allies) {
    const alive = u.hp > 0;
    fillText(ctx, u.name, x + 8, y, '13px "Segoe UI", system-ui, sans-serif', alive ? '#e8eef7' : C.dim);
    fillText(ctx, alive ? `${u.hp}/${u.maxHp}` : 'fallen', x + w - 4, y, 'bold 12px "Segoe UI", system-ui, sans-serif', alive ? '#63e07e' : '#ff7b7b', 'right');
    y += 20;
  }

  y += 10;
  fillText(ctx, 'BATTLE LOG', x, y, 'bold 13px "Segoe UI", system-ui, sans-serif', C.gold);
  y += 20;
  const room = Math.floor((H - 128 - y) / 16);
  state.log.slice().reverse().slice(0, Math.max(3, room)).forEach((ln, i) => {
    fillText(ctx, ln.length > 58 ? ln.slice(0, 57) + '…' : ln, x + 8, y + i * 16, '11px "Segoe UI", system-ui, sans-serif', C.dim);
  });

  const by = H - 64;
  ctx.fillStyle = 'rgba(232,183,74,0.20)';
  roundRect(ctx, x, by, w, 44, 22);
  ctx.fill();
  ctx.strokeStyle = C.gold;
  ctx.lineWidth = 2;
  roundRect(ctx, x + 1, by + 1, w - 2, 42, 22);
  ctx.stroke();
  fillText(ctx, 'Click to play again', x + w / 2, by + 23, 'bold 18px "Segoe UI", system-ui, sans-serif', '#fff3d6', 'center');
}

export function createRenderer(canvas) {
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  return {
    /** Draw a full frame. `scene` is one of title|battle|victory|defeat; `ui` carries extra text. */
    draw(state, scene, ui = {}) {
      ctx.clearRect(0, 0, W, H);
      // A tiny tremble while `shake` is hot, so a landed hit reads physically.
      if (state.shake > 0) {
        const s = state.shake * 0.8;
        ctx.save();
        ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
      }
      drawBoard(ctx, state);
      drawRanges(ctx, state);
      drawUnits(ctx, state);
      drawHealth(ctx, state);
      drawStrikes(ctx, state);
      drawFloaters(ctx, state);
      drawTurnBar(ctx, state);
      if (state.shake > 0) ctx.restore();

      if (scene === 'title') {
        drawTitle(ctx, state);
        return;
      }

      if (scene === 'victory') {
        drawFogVeil(ctx);
        drawResults(ctx, state, true);
        return;
      }
      if (scene === 'defeat') {
        drawFogVeil(ctx);
        drawResults(ctx, state, false);
        return;
      }

      // Battle: a filled right panel with the objective, turn order, battle log, the selected
      // unit's card and actions, and a fully-wrapped hint.
      drawPanelBackground(ctx);
      drawObjective(ctx, state);
      const orderEndY = drawTurnOrderPanel(ctx, state);
      drawBattleLog(ctx, state, orderEndY);
      const unit = state.selected != null ? state.units.find((u) => u.id === state.selected) : currentUnitOf(state);
      if (unit && unit.side === 'ally') {
        drawUnitCard(ctx, state, unit, PX, CARD_Y);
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
