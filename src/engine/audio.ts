import { Howl } from 'howler';
import { asset } from './assets';
import { unlockAudioContext } from './media-audio';

/**
 * Clés audio prévues par le manifeste (prêtes pour brancher le pack de sons / musiques).
 * Tant qu'un fichier n'est pas enregistré dans AUDIO_MANIFEST, playSfx / playMusic restent silencieux sans erreur.
 */
export type SfxId =
  | 'cloche'
  | 'page'
  | 'ramasser'
  | 'rat'
  | 'erreur'
  | 'cadenas'
  | 'fracas'
  | 'claquement'
  | 'rire'
  | 'frappe-plein'
  | 'frappe-creux'
  | 'grincement'
  | 'pieces'
  | 'objection'
  | 'carafe';

export type MusicId = 'theme' | 'banquet';

/**
 * Table d'enregistrement des fichiers audio (à peupler quand le pack audio sera livré dans public/assets/).
 * Chaque entrée accepte un ou plusieurs chemins relatifs à `public/assets/` (ex. `['common/common_sfx_ramasser.webm', 'common/common_sfx_ramasser.mp3']`).
 */
const SFX_MANIFEST: Partial<Record<SfxId, readonly string[]>> = {};
const MUSIC_MANIFEST: Partial<Record<MusicId, readonly string[]>> = {};

export interface AudioManager {
  unlock(): void;
  playSfx(id: SfxId, volume?: number): void;
  playMusic(id: MusicId, volume?: number): void;
  stopMusic(): void;
  stopAll(): void;
}

export function createAudioManager(): AudioManager {
  const sfxCache = new Map<SfxId, Howl>();
  let currentMusicId: MusicId | null = null;
  let currentMusic: Howl | null = null;

  return {
    unlock(): void {
      unlockAudioContext();
    },

    playSfx(id: SfxId, volume = 0.85): void {
      const files = SFX_MANIFEST[id];
      if (!files || files.length === 0) return;
      let howl = sfxCache.get(id);
      if (!howl) {
        howl = new Howl({
          src: files.map((f) => asset(f)),
          volume,
        });
        sfxCache.set(id, howl);
      }
      howl.volume(volume);
      howl.play();
    },

    playMusic(id: MusicId, volume = 0.4): void {
      if (currentMusicId === id && currentMusic?.playing()) return;
      currentMusic?.stop();
      currentMusic?.unload();
      currentMusic = null;
      currentMusicId = null;

      const files = MUSIC_MANIFEST[id];
      if (!files || files.length === 0) return;
      currentMusicId = id;
      currentMusic = new Howl({
        src: files.map((f) => asset(f)),
        loop: true,
        volume,
      });
      currentMusic.play();
    },

    stopMusic(): void {
      currentMusic?.stop();
      currentMusic?.unload();
      currentMusic = null;
      currentMusicId = null;
    },

    stopAll(): void {
      this.stopMusic();
      for (const howl of sfxCache.values()) {
        howl.stop();
      }
    },
  };
}
