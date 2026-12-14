// main.js — Emberbanner Tactics: game state, turn flow, combat resolution
// and campaign progression. Five heroes fight three chapters of grid
// battles against an AI commander; heroes keep levels and wounds between
// chapters. Rendering lives in render.js, decisions in ai.js, maths in
// units.js, the grid in board.js.
import { MAPS, COLS, ROWS } from './maps.js';
import { HEROES, makeUnit, resetNames, combatForecast, rollStrike, gainXp } from './units.js';
import { parseGrid, terrainOf, unitAt, movementRange, pathTo, attackTilesFrom,
         targetsFrom, healTargetsFrom } from './board.js';
import { chooseEnemyAction } from './ai.js';
import { drawScene, tileCenter } from './render.js';
import { attachInput } from './input.js';
import { unlockAudio, toggleMute, sfx, startMusic } from './audio.js';

const params = new URLSearchParams(location.search);
let seed = parseInt(params.get('seed') || '0', 10) || (Math.random() * 1e9) | 0;
function rng() { // mulberry32: reproducible battles from a seed
  seed |= 0; seed = seed + 0x6D2B79F5 | 0;
  let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
}

const G = {
  phase: 'title', chapter: 0, turn: 1, grid: null, units: [], heroes: [],
  mapName: '', goal: '', selected: null, hoverUnit: null, cursor: { x: 5, y: 4 },
  mode: 'idle', moveRange: null, moveTiles: null, attackTiles: null,
  pathPreview: null, targets: null, forecast: null, pendingTarget: null,
  log: [], floaters: [], banner: null, endLines: [], allActed: false,
  endTurnBtn: { x: 872, y: 592, w: 136, h: 40 }, busy: false,
  stats: { kills: 0, heroesLost: 0, turns: 0 }, origin: null,
};
const terrainAt = (x, y) => terrainOf(G.grid, x, y);
const heroesAlive = () => G.units.filter(u => u.alive && u.side === 'player');
const foesAlive = () => G.units.filter(u => u.alive && u.side === 'enemy');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

function log(line) { G.log.push(line); if (G.log.length > 30) G.log.shift(); }
function banner(text) { G.banner = { text, until: performance.now() + 1500 }; }
function floater(unit, text, color, big = false) {
  const c = tileCenter(unit.x, unit.y);
  G.floaters.push({ px: c.px, py: c.py - 30, text, color, big, born: performance.now() });
}

// ---- campaign setup -------------------------------------------------------
function startCampaign() {
  resetNames();
  G.heroes = HEROES.map(h => makeUnit(h.cls, 'player', 0, 0, 0, h.name));
  G.stats = { kills: 0, heroesLost: 0, turns: 0 };
  loadChapter(0);
}
function loadChapter(index) {
  const map = MAPS[index];
  G.chapter = index; G.turn = 1;
  G.grid = parseGrid(map.rows);
  G.mapName = map.name; G.goal = map.goal;
  G.heroes.forEach((hero, i) => {
    hero.x = map.deploy[i][0]; hero.y = map.deploy[i][1];
    hero.alive = true; hero.acted = false;
    if (index > 0) hero.hp = Math.min(hero.maxHp, Math.max(hero.hp, Math.ceil(hero.maxHp * 0.5)) + 6);
  });
  const foes = map.enemies.map(([cls, x, y, bonus]) => makeUnit(cls, 'enemy', x, y, bonus));
  G.units = [...G.heroes, ...foes];
  G.phase = 'player'; G.mode = 'idle'; G.selected = null; G.busy = false;
  clearOverlays();
  log(map.name + ' — ' + map.goal);
  banner(map.name.split('—')[1].trim());
  sfx.phase();
}
function clearOverlays() {
  G.moveTiles = G.attackTiles = G.pathPreview = G.targets = null;
  G.forecast = null; G.pendingTarget = null; G.moveRange = null;
}

// ---- player selection and movement ---------------------------------------
function selectUnit(unit) {
  G.selected = unit; G.mode = 'selected'; G.origin = { x: unit.x, y: unit.y };
  G.moveRange = movementRange(unit, G.grid, G.units);
  G.moveTiles = G.moveRange.tiles;
  G.attackTiles = attackTilesFrom(unit, G.grid, unit.x, unit.y);
  G.targets = [...targetsFrom(unit, G.grid, G.units, unit.x, unit.y),
               ...healTargetsFrom(unit, G.grid, G.units, unit.x, unit.y)];
  G.forecast = null; G.pendingTarget = null; G.pathPreview = null;
  sfx.select();
}
function deselect() { G.selected = null; G.mode = 'idle'; clearOverlays(); }

async function moveSelectedTo(tile) {
  const unit = G.selected;
  const path = pathTo(G.moveRange, unit, tile.x, tile.y);
  G.busy = true; G.pathPreview = null;
  await animateMove(unit, path);
  G.busy = false;
  enterMovedMode(unit);
}
// After moving, the hero may strike, mend, wait (click itself), or undo.
function enterMovedMode(unit) {
  G.mode = 'moved';
  G.moveTiles = null;
  G.attackTiles = attackTilesFrom(unit, G.grid, unit.x, unit.y);
  G.targets = [...targetsFrom(unit, G.grid, G.units, unit.x, unit.y),
               ...healTargetsFrom(unit, G.grid, G.units, unit.x, unit.y)];
  G.forecast = null; G.pendingTarget = null;
  if (!G.targets.length) log(`${unit.name} — no target in range. Click ${unit.name} to wait, U to undo.`);
}
function undoMove() {
  const unit = G.selected;
  if (!unit || G.mode !== 'moved' || !G.origin) return;
  unit.x = G.origin.x; unit.y = G.origin.y;
  selectUnit(unit);
  log(`${unit.name} steps back.`);
}
function finishUnit(unit) {
  unit.acted = true;
  deselect();
  G.allActed = heroesAlive().every(h => h.acted);
  if (checkEnd()) return;
  if (G.allActed && G.phase === 'player') setTimeout(() => { if (G.phase === 'player' && !G.busy) endPlayerPhase(); }, 650);
}

function showForecast(target) {
  const unit = G.selected;
  if (!unit || !target) { G.forecast = null; return; }
  if (target.side === unit.side) {
    G.forecast = { heal: true, attacker: unit, defender: target,
                   healAmount: Math.min(unit.heals, target.maxHp - target.hp) };
  } else {
    G.forecast = { ...combatForecast(unit, target, terrainAt), attacker: unit, defender: target };
  }
}

// ---- combat ---------------------------------------------------------------
async function animateMove(unit, path) {
  sfx.move();
  for (let i = 1; i < path.length; i++) {
    const from = tileCenter(path[i - 1].x, path[i - 1].y);
    const to = tileCenter(path[i].x, path[i].y);
    const t0 = performance.now(), dur = 130;
    await new Promise(done => {
      const step = (now) => {
        const k = Math.min(1, (now - t0) / dur);
        unit.animX = from.px + (to.px - from.px) * k;
        unit.animY = from.py + (to.py - from.py) * k - Math.sin(k * Math.PI) * 7;
        if (k < 1) requestAnimationFrame(step); else done();
      };
      requestAnimationFrame(step);
    });
    unit.x = path[i].x; unit.y = path[i].y;
  }
  unit.animX = unit.animY = undefined;
}

async function strike(attacker, defender, fc) {
  const roll = rollStrike(fc, rng);
  attacker.flash = performance.now() + 120;
  await sleep(240);
  if (!roll.hit) {
    floater(defender, 'MISS', '#cfd8dc');
    const ground = terrainAt(defender.x, defender.y);
    log(`${attacker.name} misses ${defender.name}${ground.evade ? ` — the ${ground.name.toLowerCase()} hides them` : ''}.`);
    sfx.miss();
    return false;
  }
  defender.hp -= roll.dmg;
  defender.flash = performance.now() + 220;
  floater(defender, `-${roll.dmg}${roll.crit ? ' CRIT!' : ''}`, roll.crit ? '#ffd75e' : '#ff8a75', roll.crit);
  log(`${attacker.name} hits ${defender.name} for ${roll.dmg}${roll.crit ? ' — a critical blow!' : ''}.`);
  roll.crit ? sfx.crit() : sfx.hit();
  if (defender.hp <= 0) killUnit(defender, attacker);
  await sleep(340);
  return true;
}

function killUnit(unit, killer) {
  unit.hp = 0; unit.alive = false;
  floater(unit, 'FALLEN', '#e0483a', true);
  log(`${unit.name} has fallen!`);
  sfx.death();
  if (unit.side === 'enemy') G.stats.kills++;
  else G.stats.heroesLost++;
  if (killer) awardXp(killer, 30);
}
function awardXp(unit, amount) {
  const level = gainXp(unit, amount);
  if (level) {
    floater(unit, `LEVEL ${level}!`, '#ffd75e', true);
    log(`${unit.name} reaches level ${level}!`);
    sfx.level();
  }
}

async function resolveCombat(attacker, defender) {
  G.busy = true;
  const fc = combatForecast(attacker, defender, terrainAt);
  const hit = await strike(attacker, defender, fc.atk);
  if (hit) awardXp(attacker, 12);
  // Ember splash: a landed spell catches foes beside the target too.
  if (fc.splash && hit) {
    for (const near of G.units.filter(u => u.alive && u.side === defender.side && u !== defender &&
        Math.abs(u.x - defender.x) + Math.abs(u.y - defender.y) === 1)) {
      near.hp -= fc.splash; near.flash = performance.now() + 220;
      floater(near, `-${fc.splash} splash`, '#ffb84d');
      log(`Ember splash scorches ${near.name} for ${fc.splash}.`);
      if (near.hp <= 0) killUnit(near, attacker);
    }
    await sleep(300);
  }
  if (defender.alive && fc.counter) {
    const countered = await strike(defender, attacker, fc.counter);
    if (countered) awardXp(defender, 8);
    if (fc.counterDoubles && attacker.alive && defender.alive)
      await strike(defender, attacker, fc.counter);
  }
  if (fc.doubles && attacker.alive && defender.alive)
    await strike(attacker, defender, fc.atk);
  G.busy = false;
}

async function resolveHeal(healer, ally) {
  G.busy = true;
  const amount = Math.min(healer.heals, ally.maxHp - ally.hp);
  ally.hp += amount;
  floater(ally, `+${amount}`, '#7ee787', true);
  log(`${healer.name} mends ${ally.name} for ${amount} HP.`);
  sfx.heal(); awardXp(healer, 14);
  await sleep(420);
  G.busy = false;
}

// ---- phase flow -------------------------------------------------------------
function checkEnd() {
  if (!foesAlive().length) {
    const last = G.chapter === MAPS.length - 1;
    G.phase = last ? 'campaignEnd' : 'victory';
    const stars = heroesAlive().length >= 5 && G.turn <= 8 ? '★★★' :
                  heroesAlive().length >= 4 ? '★★☆' : '★☆☆';
    G.endLines = last
      ? [`The keep is yours in ${G.stats.turns + G.turn} turns of battle.`,
         `${G.stats.kills} foes routed · ${G.stats.heroesLost} heroes fallen`,
         `Campaign rating ${stars}`]
      : [`${G.mapName} cleared in ${G.turn} turns.`,
         `${heroesAlive().length} of 5 heroes still standing · rating ${stars}`,
         'Wounds are bound; levels and scars carry on.'];
    banner(last ? 'The Banner Stands!' : 'Victory!');
    sfx.win();
    return true;
  }
  if (!heroesAlive().length) {
    G.phase = 'defeat';
    G.endLines = [`${G.mapName} is lost on turn ${G.turn}.`,
                  'The vale remembers those who tried.',
                  'Regroup and take the field again.'];
    banner('Defeat');
    sfx.lose();
    return true;
  }
  return false;
}

async function endPlayerPhase() {
  if (G.phase !== 'player' || G.busy) return;
  deselect();
  G.stats.turns += 1;
  G.phase = 'enemy';
  banner('Enemy Phase');
  sfx.phase();
  await sleep(950);
  applyFortHealing('enemy');
  for (const foe of foesAlive()) {
    if (G.phase !== 'enemy') return;
    const action = chooseEnemyAction(foe, G.grid, G.units);
    if (action.dest.x !== foe.x || action.dest.y !== foe.y) {
      G.busy = true;
      await animateMove(foe, pathTo(action.range, foe, action.dest.x, action.dest.y));
      G.busy = false;
    }
    if (action.heal && action.heal.alive) await resolveHeal(foe, action.heal);
    else if (action.target && action.target.alive) await resolveCombat(foe, action.target);
    foe.acted = true;
    if (checkEnd()) return;
    await sleep(160);
  }
  G.turn += 1;
  G.phase = 'player';
  G.allActed = false;
  for (const hero of heroesAlive()) hero.acted = false;
  applyFortHealing('player');
  banner(`Player Phase · Turn ${G.turn}`);
  sfx.phase();
  log(`Turn ${G.turn} — ${foesAlive().length} foes remain.`);
}
function applyFortHealing(side) {
  for (const u of G.units.filter(u => u.alive && u.side === side)) {
    const heal = terrainAt(u.x, u.y).heal;
    if (heal && u.hp < u.maxHp) {
      const amount = Math.min(heal, u.maxHp - u.hp);
      u.hp += amount;
      floater(u, `+${amount} fort`, '#7ee787');
    }
  }
}

// ---- input intents ----------------------------------------------------------
async function onTap(tile, px, py) {
  unlockAudio(); startMusic();
  if (G.phase === 'title') { startCampaign(); return; }
  if (G.phase === 'victory') { loadChapter(G.chapter + 1); return; }
  if (G.phase === 'campaignEnd') { startCampaign(); return; }
  if (G.phase === 'defeat') { // retry the chapter with heroes restored
    for (const h of G.heroes) { h.hp = h.maxHp; }
    loadChapter(G.chapter); return;
  }
  if (G.phase !== 'player' || G.busy) return;
  const b = G.endTurnBtn;
  if (px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) { endPlayerPhase(); return; }
  if (!tile) return;
  G.cursor = tile;
  const clicked = unitAt(G.units, tile.x, tile.y);

  if (G.mode === 'idle') {
    if (clicked && clicked.side === 'player' && !clicked.acted) selectUnit(clicked);
    return;
  }
  const unit = G.selected;
  // striking or mending a highlighted target: first click previews, second commits
  if (clicked && G.targets && G.targets.includes(clicked)) {
    if (G.pendingTarget === clicked) {
      const target = clicked;
      clearOverlays();
      if (target.side === unit.side) await resolveHeal(unit, target);
      else await resolveCombat(unit, target);
      finishUnit(unit);
    } else {
      G.pendingTarget = clicked;
      showForecast(clicked);
      sfx.select();
    }
    return;
  }
  if (G.mode === 'selected') {
    if (clicked === unit) { enterMovedMode(unit); return; } // act without moving
    if (clicked && clicked.side === 'player' && !clicked.acted) { selectUnit(clicked); return; }
    const dest = G.moveTiles.find(t => t.x === tile.x && t.y === tile.y);
    if (dest && (dest.x !== unit.x || dest.y !== unit.y)) { await moveSelectedTo(dest); return; }
    deselect();
    return;
  }
  if (G.mode === 'moved') {
    if (clicked === unit) { log(`${unit.name} waits.`); finishUnit(unit); return; }
    G.pendingTarget = null; G.forecast = null;
  }
}

function onHover(tile) {
  if (!tile || G.phase !== 'player') { G.hoverUnit = null; return; }
  G.cursor = tile;
  G.hoverUnit = unitAt(G.units, tile.x, tile.y);
  if (G.selected && G.targets && G.hoverUnit && G.targets.includes(G.hoverUnit)) {
    showForecast(G.hoverUnit);
  } else if (!G.pendingTarget) {
    G.forecast = null;
  }
  if (G.mode === 'selected' && G.moveTiles) {
    const dest = G.moveTiles.find(t => t.x === tile.x && t.y === tile.y);
    G.pathPreview = dest ? pathTo(G.moveRange, G.selected, dest.x, dest.y) : null;
  } else G.pathPreview = null;
}

// ---- screenshot staging (?shot=cover|battle|preview|victory) ---------------
// Deterministic arranged boards so the entry's screenshots show the real
// game at its most complete: overlays, forecasts, turn order, end screen.
function stageShot(kind) {
  startCampaign();
  G.banner = null;
  if (kind === 'cover') { G.phase = 'title'; return; }
  if (kind === 'battle') {
    loadChapter(1);
    const [branna, tilo, wren, odal, perrin] = G.heroes;
    Object.assign(branna, { x: 5, y: 4, hp: 21 });
    Object.assign(tilo, { x: 4, y: 5, hp: 18 });
    Object.assign(wren, { x: 6, y: 5, hp: 14 });
    Object.assign(odal, { x: 5, y: 6, hp: 19 });
    Object.assign(perrin, { x: 7, y: 3, hp: 17 });
    const foes = foesAlive();
    Object.assign(foes[4], { x: 5, y: 2, hp: 12 }); // hexer
    Object.assign(foes[5], { x: 6, y: 3, hp: 27 }); // brute
    G.turn = 3;
    selectUnit(perrin);
    G.cursor = { x: 6, y: 3 };
    G.hoverUnit = foes[5];
    showForecast(foes[5]);
    log('Perrin sizes up the brute — the forecast says the counter hurts.');
    G.banner = null;
    return;
  }
  if (kind === 'preview') {
    loadChapter(2);
    const [branna, tilo, wren, odal, perrin] = G.heroes;
    Object.assign(branna, { x: 5, y: 4, hp: 24, level: 3 });
    Object.assign(tilo, { x: 4, y: 4, hp: 16, level: 3 });
    Object.assign(wren, { x: 5, y: 3, hp: 15, level: 4 });
    Object.assign(odal, { x: 6, y: 5, hp: 13, level: 3 });
    Object.assign(perrin, { x: 7, y: 4, hp: 20, level: 3 });
    const foes = foesAlive();
    Object.assign(foes[0], { x: 4, y: 2, hp: 30 });
    Object.assign(foes[1], { x: 7, y: 2, hp: 26 });
    Object.assign(foes[3], { x: 4, y: 1, hp: 15 });
    G.turn = 5;
    selectUnit(wren);
    enterMovedMode(wren);
    const brute = foes[0];
    G.pendingTarget = brute;
    showForecast(brute);
    G.cursor = { x: brute.x, y: brute.y };
    G.hoverUnit = brute;
    log('Wren\'s ember tome will splash the hexer too. Click again to strike.');
    G.banner = null;
    return;
  }
  if (kind === 'victory') {
    loadChapter(2);
    G.stats = { kills: 23, heroesLost: 1, turns: 19 };
    G.turn = 7;
    for (const foe of foesAlive()) foe.alive = false;
    checkEnd();
  }
  G.banner = null; // screenshots show the board, not the chapter banner
}

// ---- boot -------------------------------------------------------------------
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
attachInput(canvas, {
  onTap, onHover,
  onCursorMove(dx, dy) {
    unlockAudio();
    if (G.phase !== 'player') return;
    G.cursor = { x: Math.max(0, Math.min(COLS - 1, G.cursor.x + dx)),
                 y: Math.max(0, Math.min(ROWS - 1, G.cursor.y + dy)) };
    onHover(G.cursor);
  },
  onConfirm() {
    if (G.phase === 'title' || G.phase === 'victory' || G.phase === 'defeat' || G.phase === 'campaignEnd') {
      onTap(null, 0, 0); return;
    }
    const c = tileCenter(G.cursor.x, G.cursor.y);
    onTap({ ...G.cursor }, c.px, c.py);
  },
  onCancel() {
    if (G.mode === 'moved') undoMove();
    else if (G.mode === 'selected') deselect();
  },
  onEndTurn() { if (G.phase === 'player') endPlayerPhase(); },
  onNextUnit() {
    if (G.phase !== 'player' || G.busy) return;
    const ready = heroesAlive().filter(h => !h.acted && h !== G.selected);
    if (ready.length) { selectUnit(ready[0]); G.cursor = { x: ready[0].x, y: ready[0].y }; }
  },
  onMute() { unlockAudio(); log(toggleMute() ? 'Sound off.' : 'Sound on.'); },
  onUndo() { undoMove(); },
});

const shot = params.get('shot');
if (shot) stageShot(shot);
else { startCampaign(); G.phase = 'title'; }
function frame(now) {
  G.floaters = G.floaters.filter(f => now - f.born < 1150);
  drawScene(ctx, G, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
