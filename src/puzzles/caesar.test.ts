import { describe, expect, it } from 'vitest';
import {
  applyMoonPass,
  caesarDecode,
  caesarEncode,
  decodeMoonCipher,
  encodeMoonCipher,
  isMoonCipherSolved,
  normalizeSignedShift,
  ROOM4_CIPHERTEXT,
  ROOM4_MOON_SHIFTS,
  ROOM4_PLAINTEXT,
} from './caesar';

describe('caesar & chiffrement 3 lunes (salle 4)', () => {
  it('encode et décode un César simple en conservant accents, casse, espaces et ponctuation', () => {
    const sample = 'Épée nue, Coupe pleine ! (Lune III)';
    const encoded = caesarEncode(sample, 3);
    expect(encoded).toContain('É');
    expect(encoded).toContain('!');
    expect(caesarDecode(encoded, 3)).toBe(sample);
    expect(caesarEncode('XYZ', 3)).toBe('ABC');
    expect(caesarDecode('ABC', 3)).toBe('XYZ');
  });

  it('normalise les décalages signés entre -13 et +13', () => {
    expect(normalizeSignedShift(-3)).toBe(-3);
    expect(normalizeSignedShift(5)).toBe(5);
    expect(normalizeSignedShift(-9)).toBe(-9);
    expect(normalizeSignedShift(23)).toBe(-3);
    expect(normalizeSignedShift(-21)).toBe(5);
  });

  it('ne révèle le poème complet qu’après les 3 passes lunaires (−3, +5, −9)', () => {
    // Aucun décalage César uniforme seul ne permet de lire le billet
    for (let s = 0; s < 26; s += 1) {
      expect(caesarDecode(ROOM4_CIPHERTEXT, s)).not.toBe(ROOM4_PLAINTEXT);
    }

    // Passe 1 (Croissant ☽ : −3) → message encore illisible
    const afterPass1 = applyMoonPass(ROOM4_CIPHERTEXT, 0, -3);
    expect(isMoonCipherSolved(afterPass1)).toBe(false);

    // Passe 2 (Demi-lune ◐ : +5) → message toujours illisible
    const afterPass2 = applyMoonPass(afterPass1, 1, 5);
    expect(isMoonCipherSolved(afterPass2)).toBe(false);

    // Passe 3 (Pleine lune ○ : −9) → message en clair !
    const afterPass3 = applyMoonPass(afterPass2, 2, -9);
    expect(afterPass3).toBe(ROOM4_PLAINTEXT);
    expect(isMoonCipherSolved(afterPass3)).toBe(true);
  });

  it('encodeMoonCipher et decodeMoonCipher sont inverses l’un de l’autre', () => {
    expect(decodeMoonCipher(ROOM4_CIPHERTEXT, ROOM4_MOON_SHIFTS)).toBe(ROOM4_PLAINTEXT);
    const custom = encodeMoonCipher('Banquet royal !', [-2, 4, -7]);
    expect(decodeMoonCipher(custom, [-2, 4, -7])).toBe('Banquet royal !');
  });
});
