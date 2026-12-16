const ALPHA_LEN = 26;
const CODE_UPPER_A = 65;
const CODE_LOWER_A = 97;

function isAsciiLetter(char: string): boolean {
  const code = char.charCodeAt(0);
  return (
    (code >= CODE_UPPER_A && code < CODE_UPPER_A + ALPHA_LEN) ||
    (code >= CODE_LOWER_A && code < CODE_LOWER_A + ALPHA_LEN)
  );
}

function shiftChar(char: string, shift: number): string {
  const code = char.charCodeAt(0);
  if (code >= CODE_UPPER_A && code < CODE_UPPER_A + ALPHA_LEN) {
    const normalized = (((code - CODE_UPPER_A + shift) % ALPHA_LEN) + ALPHA_LEN) % ALPHA_LEN;
    return String.fromCharCode(CODE_UPPER_A + normalized);
  }
  if (code >= CODE_LOWER_A && code < CODE_LOWER_A + ALPHA_LEN) {
    const normalized = (((code - CODE_LOWER_A + shift) % ALPHA_LEN) + ALPHA_LEN) % ALPHA_LEN;
    return String.fromCharCode(CODE_LOWER_A + normalized);
  }
  // Conserve accents, espaces et ponctuation
  return char;
}

export function caesarEncode(text: string, shift: number): string {
  let out = '';
  for (const ch of text) {
    out += shiftChar(ch, shift);
  }
  return out;
}

export function caesarDecode(text: string, shift: number): string {
  return caesarEncode(text, -shift);
}

/**
 * Normalise un décalage signé dans l'intervalle [-13, +13] pour refléter le sens de rotation de la roue :
 * négatif = anti-horaire (←), positif = horaire (→).
 */
export function normalizeSignedShift(shift: number): number {
  const mod = ((shift % ALPHA_LEN) + ALPHA_LEN) % ALPHA_LEN;
  return mod > ALPHA_LEN / 2 ? mod - ALPHA_LEN : mod;
}

export interface MoonCipherPhase {
  id: 'crescent' | 'half' | 'full';
  symbol: string;
  label: string;
  /** Décalage signé attendu pour décoder cette passe (- = gauche/anti-horaire, + = droite/horaire) */
  decodeShift: number;
}

/**
 * Les 3 passes lunaires de la salle 4 (dans l'ordre du cycle jusqu'à la pleine lune) :
 * 1. Croissant ☽ (flacon ☽ III + flèche ← au mur) → −3
 * 2. Demi-lune ◐ (flèche → + V au mur) → +5
 * 3. Pleine lune ○ (flèche ← + IX au mur) → −9
 */
export const ROOM4_MOON_PHASES: readonly MoonCipherPhase[] = [
  { id: 'crescent', symbol: '☽', label: 'Croissant', decodeShift: -3 },
  { id: 'half', symbol: '◐', label: 'Demi-lune', decodeShift: 5 },
  { id: 'full', symbol: '○', label: 'Pleine lune', decodeShift: -9 },
] as const;

export const ROOM4_MOON_SHIFTS = [-3, 5, -9] as const;

/**
 * Applique un décalage signé sur une seule couche lunaire (0 = ☽, 1 = ◐, 2 = ○),
 * c'est-à-dire 1 lettre ASCII sur 3 (i % 3 === phaseIndex).
 */
export function applyMoonPass(
  text: string,
  phaseIndex: number,
  signedShift: number,
  phaseCount: number = ROOM4_MOON_SHIFTS.length,
): string {
  let out = '';
  let letterIdx = 0;
  for (const ch of text) {
    if (isAsciiLetter(ch)) {
      out += letterIdx % phaseCount === phaseIndex ? shiftChar(ch, signedShift) : ch;
      letterIdx += 1;
    } else {
      out += ch;
    }
  }
  return out;
}

/** Encode un texte clair avec la clé lunaire (applique l'opposé de chaque decodeShift sur sa couche). */
export function encodeMoonCipher(
  plaintext: string,
  decodeShifts: readonly number[] = ROOM4_MOON_SHIFTS,
): string {
  let current = plaintext;
  for (let i = 0; i < decodeShifts.length; i += 1) {
    current = applyMoonPass(current, i, -(decodeShifts[i] ?? 0), decodeShifts.length);
  }
  return current;
}

/** Décode un texte chiffré en appliquant successivement les décalages signés de chaque passe lunaire. */
export function decodeMoonCipher(
  ciphertext: string,
  decodeShifts: readonly number[],
): string {
  let current = ciphertext;
  for (let i = 0; i < decodeShifts.length; i += 1) {
    current = applyMoonPass(current, i, decodeShifts[i] ?? 0, decodeShifts.length);
  }
  return current;
}

export const ROOM4_PLAINTEXT_LINES = [
  "L'ivresse déborde et rit de la soif vaine,",
  "Un pâle anneau de lune éclipse l'or hautain,",
  "L'acier sans fourreau ouvre la pierre ancienne.",
] as const;

export const ROOM4_PLAINTEXT = ROOM4_PLAINTEXT_LINES.join('\n');
export const ROOM4_SHIFT = 3;
export const ROOM4_CIPHERTEXT = encodeMoonCipher(ROOM4_PLAINTEXT, ROOM4_MOON_SHIFTS);

export function isMoonCipherSolved(decodedText: string): boolean {
  return decodedText === ROOM4_PLAINTEXT;
}
