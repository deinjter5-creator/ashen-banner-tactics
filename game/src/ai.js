// Enemy brain: score every (destination, target) pair the unit can reach
// this activation and take the best. Values kills, expected damage, cover,
// height, hazard avoidance, and not standing next to three heroes.

import { CLASSES } from './config.js';
import { movementRange, canAttack, forecast, terrainAt, manhattan, unitAt } from './board.js';

function tileValue(state, unit, tile) {
  const terr = terrainAt(state, tile.x, tile.y);
  let v = terr.cover * 0.06 + terr.def * 1.2 + terr.range * 2.5;
  if (terr.hazard) v -= terr.hazard * 1.6;
  // Danger: heroes who could hit this tile next round.
  for (const foe of state.units) {
    if (foe.hp <= 0 || foe.side === unit.side) continue;
    const reach = CLASSES[foe.cls].move + CLASSES[foe.cls].range[1];
    if (manhattan(foe, tile) <= reach) v -= 1.1;
    if (manhattan(foe, tile) === 1) v -= CLASSES[unit.cls].range[0] > 1 ? 4 : 0.6;
  }
  return v;
}

// Returns a plan: { path, targetId|null, ability:boolean, tile } where tile
// is an ability target tile (volley/fireball) when ability is true.
export function planEnemyActivation(state, unit) {
  const heroes = state.units.filter((u) => u.hp > 0 && u.side !== unit.side);
  const range = movementRange(state, unit);
  const cls = CLASSES[unit.cls];
  const abilityReady = unit.cooldown <= 0;
  let best = null;

  const consider = (score, plan) => {
    if (!best || score > best.score) best = { score, ...plan };
  };

  for (const node of range.values()) {
    const from = { x: node.x, y: node.y };
    const ground = tileValue(state, unit, from);
    const movedUnit = { ...unit, x: node.x, y: node.y };

    // Plain attacks from here.
    for (const hero of heroes) {
      if (!canAttack(state, movedUnit, hero, from)) continue;
      const f = forecast(state, movedUnit, hero);
      let score = ground + (f.hit / 100) * f.dmg * 2;
      if (f.kills) score += 30 + (hero.cls === 'cleric' ? 8 : 0);
      if (hero.cls === 'cleric') score += 4;
      if (hero.cls === 'mage' || hero.cls === 'archer') score += 2.5;
      if (f.counter) score -= (f.counter.hit / 100) * f.counter.dmg * 1.4;
      consider(score, { path: node.path, targetId: hero.id, ability: false });
    }

    // Signature abilities.
    if (abilityReady) {
      if (cls.ability.id === 'hexfire') {
        for (const hero of heroes) {
          const d = manhattan(from, hero);
          if (d < 1 || d > 3) continue;
          const splash = heroes.filter((h) => manhattan(h, hero) <= 1).length;
          consider(ground + splash * 11 + 4, {
            path: node.path, targetId: hero.id, ability: true, tile: { x: hero.x, y: hero.y },
          });
        }
      } else if (cls.ability.id === 'slam' || cls.ability.id === 'venom') {
        for (const hero of heroes) {
          if (manhattan(from, hero) !== 1) continue;
          const f = forecast(state, movedUnit, hero, { dmg: cls.dmg + 2 });
          consider(ground + (f.hit / 100) * f.dmg * 2 + 7 + (f.kills ? 30 : 0), {
            path: node.path, targetId: hero.id, ability: true,
          });
        }
      }
    }

    // No attack from here: advance toward the nearest hero, prefer cover.
    const nearest = Math.min(...heroes.map((h) => manhattan(from, h)));
    consider(ground - nearest * 1.7 - node.cost * 0.05, {
      path: node.path, targetId: null, ability: false,
    });
  }

  if (!best) return { path: [{ x: unit.x, y: unit.y }], targetId: null, ability: false };
  // A ranged unit already in a good spot should not wander into melee.
  if (best.targetId == null && cls.range[0] > 1) {
    const stay = range.get(`${unit.x},${unit.y}`);
    const nearestHere = Math.min(...heroes.map((h) => manhattan(unit, h)));
    if (nearestHere <= cls.range[1] + 1 && stay) best.path = stay.path;
  }
  return best;
}

// Which hero a splash centred on `tile` would catch (for AI + UI alike).
export function splashVictims(state, tile, side, shape) {
  return state.units.filter((u) => {
    if (u.hp <= 0 || u.side === side) return false;
    if (shape === 'plus') return manhattan(u, tile) <= 1;
    return Math.abs(u.x - tile.x) <= 1 && Math.abs(u.y - tile.y) <= 1; // 3x3
  });
}

export function adjacentHeroes(state, unit) {
  return state.units.filter(
    (u) => u.hp > 0 && u.side !== unit.side && manhattan(u, unit) === 1,
  );
}

export { unitAt };
