// Fog Harbor Wardens — shared constants: the grid, terrain, the four wardens, the wraith kinds and
// the two maps. Everything the other modules agree on lives here, so a change made once is seen
// everywhere. The game is an offline desktop-browser tactics game: no library, no network request.

export const COLS = 10;
export const ROWS = 8;
export const TILE = 80;               // tile side in CSS pixels at the game's 1280x720 layout
export const BOARD_X = 16;            // board top-left in the 1280x720 canvas
export const BOARD_Y = 72;
export const PANEL_X = 828;           // right panel (objective, turn order, card, actions, log, hint)
export const TURN_BAR_H = 64;

// Terrain kinds. Water blocks movement (but not shots); crates are cover (+1 defense);
// dock is open ground; lighthouse and beacon are objective tiles.
export const T_DOCK = 0;
export const T_WATER = 1;
export const T_CRATE = 2;
export const T_LIGHTHOUSE = 3;
export const T_BEACON = 4;

export const COVER_DEFENSE = 1;       // defense granted by a crate tile
export const LIGHT_RADIUS = 3;        // lighthouse light radius, in tiles (Chebyshev)
export const LIGHT_ATTACK_BONUS = 2;  // attack an ally gains inside the light
export const LIGHT_ENEMY_PENALTY = 1; // attack an enemy loses inside the light
export const BEACON_TURNS = 3;        // consecutive allied turns holding the beacon to win

// The four wardens. `icon` names the procedurally drawn portrait; `ability` is one word shown on
// the unit card. Range is attack range; move is tiles per turn; speed sets the initiative order.
export const WARDENS = [
  { id: 'keeper',    name: 'Keeper',      icon: 'keeper',    hp: 24, atk: 7, range: 1, move: 3, speed: 4, ability: 'Guard' },
  { id: 'harpooner', name: 'Harpooner',   icon: 'harpooner', hp: 14, atk: 8, range: 3, move: 2, speed: 5, ability: 'Pierce' },
  { id: 'mage',      name: 'Signal-Mage', icon: 'mage',      hp: 12, atk: 6, range: 2, move: 3, speed: 6, ability: 'Flare' },
  { id: 'medic',     name: 'Medic',       icon: 'medic',     hp: 13, atk: 4, range: 2, move: 3, speed: 3, ability: 'Mend' },
];

// The wraith kinds the AI fields. `role` is melee or ranged; the maps pick how many of each.
export const WRAITH_KINDS = {
  wraith: { id: 'wraith', name: 'Tide Wraith', icon: 'wraith', hp: 12, atk: 6, range: 1, move: 3, speed: 5, role: 'melee' },
  archer: { id: 'archer', name: 'Drowned Archer', icon: 'archer', hp: 9, atk: 5, range: 3, move: 2, speed: 4, role: 'ranged' },
};

// Two maps. `terrain` is a 10x8 grid read as rows of 10 characters: '.' dock, '~' water, '#' crate,
// 'L' lighthouse, 'B' beacon. `allies` and `foes` are {kind, col, row} spawn lists (cols 0..9, rows 0..7).
export const MAPS = [
  {
    name: 'Low Dock',
    terrain: [
      '.~......#.',
      '.~~......#.',
      '.~~LL.....B',
      '.~~LL.....B',
      '...........',
      '..#....##..',
      '..##.......',
      '.~......#..',
    ],
    allies: [
      { kind: 'keeper',    col: 0, row: 0 },
      { kind: 'harpooner', col: 1, row: 0 },
      { kind: 'mage',      col: 0, row: 1 },
      { kind: 'medic',     col: 1, row: 1 },
    ],
    foes: [
      { kind: 'wraith', col: 8, row: 1 },
      { kind: 'wraith', col: 9, row: 0 },
      { kind: 'archer', col: 8, row: 3 },
      { kind: 'wraith', col: 6, row: 6 },
      { kind: 'archer', col: 9, row: 5 },
      { kind: 'wraith', col: 7, row: 7 },
      { kind: 'wraith', col: 4, row: 7 },
    ],
  },
  {
    name: 'Beacon Reach',
    terrain: [
      'B.......~..',
      '.........~.',
      '...LL......',
      '...LL....#.',
      '..#....##..',
      '....##.....',
      '.~.........',
      '..~.....#..',
    ],
    allies: [
      { kind: 'keeper',    col: 1, row: 6 },
      { kind: 'harpooner', col: 0, row: 7 },
      { kind: 'mage',      col: 1, row: 7 },
      { kind: 'medic',     col: 2, row: 7 },
    ],
    foes: [
      { kind: 'wraith', col: 8, row: 0 },
      { kind: 'wraith', col: 9, row: 1 },
      { kind: 'archer', col: 7, row: 2 },
      { kind: 'wraith', col: 5, row: 5 },
      { kind: 'archer', col: 9, row: 6 },
      { kind: 'wraith', col: 2, row: 0 },
      { kind: 'wraith', col: 3, row: 2 },
    ],
  },
];

export const SHOT_NAMES = ['title', 'battle', 'attack', 'victory'];
