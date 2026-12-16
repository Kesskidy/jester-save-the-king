import { describe, expect, it } from 'vitest';
import {
  clampVolume,
  DEFAULT_AUDIO_SETTINGS,
  effectiveAudioVolume,
  setAudioVolume,
  toggleAudioMute,
} from '../engine/audio-settings';

describe('audio-settings (son on/off & volume)', () => {
  it('borne correctement le volume entre 0 et 1', () => {
    expect(clampVolume(-0.5)).toBe(0);
    expect(clampVolume(1.8)).toBe(1);
    expect(clampVolume(0.456)).toBe(0.46);
    expect(clampVolume(Number.NaN)).toBe(DEFAULT_AUDIO_SETTINGS.volume);
  });

  it('coupe le son quand le volume tombe à 0 et mémorise le volume précédent pour le réactiver', () => {
    const base = setAudioVolume(DEFAULT_AUDIO_SETTINGS, 0.6);
    expect(base.muted).toBe(false);
    expect(effectiveAudioVolume(base)).toBe(0.6);

    const zeroed = setAudioVolume(base, 0);
    expect(zeroed.muted).toBe(true);
    expect(effectiveAudioVolume(zeroed)).toBe(0);
    expect(zeroed.lastNonZeroVolume).toBe(0.6);

    const unmuted = toggleAudioMute(zeroed);
    expect(unmuted.muted).toBe(false);
    expect(unmuted.volume).toBe(0.6);
    expect(effectiveAudioVolume(unmuted)).toBe(0.6);
  });

  it('réactive automatiquement le son quand on glisse le slider au-dessus de 0', () => {
    const muted = toggleAudioMute(DEFAULT_AUDIO_SETTINGS);
    expect(muted.muted).toBe(true);

    const raised = setAudioVolume(muted, 0.35);
    expect(raised.muted).toBe(false);
    expect(raised.volume).toBe(0.35);
    expect(effectiveAudioVolume(raised)).toBe(0.35);
  });

  it('réactive correctement le son si volume=0 avec muted=false (état incohérent)', () => {
    const broken = { volume: 0, muted: false, lastNonZeroVolume: 0.55 };
    const fixed = toggleAudioMute(broken);
    expect(fixed.muted).toBe(false);
    expect(fixed.volume).toBe(0.55);
    expect(effectiveAudioVolume(fixed)).toBe(0.55);
  });
});
