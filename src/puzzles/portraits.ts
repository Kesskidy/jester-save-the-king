export type PortraitId = 'duc' | 'reine' | 'roi' | 'prince' | 'comtesse';

/** Ordre exact dicté par le billet décodé en Salle 4 : COUPE PLEINE → BAGUE ARGENT → ÉPÉE NUE */
export const PORTRAIT_SOLUTION: readonly PortraitId[] = ['roi', 'reine', 'prince'];

export interface PortraitSequenceResult {
  status: 'progress' | 'solved' | 'reset';
  pressed: readonly PortraitId[];
}

/**
 * Avance d'une étape la combinaison des 5 portraits de la galerie (Salle 5).
 * - Bon portrait au bon rang → s'enclenche (`progress`, puis `solved` au 3e).
 * - Portrait déjà enclenché → ignoré (évite un faux échec sur double-clic).
 * - Leurre (duc / comtesse) ou mauvais ordre → tout retombe (`reset`).
 */
export function stepPortraitSequence(
  pressed: readonly PortraitId[],
  next: PortraitId,
): PortraitSequenceResult {
  if (pressed.length >= PORTRAIT_SOLUTION.length) {
    return { status: 'solved', pressed: [...pressed] };
  }
  if (pressed.includes(next)) {
    return { status: 'progress', pressed: [...pressed] };
  }
  const expected = PORTRAIT_SOLUTION[pressed.length];
  if (next !== expected) {
    return { status: 'reset', pressed: [] };
  }
  const updated = [...pressed, next];
  return {
    status: updated.length === PORTRAIT_SOLUTION.length ? 'solved' : 'progress',
    pressed: updated,
  };
}
