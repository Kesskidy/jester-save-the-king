import { describe, expect, it } from 'vitest';
import {
  caesarDecode,
  caesarEncode,
  ROOM4_CIPHERTEXT,
  ROOM4_PLAINTEXT,
  ROOM4_SHIFT,
} from './caesar';

describe('caesar cipher (salle 4)', () => {
  it('décode le billet exact du GDD avec un décalage de 3', () => {
    expect(caesarDecode(ROOM4_CIPHERTEXT, ROOM4_SHIFT)).toBe(ROOM4_PLAINTEXT);
  });

  it('encode et décode en conservant accents, casse, espaces et ponctuation', () => {
    const sample = 'Épée nue, Coupe pleine ! (Lune III)';
    const encoded = caesarEncode(sample, 3);
    expect(encoded).toContain('É');
    expect(encoded).toContain('!');
    expect(caesarDecode(encoded, 3)).toBe(sample);
  });

  it('gère les décalages négatifs ou supérieurs à 26', () => {
    expect(caesarDecode(ROOM4_CIPHERTEXT, 29)).toBe(ROOM4_PLAINTEXT);
    expect(caesarEncode('XYZ', 3)).toBe('ABC');
    expect(caesarDecode('ABC', 3)).toBe('XYZ');
  });
});
