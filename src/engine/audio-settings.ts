import { Howler } from 'howler';

const AUDIO_STORAGE_KEY = 'escape-chateau-audio-v1';

export interface AudioSettingsState {
  /** Volume global 0..1 */
  volume: number;
  /** True si le son est coupé */
  muted: boolean;
  /** Dernier volume > 0 pour restaurer au dé-mute */
  lastNonZeroVolume: number;
}

export const DEFAULT_AUDIO_SETTINGS: AudioSettingsState = {
  volume: 0.75,
  muted: false,
  lastNonZeroVolume: 0.75,
};

export function clampVolume(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_AUDIO_SETTINGS.volume;
  return Math.round(Math.max(0, Math.min(1, value)) * 100) / 100;
}

export function setAudioVolume(state: AudioSettingsState, nextRaw: number): AudioSettingsState {
  const volume = clampVolume(nextRaw);
  if (volume <= 0) {
    return {
      volume: 0,
      muted: true,
      lastNonZeroVolume: state.lastNonZeroVolume > 0 ? state.lastNonZeroVolume : DEFAULT_AUDIO_SETTINGS.lastNonZeroVolume,
    };
  }
  return {
    volume,
    muted: false,
    lastNonZeroVolume: volume,
  };
}

export function toggleAudioMute(state: AudioSettingsState): AudioSettingsState {
  const currentVol = clampVolume(state.volume);
  if (state.muted || currentVol <= 0) {
    const restored = currentVol > 0 ? currentVol : state.lastNonZeroVolume > 0 ? state.lastNonZeroVolume : 0.75;
    const safeRestored = clampVolume(restored);
    return {
      volume: safeRestored,
      muted: false,
      lastNonZeroVolume: safeRestored,
    };
  }
  return {
    volume: currentVol,
    muted: true,
    lastNonZeroVolume: currentVol,
  };
}

export function effectiveAudioVolume(state: AudioSettingsState): number {
  return state.muted ? 0 : clampVolume(state.volume);
}

type AudioListener = (state: Readonly<AudioSettingsState>) => void;

export interface AudioSettingsStore {
  get(): Readonly<AudioSettingsState>;
  setVolume(volume: number): void;
  toggleMute(): void;
  setMuted(muted: boolean): void;
  subscribe(fn: AudioListener): () => void;
}

function loadAudioSettings(storageKey: string): AudioSettingsState {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ...DEFAULT_AUDIO_SETTINGS };
  }
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return { ...DEFAULT_AUDIO_SETTINGS };
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return { ...DEFAULT_AUDIO_SETTINGS };
    const obj = parsed as Partial<AudioSettingsState>;
    const volume = clampVolume(typeof obj.volume === 'number' ? obj.volume : DEFAULT_AUDIO_SETTINGS.volume);
    const muted = (typeof obj.muted === 'boolean' ? obj.muted : false) || volume <= 0;
    const lastNonZeroVolume = clampVolume(
      typeof obj.lastNonZeroVolume === 'number' && obj.lastNonZeroVolume > 0
        ? obj.lastNonZeroVolume
        : volume > 0
          ? volume
          : DEFAULT_AUDIO_SETTINGS.lastNonZeroVolume,
    );
    return { volume, muted, lastNonZeroVolume };
  } catch {
    return { ...DEFAULT_AUDIO_SETTINGS };
  }
}

function syncHowler(state: AudioSettingsState): void {
  try {
    Howler.volume(clampVolume(state.volume));
    Howler.mute(state.muted);
  } catch {
    // Environnement sans AudioContext (ex. tests headless)
  }
}

export function createAudioSettingsStore(storageKey: string = AUDIO_STORAGE_KEY): AudioSettingsStore {
  let state: AudioSettingsState = loadAudioSettings(storageKey);
  const listeners = new Set<AudioListener>();
  syncHowler(state);

  function commit(next: AudioSettingsState): void {
    state = next;
    syncHowler(state);
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(state));
      } catch {
        // Ignore quota / mode privé
      }
    }
    for (const fn of listeners) fn(state);
  }

  return {
    get: () => state,
    setVolume(volume: number): void {
      commit(setAudioVolume(state, volume));
    },
    toggleMute(): void {
      commit(toggleAudioMute(state));
    },
    setMuted(muted: boolean): void {
      if (state.muted === muted) return;
      commit(toggleAudioMute(state));
    },
    subscribe(fn: AudioListener): () => void {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
  };
}

export const audioSettings = createAudioSettingsStore();
