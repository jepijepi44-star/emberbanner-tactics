// maps.js — terrain definitions and the three campaign battlefields.
// Map rows are strings, one character per tile:
//   . plain   f forest   h hill   ~ water   = bridge   F fort   r road
export const COLS = 12;
export const ROWS = 8;

export const TERRAIN = {
  '.': { name: 'Plain',  cost: 1, evade: 0,  def: 0, rangeBonus: 0, heal: 0 },
  'r': { name: 'Road',   cost: 1, evade: 0,  def: 0, rangeBonus: 0, heal: 0 },
  'f': { name: 'Forest', cost: 2, evade: 20, def: 1, rangeBonus: 0, heal: 0 },
  'h': { name: 'Hill',   cost: 2, evade: 10, def: 1, rangeBonus: 1, heal: 0 },
  '~': { name: 'River',  cost: 99, evade: 0, def: 0, rangeBonus: 0, heal: 0 },
  '=': { name: 'Bridge', cost: 1, evade: 0,  def: 0, rangeBonus: 0, heal: 0 },
  'F': { name: 'Fort',   cost: 1, evade: 15, def: 2, rangeBonus: 0, heal: 5 },
};

// Each map: briefing text, terrain rows, where the player's five heroes
// deploy, and the enemy roster (class, x, y, level bonus).
export const MAPS = [
  {
    name: 'Chapter 1 — The Vale Crossing',
    goal: 'Rout the raiders holding the bridge.',
    rows: [
      '..ff....ff..',
      '.f....rr..h.',
      '....~~rr....',
      '.h..~~==..f.',
      '....~~rr....',
      '.f..~~rr..f.',
      '....~~....h.',
      '..f....ff...',
    ],
    deploy: [[1, 3], [0, 2], [0, 4], [1, 5], [2, 6]],
    enemies: [
      ['raider', 8, 3, 0], ['raider', 9, 4, 0], ['bowman', 10, 2, 0],
      ['raider', 7, 5, 0], ['bowman', 9, 6, 0], ['brute', 10, 4, 0],
    ],
  },
  {
    name: 'Chapter 2 — Emberwood Ambush',
    goal: 'Survive the ambush. The hexer burns the treeline.',
    rows: [
      '.ff..hh..ff.',
      'ff.f....f.ff',
      '.f..fFFf..f.',
      '....f..f....',
      '.h..f..f..h.',
      'ff..f..f..ff',
      '.ff..rr..ff.',
      '..f..rr..f..',
    ],
    deploy: [[5, 7], [4, 6], [6, 6], [5, 5], [7, 7]],
    enemies: [
      ['raider', 2, 2, 1], ['raider', 9, 2, 1], ['bowman', 1, 4, 0],
      ['bowman', 10, 4, 0], ['hexer', 5, 1, 0], ['brute', 6, 2, 0],
      ['raider', 3, 0, 0],
    ],
  },
  {
    name: 'Chapter 3 — Bannerkeep',
    goal: 'Break the Warlord\'s guard and take the keep.',
    rows: [
      'hh..FFFF..hh',
      'h...F..F...h',
      '..f......f..',
      '.f..hrrh..f.',
      '....rrrr....',
      '.f..rrrr..f.',
      '..f..rr..f..',
      '.h...rr...h.',
    ],
    deploy: [[5, 7], [4, 6], [6, 6], [5, 5], [7, 6]],
    enemies: [
      ['brute', 4, 2, 0], ['brute', 7, 2, 0], ['bowman', 3, 1, 0],
      ['hexer', 5, 1, 0], ['mender', 6, 1, 0],
      ['raider', 2, 3, 0], ['raider', 9, 3, 0], ['warlord', 5, 0, 1],
    ],
  },
];
