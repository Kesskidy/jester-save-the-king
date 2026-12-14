/** Durée d'animation en ms, ramenée à 0 si le joueur a demandé moins d'animations. */
export const duration = (ms: number): number =>
  matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : ms;
