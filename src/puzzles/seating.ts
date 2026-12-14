import type { ShieldId } from '../engine/types';

export const ALL_SHIELDS: readonly ShieldId[] = [
  'lion',
  'cerf',
  'tour',
  'corbeau',
  'sanglier',
];

export const SEATING_SOLUTION: readonly [ShieldId, ShieldId, ShieldId, ShieldId] = [
  'tour',
  'lion',
  'cerf',
  'corbeau',
];

export interface SeatingCheckResult {
  solved: boolean;
  correctCount: number;
}

/**
 * Vérifie les contraintes du plan de table (salle 3) sur une disposition de 4 boucliers.
 */
export function satisfiesSeatingRules(order: readonly ShieldId[]): boolean {
  if (order.length !== 4) return false;
  if (new Set(order).size !== 4) return false;
  // Note barrée en marge : le Sanglier a déclaré forfait
  if (order.includes('sanglier')) return false;

  const idxLion = order.indexOf('lion');
  const idxCerf = order.indexOf('cerf');
  const idxTour = order.indexOf('tour');
  const idxCorbeau = order.indexOf('corbeau');

  if (idxLion < 0 || idxCerf < 0 || idxTour < 0 || idxCorbeau < 0) return false;

  // 1. Le Lion est strictement à gauche du Cerf, mais jamais en position 1 (index 0)
  if (idxLion === 0 || idxLion >= idxCerf) return false;
  // 2. La Tour est à une extrémité (1 ou 4) et jamais à côté du Corbeau
  if (idxTour !== 0 && idxTour !== 3) return false;
  if (Math.abs(idxTour - idxCorbeau) <= 1) return false;
  // 3. Le Corbeau est immédiatement à droite du Cerf
  if (idxCorbeau !== idxCerf + 1) return false;

  return true;
}

/**
 * Brute-force toutes les permutations de 4 blasons parmi 5 pour prouver l'unicité.
 */
export function solveSeating(): ShieldId[][] {
  const solutions: ShieldId[][] = [];
  const used = new Set<ShieldId>();
  const current: ShieldId[] = [];

  function backtrack(): void {
    if (current.length === 4) {
      if (satisfiesSeatingRules(current)) {
        solutions.push([...current]);
      }
      return;
    }
    for (const shield of ALL_SHIELDS) {
      if (used.has(shield)) continue;
      used.add(shield);
      current.push(shield);
      backtrack();
      current.pop();
      used.delete(shield);
    }
  }

  backtrack();
  return solutions;
}

/**
 * Compare la proposition du joueur (4 emplacements, éventuellement incomplets) à la solution.
 */
export function checkSeating(
  order: readonly (ShieldId | null)[],
): SeatingCheckResult {
  let correctCount = 0;
  for (let i = 0; i < SEATING_SOLUTION.length; i += 1) {
    if (order[i] === SEATING_SOLUTION[i]) {
      correctCount += 1;
    }
  }
  return {
    solved: order.length === SEATING_SOLUTION.length && correctCount === SEATING_SOLUTION.length,
    correctCount,
  };
}
