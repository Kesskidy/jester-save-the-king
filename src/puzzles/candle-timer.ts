export const DEFAULT_CANDLE_DURATION_SEC = 25 * 60;

export type CandleUrgency = 'normal' | 'warn' | 'critical' | 'out';

export interface CandleVisualState {
  remainingSec: number;
  totalSec: number;
  /** Fraction de temps restant (0 = écoulé, 1 = plein) */
  ratio: number;
  /** Hauteur visible de la colonne de cire (0.08..1.0) pour garder un talon réaliste */
  waxFillRatio: number;
  /** Avancée verticale du sommet fondu + flamme (0 = haut, 1 = talon en bas) */
  crownTravelRatio: number;
  /** Échelle de la flamme (diminue légèrement dans les 30 dernières secondes, 0 si éteinte) */
  flameScale: number;
  /** Opacité de la flamme (1 allumée, 0 éteinte) */
  flameOpacity: number;
  /** Opacité du filet de fumée après extinction (0 allumée, 1 éteinte) */
  smokeOpacity: number;
  urgency: CandleUrgency;
  /** Format numérique MM:SS */
  digital: string;
}

const MIN_BURNING_WAX = 0.12;
const EXTINGUISHED_STUB_WAX = 0.08;

export function clampRemainingSeconds(remainingSec: number, totalSec: number): number {
  const safeTotal = Number.isFinite(totalSec) && totalSec > 0 ? totalSec : DEFAULT_CANDLE_DURATION_SEC;
  if (!Number.isFinite(remainingSec)) return safeTotal;
  return Math.max(0, Math.min(safeTotal, remainingSec));
}

export function formatTimerDigital(remainingSec: number): string {
  if (!Number.isFinite(remainingSec) || remainingSec <= 0) return '00:00';
  const wholeSec = Math.ceil(remainingSec);
  const mins = Math.floor(wholeSec / 60);
  const secs = wholeSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function getCandleUrgency(remainingSec: number, totalSec: number = DEFAULT_CANDLE_DURATION_SEC): CandleUrgency {
  const safeTotal = Number.isFinite(totalSec) && totalSec > 0 ? totalSec : DEFAULT_CANDLE_DURATION_SEC;
  const clamped = clampRemainingSeconds(remainingSec, safeTotal);
  if (clamped <= 0) return 'out';
  const criticalThreshold = Math.min(120, safeTotal * 0.08);
  const warnThreshold = Math.min(300, safeTotal * 0.2);
  if (clamped <= criticalThreshold) return 'critical';
  if (clamped <= warnThreshold) return 'warn';
  return 'normal';
}

export function applyTimerPenalty(
  remainingSec: number,
  penaltySec: number,
  totalSec: number = DEFAULT_CANDLE_DURATION_SEC,
): number {
  const current = clampRemainingSeconds(remainingSec, totalSec);
  if (!Number.isFinite(penaltySec) || penaltySec <= 0) return current;
  return Math.max(0, current - penaltySec);
}

/**
 * Calcule la géométrie complète des calques de la bougie chrono :
 * - socle fixe en bas
 * - corps de cire qui descend sans s'étirer (masque + translation)
 * - sommet fondu + coulures qui suit le haut de la cire
 * - flamme + halo posés sur la mèche
 */
export function computeCandleVisualState(
  remainingSec: number,
  totalSec: number = DEFAULT_CANDLE_DURATION_SEC,
): CandleVisualState {
  const safeTotal = Number.isFinite(totalSec) && totalSec > 0 ? totalSec : DEFAULT_CANDLE_DURATION_SEC;
  const clamped = clampRemainingSeconds(remainingSec, safeTotal);
  const ratio = clamped / safeTotal;
  const urgency = getCandleUrgency(clamped, safeTotal);

  const isOut = clamped <= 0;
  const waxFillRatio = isOut
    ? EXTINGUISHED_STUB_WAX
    : MIN_BURNING_WAX + ratio * (1 - MIN_BURNING_WAX);

  const crownTravelRatio = 1 - waxFillRatio;

  let flameScale = 1;
  if (isOut) {
    flameScale = 0;
  } else if (clamped < 30) {
    flameScale = 0.62 + (clamped / 30) * 0.38;
  }

  return {
    remainingSec: clamped,
    totalSec: safeTotal,
    ratio,
    waxFillRatio,
    crownTravelRatio,
    flameScale,
    flameOpacity: isOut ? 0 : 1,
    smokeOpacity: isOut ? 1 : 0,
    urgency,
    digital: formatTimerDigital(clamped),
  };
}
