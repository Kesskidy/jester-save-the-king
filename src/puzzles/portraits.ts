export type PortraitId = 'duc' | 'reine' | 'roi' | 'prince' | 'comtesse';

/** Ordre exact dicté par le billet décodé en Salle 4 : COUPE PLEINE → BAGUE ARGENT → ÉPÉE NUE */
export const PORTRAIT_SOLUTION: readonly PortraitId[] = ['roi', 'reine', 'prince'];

export interface PortraitSequenceResult {
  status: 'progress' | 'solved' | 'reset';
  pressed: readonly PortraitId[];
}

/**
 * Avance d'une étape la combinaison des 5 portraits de la galerie (Salle 5).
 * Chaque portrait (même un leurre) peut être enfoncé jusqu'à 3 choix :
 * - Portrait déjà enfoncé → ignoré.
 * - Moins de 3 portraits enfoncés → `progress` (le portrait s'enfonce).
 * - Au 3e portrait enfoncé → `solved` si exactement Roi → Reine → Prince, sinon `reset`.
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
  const updated = [...pressed, next];
  if (updated.length < PORTRAIT_SOLUTION.length) {
    return { status: 'progress', pressed: updated };
  }
  const isCorrect = PORTRAIT_SOLUTION.every((id, idx) => updated[idx] === id);
  return isCorrect
    ? { status: 'solved', pressed: updated }
    : { status: 'reset', pressed: [] };
}
