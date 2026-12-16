import { describe, expect, it } from 'vitest';
import {
  applyTimerPenalty,
  clampRemainingSeconds,
  computeCandleVisualState,
  DEFAULT_CANDLE_DURATION_SEC,
  formatTimerDigital,
  getCandleUrgency,
} from './candle-timer';

describe('candle-timer (chrono bougie verticale)', () => {
  it('formate correctement les temps en MM:SS y compris les bornes', () => {
    expect(formatTimerDigital(1500)).toBe('25:00');
    expect(formatTimerDigital(605)).toBe('10:05');
    expect(formatTimerDigital(59.2)).toBe('01:00');
    expect(formatTimerDigital(0.1)).toBe('00:01');
    expect(formatTimerDigital(0)).toBe('00:00');
    expect(formatTimerDigital(-12)).toBe('00:00');
    expect(formatTimerDigital(Number.NaN)).toBe('00:00');
  });

  it('calcule les paliers d’urgence (normal, warn, critical, out)', () => {
    expect(getCandleUrgency(1500)).toBe('normal');
    expect(getCandleUrgency(301)).toBe('normal');
    expect(getCandleUrgency(300)).toBe('warn');
    expect(getCandleUrgency(121)).toBe('warn');
    expect(getCandleUrgency(120)).toBe('critical');
    expect(getCandleUrgency(1)).toBe('critical');
    expect(getCandleUrgency(0)).toBe('out');
    // Pour une bougie plus courte (ex. 60 s), les seuils s'adaptent proportionnellement
    expect(getCandleUrgency(60, 60)).toBe('normal');
    expect(getCandleUrgency(10, 60)).toBe('warn');
    expect(getCandleUrgency(4, 60)).toBe('critical');
  });

  it('fait fondre les calques de cire de manière monotone et garde un talon à 0', () => {
    const full = computeCandleVisualState(DEFAULT_CANDLE_DURATION_SEC);
    const half = computeCandleVisualState(DEFAULT_CANDLE_DURATION_SEC / 2);
    const low = computeCandleVisualState(15);
    const out = computeCandleVisualState(0);

    expect(full.waxFillRatio).toBe(1);
    expect(full.crownTravelRatio).toBe(0);
    expect(full.flameOpacity).toBe(1);
    expect(full.smokeOpacity).toBe(0);

    expect(half.waxFillRatio).toBeGreaterThan(low.waxFillRatio);
    expect(half.crownTravelRatio).toBeLessThan(low.crownTravelRatio);
    expect(low.flameScale).toBeLessThan(1);
    expect(low.flameScale).toBeGreaterThan(0.6);

    expect(out.waxFillRatio).toBeGreaterThan(0);
    expect(out.waxFillRatio).toBeLessThan(low.waxFillRatio);
    expect(out.flameOpacity).toBe(0);
    expect(out.flameScale).toBe(0);
    expect(out.smokeOpacity).toBe(1);
    expect(out.digital).toBe('00:00');
  });

  it('applique les pénalités d’indices sans jamais passer sous 0', () => {
    expect(applyTimerPenalty(100, 20)).toBe(80);
    expect(applyTimerPenalty(30, 40)).toBe(0);
    expect(applyTimerPenalty(100, -10)).toBe(100);
    expect(clampRemainingSeconds(9999, 1500)).toBe(1500);
  });
});
