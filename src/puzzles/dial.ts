/** Salle 6 : cadran de coffre-fort à 10 crans (0 à 9), lu sous le repère du haut. */
export const DIAL_NOTCHES = 10;
export const NOTCH_DEG = 360 / DIAL_NOTCHES;

/** Le chiffre d est gravé à d × 36° (sens horaire) : disque tourné de `deg`, le repère du haut lit −deg / 36. */
export function dialDigit(deg: number): number {
  const n = Math.round(-deg / NOTCH_DEG) % DIAL_NOTCHES;
  return (n + DIAL_NOTCHES) % DIAL_NOTCHES;
}

/** Angle calé sur le cran le plus proche (le disque « tombe » dans le cran). */
export function snapDial(deg: number): number {
  return Math.round(deg / NOTCH_DEG) * NOTCH_DEG;
}

/** Le pêne ne bouge que si les chiffres validés sont exactement le code, dans l'ordre. */
export function checkDialCode(entered: readonly number[], code: readonly number[]): boolean {
  return entered.length === code.length && entered.every((d, i) => d === code[i]);
}
