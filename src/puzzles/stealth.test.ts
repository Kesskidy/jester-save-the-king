import { describe, expect, it } from 'vitest';
import { CHEF_TIMING, chefPhaseAt, isSpotted, pickBackTurnedSeconds } from './stealth';

describe('surveillance du Maître Queux (salle 2)', () => {
  it('il tourne le dos entre 15 et 30 s', () => {
    expect(pickBackTurnedSeconds(() => 0)).toBe(15);
    expect(pickBackTurnedSeconds(() => 0.9999)).toBeCloseTo(30, 2);
    for (let i = 0; i < 200; i++) {
      const s = pickBackTurnedSeconds();
      expect(s).toBeGreaterThanOrEqual(15);
      expect(s).toBeLessThanOrEqual(30);
    }
  });

  it("il prévient avant de se retourner, puis regarde, puis le cycle se termine", () => {
    const back = 20;
    expect(chefPhaseAt(0, back)).toBe('back');
    expect(chefPhaseAt(back - CHEF_TIMING.warningS - 0.01, back)).toBe('back');
    expect(chefPhaseAt(back - 0.5, back)).toBe('warning');
    expect(chefPhaseAt(back, back)).toBe('looking');
    expect(chefPhaseAt(back + CHEF_TIMING.lookS, back)).toBe('over');
  });

  it("seul un joueur à découvert pendant qu'il regarde est repéré", () => {
    expect(isSpotted('looking', false)).toBe(true);
    expect(isSpotted('looking', true)).toBe(false);
    expect(isSpotted('warning', false)).toBe(false);
    expect(isSpotted('back', false)).toBe(false);
  });
});
