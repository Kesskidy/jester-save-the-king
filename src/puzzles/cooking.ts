export type MedievalTimeUnit = 'ave' | 'pater' | 'miserere';

export const MEDIEVAL_UNIT_SECONDS: Record<MedievalTimeUnit, number> = {
  ave: 30,
  pater: 60,
  miserere: 240,
};

export interface RecipeStep {
  spice: string;
  recipeNumber: number;
  count: number;
  unit: MedievalTimeUnit;
  label: string;
}

export type CookingSortOrder = 'asc' | 'desc';

export const HYPOCRAS_STEPS: readonly RecipeStep[] = [
  { spice: 'girofle', recipeNumber: 3, count: 2, unit: 'pater', label: 'Deux Pater' },
  { spice: 'gingembre', recipeNumber: 8, count: 1, unit: 'miserere', label: 'Un Miserere' },
  { spice: 'cannelle', recipeNumber: 5, count: 12, unit: 'ave', label: 'Douze Ave' },
];

export function toSeconds(count: number, unit: MedievalTimeUnit): number {
  return count * MEDIEVAL_UNIT_SECONDS[unit];
}

export function computeCookingCode(
  steps: readonly RecipeStep[],
  order: CookingSortOrder = 'asc',
): number[] {
  const sorted = [...steps].sort((a, b) => {
    const diff = toSeconds(a.count, a.unit) - toSeconds(b.count, b.unit);
    return order === 'asc' ? diff : -diff;
  });
  return sorted.map((s) => s.recipeNumber);
}

export function checkCookingCode(
  attempt: readonly number[],
  steps: readonly RecipeStep[],
  order: CookingSortOrder,
): boolean {
  const expected = computeCookingCode(steps, order);
  if (attempt.length !== expected.length) return false;
  return expected.every((digit, i) => attempt[i] === digit);
}
