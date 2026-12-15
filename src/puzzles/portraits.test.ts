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

  it('laisse enfoncer n’importe quel portrait puis réinitialise au 3e si la combinaison est fausse', () => {
    const a1 = stepPortraitSequence([], 'duc');
    expect(a1).toEqual({ status: 'progress', pressed: ['duc'] });
    const a2 = stepPortraitSequence(a1.pressed, 'comtesse');
    expect(a2).toEqual({ status: 'progress', pressed: ['duc', 'comtesse'] });
    expect(stepPortraitSequence(a2.pressed, 'roi')).toEqual({ status: 'reset', pressed: [] });

    // Bons portraits mais dans le mauvais ordre → reset au 3e
    const b1 = stepPortraitSequence([], 'reine');
    const b2 = stepPortraitSequence(b1.pressed, 'roi');
    expect(stepPortraitSequence(b2.pressed, 'prince')).toEqual({ status: 'reset', pressed: [] });
  });

  it('ignore un re-clic sur un portrait déjà enclenché', () => {
    expect(stepPortraitSequence(['roi'], 'roi')).toEqual({ status: 'progress', pressed: ['roi'] });
  });
});
