// board.js — the grid: terrain lookup, Dijkstra movement ranges with
// terrain costs, path reconstruction, and attack-range overlays.
import { COLS, ROWS, TERRAIN } from './maps.js';
import { rangeOf } from './units.js';

export function parseGrid(rows) {
  return rows.map(row => row.split(''));
}
export function inBounds(x, y) { return x >= 0 && y >= 0 && x < COLS && y < ROWS; }
export function terrainOf(grid, x, y) { return TERRAIN[grid[y][x]]; }
export function unitAt(units, x, y) {
  return units.find(u => u.alive && u.x === x && u.y === y) || null;
}

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// Every tile a unit can end its move on, with the cheapest cost to reach it.
// Enemies block passage entirely; allies can be passed through but not
// stopped on; rivers are impassable except at the bridge.
export function movementRange(unit, grid, units) {
  const key = (x, y) => y * COLS + x;
  const cost = new Map([[key(unit.x, unit.y), 0]]);
  const prev = new Map();
  const frontier = [[0, unit.x, unit.y]];
  while (frontier.length) {
    frontier.sort((a, b) => a[0] - b[0]);
    const [c, x, y] = frontier.shift();
    if (c > cost.get(key(x, y))) continue;
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy;
      if (!inBounds(nx, ny)) continue;
      const step = terrainOf(grid, nx, ny).cost;
      if (step >= 99) continue;
      const blocker = unitAt(units, nx, ny);
      if (blocker && blocker.side !== unit.side) continue;
      const nc = c + step;
      if (nc > unit.mov) continue;
      if (nc < (cost.get(key(nx, ny)) ?? Infinity)) {
        cost.set(key(nx, ny), nc);
        prev.set(key(nx, ny), key(x, y));
        frontier.push([nc, nx, ny]);
      }
    }
  }
  const tiles = [];
  for (const [k, c] of cost) {
    const x = k % COLS, y = Math.floor(k / COLS);
    const occupant = unitAt(units, x, y);
    if (occupant && occupant !== unit) continue; // may pass, may not stop
    tiles.push({ x, y, cost: c });
  }
  return { tiles, prev, key };
}

// The tile-by-tile path a unit walks to a destination, for the move
// animation and the dotted preview line.
export function pathTo(range, unit, destX, destY) {
  const path = [];
  let k = range.key(destX, destY);
  const start = range.key(unit.x, unit.y);
  while (k !== start && k !== undefined) {
    path.push({ x: k % COLS, y: Math.floor(k / COLS) });
    k = range.prev.get(k);
  }
  path.push({ x: unit.x, y: unit.y });
  return path.reverse();
}

// Tiles a unit could strike from a given position (its weapon ring,
// widened by a hill under its feet for ranged classes).
export function attackTilesFrom(unit, grid, fromX, fromY) {
  const probe = { ...unit, x: fromX, y: fromY };
  const r = rangeOf(probe, (x, y) => terrainOf(grid, x, y));
  const tiles = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const d = Math.abs(x - fromX) + Math.abs(y - fromY);
    if (d >= r.min && d <= r.max) tiles.push({ x, y });
  }
  return tiles;
}

// Enemies a unit can strike from a tile, and (for healers) wounded allies
// it can mend from the same tile. A healer may do either, not both.
export function targetsFrom(unit, grid, units, fromX, fromY) {
  const tiles = new Set(attackTilesFrom(unit, grid, fromX, fromY).map(t => t.y * COLS + t.x));
  return units.filter(u => u.alive && u.side !== unit.side && tiles.has(u.y * COLS + u.x));
}
export function healTargetsFrom(unit, grid, units, fromX, fromY) {
  if (!unit.heals) return [];
  const tiles = new Set(attackTilesFrom(unit, grid, fromX, fromY).map(t => t.y * COLS + t.x));
  return units.filter(u => u.alive && u !== unit && u.side === unit.side &&
    u.hp < u.maxHp && tiles.has(u.y * COLS + u.x));
}
