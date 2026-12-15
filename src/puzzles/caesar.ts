const ALPHA_LEN = 26;
const CODE_UPPER_A = 65;
const CODE_LOWER_A = 97;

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

export const ROOM4_PLAINTEXT_LINES = [
  "L'ivresse déborde et rit de la soif vaine,",
  "Un pâle anneau de lune éclipse l'or hautain,",
  "L'acier sans fourreau ouvre la pierre ancienne.",
] as const;

export const ROOM4_PLAINTEXT = ROOM4_PLAINTEXT_LINES.join('\n');
export const ROOM4_SHIFT = 3;
export const ROOM4_CIPHERTEXT = caesarEncode(ROOM4_PLAINTEXT, ROOM4_SHIFT);
