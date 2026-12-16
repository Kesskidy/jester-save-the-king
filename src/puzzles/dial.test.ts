import { describe, expect, it } from 'vitest';
import { checkDialCode, dialDigit, snapDial } from './dial';

describe('cadran du coffret (salle 6)', () => {
  it('lit le chiffre sous le repère du haut, dans les deux sens et après plusieurs tours', () => {
    expect(dialDigit(0)).toBe(0);
    expect(dialDigit(-36)).toBe(1); // tourné vers la gauche : le 1 monte sous le repère
    expect(dialDigit(36)).toBe(9);
    expect(dialDigit(-7 * 36)).toBe(7);
    expect(dialDigit(-7 * 36 - 720)).toBe(7);
    expect(dialDigit(3 * 36 + 1080)).toBe(7);
    expect(dialDigit(-7 * 36 + 15)).toBe(7); // à moins d'un demi-cran, on lit toujours 7
  });

  it('cale le disque sur le cran le plus proche', () => {
    expect(snapDial(17)).toBe(0);
    expect(snapDial(19)).toBe(36);
    expect(snapDial(-50)).toBe(-36);
  });

  it("n'accepte que le code exact, dans l'ordre", () => {
    const code = [7, 4, 9];
    expect(checkDialCode([7, 4, 9], code)).toBe(true);
    expect(checkDialCode([9, 4, 7], code)).toBe(false);
    expect(checkDialCode([1, 7, 1, 2], code)).toBe(false); // la date du décret (17/12) est un leurre
    expect(checkDialCode([7, 4], code)).toBe(false);
  });
});
