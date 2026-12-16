import { Howler } from 'howler';
import {
  audioSettings,
  clampVolume,
  type AudioSettingsState,
  type AudioSettingsStore,
} from './audio-settings';

export interface MediaAudioTarget {
  volume: number;
  muted: boolean;
}

/**
 * Synchronise une balise <video> ou <audio> avec le store audio global (volume + muet).
 * Retourne la fonction de désabonnement à appeler dans `unmount()`.
 */
export function bindVideoToAudioSettings(
  media: MediaAudioTarget,
  store: AudioSettingsStore = audioSettings,
): () => void {
  const apply = (s: Readonly<AudioSettingsState>): void => {
    const vol = clampVolume(s.volume);
    media.volume = vol;
    media.muted = s.muted || vol <= 0;
  };
  apply(store.get());
  return store.subscribe(apply);
}

/**
 * Déverrouille l'AudioContext de Howler suite à un geste utilisateur (clic « Entrer »).
 */
export function unlockAudioContext(): void {
  try {
    const ctx = Howler.ctx;
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => undefined);
    }
  } catch {
    // Environnement headless / sans WebAudio
  }
}
