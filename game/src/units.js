// units.js — unit classes, hero roster, and the combat maths.
// Every class has a distinct silhouette, weapon range and battlefield job,
// so positioning and combined arms decide a fight, not raw numbers alone.

export const CLASSES = {
  knight:  { label: 'Knight',  hp: 26, atk: 9,  def: 6, spd: 5, mov: 4, minR: 1, maxR: 1, weapon: 'Oathblade' },
  lancer:  { label: 'Lancer',  hp: 22, atk: 10, def: 4, spd: 8, mov: 6, minR: 1, maxR: 1, weapon: 'Ash Lance' },
  archer:  { label: 'Archer',  hp: 18, atk: 9,  def: 3, spd: 7, mov: 5, minR: 2, maxR: 3, weapon: 'Yew Longbow' },
  mage:    { label: 'Mage',    hp: 17, atk: 11, def: 2, spd: 6, mov: 4, minR: 1, maxR: 2, weapon: 'Ember Tome', splash: true },
  cleric:  { label: 'Cleric',  hp: 19, atk: 6,  def: 3, spd: 6, mov: 5, minR: 1, maxR: 2, weapon: 'Dawn Staff', heals: 12 },
  raider:  { label: 'Raider',  hp: 21, atk: 8,  def: 3, spd: 7, mov: 5, minR: 1, maxR: 1, weapon: 'Notched Axe' },
  bowman:  { label: 'Bowman',  hp: 17, atk: 8,  def: 2, spd: 6, mov: 4, minR: 2, maxR: 3, weapon: 'Short Bow' },
  hexer:   { label: 'Hexer',   hp: 16, atk: 10, def: 1, spd: 6, mov: 4, minR: 1, maxR: 2, weapon: 'Cinder Hex', splash: true },
  brute:   { label: 'Brute',   hp: 32, atk: 11, def: 5, spd: 3, mov: 4, minR: 1, maxR: 1, weapon: 'War Maul' },
  mender:  { label: 'Mender',  hp: 17, atk: 5,  def: 2, spd: 6, mov: 5, minR: 1, maxR: 2, weapon: 'Moss Charm', heals: 11 },
  warlord: { label: 'Warlord', hp: 38, atk: 13, def: 7, spd: 6, mov: 5, minR: 1, maxR: 1, weapon: 'Bannerbreaker' },
};

// The player's five heroes keep their names, levels and wounds between maps.
export const HEROES = [
  { cls: 'knight', name: 'Ser Branna' },
  { cls: 'archer', name: 'Tilo' },
  { cls: 'mage',   name: 'Wren' },
  { cls: 'cleric', name: 'Sister Odal' },
  { cls: 'lancer', name: 'Perrin' },
];

const ENEMY_NAMES = {
  raider: ['Gash', 'Mott', 'Vex', 'Rull', 'Skar'], bowman: ['Fen', 'Ivo', 'Pell'],
  hexer: ['Mother Cind'], brute: ['Hulda', 'Bramm'], mender: ['Old Sef'],
  warlord: ['Karv the Bannerbreaker'],
};

let nextId = 1;
export function makeUnit(cls, side, x, y, levelBonus = 0, name = null) {
  const c = CLASSES[cls];
  const lvl = 1 + levelBonus;
  const grow = levelBonus; // enemies scale gently per chapter
  return {
    id: nextId++, cls, side, x, y, name: name || pickEnemyName(cls),
    level: lvl, xp: 0,
    maxHp: c.hp + grow * 3, hp: c.hp + grow * 3,
    atk: c.atk + grow, def: c.def + Math.floor(grow / 2), spd: c.spd,
    mov: c.mov, minR: c.minR, maxR: c.maxR,
    weapon: c.weapon, label: c.label, splash: !!c.splash, heals: c.heals || 0,
    acted: false, alive: true, flash: 0, bobSeed: Math.random() * 6.28,
  };
}
const nameUse = {};
function pickEnemyName(cls) {
  const pool = ENEMY_NAMES[cls] || ['Foe'];
  const i = nameUse[cls] || 0; nameUse[cls] = i + 1;
  return pool[i % pool.length];
}
export function resetNames() { for (const k in nameUse) delete nameUse[k]; }

// Effective attack range: standing on a hill extends ranged weapons by 1.
export function rangeOf(unit, terrainAt) {
  const bonus = unit.maxR > 1 ? terrainAt(unit.x, unit.y).rangeBonus : 0;
  return { min: unit.minR, max: unit.maxR + bonus };
}
export function dist(a, b) { return Math.abs(a.x - b.x) + Math.abs(a.y - b.y); }
export function canHit(attacker, defender, terrainAt) {
  const r = rangeOf(attacker, terrainAt), d = dist(attacker, defender);
  return d >= r.min && d <= r.max;
}

// One strike's forecast: damage if it lands, hit chance, crit chance.
// Terrain under the defender adds defence and evasion; speed adds accuracy.
export function strikeForecast(attacker, defender, terrainAt) {
  const ground = terrainAt(defender.x, defender.y);
  const dmg = Math.max(1, attacker.atk - defender.def - ground.def);
  const hit = clamp(88 + (attacker.spd - defender.spd) * 2 - ground.evade, 35, 100);
  const crit = clamp(5 + Math.max(0, attacker.spd - defender.spd), 0, 30);
  return { dmg, hit, crit };
}

// Full exchange preview shown before the player commits: the attack, the
// defender's counter if the range allows it, and a follow-up strike when
// one side is at least 4 speed faster (the classic doubling rule).
export function combatForecast(attacker, defender, terrainAt) {
  const atk = strikeForecast(attacker, defender, terrainAt);
  const doubles = attacker.spd - defender.spd >= 4;
  const counter = canHit(defender, attacker, terrainAt)
    ? strikeForecast(defender, attacker, terrainAt) : null;
  const counterDoubles = !!counter && defender.spd - attacker.spd >= 4;
  return { atk, doubles, counter, counterDoubles,
           splash: attacker.splash ? Math.ceil(atk.dmg / 2) : 0 };
}

export function rollStrike(fc, rng) {
  if (rng() * 100 >= fc.hit) return { hit: false, dmg: 0, crit: false };
  const crit = rng() * 100 < fc.crit;
  return { hit: true, crit, dmg: crit ? Math.ceil(fc.dmg * 1.5) : fc.dmg };
}

// XP: landing a blow teaches a little, a kill teaches a lot. Level-ups
// raise stats deterministically so a campaign run is reproducible.
export function gainXp(unit, amount) {
  if (unit.side !== 'player') return null;
  unit.xp += amount;
  if (unit.xp < 100) return null;
  unit.xp -= 100; unit.level += 1;
  unit.maxHp += 2; unit.hp = Math.min(unit.maxHp, unit.hp + 4);
  unit.atk += 1; if (unit.level % 2 === 0) unit.def += 1;
  if (unit.level % 3 === 0) unit.spd += 1;
  return unit.level;
}

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
