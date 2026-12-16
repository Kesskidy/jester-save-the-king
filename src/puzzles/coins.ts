/** Salle 6 : 8 pièces, dont 3 fausses (fourrées au plomb, plus légères), à isoler au trébuchet. */
export const REAL_WEIGHT = 10;
export const FAKE_WEIGHT = 7;
export const COIN_COUNT = 8;
export const FAKE_COUNT = 3;
export const WEIGHINGS_PER_TRY = 5;

export type ScaleResult = 'left' | 'right' | 'equal';

/** Poids des 8 pièces, les 3 fausses placées au hasard (random injectable pour les tests). */
export function dealCoins(random: () => number = Math.random): number[] {
  const weights: number[] = Array.from({ length: COIN_COUNT }, (_, i) => (i < FAKE_COUNT ? FAKE_WEIGHT : REAL_WEIGHT));
  for (let i = weights.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [weights[i], weights[j]] = [weights[j]!, weights[i]!];
  }
  return weights;
}

/** Côté le plus lourd du trébuchet. */
export function weigh(left: readonly number[], right: readonly number[]): ScaleResult {
  const l = left.reduce((s, w) => s + w, 0);
  const r = right.reduce((s, w) => s + w, 0);
  return l === r ? 'equal' : l > r ? 'left' : 'right';
}

/** Le contrepoids du coffret ne bascule qu'avec exactement les 3 fausses pièces. */
export function checkCoffer(weights: readonly number[]): boolean {
  return weights.length === FAKE_COUNT && weights.every((w) => w === FAKE_WEIGHT);
}
