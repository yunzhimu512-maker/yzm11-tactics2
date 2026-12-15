// Fog Harbor Wardens — the enemy turn. A greedy but readable tactician: each wraith moves toward the
// nearest living warden, attacks the most valuable target it can reach, and otherwise closes in. The
// AI uses the same rule functions the player does, so what the enemy does is always what the board shows.

import { dist, moveRange, targetTiles, attackOf, defenseOf, doAttack, moveUnit, endUnitTurn, unitAt, currentUnit } from './state.js';

/** The nearest living ally to a foe, preferring the one it can damage most when they tie. */
function nearestWarden(state, foe) {
  const allies = state.units.filter((u) => u.side === 'ally' && u.hp > 0);
  if (allies.length === 0) return null;
  let best = allies[0];
  let bestScore = dist(foe, best) * 100 - attackOf(state, foe);
  for (const a of allies) {
    const score = dist(foe, a) * 100 - (a.hp / 10);
    if (score < bestScore) {
      best = a;
      bestScore = score;
    }
  }
  return best;
}

/** Step the enemy once: move then attack, or attack in place. Returns true when it has acted. */
export function enemyStep(state) {
  const foe = currentUnit(state);
  if (!foe || foe.side !== 'foe') return false;

  const reach = targetTiles(state, foe, [{ col: foe.col, row: foe.row }]);
  if (reach.length > 0) {
    // A target is in range from where it stands: hit the one it hurts most.
    let pick = null;
    let pickScore = -Infinity;
    for (const t of reach) {
      const u = unitAt(state, t.col, t.row);
      const score = u ? attackOf(state, foe) - defenseOf(state, u) : 0;
      if (u && score > pickScore) {
        pick = u;
        pickScore = score;
      }
    }
    doAttack(state, foe, pick);
    endUnitTurn(state, foe);
    return true;
  }

  // No target in reach: step toward the nearest warden if a free tile is nearer.
  const target = nearestWarden(state, foe);
  if (target) {
    const options = moveRange(state, foe);
    let best = null;
    let bestDist = dist(foe, target);
    for (const t of options) {
      const d = dist(t, target);
      if (d < bestDist) {
        bestDist = d;
        best = t;
      }
    }
    if (best) moveUnit(state, foe, best.col, best.row);

    // Moving may have brought a warden into reach.
    const reach2 = targetTiles(state, foe, [{ col: foe.col, row: foe.row }]);
    if (reach2.length > 0) {
      let pick = null;
      let pickScore = -Infinity;
      for (const t of reach2) {
        const u = unitAt(state, t.col, t.row);
        const score = u ? attackOf(state, foe) - defenseOf(state, u) : 0;
        if (u && score > pickScore) {
          pick = u;
          pickScore = score;
        }
      }
      doAttack(state, foe, pick);
    }
  }
  endUnitTurn(state, foe);
  return true;
}
