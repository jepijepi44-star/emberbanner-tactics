// ai.js — the enemy commander. Each foe scores every tile it can reach
// against every target it could strike from there: expected damage, a
// bonus for a kill, a penalty for the counter it would eat and for ending
// its move inside several heroes' reach. Healers mend their most wounded
// ally; archers prefer to shoot from cover at maximum range.
import { movementRange, targetsFrom, healTargetsFrom, terrainOf } from './board.js';
import { combatForecast, dist } from './units.js';

export function chooseEnemyAction(unit, grid, units) {
  const terrainAt = (x, y) => terrainOf(grid, x, y);
  const range = movementRange(unit, grid, units);
  const heroes = units.filter(u => u.alive && u.side !== unit.side);
  let best = null;

  for (const tile of range.tiles) {
    const ground = terrainAt(tile.x, tile.y);
    const cover = ground.evade * 0.06 + ground.def * 1.2;

    // Healing beats fighting when an ally is badly hurt.
    for (const ally of healTargetsFrom(unit, grid, units, tile.x, tile.y)) {
      const missing = ally.maxHp - ally.hp;
      const score = Math.min(unit.heals, missing) * 1.6 + cover - tile.cost * 0.1;
      if (!best || score > best.score)
        best = { score, dest: tile, heal: ally, target: null };
    }

    for (const foe of targetsFrom(unit, grid, units, tile.x, tile.y)) {
      const ghost = { ...unit, x: tile.x, y: tile.y };
      const fc = combatForecast(ghost, foe, terrainAt);
      const strikes = fc.doubles ? 2 : 1;
      let expected = fc.atk.dmg * (fc.atk.hit / 100) * strikes;
      if (fc.splash) expected += fc.splash * 0.7; // neighbours may burn too
      let score = expected * 2 + cover - tile.cost * 0.1;
      if (expected >= foe.hp) score += 14;                    // finish them
      if (foe.heals) score += 4;                              // kill the medic
      if (fc.counter) score -= fc.counter.dmg * (fc.counter.hit / 100) * 1.1;
      score -= exposureAt(tile, heroes) * 0.55;               // don't overextend
      if (unit.maxR > 1) score += Math.min(3, dist(tile, foe)) * 0.4;
      if (!best || score > best.score)
        best = { score, dest: tile, target: foe, heal: null };
    }
  }
  if (best && best.score > 0.5) return { ...best, range };

  // Nothing worth striking: advance on the nearest hero, favouring cover,
  // and stop at a respectful distance if the weapon is ranged.
  let advance = null;
  for (const tile of range.tiles) {
    const nearest = Math.min(...heroes.map(h => dist(tile, h)));
    const want = unit.maxR > 1 ? Math.abs(nearest - unit.maxR) : nearest;
    const ground = terrainAt(tile.x, tile.y);
    const score = -want * 2 + ground.evade * 0.05 + ground.def - tile.cost * 0.05;
    if (!advance || score > advance.score) advance = { score, dest: tile };
  }
  return { dest: advance.dest, target: null, heal: null, range };
}

// Rough count of heroes who could reach and hit this tile next phase.
function exposureAt(tile, heroes) {
  let n = 0;
  for (const h of heroes) if (dist(tile, h) <= h.mov + h.maxR) n++;
  return n;
}
