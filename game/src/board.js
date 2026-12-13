// Board geometry: terrain lookup, Dijkstra movement ranges with paths,
// attack-range diamonds, and combat forecasting. Pure functions of state.

import { COLS, ROWS, TERRAIN, CLASSES } from './config.js';

export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const key = (x, y) => `${x},${y}`;
export const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export function terrainAt(state, x, y) {
  return TERRAIN[state.map[y][x]] || TERRAIN['.'];
}

export function unitAt(state, x, y) {
  return state.units.find((u) => u.hp > 0 && u.x === x && u.y === y) || null;
}

// Every tile `unit` can reach this activation, with the cheapest path.
// Occupied tiles block passage for foes; allies may be passed through but
// not stopped on. Returns Map key -> {x, y, cost, path:[{x,y}...]}.
export function movementRange(state, unit) {
  const budget = CLASSES[unit.cls].move;
  const best = new Map();
  const start = { x: unit.x, y: unit.y, cost: 0, path: [{ x: unit.x, y: unit.y }] };
  best.set(key(unit.x, unit.y), start);
  const queue = [start];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    if (cur.cost > (best.get(key(cur.x, cur.y))?.cost ?? Infinity)) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBounds(nx, ny)) continue;
      const terr = terrainAt(state, nx, ny);
      if (!isFinite(terr.move)) continue;
      const occupant = unitAt(state, nx, ny);
      if (occupant && occupant.side !== unit.side) continue; // foes block
      const cost = cur.cost + terr.move;
      if (cost > budget) continue;
      const k = key(nx, ny);
      if (cost < (best.get(k)?.cost ?? Infinity)) {
        const node = { x: nx, y: ny, cost, path: [...cur.path, { x: nx, y: ny }] };
        best.set(k, node);
        queue.push(node);
      }
    }
  }
  // Cannot end on an occupied tile (other than where you stand).
  for (const [k, node] of best) {
    const occupant = unitAt(state, node.x, node.y);
    if (occupant && occupant !== unit) best.delete(k);
  }
  return best;
}

// Tiles a unit could strike from a given tile (its range band, hill bonus).
export function attackTilesFrom(state, unit, from = unit) {
  const cls = CLASSES[unit.cls];
  const max = cls.range[1] + terrainAt(state, from.x, from.y).range;
  const tiles = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const d = Math.abs(x - from.x) + Math.abs(y - from.y);
    if (d >= cls.range[0] && d <= max) tiles.push({ x, y });
  }
  return tiles;
}

export function canAttack(state, attacker, target, from = attacker) {
  const cls = CLASSES[attacker.cls];
  const d = manhattan(from, target);
  const max = cls.range[1] + terrainAt(state, from.x, from.y).range;
  return d >= cls.range[0] && d <= max;
}

// Damage/hit forecast for attacker -> target, honouring cover, armour,
// terrain defence, hill height and the rogue's backstab (ally opposite).
export function forecast(state, attacker, target, opts = {}) {
  const cls = CLASSES[attacker.cls];
  const ground = terrainAt(state, target.x, target.y);
  const ranged = manhattan(attacker, target) > 1;
  let hit = cls.hit - (ranged ? ground.cover : Math.floor(ground.cover / 3));
  if (terrainAt(state, attacker.x, attacker.y).range && ranged) hit += 10;
  if (target.stunned) hit += 15;
  hit = Math.max(35, Math.min(98, hit));
  let dmg = (opts.dmg ?? cls.dmg) - CLASSES[target.cls].armour - ground.def;
  let backstab = false;
  if (attacker.cls === 'rogue' && manhattan(attacker, target) === 1) {
    const ox = target.x + (target.x - attacker.x), oy = target.y + (target.y - attacker.y);
    const ally = inBounds(ox, oy) ? unitAt(state, ox, oy) : null;
    if (ally && ally.side === attacker.side) { backstab = true; dmg += 5; }
  }
  dmg = Math.max(1, dmg);
  const counter = !opts.noCounter && target.hp > dmg && canAttack(state, target, attacker)
    ? forecast(state, target, attacker, { noCounter: true, dmg: Math.ceil(CLASSES[target.cls].dmg * 0.6) })
    : null;
  return { hit, dmg, crit: 10, backstab, counter, kills: dmg >= target.hp };
}
