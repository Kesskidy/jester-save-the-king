import { describe, expect, it } from 'vitest';
import {
  checkCookingCode,
  computeCookingCode,
  HYPOCRAS_STEPS,
  toSeconds,
} from './cooking';

describe('cooking puzzle (salle 2)', () => {
  it('convertit correctement les unités médiévales en secondes', () => {
    expect(toSeconds(2, 'pater')).toBe(120);
    expect(toSeconds(1, 'miserere')).toBe(240);
    expect(toSeconds(12, 'ave')).toBe(360);
  });

  it('calcule 3-8-5 en ordre normal et 5-8-3 après échec', () => {
    expect(computeCookingCode(HYPOCRAS_STEPS, 'asc')).toEqual([3, 8, 5]);
    expect(computeCookingCode(HYPOCRAS_STEPS, 'desc')).toEqual([5, 8, 3]);
    expect(checkCookingCode([3, 8, 5], HYPOCRAS_STEPS, 'asc')).toBe(true);
    expect(checkCookingCode([5, 8, 3], HYPOCRAS_STEPS, 'desc')).toBe(true);
    expect(checkCookingCode([3, 8, 5], HYPOCRAS_STEPS, 'desc')).toBe(false);
  });
});
