// Canvas renderer: the ash-choked battlefield, unit tokens, movement and
// attack overlays, the turn-order rail, unit cards, combat log and screens.
// Logical size is 1280×720; main.js scales the canvas to fit the window.

import { COLS, ROWS, TERRAIN, CLASSES } from './config.js';
import { terrainAt, unitAt, key } from './board.js';

export const VIEW = { w: 1280, h: 720 };
export const BOARD = { x: 24, y: 92, tile: 64 };
export const PANEL = { x: 816, w: 440 };

const INK = '#f3e9d2';
const DIM = '#b8ab90';
const GOLD = '#e8b34b';
const HERO = '#57b8e8';
const FOE = '#e85d4b';

export const tileCenter = (x, y) => ({
  x: BOARD.x + x * BOARD.tile + BOARD.tile / 2,
  y: BOARD.y + y * BOARD.tile + BOARD.tile / 2,
});

export function tileAtPixel(px, py) {
  const x = Math.floor((px - BOARD.x) / BOARD.tile);
  const y = Math.floor((py - BOARD.y) / BOARD.tile);
  return x >= 0 && y >= 0 && x < COLS && y < ROWS ? { x, y } : null;
}

// Clickable action buttons in the panel (also keyboard-driven).
export function actionButtons(state, ui) {
  if (state.screen !== 'battle' || ui.busy) return [];
  const unit = state.units.find((u) => u.id === state.activeId);
  if (!unit || unit.side !== 'hero' || unit.hp <= 0) return [];
  const cls = CLASSES[unit.cls];
  const buttons = [];
  const y = 470;
  if (!state.acted) {
    buttons.push({ id: 'attack', label: `⚔ Attack  [1]`, x: PANEL.x + 16, y, w: 196, h: 44, active: ui.mode === 'attack' });
    const ready = unit.cooldown <= 0;
    buttons.push({
      id: 'ability', x: PANEL.x + 228, y, w: 196, h: 44, active: ui.mode === 'ability',
      label: ready ? `✦ ${cls.ability.name}  [2]` : `✦ ${cls.ability.name} (${unit.cooldown})`,
      disabled: !ready,
    });
  }
  buttons.push({ id: 'wait', label: '⏳ End activation  [Space]', x: PANEL.x + 16, y: y + 56, w: 408, h: 44 });
  return buttons;
}

function hash2(x, y, salt = 0) {
  let n = (x * 374761393 + y * 668265263 + salt * 974634211) >>> 0;
  n = (n ^ (n >> 13)) * 1274126177 >>> 0;
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawTerrain(ctx, state, time) {
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const px = BOARD.x + x * BOARD.tile, py = BOARD.y + y * BOARD.tile;
    const code = state.map[y][x];
    const terr = TERRAIN[code];
    ctx.fillStyle = (x + y) % 2 ? terr.color : shade(terr.color, 0.92);
    ctx.fillRect(px, py, BOARD.tile, BOARD.tile);
    // Ground flecks, deterministic per tile.
    ctx.fillStyle = terr.fleck;
    for (let i = 0; i < 5; i++) {
      const fx = px + 6 + hash2(x, y, i) * 52, fy = py + 6 + hash2(y, x, i + 9) * 52;
      ctx.fillRect(fx, fy, 3, 2);
    }
    if (code === 'f') drawTree(ctx, px, py, x, y);
    else if (code === 'h') drawHill(ctx, px, py);
    else if (code === 'r') drawRuins(ctx, px, py, x, y);
    else if (code === '~') drawWater(ctx, px, py, x, y, time);
    else if (code === '=') drawBridge(ctx, px, py);
    else if (code === '*') drawVent(ctx, px, py, x, y, time);
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.strokeRect(px + 0.5, py + 0.5, BOARD.tile - 1, BOARD.tile - 1);
  }
  ctx.strokeStyle = '#0d0f0c';
  ctx.lineWidth = 3;
  ctx.strokeRect(BOARD.x, BOARD.y, COLS * BOARD.tile, ROWS * BOARD.tile);
  ctx.lineWidth = 1;
}

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, ((n >> 16) & 255) * f), g = Math.min(255, ((n >> 8) & 255) * f), b = Math.min(255, (n & 255) * f);
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

function drawTree(ctx, px, py, x, y) {
  for (let i = 0; i < 3; i++) {
    const cx = px + 16 + hash2(x, y, i + 20) * 32, cy = py + 20 + hash2(y, x, i + 30) * 26;
    ctx.fillStyle = '#4a3620';
    ctx.fillRect(cx - 2, cy + 8, 4, 8);
    ctx.fillStyle = i ? '#24402c' : '#2e5238';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 16); ctx.lineTo(cx - 12, cy + 10); ctx.lineTo(cx + 12, cy + 10);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(232,179,75,0.5)';
    ctx.fillRect(cx - 1, cy - 16, 2, 3);
  }
}

function drawHill(ctx, px, py) {
  ctx.fillStyle = '#584a36';
  ctx.beginPath();
  ctx.moveTo(px + 6, py + 52); ctx.lineTo(px + 32, py + 14); ctx.lineTo(px + 58, py + 52);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#8d795a';
  ctx.beginPath();
  ctx.moveTo(px + 32, py + 14); ctx.lineTo(px + 42, py + 30); ctx.lineTo(px + 32, py + 34); ctx.lineTo(px + 24, py + 28);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 13px Georgia, serif';
  ctx.textAlign = 'right';
  ctx.fillText('▲', px + 60, py + 16);
}

function drawRuins(ctx, px, py, x, y) {
  ctx.fillStyle = '#45424e';
  ctx.fillRect(px + 8, py + 34, 20, 18);
  ctx.fillRect(px + 36, py + 22, 14, 30);
  ctx.fillStyle = '#6a6775';
  ctx.fillRect(px + 8, py + 34, 20, 4);
  ctx.fillRect(px + 36, py + 22, 14, 4);
  ctx.fillStyle = '#35323d';
  for (let i = 0; i < 4; i++) ctx.fillRect(px + 10 + hash2(x, y, i + 40) * 42, py + 48 + hash2(y, x, i + 50) * 8, 7, 5);
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 12px Georgia, serif';
  ctx.textAlign = 'right';
  ctx.fillText('▦', px + 60, py + 16);
}

function drawWater(ctx, px, py, x, y, time) {
  ctx.strokeStyle = 'rgba(140,200,230,0.55)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    const wy = py + 16 + i * 18;
    const off = Math.sin(time / 700 + x * 1.3 + y + i * 2) * 4;
    ctx.beginPath();
    ctx.moveTo(px + 8 + off, wy);
    ctx.quadraticCurveTo(px + 24 + off, wy - 5, px + 40 + off, wy);
    ctx.quadraticCurveTo(px + 50 + off, wy + 4, px + 58 + off, wy);
    ctx.stroke();
  }
  ctx.lineWidth = 1;
}

function drawBridge(ctx, px, py) {
  ctx.fillStyle = '#5d4826';
  ctx.fillRect(px, py + 10, BOARD.tile, 44);
  ctx.fillStyle = '#8d7343';
  for (let i = 0; i < 5; i++) ctx.fillRect(px + 3 + i * 13, py + 13, 10, 38);
  ctx.fillStyle = '#4a3620';
  ctx.fillRect(px, py + 8, BOARD.tile, 5);
  ctx.fillRect(px, py + 51, BOARD.tile, 5);
}

function drawVent(ctx, px, py, x, y, time) {
  const pulse = 0.6 + 0.4 * Math.sin(time / 260 + x * 2 + y * 3);
  const grad = ctx.createRadialGradient(px + 32, py + 36, 2, px + 32, py + 36, 26);
  grad.addColorStop(0, `rgba(255,170,60,${0.95 * pulse})`);
  grad.addColorStop(0.5, `rgba(220,90,40,${0.65 * pulse})`);
  grad.addColorStop(1, 'rgba(120,40,20,0)');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(px + 32, py + 36, 26, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#2e1a12';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(px + 12, py + 48); ctx.lineTo(px + 28, py + 34); ctx.lineTo(px + 40, py + 42); ctx.lineTo(px + 54, py + 26);
  ctx.stroke();
  ctx.lineWidth = 1;
}

function drawOverlays(ctx, state, ui, time) {
  const tile = (x, y, fill, stroke) => {
    const px = BOARD.x + x * BOARD.tile, py = BOARD.y + y * BOARD.tile;
    if (fill) { ctx.fillStyle = fill; ctx.fillRect(px + 2, py + 2, BOARD.tile - 4, BOARD.tile - 4); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.strokeRect(px + 2, py + 2, BOARD.tile - 4, BOARD.tile - 4); ctx.lineWidth = 1; }
  };
  if (ui.moveTiles) for (const node of ui.moveTiles.values()) {
    if (node.cost > 0) tile(node.x, node.y, 'rgba(87,184,232,0.30)', 'rgba(140,215,255,0.75)');
  }
  if (ui.attackTiles) for (const t of ui.attackTiles) {
    const occupant = unitAt(state, t.x, t.y);
    tile(t.x, t.y, occupant && occupant.side === 'foe' ? 'rgba(232,93,75,0.42)' : 'rgba(232,93,75,0.16)',
      occupant && occupant.side === 'foe' ? '#ff8a76' : 'rgba(255,138,118,0.5)');
  }
  if (ui.abilityTiles) for (const t of ui.abilityTiles) {
    tile(t.x, t.y, 'rgba(190,120,255,0.28)', 'rgba(215,170,255,0.85)');
  }
  if (ui.splashTiles) for (const t of ui.splashTiles) tile(t.x, t.y, 'rgba(255,150,50,0.45)', '#ffb35c');
  if (ui.path && ui.path.length > 1) {
    ctx.fillStyle = '#fff3cf';
    for (const step of ui.path.slice(1)) {
      const c = tileCenter(step.x, step.y);
      ctx.beginPath(); ctx.arc(c.x, c.y, 5, 0, Math.PI * 2); ctx.fill();
    }
  }
  const cursor = ui.cursor || ui.hover;
  if (cursor && state.screen === 'battle') {
    const px = BOARD.x + cursor.x * BOARD.tile, py = BOARD.y + cursor.y * BOARD.tile;
    const bob = Math.sin(time / 180) * 1.5;
    ctx.strokeStyle = '#fff3cf';
    ctx.lineWidth = 3;
    const L = 14, o = 3 + bob * 0.3;
    for (const [cx, cy, sx, sy] of [[px + o, py + o, 1, 1], [px + 64 - o, py + o, -1, 1], [px + o, py + 64 - o, 1, -1], [px + 64 - o, py + 64 - o, -1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(cx + sx * L, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy + sy * L);
      ctx.stroke();
    }
    ctx.lineWidth = 1;
  }
}

function drawUnit(ctx, state, unit, time) {
  if (unit.hp <= 0) return;
  const cls = CLASSES[unit.cls];
  const c = unit.anim ? unit.anim : tileCenter(unit.x, unit.y);
  const active = unit.id === state.activeId && state.screen === 'battle';
  const done = state.doneIds?.has(unit.id);
  ctx.save();
  if (done && !active) ctx.globalAlpha = 0.55;
  // Shadow + token.
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath(); ctx.ellipse(c.x, c.y + 22, 20, 7, 0, 0, Math.PI * 2); ctx.fill();
  if (active) {
    const pulse = 26 + Math.sin(time / 200) * 3;
    ctx.strokeStyle = GOLD; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(c.x, c.y, pulse, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.moveTo(c.x - 8, c.y - 44 + Math.sin(time / 200) * 3);
    ctx.lineTo(c.x + 8, c.y - 44 + Math.sin(time / 200) * 3);
    ctx.lineTo(c.x, c.y - 32 + Math.sin(time / 200) * 3);
    ctx.closePath(); ctx.fill();
    ctx.lineWidth = 1;
  }
  const grad = ctx.createRadialGradient(c.x - 8, c.y - 10, 4, c.x, c.y, 24);
  if (unit.side === 'hero') { grad.addColorStop(0, '#2d6d94'); grad.addColorStop(1, '#173d57'); }
  else { grad.addColorStop(0, '#94402d'); grad.addColorStop(1, '#571f17'); }
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(c.x, c.y, 23, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = unit.side === 'hero' ? HERO : FOE;
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(c.x, c.y, 23, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 1;
  ctx.fillStyle = '#fff6e0';
  ctx.font = '26px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(cls.glyph, c.x, c.y + 1);
  ctx.textBaseline = 'alphabetic';
  // HP bar.
  const w = 44, frac = Math.max(0, unit.hp / cls.hp);
  ctx.fillStyle = 'rgba(0,0,0,0.65)';
  ctx.fillRect(c.x - w / 2 - 1, c.y + 25, w + 2, 8);
  ctx.fillStyle = frac > 0.5 ? '#6fce62' : frac > 0.25 ? '#e8b34b' : '#e85d4b';
  ctx.fillRect(c.x - w / 2, c.y + 26, w * frac, 6);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 10px Georgia, serif';
  ctx.fillText(`${unit.hp}`, c.x, c.y + 32);
  // Status pips.
  const pips = [];
  if (unit.stunned) pips.push(['💫', '#ffe27a']);
  if (unit.poison > 0) pips.push(['☠', '#9fe870']);
  if (unit.burn > 0) pips.push(['🔥', '#ffb35c']);
  pips.forEach(([glyph], i) => {
    ctx.font = '13px Georgia, serif';
    ctx.fillText(glyph, c.x + 20, c.y - 14 + i * 15);
  });
  if (unit.cooldown > 0 && unit.side === 'hero') {
    ctx.fillStyle = 'rgba(20,16,10,0.85)';
    ctx.beginPath(); ctx.arc(c.x - 20, c.y - 18, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = DIM;
    ctx.font = 'bold 11px Georgia, serif';
    ctx.fillText(String(unit.cooldown), c.x - 20, c.y - 14);
  }
  ctx.restore();
}

function drawFx(ctx, state) {
  for (const p of state.fx.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const proj of state.fx.projectiles) {
    ctx.strokeStyle = proj.color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(proj.x - proj.vx * 0.03, proj.y - proj.vy * 0.03);
    ctx.lineTo(proj.x, proj.y);
    ctx.stroke();
    ctx.lineWidth = 1;
  }
  for (const f of state.fx.floaters) {
    ctx.globalAlpha = Math.max(0, Math.min(1, f.life / 500));
    ctx.font = `bold ${f.size}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(0,0,0,0.8)';
    ctx.lineWidth = 4;
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
    ctx.lineWidth = 1;
  }
  ctx.globalAlpha = 1;
}

function panelBox(ctx, x, y, w, h, title) {
  ctx.fillStyle = 'rgba(24,20,16,0.92)';
  roundRect(ctx, x, y, w, h, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(232,179,75,0.45)';
  ctx.stroke();
  if (title) {
    ctx.fillStyle = GOLD;
    ctx.font = 'bold 14px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText(title, x + 14, y + 22);
  }
}

function drawHeader(ctx, state, ui) {
  ctx.fillStyle = '#141109';
  ctx.fillRect(0, 0, VIEW.w, 80);
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 30px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('⚑ ASHEN BANNER', 24, 40);
  ctx.fillStyle = DIM;
  ctx.font = '15px Georgia, serif';
  const scen = state.scenario;
  ctx.fillText(scen ? `${scen.name}  ·  Round ${state.round}  ·  ${scen.objective}` : 'A turn-based tactics campaign in three battles', 24, 66);
  ctx.textAlign = 'right';
  ctx.fillStyle = INK;
  ctx.font = 'bold 16px Georgia, serif';
  const heroes = state.units.filter((u) => u.side === 'hero' && u.hp > 0).length;
  const foes = state.units.filter((u) => u.side === 'foe' && u.hp > 0).length;
  if (state.screen === 'battle') ctx.fillText(`Heroes ${heroes}  ⚔  Foes ${foes}`, VIEW.w - 24, 36);
  ctx.fillStyle = DIM;
  ctx.font = '13px Georgia, serif';
  ctx.fillText(`[H] help   [M] sound ${ui.muted ? 'off' : 'on'}   [R] restart battle`, VIEW.w - 24, 62);
  ctx.strokeStyle = 'rgba(232,179,75,0.5)';
  ctx.beginPath(); ctx.moveTo(0, 80); ctx.lineTo(VIEW.w, 80); ctx.stroke();
}

function drawTurnOrder(ctx, state) {
  const x = PANEL.x, y = BOARD.y;
  panelBox(ctx, x, y, PANEL.w, 118, 'TURN ORDER — initiative');
  const order = state.order.filter((id) => {
    const u = state.units.find((v) => v.id === id);
    return u && u.hp > 0;
  });
  const activeIdx = Math.max(0, order.indexOf(state.activeId));
  const shown = [...order.slice(activeIdx), ...order.slice(0, activeIdx)].slice(0, 8);
  shown.forEach((id, i) => {
    const u = state.units.find((v) => v.id === id);
    const cx = x + 36 + i * 52, cy = y + 62;
    ctx.save();
    if (state.doneIds?.has(id) && id !== state.activeId) ctx.globalAlpha = 0.45;
    ctx.fillStyle = u.side === 'hero' ? '#173d57' : '#571f17';
    ctx.beginPath(); ctx.arc(cx, cy, 21, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = id === state.activeId ? GOLD : u.side === 'hero' ? HERO : FOE;
    ctx.lineWidth = id === state.activeId ? 4 : 2;
    ctx.beginPath(); ctx.arc(cx, cy, 21, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#fff6e0';
    ctx.font = '20px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(CLASSES[u.cls].glyph, cx, cy + 7);
    ctx.fillStyle = DIM;
    ctx.font = '10px Georgia, serif';
    const short = u.side === 'hero' ? u.name.split(' ').pop()
      : { brute: 'Brute', skirmisher: 'Skirm.', hexer: 'Hexer', warlord: 'Warlord' }[u.cls] || u.name;
    ctx.fillText(short, cx, cy + 36);
    ctx.fillStyle = u.hp / CLASSES[u.cls].hp > 0.35 ? '#6fce62' : '#e85d4b';
    ctx.fillRect(cx - 18, cy + 40, 36 * Math.max(0, u.hp / CLASSES[u.cls].hp), 4);
    ctx.restore();
  });
  ctx.fillStyle = DIM;
  ctx.font = '11px Georgia, serif';
  ctx.textAlign = 'right';
  ctx.fillText('gold ring acts now →', x + PANEL.w - 14, y + 22);
  ctx.textAlign = 'left';
}

function drawUnitCard(ctx, state, ui) {
  const x = PANEL.x, y = BOARD.y + 130;
  panelBox(ctx, x, y, PANEL.w, 212, null);
  const focus = ui.inspect || state.units.find((u) => u.id === state.activeId);
  if (!focus) return;
  const cls = CLASSES[focus.cls];
  ctx.fillStyle = focus.side === 'hero' ? '#173d57' : '#571f17';
  ctx.beginPath(); ctx.arc(x + 44, y + 48, 30, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = focus.side === 'hero' ? HERO : FOE;
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(x + 44, y + 48, 30, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 1;
  ctx.fillStyle = '#fff6e0';
  ctx.font = '34px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(cls.glyph, x + 44, y + 60);
  ctx.textAlign = 'left';
  ctx.fillStyle = INK;
  ctx.font = 'bold 22px Georgia, serif';
  ctx.fillText(focus.name, x + 88, y + 42);
  ctx.fillStyle = focus.side === 'hero' ? HERO : FOE;
  ctx.font = 'bold 14px Georgia, serif';
  ctx.fillText(`${cls.name}${focus.id === state.activeId ? '  ·  ACTING NOW' : ''}`, x + 88, y + 64);
  // HP bar
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(x + 88, y + 74, 300, 14);
  ctx.fillStyle = focus.hp / cls.hp > 0.35 ? '#6fce62' : '#e85d4b';
  ctx.fillRect(x + 88, y + 74, 300 * Math.max(0, focus.hp / cls.hp), 14);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 12px Georgia, serif';
  ctx.fillText(`HP ${focus.hp} / ${cls.hp}`, x + 94, y + 85);
  ctx.fillStyle = INK;
  ctx.font = '15px Georgia, serif';
  const stats = `Move ${cls.move}   Range ${cls.range[0]}–${cls.range[1]}   Damage ${cls.dmg}   Hit ${cls.hit}%   Armour ${cls.armour}   Speed ${cls.speed}`;
  ctx.fillText(stats, x + 16, y + 114);
  const terr = terrainAt(state, focus.x, focus.y);
  ctx.fillStyle = DIM;
  ctx.font = '14px Georgia, serif';
  ctx.fillText(`Standing on: ${terr.name}${terr.cover ? `  ·  cover ${terr.cover}` : ''}${terr.def ? `  ·  +${terr.def} defence` : ''}${terr.range ? '  ·  +1 range' : ''}${terr.hazard ? `  ·  burns for ${terr.hazard}` : ''}`, x + 16, y + 138);
  const status = [
    focus.stunned ? 'STUNNED' : null,
    focus.poison > 0 ? `poisoned (${focus.poison})` : null,
    focus.burn > 0 ? `burning (${focus.burn})` : null,
    focus.cooldown > 0 ? `${cls.ability.name} ready in ${focus.cooldown}` : `${cls.ability.name} ready`,
  ].filter(Boolean).join('  ·  ');
  ctx.fillStyle = GOLD;
  ctx.fillText(status, x + 16, y + 160);
  ctx.fillStyle = DIM;
  ctx.font = 'italic 13px Georgia, serif';
  wrapText(ctx, `${cls.ability.name}: ${cls.ability.desc}`, x + 16, y + 182, PANEL.w - 32, 16);
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '', cy = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, cy);
      line = word; cy += lineHeight;
    } else line = test;
  }
  if (line) ctx.fillText(line, x, cy);
  return cy;
}

function drawForecastOrLog(ctx, state, ui) {
  const x = PANEL.x, y = 590;
  panelBox(ctx, x, y, PANEL.w, 78, null);
  ctx.textAlign = 'left';
  if (ui.forecast && ui.forecastTarget) {
    const f = ui.forecast, t = ui.forecastTarget;
    ctx.fillStyle = '#ff8a76';
    ctx.font = 'bold 17px Georgia, serif';
    ctx.fillText(`⚔ ${t.name}: ${f.hit}% to hit · ${f.dmg} damage${f.kills ? ' · LETHAL' : ''}${f.backstab ? ' · BACKSTAB +5' : ''}`, x + 14, y + 30);
    ctx.fillStyle = DIM;
    ctx.font = '14px Georgia, serif';
    ctx.fillText(f.counter
      ? `Counterattack: ${f.counter.hit}% for ${f.counter.dmg} damage. Click to strike, Esc to cancel.`
      : 'No counterattack possible. Click to strike, Esc to cancel.', x + 14, y + 54);
    return;
  }
  if (ui.hint) {
    ctx.fillStyle = GOLD;
    ctx.font = 'bold 15px Georgia, serif';
    wrapText(ctx, ui.hint, x + 14, y + 28, PANEL.w - 28, 19);
    return;
  }
  ctx.fillStyle = DIM;
  ctx.font = '13px Georgia, serif';
  state.log.slice(-3).forEach((line, i) => ctx.fillText(line, x + 14, y + 26 + i * 19));
}

function drawButtons(ctx, state, ui) {
  for (const b of actionButtons(state, ui)) {
    ctx.fillStyle = b.disabled ? 'rgba(60,54,44,0.9)' : b.active ? '#7a5a1e' : 'rgba(43,36,26,0.95)';
    roundRect(ctx, b.x, b.y, b.w, b.h, 9); ctx.fill();
    ctx.strokeStyle = b.active ? GOLD : 'rgba(232,179,75,0.55)';
    ctx.lineWidth = b.active ? 3 : 1;
    ctx.stroke();
    ctx.lineWidth = 1;
    ctx.fillStyle = b.disabled ? DIM : INK;
    ctx.font = 'bold 16px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(b.label, b.x + b.w / 2, b.y + 28);
  }
}

function overlay(ctx, title, lines, footer, accent = GOLD) {
  ctx.fillStyle = 'rgba(10,8,6,0.72)';
  ctx.fillRect(0, 80, VIEW.w, VIEW.h - 80);
  const w = 760, h = 120 + lines.length * 30 + 70;
  const x = (VIEW.w - w) / 2, y = (VIEW.h - h) / 2 + 30;
  ctx.fillStyle = 'rgba(26,21,15,0.97)';
  roundRect(ctx, x, y, w, h, 16); ctx.fill();
  ctx.strokeStyle = accent; ctx.lineWidth = 2; ctx.stroke(); ctx.lineWidth = 1;
  ctx.textAlign = 'center';
  ctx.fillStyle = accent;
  ctx.font = 'bold 44px Georgia, serif';
  ctx.fillText(title, VIEW.w / 2, y + 66);
  ctx.fillStyle = INK;
  ctx.font = '18px Georgia, serif';
  lines.forEach((line, i) => ctx.fillText(line, VIEW.w / 2, y + 112 + i * 30));
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 19px Georgia, serif';
  ctx.fillText(footer, VIEW.w / 2, y + h - 30);
}

export function draw(ctx, state, ui, time) {
  ctx.save();
  if (state.fx.shake > 0) {
    ctx.translate((Math.random() - 0.5) * state.fx.shake, (Math.random() - 0.5) * state.fx.shake);
  }
  const bg = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  bg.addColorStop(0, '#1c1710');
  bg.addColorStop(1, '#100d09');
  ctx.fillStyle = bg;
  ctx.fillRect(-20, -20, VIEW.w + 40, VIEW.h + 40);
  drawHeader(ctx, state, ui);
  if (state.map) {
    drawTerrain(ctx, state, time);
    drawOverlays(ctx, state, ui, time);
    const sorted = [...state.units].sort((a, b) => a.y - b.y);
    for (const unit of sorted) drawUnit(ctx, state, unit, time);
    drawFx(ctx, state);
    drawTurnOrder(ctx, state);
    drawUnitCard(ctx, state, ui);
    drawButtons(ctx, state, ui);
    drawForecastOrLog(ctx, state, ui);
  }
  if (state.screen === 'title') {
    overlay(ctx, '⚑ ASHEN BANNER', [
      'The valley burned. Five heroes remain, and the Warlord holds the ford.',
      'Command them through three battles of grid, cover and initiative.',
      '',
      '♞ Knight bashes and stuns    ➶ Archer volleys from the hills',
      '✦ Pyromancer bursts embers    ✚ Cleric mends    † Rogue backstabs',
      '',
      'Blue tiles: move.  Red tiles: strike.  Forests and ruins give cover.',
      'Hills extend range. Ember vents burn anyone who ends a turn on them.',
    ], 'Click or press Enter to begin Battle I');
  } else if (state.screen === 'help') {
    overlay(ctx, 'HOW TO PLAY', [
      'Units act in initiative order (turn-order rail, top right).',
      'On a hero’s activation: click a blue tile to move, then attack,',
      'use the signature ability [2], or end the activation [Space].',
      'Hover a foe in range to see hit chance, damage and counterattack.',
      'Cover (forest/ruins) cuts ranged hit chance; armour soaks damage.',
      'Stun skips an activation. Poison and burn tick each activation.',
      'Keyboard: arrows/WASD move the cursor, Enter confirms,',
      '1 attack · 2 ability · Space end turn · Esc cancel · M mute.',
    ], 'Press H or Esc to return');
  } else if (state.screen === 'victory') {
    overlay(ctx, state.campaignWon ? '🏆 THE BANNER RISES' : '⚑ VICTORY', [
      state.campaignWon
        ? 'The Ash Warlord is dead and the ford is free. The valley breathes again.'
        : `${state.scenario.name} is won. The heroes press on through the ash.`,
      `Rounds fought: ${state.round}   ·   Heroes standing: ${state.units.filter((u) => u.side === 'hero' && u.hp > 0).length} / 5`,
      state.campaignWon ? 'Thank you for playing Ashen Banner.' : 'Wounds are mended between battles. The next field is worse.',
    ], state.campaignWon ? 'Click or press Enter to play again' : 'Click or press Enter for the next battle', '#6fce62');
  } else if (state.screen === 'defeat') {
    overlay(ctx, '☠ THE BANNER FALLS', [
      `The heroes are broken in ${state.scenario.name}.`,
      'Use cover, focus fire, stun the brutes, and keep Sister Lume alive.',
    ], 'Click or press Enter to retry this battle', FOE);
  }
  ctx.restore();
}

export { key };
