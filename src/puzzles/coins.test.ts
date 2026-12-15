import { describe, expect, it } from 'vitest';
import { checkCoffer, dealCoins, FAKE_WEIGHT, REAL_WEIGHT, weigh, WEIGHINGS_PER_TRY } from './coins';

describe('pièces du Chambellan (salle 6)', () => {
  it('distribue 8 pièces dont exactement 3 fausses, quel que soit le hasard', () => {
    for (const seed of [0, 0.3, 0.99]) {
      const w = dealCoins(() => seed);
      expect(w).toHaveLength(8);
      expect(w.filter((x) => x === FAKE_WEIGHT)).toHaveLength(3);
      expect(w.filter((x) => x === REAL_WEIGHT)).toHaveLength(5);
    }
  });

  it('le trébuchet penche du côté le plus lourd', () => {
    expect(weigh([10, 10], [10, 7])).toBe('left');
    expect(weigh([7], [10])).toBe('right');
    expect(weigh([10, 7], [7, 10])).toBe('equal');
    expect(weigh([], [])).toBe('equal');
  });

  it('le coffret n’accepte que les 3 fausses pièces', () => {
    expect(checkCoffer([7, 7, 7])).toBe(true);
    expect(checkCoffer([7, 7, 10])).toBe(false);
    expect(checkCoffer([7, 7])).toBe(false);
  });
});

describe('difficulté : 5 pesées suffisent toujours, par pure déduction', () => {
  // Stratégie que les indices du rat enseignent : peser les paires, puis départager deux paires équilibrées.
  function solveByPairs(w: readonly number[]): { fakes: number[]; weighings: number } {
    let weighings = 0;
    const scale = (l: number[], r: number[]) => {
      weighings++;
      return weigh(l.map((i) => w[i]!), r.map((i) => w[i]!));
    };
    const fakes: number[] = [];
    const level: [number, number][] = [];
    for (const [a, b] of [[0, 1], [2, 3], [4, 5], [6, 7]] as [number, number][]) {
      const r = scale([a], [b]);
      if (r === 'equal') level.push([a, b]);
      else fakes.push(r === 'left' ? b : a); // la plus légère est fausse
    }
    if (fakes.length === 1) {
      // trois paires équilibrées : l'une est une paire de fausses ; comparer deux d'entre elles suffit
      const [p, q, s] = level as [[number, number], [number, number], [number, number]];
      const r = scale([p[0]], [q[0]]);
      fakes.push(...(r === 'equal' ? s : r === 'left' ? q : p));
    }
    return { fakes: fakes.sort(), weighings };
  }

  it('retrouve les 3 fausses dans les 56 répartitions possibles', () => {
    let cases = 0;
    for (let a = 0; a < 8; a++)
      for (let b = a + 1; b < 8; b++)
        for (let c = b + 1; c < 8; c++) {
          const w = Array.from({ length: 8 }, (_, i) => (i === a || i === b || i === c ? FAKE_WEIGHT : REAL_WEIGHT));
          const { fakes, weighings } = solveByPairs(w);
          expect(fakes).toEqual([a, b, c]);
          expect(weighings).toBeLessThanOrEqual(WEIGHINGS_PER_TRY);
          cases++;
        }
    expect(cases).toBe(56);
  });
});
