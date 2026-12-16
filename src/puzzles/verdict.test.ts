import { describe, expect, it } from 'vitest';
import {
  canPresentTwins,
  computeRank,
  initialVerdict,
  isGuilty,
  presentEvidence,
  presentTwins,
  type VerdictState,
} from './verdict';

const clearAll = (s: VerdictState): VerdictState => {
  s = presentEvidence(s, 'queux', 'registre-reserve').state;
  s = presentEvidence(s, 'connetable', 'registre-rondes').state;
  return presentEvidence(s, 'echanson', 'ordre-requisition').state;
};

describe('verdict (salle 7)', () => {
  it('commence à 3 cœurs, 2 si la cloche a sonné', () => {
    expect(initialVerdict(false).hearts).toBe(3);
    expect(initialVerdict(true).hearts).toBe(2);
  });

  it('disculpe chaque innocent avec sa seule preuve', () => {
    const s = clearAll(initialVerdict(false));
    expect(s.cleared).toEqual(['queux', 'connetable', 'echanson']);
    expect(s.hearts).toBe(3);
  });

  it('une mauvaise preuve coûte un cœur ; à zéro c’est la défaite', () => {
    let r = presentEvidence(initialVerdict(true), 'queux', 'registre-rondes');
    expect(r.outcome).toBe('wrong');
    expect(r.state.hearts).toBe(1);
    r = presentEvidence(r.state, 'echanson', 'sceau-or');
    expect(r.outcome).toBe('defeat');
    expect(r.state.errors).toBe(2);
  });

  it('refuse d’accuser le Chambellan avant les trois disculpations, sans pénalité', () => {
    const r = presentEvidence(initialVerdict(false), 'chambellan', 'lambeau-bleu');
    expect(r.outcome).toBe('locked');
    expect(r.state.hearts).toBe(3);
  });

  it('démasque le Chambellan après les trois preuves, dans n’importe quel ordre', () => {
    let s = clearAll(initialVerdict(false));
    let r = presentEvidence(s, 'chambellan', 'sceau-or');
    expect(r.outcome).toBe('accusation');
    r = presentEvidence(r.state, 'chambellan', 'sceau-or');
    expect(r.outcome).toBe('already');
    r = presentEvidence(r.state, 'chambellan', 'lambeau-bleu');
    s = presentEvidence(r.state, 'chambellan', 'livre-comptes').state;
    expect(isGuilty(s)).toBe(true);
    expect(s.hearts).toBe(3);
  });

  it('une preuve innocente contre le Chambellan est une erreur', () => {
    const r = presentEvidence(clearAll(initialVerdict(false)), 'chambellan', 'registre-reserve');
    expect(r.outcome).toBe('wrong');
  });

  it('les flacons jumeaux : les deux, et seulement en ouverture', () => {
    const all = ['flacon-vide', 'flacon-belladone-2'] as const;
    const s = initialVerdict(false);
    expect(canPresentTwins(s, ['flacon-vide'])).toBe(false);
    expect(canPresentTwins(s, all)).toBe(true);
    expect(canPresentTwins(presentTwins(s), all)).toBe(false);
    expect(canPresentTwins(presentEvidence(s, 'queux', 'registre-reserve').state, all)).toBe(false);
  });

  it('calcule le rang, les flacons jumeaux font monter d’un cran', () => {
    expect(computeRank({ secondsLeft: 400, errors: 0, paidHints: 1, twinBonus: false })).toBe('bouffon-du-roi');
    expect(computeRank({ secondsLeft: 100, errors: 1, paidHints: 0, twinBonus: false })).toBe('fou-de-la-cour');
    expect(computeRank({ secondsLeft: 400, errors: 2, paidHints: 0, twinBonus: false })).toBe('fou-tout-court');
    expect(computeRank({ secondsLeft: 400, errors: 2, paidHints: 0, twinBonus: true })).toBe('fou-de-la-cour');
    expect(computeRank({ secondsLeft: 100, errors: 1, paidHints: 0, twinBonus: true })).toBe('bouffon-du-roi');
  });
});
