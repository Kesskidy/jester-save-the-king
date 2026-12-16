// Salle 2 : cycle de surveillance du Maître Queux (logique pure, sans DOM).
// Il tourne le dos entre 15 et 30 s (tirage au hasard), s'arrête de siffloter juste avant de se retourner,
// puis regarde la cuisine quelques secondes. Être à découvert pendant qu'il regarde = expulsé.

export type ChefPhase = 'back' | 'warning' | 'looking';

export const CHEF_TIMING = {
  /** durée minimale dos tourné (s), alerte comprise */
  backMinS: 15,
  /** durée maximale dos tourné (s), alerte comprise */
  backMaxS: 30,
  /** il cesse de siffloter et sa toque oscille, juste avant de pivoter (s) */
  warningS: 1.5,
  /** temps passé à fixer la cuisine (s) */
  lookS: 3,
} as const;

/** Durée du prochain « dos tourné », tirée entre 15 et 30 s. */
export function pickBackTurnedSeconds(random: () => number = Math.random): number {
  return CHEF_TIMING.backMinS + random() * (CHEF_TIMING.backMaxS - CHEF_TIMING.backMinS);
}

/** Phase du chef t secondes après le début d'un cycle ; 'over' quand le cycle est fini (en tirer un nouveau). */
export function chefPhaseAt(t: number, backS: number): ChefPhase | 'over' {
  if (t < backS - CHEF_TIMING.warningS) return 'back';
  if (t < backS) return 'warning';
  if (t < backS + CHEF_TIMING.lookS) return 'looking';
  return 'over';
}

export function isSpotted(phase: ChefPhase | 'over', hidden: boolean): boolean {
  return phase === 'looking' && !hidden;
}
