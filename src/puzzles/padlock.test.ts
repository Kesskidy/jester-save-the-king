import { describe, expect, it } from 'vitest';
import { BANQUET_ORDER_SPICES, checkPadlock, keySlips, padlockSolution, PADLOCK_SYMBOLS, ROOM1_JARS, stepRing } from './padlock';

describe('cadenas à bagues (salle 1)', () => {
  it('donne étoile, anneau, triangle à partir des épices du bon, dans son ordre', () => {
    expect(padlockSolution().map((i) => PADLOCK_SYMBOLS[i])).toEqual(['etoile', 'rond', 'triangle']);
  });

  it('refuse les symboles des bocaux leurres', () => {
    const decoys = ROOM1_JARS.filter((j) => !(BANQUET_ORDER_SPICES as readonly string[]).includes(j.spice)).map((j) => PADLOCK_SYMBOLS.indexOf(j.symbol));
    expect(checkPadlock(decoys)).toBe(false);
    expect(checkPadlock(padlockSolution())).toBe(true);
    expect(checkPadlock([...padlockSolution()].reverse())).toBe(false); // l'ordre compte
    expect(checkPadlock([0, 1])).toBe(false);
  });

  it('chaque bocal a un symbole différent', () => {
    expect(new Set(ROOM1_JARS.map((j) => j.symbol)).size).toBe(PADLOCK_SYMBOLS.length);
  });

  it('les bagues bouclent dans les deux sens', () => {
    expect(stepRing(5, 1)).toBe(0);
    expect(stepRing(0, -1)).toBe(5);
  });

  it('la clé décroche si on tire trop vite', () => {
    expect(keySlips(0.1, 100)).toBe(true); // 1 hauteur/s
    expect(keySlips(0.04, 100)).toBe(false); // 0,4 hauteur/s
    expect(keySlips(0.1, 0)).toBe(false);
  });
});
