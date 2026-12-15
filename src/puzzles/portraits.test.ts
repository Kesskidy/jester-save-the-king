import { describe, expect, it } from 'vitest';
import { PORTRAIT_SOLUTION, stepPortraitSequence } from './portraits';

describe('énigme des 5 portraits (salle 5)', () => {
  it('valide la séquence exacte Roi → Reine → Prince', () => {
    const s1 = stepPortraitSequence([], 'roi');
    expect(s1).toEqual({ status: 'progress', pressed: ['roi'] });

    const s2 = stepPortraitSequence(s1.pressed, 'reine');
    expect(s2).toEqual({ status: 'progress', pressed: ['roi', 'reine'] });

    const s3 = stepPortraitSequence(s2.pressed, 'prince');
    expect(s3).toEqual({ status: 'solved', pressed: [...PORTRAIT_SOLUTION] });
  });

  it('réinitialise sur un leurre (duc ou comtesse) ou un mauvais ordre', () => {
    expect(stepPortraitSequence([], 'duc')).toEqual({ status: 'reset', pressed: [] });
    expect(stepPortraitSequence(['roi'], 'comtesse')).toEqual({ status: 'reset', pressed: [] });
    expect(stepPortraitSequence(['roi'], 'prince')).toEqual({ status: 'reset', pressed: [] });
  });

  it('ignore un re-clic sur un portrait déjà enclenché', () => {
    expect(stepPortraitSequence(['roi'], 'roi')).toEqual({ status: 'progress', pressed: ['roi'] });
  });
});
