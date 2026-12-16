import { describe, expect, it } from 'vitest';
import { createAudioSettingsStore } from './audio-settings';
import { bindVideoToAudioSettings } from './media-audio';

describe('Synchronisation audio vidéo (media-audio.ts)', () => {
  it('synchronise immédiatement puis suit volume, mute et nettoyage', () => {
    const store = createAudioSettingsStore('test-media-audio-v1');
    const media = { volume: 1, muted: false };

    const unsub = bindVideoToAudioSettings(media, store);
    expect(media.volume).toBe(0.75);
    expect(media.muted).toBe(false);

    store.setVolume(0.4);
    expect(media.volume).toBe(0.4);
    expect(media.muted).toBe(false);

    store.toggleMute();
    expect(media.muted).toBe(true);

    store.toggleMute();
    expect(media.muted).toBe(false);
    expect(media.volume).toBe(0.4);

    unsub();
    store.setVolume(0.9);
    expect(media.volume).toBe(0.4);
  });
});
