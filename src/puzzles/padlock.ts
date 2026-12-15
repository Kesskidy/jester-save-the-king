// Salle 1 : cadenas à 3 bagues. Chaque bocal (vidéo salle1_fx_bocal-*.webm) s'ouvre sur un symbole peint sous son couvercle.
// Seules les épices du bon du banquet comptent, dans l'ordre du bon (bague I, II, III) ; les trois autres bocaux sont des leurres.

/** Symboles des bagues, dans l'ordre du ruban (images salle1_ui_symbole-<id>.webp). */
export const PADLOCK_SYMBOLS = ['carre', 'etoile', 'losange', 'rond', 'hexagone', 'triangle'] as const;
export type PadlockSymbol = (typeof PADLOCK_SYMBOLS)[number];

export const SYMBOL_LABELS: Record<PadlockSymbol, string> = {
  carre: 'un carré',
  etoile: 'une étoile à quatre branches',
  losange: 'un losange',
  rond: 'un anneau',
  hexagone: 'un hexagone',
  triangle: 'un triangle',
};

export type JarColor = 'rouge' | 'violet' | 'bleu-azur' | 'bleu' | 'rose' | 'vert';

export interface SpiceJar {
  color: JarColor;
  spice: string;
  symbol: PadlockSymbol;
}

export const BANQUET_ORDER_SPICES = ['cannelle', 'girofle', 'gingembre'] as const;

export const ROOM1_JARS: readonly SpiceJar[] = [
  // les trois bons bocaux (épices du bon)
  { color: 'rouge', spice: 'cannelle', symbol: 'etoile' },
  { color: 'violet', spice: 'girofle', symbol: 'rond' },
  { color: 'rose', spice: 'gingembre', symbol: 'triangle' },
  // leurres
  { color: 'bleu', spice: 'écorce de Vaux', symbol: 'losange' },
  { color: 'vert', spice: 'semence d’Alvère', symbol: 'hexagone' },
  { color: 'bleu-azur', spice: 'sel de Givrance', symbol: 'carre' },
];

/** Combinaison attendue (indices dans PADLOCK_SYMBOLS) : le symbole de chaque épice du bon, dans l'ordre du bon. */
export function padlockSolution(
  jars: readonly SpiceJar[] = ROOM1_JARS,
  spices: readonly string[] = BANQUET_ORDER_SPICES,
): number[] {
  return spices.map((spice) => {
    const jar = jars.find((j) => j.spice === spice);
    if (!jar) throw new Error(`Aucun bocal pour l'épice ${spice}`);
    return PADLOCK_SYMBOLS.indexOf(jar.symbol);
  });
}

export function checkPadlock(rings: readonly number[]): boolean {
  const solution = padlockSolution();
  return rings.length === solution.length && rings.every((v, i) => v === solution[i]);
}

/** Indice de bague après un cran (boucle sur les 6 symboles). */
export function stepRing(index: number, delta: number): number {
  const n = PADLOCK_SYMBOLS.length;
  return (((index + delta) % n) + n) % n;
}

/**
 * Mini-jeu de la clé : la clé décroche si on tire trop vite.
 * `speed` en hauteurs de scène par seconde.
 */
export const KEY_PULL_MAX_SPEED = 0.55;

export function keySlips(dyFraction: number, dtMs: number): boolean {
  if (dtMs <= 0) return false;
  return dyFraction / (dtMs / 1000) > KEY_PULL_MAX_SPEED;
}
