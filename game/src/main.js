// Ashen Banner — game state, initiative turn engine, input and animation.
// Five heroes fight three battles on a 12×9 grid. Units act one at a time
// in speed order; each activation is a move plus one action (attack,
// signature ability, or wait). Enemies are driven by ai.js.

import { COLS, ROWS, CLASSES, HEROES, SCENARIOS } from './config.js';
import { movementRange, attackTilesFrom, canAttack, forecast, terrainAt, unitAt, manhattan, key } from './board.js';
import { planEnemyActivation, splashVictims } from './ai.js';
import { draw, VIEW, tileAtPixel, tileCenter, actionButtons } from './render.js';
import { sfx, setMuted, isMuted } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
canvas.width = VIEW.w;
canvas.height = VIEW.h;

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
let seed = Number(params.get('seed')) || 20261213;
function rng() { // mulberry32 — deterministic per seed, so shots reproduce
  seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const state = {
  screen: 'title', scenarioIndex: 0, scenario: null, map: null, units: [],
  order: [], turnIndex: 0, activeId: null, doneIds: new Set(), round: 1,
  moved: false, acted: false, undoPos: null, campaignWon: false, log: [],
  fx: { particles: [], floaters: [], projectiles: [], shake: 0 },
};
const ui = {
  mode: 'move', hover: null, cursor: null, moveTiles: null, attackTiles: null,
  abilityTiles: null, splashTiles: null, path: null, forecast: null,
  forecastTarget: null, inspect: null, hint: null, busy: false, muted: false,
};

const activeUnit = () => state.units.find((u) => u.id === state.activeId) || null;
const alive = (side) => state.units.filter((u) => u.side === side && u.hp > 0);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function log(line) {
  state.log.push(line);
  if (state.log.length > 30) state.log.shift();
  statusEl.textContent = line;
}

function makeUnit(id, cls, name, side, x, y) {
  return {
    id, cls, name, side, x, y, hp: CLASSES[cls].hp,
    cooldown: 0, stunned: false, poison: 0, burn: 0, anim: null,
  };
}

function loadScenario(index) {
  const scen = SCENARIOS[index];
  state.scenarioIndex = index;
  state.scenario = scen;
  state.map = scen.map;
  state.round = 1;
  state.campaignWon = false;
  state.units = [
    ...HEROES.map((h, i) => makeUnit(`h${i}`, h.cls, h.name, 'hero', scen.heroes[i][0], scen.heroes[i][1])),
    ...scen.foes.map((f, i) => makeUnit(`f${i}`, f[0], CLASSES[f[0]].name, 'foe', f[1], f[2])),
  ];
  // Give duplicate foe classes distinguishing numerals.
  const seen = {};
  for (const u of state.units) {
    if (u.side !== 'foe') continue;
    seen[u.cls] = (seen[u.cls] || 0) + 1;
    if (scen.foes.filter((f) => f[0] === u.cls).length > 1) u.name += ` ${['I', 'II', 'III'][seen[u.cls] - 1]}`;
  }
  state.log = [`${scen.name} — ${scen.objective}`];
  startRound();
}

function startRound() {
  state.order = state.units
    .filter((u) => u.hp > 0)
    .sort((a, b) => CLASSES[b.cls].speed - CLASSES[a.cls].speed || (a.side === 'hero' ? -1 : 1))
    .map((u) => u.id);
  state.doneIds = new Set();
  state.turnIndex = 0;
  beginActivation();
}

function refreshHighlights() {
  ui.moveTiles = ui.attackTiles = ui.abilityTiles = ui.splashTiles = null;
  ui.path = null; ui.forecast = null; ui.forecastTarget = null; ui.hint = null;
  const unit = activeUnit();
  if (!unit || unit.side !== 'hero' || state.screen !== 'battle' || ui.busy) return;
  if (ui.mode === 'move' && !state.moved && !state.acted) {
    ui.moveTiles = movementRange(state, unit);
    ui.attackTiles = attackTilesFrom(state, unit);
    ui.hint = `${unit.name} to act: click a blue tile to move, a foe in red to strike, or press [2] for ${CLASSES[unit.cls].ability.name}.`;
  } else if (ui.mode === 'attack' && !state.acted) {
    ui.attackTiles = attackTilesFrom(state, unit);
    ui.hint = 'Choose a foe in the red tiles. Hover for the forecast.';
  } else if (ui.mode === 'ability' && !state.acted) {
    ui.abilityTiles = abilityTargetTiles(unit);
    ui.hint = `${CLASSES[unit.cls].ability.name}: ${CLASSES[unit.cls].ability.desc}`;
  } else if (state.acted) {
    ui.hint = `${unit.name} has acted. Press Space to end the activation.`;
  } else {
    ui.moveTiles = state.moved ? null : movementRange(state, unit);
    ui.attackTiles = attackTilesFrom(state, unit);
    ui.hint = state.moved
      ? `${unit.name} moved. Attack [1], ${CLASSES[unit.cls].ability.name} [2], undo move [U], or end [Space].`
      : ui.hint;
  }
}

function abilityTargetTiles(unit) {
  const id = CLASSES[unit.cls].ability.id;
  const tiles = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const d = manhattan(unit, { x, y });
    const occupant = unitAt(state, x, y);
    if (id === 'volley' && d >= 2 && d <= 4) tiles.push({ x, y });
    else if ((id === 'fireball' || id === 'hexfire') && d >= 1 && d <= 3) tiles.push({ x, y });
    else if ((id === 'bash' || id === 'venom' || id === 'slam') && d === 1 && occupant && occupant.side !== unit.side) tiles.push({ x, y });
    else if (id === 'mend' && d <= 3 && occupant && occupant.side === unit.side && occupant.hp < CLASSES[occupant.cls].hp) tiles.push({ x, y });
  }
  return tiles;
}

async function beginActivation() {
  if (state.screen !== 'battle') { refreshHighlights(); return; }
  // Skip the dead.
  while (state.turnIndex < state.order.length) {
    const u = state.units.find((v) => v.id === state.order[state.turnIndex]);
    if (u && u.hp > 0) break;
    state.turnIndex++;
  }
  if (state.turnIndex >= state.order.length) {
    for (const u of state.units) if (u.cooldown > 0) u.cooldown--;
    state.round++;
    log(`— Round ${state.round} —`);
    startRound();
    return;
  }
  const unit = state.units.find((u) => u.id === state.order[state.turnIndex]);
  state.activeId = unit.id;
  state.moved = false;
  state.acted = false;
  state.undoPos = null;
  ui.mode = 'move';
  ui.inspect = null;
  ui.cursor = { x: unit.x, y: unit.y };

  // Damage over time ticks at the start of the victim's activation.
  for (const [kind, amount] of [['poison', 4], ['burn', 3]]) {
    if (unit[kind] > 0 && unit.hp > 0) {
      unit[kind]--;
      await dealDamage(null, unit, amount, kind === 'poison' ? '#9fe870' : '#ffb35c', kind.toUpperCase());
      if (checkEnd()) return;
    }
  }
  if (unit.hp <= 0) { endActivation(); return; }
  if (unit.stunned) {
    unit.stunned = false;
    floater(unit, 'STUNNED — activation lost', '#ffe27a', 20);
    log(`${unit.name} is stunned and loses the activation.`);
    sfx.stun();
    ui.busy = true;
    refreshHighlights();
    await sleep(shot ? 0 : 750);
    ui.busy = false;
    endActivation();
    return;
  }
  if (unit.side === 'hero') {
    sfx.turn();
    refreshHighlights();
  } else if (!shot) {
    ui.busy = true;
    refreshHighlights();
    await sleep(420);
    await runEnemy(unit);
    ui.busy = false;
    if (!checkEnd()) endActivation();
  }
}

function endActivation() {
  const unit = activeUnit();
  if (unit && unit.hp > 0) {
    const terr = terrainAt(state, unit.x, unit.y);
    if (terr.hazard) {
      dealDamage(null, unit, terr.hazard, '#ffb35c', 'EMBER VENT');
      log(`${unit.name} ends on an ember vent and burns for ${terr.hazard}.`);
    }
    state.doneIds.add(unit.id);
  }
  if (checkEnd()) return;
  state.turnIndex++;
  beginActivation();
}

function checkEnd() {
  if (state.screen !== 'battle') return true;
  if (alive('foe').length === 0) {
    state.screen = 'victory';
    state.campaignWon = state.scenarioIndex === SCENARIOS.length - 1;
    sfx.victory();
    log(state.campaignWon ? 'The Ash Warlord falls. Campaign won!' : 'Victory!');
    refreshHighlights();
    return true;
  }
  if (alive('hero').length === 0) {
    state.screen = 'defeat';
    sfx.defeat();
    log('The heroes have fallen.');
    refreshHighlights();
    return true;
  }
  return false;
}

// ---- combat ------------------------------------------------------------

function floater(unit, text, color = '#fff', size = 22) {
  const c = tileCenter(unit.x, unit.y);
  state.fx.floaters.push({ x: c.x, y: c.y - 34, text, color, size, life: 1300 });
}

function burst(unit, color, count = 16) {
  const c = tileCenter(unit.x, unit.y);
  for (let i = 0; i < count; i++) {
    const a = rng() * Math.PI * 2, v = 40 + rng() * 130;
    state.fx.particles.push({
      x: c.x, y: c.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 50,
      r: 2 + rng() * 3.5, color, life: 550 + rng() * 450, maxLife: 900,
    });
  }
}

async function dealDamage(source, target, amount, color = '#ff8a76', label = null) {
  target.hp = Math.max(0, target.hp - amount);
  floater(target, label ? `${label} −${amount}` : `−${amount}`, color, label ? 19 : 26);
  burst(target, color);
  state.fx.shake = Math.max(state.fx.shake, amount >= 10 ? 7 : 3.5);
  if (target.hp <= 0) {
    floater(target, 'SLAIN', '#e8b34b', 24);
    burst(target, '#e8b34b', 30);
    sfx.death();
    log(`${target.name} is slain${source ? ` by ${source.name}` : ''}!`);
    await sleep(shot ? 0 : 380);
  }
}

async function projectile(from, to, color) {
  if (shot) return;
  const a = tileCenter(from.x, from.y), b = tileCenter(to.x, to.y);
  const proj = { x: a.x, y: a.y - 8, vx: 0, vy: 0, color };
  state.fx.projectiles.push(proj);
  const steps = 16;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const nx = a.x + (b.x - a.x) * t;
    const ny = (a.y - 8) + (b.y - 8 - (a.y - 8)) * t - Math.sin(t * Math.PI) * 42;
    proj.vx = (nx - proj.x) * 30; proj.vy = (ny - proj.y) * 30;
    proj.x = nx; proj.y = ny;
    await sleep(18);
  }
  state.fx.projectiles = state.fx.projectiles.filter((p) => p !== proj);
}

async function strike(attacker, target, opts = {}) {
  const f = forecast(state, attacker, target, opts);
  const ranged = manhattan(attacker, target) > 1;
  if (ranged) { sfx.bow(); await projectile(attacker, target, '#ffe9a8'); }
  else sfx.swing();
  const roll = rng() * 100;
  if (roll > f.hit) {
    floater(target, 'MISS', '#b8ab90', 22);
    sfx.miss();
    log(`${attacker.name} attacks ${target.name} — miss (${f.hit}% chance).`);
    await sleep(shot ? 0 : 320);
    return false;
  }
  const crit = rng() * 100 < f.crit;
  const dmg = crit ? Math.round(f.dmg * 1.5) : f.dmg;
  if (crit) { sfx.crit(); floater(target, 'CRITICAL!', '#ffe27a', 24); } else sfx.hit();
  log(`${attacker.name} hits ${target.name} for ${dmg}${crit ? ' (critical)' : ''}${f.backstab ? ' (backstab)' : ''}.`);
  await dealDamage(attacker, target, dmg);
  if (opts.onHit && target.hp > 0) opts.onHit(target);
  // Counterattack at reduced strength.
  if (!opts.noCounter && target.hp > 0 && attacker.hp > 0 && canAttack(state, target, attacker)) {
    await sleep(shot ? 0 : 260);
    log(`${target.name} counterattacks!`);
    await strike(target, attacker, { noCounter: true, dmg: Math.ceil(CLASSES[target.cls].dmg * 0.6) });
  }
  return true;
}

async function useAbility(unit, tile) {
  const ability = CLASSES[unit.cls].ability;
  const target = unitAt(state, tile.x, tile.y);
  unit.cooldown = ability.cooldown;
  state.acted = true;
  ui.mode = 'done';
  refreshHighlights();
  log(`${unit.name} uses ${ability.name}!`);
  if (ability.id === 'bash') {
    await strike(unit, target, { dmg: CLASSES[unit.cls].dmg + 1, onHit: (t) => { t.stunned = true; floater(t, 'STUNNED', '#ffe27a', 20); } });
  } else if (ability.id === 'venom') {
    await strike(unit, target, { onHit: (t) => { t.poison = 3; floater(t, 'POISONED', '#9fe870', 20); } });
  } else if (ability.id === 'slam') {
    const splash = unit.side === 'foe' ? 5 : 4;
    await strike(unit, target, { dmg: CLASSES[unit.cls].dmg + 3, noCounter: true });
    for (const other of state.units.filter((u) => u.hp > 0 && u.side !== unit.side && u !== target && manhattan(u, unit) === 1)) {
      await dealDamage(unit, other, splash, '#ffb35c', 'SHOCKWAVE');
    }
    state.fx.shake = 9;
  } else if (ability.id === 'volley') {
    sfx.bow();
    for (let i = 0; i < 5; i++) projectile(unit, { x: tile.x + (i % 3) - 1, y: tile.y + Math.floor(i / 3) - 1 }, '#ffe9a8');
    await sleep(shot ? 0 : 420);
    for (const victim of splashVictims(state, tile, unit.side, 'square')) {
      await dealDamage(unit, victim, 6, '#ffe9a8', 'VOLLEY');
    }
  } else if (ability.id === 'fireball' || ability.id === 'hexfire') {
    sfx.fire();
    await projectile(unit, tile, '#ff9a3c');
    state.fx.shake = 8;
    for (const victim of splashVictims(state, tile, unit.side, 'plus')) {
      victim.burn = 2;
      await dealDamage(unit, victim, 8, '#ff9a3c', 'EMBERBURST');
    }
    const centre = { x: tile.x, y: tile.y };
    burst({ x: centre.x, y: centre.y }, '#ff9a3c', 26);
  } else if (ability.id === 'mend' && target) {
    sfx.heal();
    const healed = Math.min(12, CLASSES[target.cls].hp - target.hp);
    target.hp += healed;
    target.poison = 0; target.burn = 0;
    floater(target, `+${healed} HP`, '#6fce62', 24);
    burst(target, '#6fce62', 18);
    log(`${unit.name} mends ${target.name} for ${healed} HP.`);
    await sleep(shot ? 0 : 420);
  }
  refreshHighlights();
}

async function animateMove(unit, path) {
  if (!path || path.length < 2) return;
  sfx.move();
  for (let i = 1; i < path.length; i++) {
    const from = tileCenter(path[i - 1].x, path[i - 1].y);
    const to = tileCenter(path[i].x, path[i].y);
    const steps = shot ? 1 : 7;
    for (let s = 1; s <= steps; s++) {
      unit.anim = {
        x: from.x + (to.x - from.x) * (s / steps),
        y: from.y + (to.y - from.y) * (s / steps) - Math.sin((s / steps) * Math.PI) * 7,
      };
      if (!shot) await sleep(26);
    }
    unit.x = path[i].x; unit.y = path[i].y;
  }
  unit.anim = null;
}

async function runEnemy(unit) {
  const plan = planEnemyActivation(state, unit);
  if (plan.path.length > 1) await animateMove(unit, plan.path);
  if (checkEnd()) return;
  const target = plan.targetId ? state.units.find((u) => u.id === plan.targetId) : null;
  if (target && target.hp > 0) {
    if (plan.ability) await useAbility(unit, plan.tile || { x: target.x, y: target.y });
    else await strike(unit, target);
  } else {
    log(`${unit.name} advances through the ash.`);
    await sleep(shot ? 0 : 300);
  }
}

// ---- player actions ------------------------------------------------------

async function playerMove(unit, node) {
  ui.busy = true;
  state.undoPos = { x: unit.x, y: unit.y };
  ui.path = node.path;
  await animateMove(unit, node.path);
  state.moved = true;
  ui.mode = 'moved';
  ui.busy = false;
  log(`${unit.name} moves to ${terrainAt(state, unit.x, unit.y).name.toLowerCase()}.`);
  refreshHighlights();
}

async function playerAttack(unit, target) {
  ui.busy = true;
  state.acted = true;
  ui.mode = 'done';
  refreshHighlights();
  await strike(unit, target);
  ui.busy = false;
  if (!checkEnd()) refreshHighlights();
}

async function handleTileClick(tile) {
  const unit = activeUnit();
  if (!unit || unit.side !== 'hero' || ui.busy || state.screen !== 'battle') return;
  const occupant = unitAt(state, tile.x, tile.y);
  if (ui.mode === 'ability' && !state.acted) {
    if ((ui.abilityTiles || []).some((t) => t.x === tile.x && t.y === tile.y)) {
      ui.busy = true;
      await useAbility(unit, tile);
      ui.busy = false;
      if (!checkEnd()) refreshHighlights();
    } else { ui.mode = state.moved ? 'moved' : 'move'; refreshHighlights(); }
    return;
  }
  if (!state.acted && occupant && occupant.side === 'foe' && canAttack(state, unit, occupant)) {
    await playerAttack(unit, occupant);
    return;
  }
  if (!state.moved && !state.acted && ui.moveTiles) {
    const node = ui.moveTiles.get(key(tile.x, tile.y));
    if (node && node.cost > 0) { await playerMove(unit, node); return; }
  }
  if (occupant) { ui.inspect = occupant; sfx.select(); }
}

function updateHover(tile) {
  ui.hover = tile;
  ui.cursor = tile || ui.cursor;
  ui.forecast = null; ui.forecastTarget = null; ui.splashTiles = null; ui.path = null;
  const unit = activeUnit();
  if (!tile || !unit || unit.side !== 'hero' || state.screen !== 'battle') return;
  const occupant = unitAt(state, tile.x, tile.y);
  if (occupant) ui.inspect = occupant;
  else if (!ui.busy) ui.inspect = null;
  if (ui.mode === 'ability' && (ui.abilityTiles || []).some((t) => t.x === tile.x && t.y === tile.y)) {
    const id = CLASSES[unit.cls].ability.id;
    if (id === 'volley' || id === 'fireball') {
      const shape = id === 'volley' ? 'square' : 'plus';
      ui.splashTiles = [];
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
        const d = manhattan({ x, y }, tile);
        if (shape === 'plus' ? d <= 1 : Math.abs(x - tile.x) <= 1 && Math.abs(y - tile.y) <= 1) ui.splashTiles.push({ x, y });
      }
    }
    if (occupant && occupant.side === 'foe') {
      ui.forecastTarget = occupant;
      ui.forecast = forecast(state, unit, occupant, { dmg: CLASSES[unit.cls].dmg + 1 });
    }
    return;
  }
  if (!state.acted && occupant && occupant.side === 'foe' && canAttack(state, unit, occupant)) {
    ui.forecast = forecast(state, unit, occupant);
    ui.forecastTarget = occupant;
  }
  if (!state.moved && ui.moveTiles) {
    const node = ui.moveTiles.get(key(tile.x, tile.y));
    if (node && node.cost > 0) ui.path = node.path;
  }
}

function advanceScreen() {
  if (state.screen === 'title') {
    state.screen = 'battle';
    loadScenario(0);
    log('Battle I — click a blue tile to move Ser Branka’s squad.');
  } else if (state.screen === 'victory') {
    const next = state.campaignWon ? 0 : state.scenarioIndex + 1;
    state.screen = 'battle';
    loadScenario(next);
  } else if (state.screen === 'defeat') {
    state.screen = 'battle';
    loadScenario(state.scenarioIndex);
  } else if (state.screen === 'help') {
    state.screen = state.helpReturn || 'battle';
    refreshHighlights();
  }
}

canvas.addEventListener('pointermove', (e) => {
  const rect = canvas.getBoundingClientRect();
  const px = (e.clientX - rect.left) * (VIEW.w / rect.width);
  const py = (e.clientY - rect.top) * (VIEW.h / rect.height);
  updateHover(tileAtPixel(px, py));
});

canvas.addEventListener('pointerdown', (e) => {
  const rect = canvas.getBoundingClientRect();
  const px = (e.clientX - rect.left) * (VIEW.w / rect.width);
  const py = (e.clientY - rect.top) * (VIEW.h / rect.height);
  if (state.screen !== 'battle') { advanceScreen(); return; }
  for (const b of actionButtons(state, ui)) {
    if (px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) {
      pressButton(b.id);
      return;
    }
  }
  const tile = tileAtPixel(px, py);
  if (tile) handleTileClick(tile);
});

function pressButton(id) {
  const unit = activeUnit();
  if (!unit || unit.side !== 'hero' || ui.busy) return;
  if (id === 'attack' && !state.acted) { ui.mode = 'attack'; sfx.select(); refreshHighlights(); }
  else if (id === 'ability' && !state.acted && unit.cooldown <= 0) { ui.mode = 'ability'; sfx.select(); refreshHighlights(); }
  else if (id === 'wait') { log(`${unit.name} ends the activation.`); endActivation(); }
}

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'm') { ui.muted = !isMuted(); setMuted(ui.muted); return; }
  if (k === 'h') {
    if (state.screen === 'help') advanceScreen();
    else { state.helpReturn = state.screen; state.screen = 'help'; }
    return;
  }
  if (state.screen !== 'battle') {
    if (k === 'enter' || k === ' ') advanceScreen();
    if (k === 'escape' && state.screen === 'help') advanceScreen();
    return;
  }
  if (k === 'r') { loadScenario(state.scenarioIndex); log('Battle restarted.'); return; }
  const unit = activeUnit();
  const dirs = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
  if (dirs[k]) {
    e.preventDefault();
    const cur = ui.cursor || { x: unit?.x ?? 0, y: unit?.y ?? 0 };
    const next = {
      x: Math.max(0, Math.min(COLS - 1, cur.x + dirs[k][0])),
      y: Math.max(0, Math.min(ROWS - 1, cur.y + dirs[k][1])),
    };
    updateHover(next);
    return;
  }
  if (!unit || unit.side !== 'hero' || ui.busy) return;
  if (k === 'enter' && ui.cursor) handleTileClick(ui.cursor);
  else if (k === '1') pressButton('attack');
  else if (k === '2') pressButton('ability');
  else if (k === ' ' || k === '3') { e.preventDefault(); pressButton('wait'); }
  else if (k === 'escape') { ui.mode = state.moved ? 'moved' : 'move'; refreshHighlights(); }
  else if (k === 'u' && state.moved && !state.acted && state.undoPos) {
    unit.x = state.undoPos.x; unit.y = state.undoPos.y;
    state.moved = false; state.undoPos = null; ui.mode = 'move';
    log(`${unit.name} takes the move back.`);
    refreshHighlights();
  }
});

// ---- screenshot staging --------------------------------------------------
// ?shot=cover|play|deep|win stages a real mid-battle state of the actual
// game (same code paths, fixed seed) so screenshots show true gameplay.
function stageShot(name) {
  state.screen = 'battle';
  if (name === 'cover') {
    loadScenario(0);
    state.round = 3;
    const [knight, archer, mage, cleric, rogue] = state.units;
    Object.assign(knight, { x: 6, y: 4, hp: 24 });
    Object.assign(archer, { x: 7, y: 1, hp: 20 });
    Object.assign(mage, { x: 4, y: 6, hp: 14 });
    Object.assign(cleric, { x: 3, y: 4, hp: 22 });
    Object.assign(rogue, { x: 7, y: 5, hp: 17 });
    const foes = state.units.slice(5);
    Object.assign(foes[0], { x: 8, y: 4, hp: 21 });
    Object.assign(foes[1], { x: 9, y: 2, hp: 13, poison: 2 });
    Object.assign(foes[2], { x: 9, y: 6, hp: 20 });
    Object.assign(foes[3], { x: 10, y: 4, hp: 18 });
    Object.assign(foes[4], { x: 10, y: 7, hp: 27 });
    setActive(archer, [rogue, foes[1]]);
    log('Wren holds the cinder hill: +1 range over the ford.');
    log('Ser Branka shields the bridge against the brute.');
    refreshHighlights();
    updateHover({ x: 9, y: 2 });
    ui.inspect = archer;
  } else if (name === 'play') {
    loadScenario(1);
    state.round = 4;
    const [knight, archer, mage, cleric, rogue] = state.units;
    Object.assign(knight, { x: 5, y: 4, hp: 19 });
    Object.assign(archer, { x: 3, y: 3, hp: 15 });
    Object.assign(mage, { x: 5, y: 6, hp: 18 });
    Object.assign(cleric, { x: 4, y: 7, hp: 12 });
    Object.assign(rogue, { x: 6, y: 3, hp: 9, poison: 1 });
    const foes = state.units.slice(5);
    Object.assign(foes[0], { x: 7, y: 5, hp: 14 });
    Object.assign(foes[1], { x: 8, y: 4, hp: 26 });
    Object.assign(foes[2], { x: 10, y: 1, hp: 18 });
    Object.assign(foes[3], { x: 8, y: 6, hp: 20 });
    Object.assign(foes[4], { x: 7, y: 7, hp: 30 });
    Object.assign(foes[5], { x: 11, y: 5, hp: 11 });
    Object.assign(foes[6], { x: 6, y: 5, hp: 16, stunned: true });
    setActive(mage, [rogue, foes[0], foes[6]]);
    ui.mode = 'ability';
    refreshHighlights();
    updateHover({ x: 7, y: 6 });
    log('Odo Ember lines up an Emberburst on the ruin guard.');
  } else if (name === 'deep') {
    loadScenario(2);
    state.round = 6;
    const [knight, archer, mage, cleric, rogue] = state.units;
    Object.assign(knight, { x: 10, y: 4, hp: 16 });
    Object.assign(archer, { x: 4, y: 1, hp: 11 });
    Object.assign(mage, { x: 4, y: 7, hp: 8, cooldown: 1 });
    Object.assign(cleric, { x: 3, y: 4, hp: 18 });
    Object.assign(rogue, { x: 8, y: 4, hp: 14 });
    const foes = state.units.slice(5);
    Object.assign(foes[0], { x: 9, y: 4, hp: 31, burn: 1 });
    Object.assign(foes[1], { x: 8, y: 3, hp: 12, stunned: true });
    Object.assign(foes[2], { x: 8, y: 5, hp: 22 });
    Object.assign(foes[3], { x: 10, y: 1, hp: 18 });
    Object.assign(foes[4], { x: 10, y: 7, hp: 7 });
    Object.assign(foes[5], { x: 7, y: 1, hp: 20 });
    Object.assign(foes[6], { x: 7, y: 7, hp: 15, poison: 2 });
    Object.assign(foes[7], { x: 6, y: 2, hp: 5 });
    setActive(rogue, [foes[5]]);
    log('Pell slips behind the Warlord’s guard — backstab ready.');
    log('The Ash Warlord burns. Finish him!');
    refreshHighlights();
    updateHover({ x: 9, y: 4 });
  } else if (name === 'win') {
    loadScenario(2);
    state.round = 8;
    const heroes = state.units.slice(0, 5);
    heroes.forEach((h, i) => Object.assign(h, { x: 7 + (i % 3), y: 3 + Math.floor(i / 3) * 2, hp: [18, 11, 8, 15, 14][i] }));
    for (const foe of state.units.slice(5)) foe.hp = 0;
    state.screen = 'victory';
    state.campaignWon = true;
    log('The Ash Warlord falls. Campaign won!');
    refreshHighlights();
  }
}

function setActive(unit, doneUnits) {
  state.order = state.units.filter((u) => u.hp > 0)
    .sort((a, b) => CLASSES[b.cls].speed - CLASSES[a.cls].speed || (a.side === 'hero' ? -1 : 1))
    .map((u) => u.id);
  state.activeId = unit.id;
  state.turnIndex = state.order.indexOf(unit.id);
  state.doneIds = new Set(doneUnits.map((u) => u.id));
  state.moved = false; state.acted = false; state.undoPos = null;
  ui.mode = 'move'; ui.busy = false;
  ui.cursor = { x: unit.x, y: unit.y };
}

// ---- boot + frame loop -----------------------------------------------------

if (shot) stageShot(shot);
else loadScenario(0);

let last = performance.now();
function frame(now) {
  const dt = Math.min(50, now - last);
  last = now;
  for (const p of state.fx.particles) {
    p.x += p.vx * dt / 1000; p.y += p.vy * dt / 1000; p.vy += 260 * dt / 1000; p.life -= dt;
  }
  state.fx.particles = state.fx.particles.filter((p) => p.life > 0);
  for (const f of state.fx.floaters) { f.y -= dt * 0.045; f.life -= dt; }
  state.fx.floaters = state.fx.floaters.filter((f) => f.life > 0);
  state.fx.shake = Math.max(0, state.fx.shake - dt * 0.03);
  draw(ctx, state, ui, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
