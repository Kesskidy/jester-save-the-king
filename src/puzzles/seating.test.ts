import { describe, expect, it } from 'vitest';
import { checkSeating, SEATING_SOLUTION, solveSeating } from './seating';

describe('seating puzzle (salle 3)', () => {
  it('prouve par brute-force que la seule solution est Tour, Lion, Cerf, Corbeau', () => {
    const solutions = solveSeating();
    expect(solutions).toHaveLength(1);
    expect(solutions[0]).toEqual(['tour', 'lion', 'cerf', 'corbeau']);
    expect(solutions[0]).toEqual(SEATING_SOLUTION);
  });

  it('compte exactement le nombre de boucliers bien placés', () => {
    expect(checkSeating(['tour', 'lion', 'cerf', 'corbeau'])).toEqual({
      solved: true,
      correctCount: 4,
    });
    expect(checkSeating(['tour', 'sanglier', 'cerf', 'lion'])).toEqual({
      solved: false,
      correctCount: 2,
    });
    expect(checkSeating(['sanglier', 'corbeau', 'lion', 'tour'])).toEqual({
      solved: false,
      correctCount: 0,
    });
    expect(checkSeating([null, 'lion', null, 'corbeau'])).toEqual({
      solved: false,
      correctCount: 2,
    });
  });
});
