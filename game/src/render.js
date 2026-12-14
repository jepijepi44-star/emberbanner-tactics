// render.js — every pixel: terrain, unit silhouettes, range overlays,
// the side panel with unit cards and damage forecasts, banners and the
// title / victory / defeat screens. Reads state, never changes it.
import { COLS, ROWS } from './maps.js';
import { terrainOf } from './board.js';

export const W = 1024, H = 640, TILE = 64, OX = 16, OY = 64;
export const PANEL_X = 800, PANEL_W = 208;
export const tileCenter = (x, y) => ({ px: OX + x * TILE + TILE / 2, py: OY + y * TILE + TILE / 2 });
export function pixelToTile(px, py) {
  const x = Math.floor((px - OX) / TILE), y = Math.floor((py - OY) / TILE);
  return (x >= 0 && y >= 0 && x < COLS && y < ROWS) ? { x, y } : null;
}

const INK = '#f3e9d2', DIM = '#b8a888', PANEL = '#241c14', EDGE = '#57462c';
const PLAYER = '#2e7f9e', PLAYER_HI = '#57c4e5', ENEMY = '#a63a2e', ENEMY_HI = '#e06a4e';

export function drawScene(ctx, G, now) {
  ctx.fillStyle = '#171209'; ctx.fillRect(0, 0, W, H);
  drawHeader(ctx, G);
  drawBoard(ctx, G, now);
  drawPanel(ctx, G);
  drawFooter(ctx, G);
  if (G.banner && now < G.banner.until) drawBanner(ctx, G.banner.text, now, G.banner.until);
  if (G.phase === 'title') drawTitle(ctx, G, now);
  if (G.phase === 'victory' || G.phase === 'defeat' || G.phase === 'campaignEnd') drawEndScreen(ctx, G);
}

function drawHeader(ctx, G) {
  ctx.fillStyle = PANEL; ctx.fillRect(0, 0, W, 56);
  ctx.fillStyle = EDGE; ctx.fillRect(0, 55, W, 1);
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#e8b34b'; ctx.font = 'bold 24px Georgia, serif'; ctx.textAlign = 'left';
  ctx.fillText('⚑ Emberbanner Tactics', 16, 29);
  ctx.font = '16px Georgia, serif'; ctx.fillStyle = INK; ctx.textAlign = 'center';
  ctx.fillText(G.mapName || '', 500, 29);
  ctx.textAlign = 'right'; ctx.font = 'bold 17px Georgia, serif';
  const phaseText = G.phase === 'player' ? `Player Phase · Turn ${G.turn}`
    : G.phase === 'enemy' ? `Enemy Phase · Turn ${G.turn}` : '';
  ctx.fillStyle = G.phase === 'enemy' ? ENEMY_HI : PLAYER_HI;
  ctx.fillText(phaseText, 1008, 29);
}

const TILE_COLORS = {
  '.': ['#7d9b52', '#75934c'], 'r': ['#b49b6d', '#ab9264'], 'f': ['#4d7038', '#456636'],
  'h': ['#9a8a5e', '#918257'], '~': ['#2e6b8a', '#2a6280'], '=': ['#8a6b42', '#80633c'],
  'F': ['#8d8578', '#847c6e'],
};
function drawBoard(ctx, G, now) {
  if (!G.grid) return;
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const ch = G.grid[y][x], px = OX + x * TILE, py = OY + y * TILE;
    ctx.fillStyle = TILE_COLORS[ch][(x + y) % 2];
    ctx.fillRect(px, py, TILE, TILE);
    drawTerrainDetail(ctx, ch, px, py, x, y, now);
  }
  // movement + attack overlays sit under the units, translucent so the
  // board stays readable through them
  if (G.moveTiles) for (const t of G.moveTiles) {
    ctx.fillStyle = 'rgba(70,150,255,0.34)';
    ctx.fillRect(OX + t.x * TILE + 1, OY + t.y * TILE + 1, TILE - 2, TILE - 2);
  }
  if (G.attackTiles) for (const t of G.attackTiles) {
    ctx.fillStyle = 'rgba(255,70,50,0.30)';
    ctx.fillRect(OX + t.x * TILE + 1, OY + t.y * TILE + 1, TILE - 2, TILE - 2);
  }
  if (G.pathPreview) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (const p of G.pathPreview) {
      const c = tileCenter(p.x, p.y);
      ctx.beginPath(); ctx.arc(c.px, c.py, 4, 0, 6.29); ctx.fill();
    }
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.16)'; ctx.lineWidth = 1;
  for (let x = 0; x <= COLS; x++) { ctx.beginPath(); ctx.moveTo(OX + x * TILE, OY); ctx.lineTo(OX + x * TILE, OY + ROWS * TILE); ctx.stroke(); }
  for (let y = 0; y <= ROWS; y++) { ctx.beginPath(); ctx.moveTo(OX, OY + y * TILE); ctx.lineTo(OX + COLS * TILE, OY + y * TILE); ctx.stroke(); }

  const sorted = [...G.units].filter(u => u.alive).sort((a, b) => a.y - b.y);
  for (const u of sorted) drawUnit(ctx, G, u, now);

  if (G.cursor && (G.phase === 'player')) {
    const px = OX + G.cursor.x * TILE, py = OY + G.cursor.y * TILE;
    ctx.strokeStyle = '#ffd75e'; ctx.lineWidth = 3;
    const L = 14;
    for (const [cx, cy, dx, dy] of [[px, py, 1, 1], [px + TILE, py, -1, 1], [px, py + TILE, 1, -1], [px + TILE, py + TILE, -1, -1]]) {
      ctx.beginPath(); ctx.moveTo(cx + dx * L, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + dy * L); ctx.stroke();
    }
  }
  for (const f of G.floaters) {
    const age = (now - f.born) / 1100;
    if (age > 1) continue;
    ctx.globalAlpha = 1 - age;
    ctx.font = `bold ${f.big ? 26 : 20}px Georgia, serif`; ctx.textAlign = 'center';
    ctx.fillStyle = f.color; ctx.strokeStyle = 'rgba(0,0,0,0.7)'; ctx.lineWidth = 3;
    const fy = f.py - age * 44;
    ctx.strokeText(f.text, f.px, fy); ctx.fillText(f.text, f.px, fy);
    ctx.globalAlpha = 1;
  }
}

function drawTerrainDetail(ctx, ch, px, py, x, y, now) {
  const seed = (x * 37 + y * 91) % 13;
  if (ch === 'f') { // pine trees
    for (const [ox, oy, s] of [[18, 40, 1], [42, 34, 0.8], [30, 50, 0.65]]) {
      ctx.fillStyle = '#5d4226'; ctx.fillRect(px + ox - 2, py + oy, 4, 8);
      ctx.fillStyle = '#2f5527';
      ctx.beginPath();
      ctx.moveTo(px + ox, py + oy - 26 * s); ctx.lineTo(px + ox - 12 * s, py + oy + 2);
      ctx.lineTo(px + ox + 12 * s, py + oy + 2); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#3a6a30';
      ctx.beginPath();
      ctx.moveTo(px + ox, py + oy - 32 * s); ctx.lineTo(px + ox - 8 * s, py + oy - 10 * s);
      ctx.lineTo(px + ox + 8 * s, py + oy - 10 * s); ctx.closePath(); ctx.fill();
    }
  } else if (ch === 'h') { // rocky rise
    ctx.fillStyle = '#7c6f4e';
    ctx.beginPath(); ctx.moveTo(px + 8, py + 52); ctx.lineTo(px + 32, py + 16);
    ctx.lineTo(px + 56, py + 52); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#a5946a';
    ctx.beginPath(); ctx.moveTo(px + 32, py + 16); ctx.lineTo(px + 42, py + 34);
    ctx.lineTo(px + 24, py + 36); ctx.closePath(); ctx.fill();
  } else if (ch === '~') { // drifting current lines
    ctx.strokeStyle = 'rgba(190,230,255,0.5)'; ctx.lineWidth = 2;
    const drift = ((now / 40 + seed * 7) % 32);
    for (const oy of [18, 38]) {
      ctx.beginPath();
      ctx.moveTo(px + 6 + drift - 16, py + oy);
      ctx.quadraticCurveTo(px + 22 + drift - 16, py + oy - 5, px + 38 + drift - 16, py + oy);
      ctx.stroke();
    }
  } else if (ch === '=') { // bridge planks
    ctx.fillStyle = '#6e5433';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 2, py + 6 + i * 15, TILE - 4, 9);
    ctx.fillStyle = '#543f24'; ctx.fillRect(px, py, 5, TILE); ctx.fillRect(px + TILE - 5, py, 5, TILE);
  } else if (ch === 'F') { // fort walls + banner
    ctx.fillStyle = '#6f675a'; ctx.fillRect(px + 6, py + 22, TILE - 12, 34);
    ctx.fillStyle = '#7d7567';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 6 + i * 14, py + 14, 9, 10);
    ctx.fillStyle = '#3d352a'; ctx.fillRect(px + 26, py + 36, 12, 20);
    ctx.fillStyle = '#c9a227'; ctx.fillRect(px + 30, py + 2, 2, 14);
    ctx.beginPath(); ctx.moveTo(px + 32, py + 2); ctx.lineTo(px + 46, py + 6);
    ctx.lineTo(px + 32, py + 11); ctx.closePath(); ctx.fill();
  } else if (seed === 0) { // grass tuft
    ctx.strokeStyle = 'rgba(60,90,40,0.8)'; ctx.lineWidth = 2;
    for (const ox of [20, 26, 32]) {
      ctx.beginPath(); ctx.moveTo(px + ox, py + 48); ctx.lineTo(px + ox - 3, py + 36); ctx.stroke();
    }
  }
}

// One silhouette per class: shield, lance, bow, staff, cross — readable
// at a glance even when the screenshot is shrunk to a thumbnail.
function drawUnit(ctx, G, u, now) {
  const c = tileCenter(u.x, u.y);
  const px = u.animX ?? c.px, py = (u.animY ?? c.py) + Math.sin(now / 480 + u.bobSeed) * 1.6;
  const main = u.side === 'player' ? PLAYER : ENEMY;
  const hi = u.side === 'player' ? PLAYER_HI : ENEMY_HI;
  const spent = u.acted && u.side === 'player' && G.phase === 'player';

  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath(); ctx.ellipse(px, py + 22, 17, 6, 0, 0, 6.29); ctx.fill();

  if (G.selected === u) {
    ctx.strokeStyle = '#ffd75e'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(px, py + 20, 21 + Math.sin(now / 200) * 2, 8, 0, 0, 6.29); ctx.stroke();
  }
  if (G.targets && G.targets.includes(u)) {
    ctx.strokeStyle = u.side === 'player' ? '#7ee787' : '#ff5040'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(px, py - 2, 24 + Math.sin(now / 160) * 2.5, 0, 6.29); ctx.stroke();
  }

  ctx.save();
  if (spent) ctx.globalAlpha = 0.55;
  const flash = u.flash > now;
  const body = flash ? '#ffffff' : main, trim = flash ? '#ffd75e' : hi;

  // legs + torso
  ctx.fillStyle = '#33302e';
  ctx.fillRect(px - 9, py + 8, 7, 14); ctx.fillRect(px + 2, py + 8, 7, 14);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(px - 12, py + 12); ctx.lineTo(px - 9, py - 12); ctx.lineTo(px + 9, py - 12);
  ctx.lineTo(px + 12, py + 12); ctx.closePath(); ctx.fill();
  ctx.fillStyle = trim; ctx.fillRect(px - 9, py - 2, 18, 4); // belt/sash
  // head + helm or hood
  ctx.fillStyle = '#e8c39a';
  ctx.beginPath(); ctx.arc(px, py - 19, 8, 0, 6.29); ctx.fill();
  drawHeadgear(ctx, u.cls, px, py, body, trim);
  drawWeapon(ctx, u.cls, px, py, trim);
  ctx.restore();

  // health bar with numbers, the tactical readout that matters most
  const bw = 40, bx = px - bw / 2, by = py + 26;
  ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(bx - 1, by - 1, bw + 2, 8);
  const frac = Math.max(0, u.hp / u.maxHp);
  ctx.fillStyle = frac > 0.5 ? '#58c14e' : frac > 0.25 ? '#e8b34b' : '#e0483a';
  ctx.fillRect(bx, by, bw * frac, 6);
  ctx.font = 'bold 11px Georgia, serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
  ctx.fillText(`${u.hp}`, px, by + 3.5);
}

function drawHeadgear(ctx, cls, px, py, body, trim) {
  ctx.fillStyle = body;
  if (cls === 'knight' || cls === 'warlord' || cls === 'brute') {
    ctx.beginPath(); ctx.arc(px, py - 21, 9, Math.PI, 0); ctx.fill(); // helm dome
    ctx.fillStyle = trim; ctx.fillRect(px - 1.5, py - 34, 3, 8);      // plume
    if (cls === 'warlord') { ctx.fillRect(px - 11, py - 30, 4, 9); ctx.fillRect(px + 7, py - 30, 4, 9); }
  } else if (cls === 'mage' || cls === 'hexer' || cls === 'cleric' || cls === 'mender') {
    ctx.beginPath(); // pointed hood
    ctx.moveTo(px - 9, py - 14); ctx.lineTo(px + 2, py - 36); ctx.lineTo(px + 9, py - 14);
    ctx.closePath(); ctx.fill();
  } else {
    ctx.beginPath(); ctx.arc(px, py - 22, 8.5, Math.PI, 0); ctx.fill(); // cap
    ctx.fillStyle = trim; ctx.fillRect(px - 9, py - 23, 18, 3);
  }
}

function drawWeapon(ctx, cls, px, py, trim) {
  ctx.lineWidth = 3; ctx.strokeStyle = '#d9d9d9'; ctx.fillStyle = trim;
  if (cls === 'knight' || cls === 'raider' || cls === 'warlord') {
    // shield on the left arm, blade raised on the right
    ctx.fillStyle = trim;
    ctx.beginPath();
    ctx.moveTo(px - 20, py - 10); ctx.lineTo(px - 8, py - 10); ctx.lineTo(px - 8, py + 4);
    ctx.lineTo(px - 14, py + 12); ctx.lineTo(px - 20, py + 4); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#e8e8e8';
    ctx.beginPath(); ctx.moveTo(px + 12, py + 2); ctx.lineTo(px + 22, py - 20); ctx.stroke();
  } else if (cls === 'lancer') {
    ctx.strokeStyle = '#8a6b42';
    ctx.beginPath(); ctx.moveTo(px + 8, py + 14); ctx.lineTo(px + 24, py - 26); ctx.stroke();
    ctx.fillStyle = '#e8e8e8';
    ctx.beginPath(); ctx.moveTo(px + 24, py - 32); ctx.lineTo(px + 19, py - 22);
    ctx.lineTo(px + 27, py - 21); ctx.closePath(); ctx.fill();
    ctx.fillStyle = trim; // pennant
    ctx.beginPath(); ctx.moveTo(px + 23, py - 26); ctx.lineTo(px + 12, py - 21);
    ctx.lineTo(px + 22, py - 17); ctx.closePath(); ctx.fill();
  } else if (cls === 'archer' || cls === 'bowman') {
    ctx.strokeStyle = '#7a5a34'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(px + 14, py - 6, 16, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(px + 14 + 16 * Math.cos(-1.25), py - 6 + 16 * Math.sin(-1.25));
    ctx.lineTo(px + 14 + 16 * Math.cos(1.25), py - 6 + 16 * Math.sin(1.25)); ctx.stroke();
  } else if (cls === 'mage' || cls === 'hexer') {
    ctx.strokeStyle = '#6e5433';
    ctx.beginPath(); ctx.moveTo(px + 14, py + 12); ctx.lineTo(px + 18, py - 22); ctx.stroke();
    ctx.fillStyle = cls === 'mage' ? '#ffb84d' : '#b46ae0';
    ctx.beginPath(); ctx.arc(px + 18, py - 27, 6, 0, 6.29); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath(); ctx.arc(px + 16, py - 29, 2, 0, 6.29); ctx.fill();
  } else if (cls === 'cleric' || cls === 'mender') {
    ctx.strokeStyle = '#c9b896';
    ctx.beginPath(); ctx.moveTo(px + 14, py + 12); ctx.lineTo(px + 16, py - 20); ctx.stroke();
    ctx.fillStyle = '#ffd75e';
    ctx.fillRect(px + 14.5, py - 30, 3, 13); ctx.fillRect(px + 10, py - 26, 12, 3);
  } else if (cls === 'brute') {
    ctx.strokeStyle = '#6e5433'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(px + 10, py + 8); ctx.lineTo(px + 20, py - 16); ctx.stroke();
    ctx.fillStyle = '#55504a'; ctx.fillRect(px + 13, py - 28, 15, 13);
  }
}

function drawPanel(ctx, G) {
  ctx.fillStyle = PANEL; ctx.fillRect(PANEL_X - 8, 64, PANEL_W + 16, ROWS * TILE);
  ctx.strokeStyle = EDGE; ctx.lineWidth = 1;
  ctx.strokeRect(PANEL_X - 8.5, 63.5, PANEL_W + 16, ROWS * TILE + 1);
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  let y = 88;
  const focus = G.hoverUnit || G.selected;
  if (focus) y = drawUnitCard(ctx, focus, G, y);
  else {
    ctx.fillStyle = DIM; ctx.font = '15px Georgia, serif';
    wrapText(ctx, G.goal || 'Select a hero to move. Blue tiles are movement, red tiles are weapon range.', PANEL_X, y, PANEL_W, 20);
    y += 92;
  }
  if (G.forecast) y = drawForecast(ctx, G.forecast, y + 6);
  if (G.cursor && G.grid) {
    const t = terrainOf(G.grid, G.cursor.x, G.cursor.y);
    ctx.fillStyle = DIM; ctx.font = '14px Georgia, serif';
    const bits = [t.name];
    if (t.evade) bits.push(`+${t.evade} evade`);
    if (t.def) bits.push(`+${t.def} def`);
    if (t.rangeBonus) bits.push('+1 range');
    if (t.heal) bits.push(`heals ${t.heal}`);
    ctx.fillText(bits.join(' · '), PANEL_X, 556);
  }
  // army strength pips: the state of the battle at a glance
  const heroes = G.units.filter(u => u.alive && u.side === 'player').length;
  const foes = G.units.filter(u => u.alive && u.side === 'enemy').length;
  ctx.font = 'bold 15px Georgia, serif';
  ctx.fillStyle = PLAYER_HI; ctx.fillText(`Heroes ${heroes}`, PANEL_X, 524);
  ctx.fillStyle = ENEMY_HI; ctx.textAlign = 'right';
  ctx.fillText(`Foes ${foes}`, PANEL_X + PANEL_W, 524); ctx.textAlign = 'left';
}

function drawUnitCard(ctx, u, G, y) {
  ctx.fillStyle = u.side === 'player' ? PLAYER_HI : ENEMY_HI;
  ctx.font = 'bold 19px Georgia, serif';
  ctx.fillText(u.name, PANEL_X, y); y += 24;
  ctx.fillStyle = INK; ctx.font = '15px Georgia, serif';
  ctx.fillText(`${u.label} · Lv ${u.level}`, PANEL_X, y); y += 22;
  ctx.fillText(`HP ${u.hp}/${u.maxHp}`, PANEL_X, y);
  ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(PANEL_X + 78, y - 6, 120, 11);
  ctx.fillStyle = u.hp / u.maxHp > 0.5 ? '#58c14e' : u.hp / u.maxHp > 0.25 ? '#e8b34b' : '#e0483a';
  ctx.fillRect(PANEL_X + 79, y - 5, 118 * Math.max(0, u.hp / u.maxHp), 9);
  y += 24;
  ctx.fillStyle = INK;
  ctx.fillText(`Atk ${u.atk}   Def ${u.def}   Spd ${u.spd}`, PANEL_X, y); y += 22;
  ctx.fillText(`Move ${u.mov}   Range ${u.minR}–${u.maxR}`, PANEL_X, y); y += 22;
  ctx.fillStyle = DIM; ctx.font = 'italic 14px Georgia, serif';
  ctx.fillText(u.weapon + (u.splash ? ' · splash' : u.heals ? ` · heals ${u.heals}` : ''), PANEL_X, y); y += 20;
  if (u.side === 'player') {
    ctx.fillStyle = DIM; ctx.font = '13px Georgia, serif';
    ctx.fillText(`XP ${u.xp}/100`, PANEL_X, y);
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(PANEL_X + 62, y - 5, 136, 9);
    ctx.fillStyle = '#e8b34b'; ctx.fillRect(PANEL_X + 63, y - 4, 134 * u.xp / 100, 7);
    y += 20;
  }
  return y;
}

// The damage preview: what you deal, what comes back, and why a shot
// might miss — shown before the player commits to the attack.
function drawForecast(ctx, fc, y) {
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(PANEL_X - 4, y - 16, PANEL_W + 8, fc.counter ? 118 : 92);
  ctx.strokeStyle = EDGE; ctx.strokeRect(PANEL_X - 4.5, y - 16.5, PANEL_W + 8, fc.counter ? 118 : 92);
  ctx.font = 'bold 16px Georgia, serif'; ctx.fillStyle = '#ffd75e';
  ctx.fillText(fc.heal ? 'Mend' : 'Combat forecast', PANEL_X, y); y += 24;
  ctx.font = '15px Georgia, serif'; ctx.fillStyle = INK;
  if (fc.heal) {
    ctx.fillText(`${fc.attacker.name} restores`, PANEL_X, y); y += 21;
    ctx.fillText(`${fc.healAmount} HP to ${fc.defender.name}`, PANEL_X, y); y += 21;
    ctx.fillStyle = DIM; ctx.fillText('Click again to confirm', PANEL_X, y);
    return y + 24;
  }
  const times = fc.doubles ? ' ×2' : '';
  ctx.fillText(`${fc.attacker.name} → ${fc.defender.name}`, PANEL_X, y); y += 21;
  ctx.fillText(`Damage ${fc.atk.dmg}${times} · Hit ${fc.atk.hit}%`, PANEL_X, y); y += 21;
  ctx.fillStyle = DIM;
  ctx.fillText(`Crit ${fc.atk.crit}%${fc.splash ? ` · splash ${fc.splash}` : ''}`, PANEL_X, y); y += 21;
  if (fc.counter) {
    ctx.fillStyle = ENEMY_HI;
    ctx.fillText(`Counter ${fc.counter.dmg}${fc.counterDoubles ? ' ×2' : ''} · Hit ${fc.counter.hit}%`, PANEL_X, y);
  } else {
    ctx.fillStyle = '#7ee787'; ctx.fillText('No counterattack', PANEL_X, y);
  }
  return y + 26;
}

function drawFooter(ctx, G) {
  ctx.fillStyle = PANEL; ctx.fillRect(0, 584, W, 56);
  ctx.fillStyle = EDGE; ctx.fillRect(0, 584, W, 1);
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.font = '15px Georgia, serif'; ctx.fillStyle = INK;
  const lines = G.log.slice(-2);
  lines.forEach((line, i) => ctx.fillText(line, 16, 600 + i * 21));
  if (G.phase === 'player') {
    // End Turn button (also the E key)
    const b = G.endTurnBtn;
    ctx.fillStyle = G.allActed ? '#8a5a1d' : '#4a3a20';
    ctx.strokeStyle = '#e8b34b'; ctx.lineWidth = 1.5;
    roundRect(ctx, b.x, b.y, b.w, b.h, 8); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffd75e'; ctx.font = 'bold 16px Georgia, serif'; ctx.textAlign = 'center';
    ctx.fillText('End Turn ⏎', b.x + b.w / 2, b.y + b.h / 2 + 1);
    ctx.textAlign = 'left';
  }
}

function drawBanner(ctx, text, now, until) {
  const remain = until - now, total = 1500;
  const a = Math.min(1, remain / 350, (total - remain) / 250 + 0.2);
  ctx.globalAlpha = Math.max(0, Math.min(1, a));
  ctx.fillStyle = 'rgba(10,6,2,0.72)'; ctx.fillRect(0, 268, W, 84);
  ctx.fillStyle = '#e8b34b'; ctx.fillRect(0, 268, W, 2); ctx.fillRect(0, 350, W, 2);
  ctx.font = 'bold 44px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = INK; ctx.fillText(text, W / 2, 311);
  ctx.globalAlpha = 1;
}

function drawTitle(ctx, G, now) {
  ctx.fillStyle = 'rgba(12,8,4,0.82)'; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#e8b34b'; ctx.font = '64px Georgia, serif';
  ctx.fillText('⚑', W / 2, 128);
  ctx.font = 'bold 58px Georgia, serif'; ctx.fillStyle = INK;
  ctx.fillText('Emberbanner Tactics', W / 2, 196);
  ctx.font = 'italic 20px Georgia, serif'; ctx.fillStyle = DIM;
  ctx.fillText('Five heroes. Three battlefields. One banner still standing.', W / 2, 240);
  ctx.font = '17px Georgia, serif'; ctx.fillStyle = INK;
  const lines = [
    'Click a hero — blue tiles are movement, red tiles are weapon range.',
    'Hover a foe for the damage forecast, click to strike. Mind the counter.',
    'Forests hide you, hills extend bows, forts mend wounds. Clerics heal.',
    'Keys: arrows move the cursor · Enter select · Tab next hero · E end turn · Esc cancel',
  ];
  lines.forEach((l, i) => ctx.fillText(l, W / 2, 300 + i * 30));
  const pulse = 0.75 + Math.sin(now / 320) * 0.25;
  ctx.globalAlpha = pulse;
  ctx.font = 'bold 26px Georgia, serif'; ctx.fillStyle = '#ffd75e';
  ctx.fillText('Click or press Enter to begin the campaign', W / 2, 478);
  ctx.globalAlpha = 1;
  ctx.font = '14px Georgia, serif'; ctx.fillStyle = DIM;
  ctx.fillText('M mute · heroes keep levels and wounds between chapters', W / 2, 528);
}

function drawEndScreen(ctx, G) {
  ctx.fillStyle = 'rgba(12,8,4,0.84)'; ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const win = G.phase !== 'defeat';
  ctx.font = 'bold 54px Georgia, serif';
  ctx.fillStyle = win ? '#ffd75e' : ENEMY_HI;
  ctx.fillText(G.phase === 'campaignEnd' ? 'The Banner Stands!' :
               win ? 'Victory!' : 'The Banner Falls', W / 2, 190);
  ctx.font = '19px Georgia, serif'; ctx.fillStyle = INK;
  const lines = G.endLines || [];
  lines.forEach((l, i) => ctx.fillText(l, W / 2, 258 + i * 32));
  ctx.font = 'bold 24px Georgia, serif'; ctx.fillStyle = '#ffd75e';
  ctx.fillText(G.phase === 'victory' ? 'Click to march to the next chapter' :
               G.phase === 'campaignEnd' ? 'Click to play the campaign again' :
               'Click to try this chapter again', W / 2, 470);
}

function wrapText(ctx, text, x, y, maxW, lineH) {
  const words = text.split(' '); let line = '', yy = y;
  for (const w of words) {
    if (ctx.measureText(line + w).width > maxW && line) { ctx.fillText(line, x, yy); yy += lineH; line = ''; }
    line += w + ' ';
  }
  if (line) ctx.fillText(line, x, yy);
  return yy;
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
