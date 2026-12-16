import { Howl } from 'howler';
import { asset } from './assets';
import { unlockAudioContext } from './media-audio';
import type { RoomId } from './types';

/**
 * Clés audio du jeu : couvre les clés historiques + tout le pack personnalisé (musiques, ambiances, SFX, UI).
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
  | 'carafe'
  | 'ui-click'
  | 'ui-confirm'
  | 'ui-cancel'
  | 'ui-transition'
  | 'ui-save'
  | 'r01-bottles'
  | 'r01-padlock'
  | 'r01-chest'
  | 'r02-shout'
  | 'r02-barrel'
  | 'r02-chest'
  | 'r03-swords'
  | 'r03-armor'
  | 'r03-lock'
  | 'r04-laugh'
  | 'r04-lock'
  | 'r04-footsteps'
  | 'r05-knock'
  | 'r05-secret-door'
  | 'r05-crank'
  | 'r06-parchment'
  | 'r06-coins'
  | 'r06-box'
  | 'r07-wine'
  | 'r07-king-fall'
  | 'r07-guards';

export type MusicId =
  | 'theme'
  | 'banquet'
  | 'menu'
  | 'intro'
  | 'room1'
  | 'room2'
  | 'room3'
  | 'room4'
  | 'room5'
  | 'room6'
  | 'room7'
  | 'room7-tension'
  | 'room7-confrontation'
  | 'victory'
  | 'defeat';

export type AmbianceId =
  | 'r01-candle'
  | 'r01-wind'
  | 'r01-creak'
  | 'r02-kitchen'
  | 'r02-fireplace'
  | 'r02-murmur'
  | 'r03-wind'
  | 'r03-metal'
  | 'r04-drips'
  | 'r04-footsteps'
  | 'r06-clock'
  | 'r07-crowd'
  | 'r07-tableware';

const pair = (folder: 'music' | 'ambiance' | 'sfx' | 'ui', stem: string): readonly string[] => [
  `audio/${folder}/${stem}.webm`,
  `audio/${folder}/${stem}.mp3`,
];

const SFX_MANIFEST: Record<SfxId, readonly string[]> = {
  // Clés historiques mappées sur le pack personnalisé
  cloche: pair('sfx', 'sfx_r03_heavy_lock'),
  page: pair('sfx', 'sfx_r06_parchment_handling'),
  ramasser: pair('ui', 'ui_click'),
  rat: pair('ui', 'ui_save_success'),
  erreur: pair('ui', 'ui_cancel'),
  cadenas: pair('sfx', 'sfx_r01_padlock_unlock'),
  fracas: pair('sfx', 'sfx_r03_armor_movement'),
  claquement: pair('sfx', 'sfx_r02_barrel_roll'),
  rire: pair('sfx', 'sfx_r04_alchemist_laugh'),
  'frappe-plein': pair('sfx', 'sfx_r05_stone_wall_knock'),
  'frappe-creux': pair('sfx', 'sfx_r05_secret_door_open'),
  grincement: pair('sfx', 'sfx_r05_crank_mechanism'),
  pieces: pair('sfx', 'sfx_r06_coins_on_scale'),
  objection: pair('ui', 'ui_confirm'),
  carafe: pair('sfx', 'sfx_r07_wine_pour_goblet'),
  // Clés dédiées du pack
  'ui-click': pair('ui', 'ui_click'),
  'ui-confirm': pair('ui', 'ui_confirm'),
  'ui-cancel': pair('ui', 'ui_cancel'),
  'ui-transition': pair('ui', 'ui_room_transition'),
  'ui-save': pair('ui', 'ui_save_success'),
  'r01-bottles': pair('sfx', 'sfx_r01_glass_bottles_handling'),
  'r01-padlock': pair('sfx', 'sfx_r01_padlock_unlock'),
  'r01-chest': pair('sfx', 'sfx_r01_chest_open'),
  'r02-shout': pair('sfx', 'sfx_r02_chef_shout'),
  'r02-barrel': pair('sfx', 'sfx_r02_barrel_roll'),
  'r02-chest': pair('sfx', 'sfx_r02_chest_open'),
  'r03-swords': pair('sfx', 'sfx_r03_swords_clash'),
  'r03-armor': pair('sfx', 'sfx_r03_armor_movement'),
  'r03-lock': pair('sfx', 'sfx_r03_heavy_lock'),
  'r04-laugh': pair('sfx', 'sfx_r04_alchemist_laugh'),
  'r04-lock': pair('sfx', 'sfx_r04_lock_unlock'),
  'r04-footsteps': pair('ambiance', 'amb_r04_guard_footsteps'),
  'r05-knock': pair('sfx', 'sfx_r05_stone_wall_knock'),
  'r05-secret-door': pair('sfx', 'sfx_r05_secret_door_open'),
  'r05-crank': pair('sfx', 'sfx_r05_crank_mechanism'),
  'r06-parchment': pair('sfx', 'sfx_r06_parchment_handling'),
  'r06-coins': pair('sfx', 'sfx_r06_coins_on_scale'),
  'r06-box': pair('sfx', 'sfx_r06_sealed_box_open'),
  'r07-wine': pair('sfx', 'sfx_r07_wine_pour_goblet'),
  'r07-king-fall': pair('sfx', 'sfx_r07_king_fall'),
  'r07-guards': pair('sfx', 'sfx_r07_guards_intervene'),
};

const MUSIC_MANIFEST: Record<MusicId, readonly string[]> = {
  theme: pair('music', 'mus_menu_theme'),
  banquet: pair('music', 'mus_r07_banquet'),
  menu: pair('music', 'mus_menu_theme'),
  intro: pair('music', 'mus_intro_theme'),
  room1: pair('music', 'mus_r01_office'),
  room2: pair('music', 'mus_r02_kitchen'),
  room3: pair('music', 'mus_r03_armory'),
  room4: pair('music', 'mus_r04_dungeon'),
  room5: pair('music', 'mus_r05_passage'),
  room6: pair('music', 'mus_r06_chamber'),
  room7: pair('music', 'mus_r07_banquet'),
  'room7-tension': pair('music', 'mus_r07_tension'),
  'room7-confrontation': pair('music', 'mus_r07_confrontation'),
  victory: pair('music', 'mus_end_victory'),
  defeat: pair('music', 'mus_end_defeat'),
};

const AMBIANCE_MANIFEST: Record<AmbianceId, readonly string[]> = {
  'r01-candle': pair('ambiance', 'amb_r01_candle_fire'),
  'r01-wind': pair('ambiance', 'amb_r01_wind'),
  'r01-creak': pair('ambiance', 'amb_r01_wood_creak'),
  'r02-kitchen': pair('ambiance', 'amb_r02_kitchen_loop'),
  'r02-fireplace': pair('ambiance', 'amb_r02_fireplace'),
  'r02-murmur': pair('ambiance', 'amb_r02_cooks_murmur'),
  'r03-wind': pair('ambiance', 'amb_r03_wind'),
  'r03-metal': pair('ambiance', 'amb_r03_metal_resonance'),
  'r04-drips': pair('ambiance', 'amb_r04_water_drips'),
  'r04-footsteps': pair('ambiance', 'amb_r04_guard_footsteps'),
  'r06-clock': pair('ambiance', 'amb_r06_clock_tick'),
  'r07-crowd': pair('ambiance', 'amb_r07_banquet_crowd'),
  'r07-tableware': pair('ambiance', 'amb_r07_tableware'),
};

export const ROOM_AMBIANCES: Readonly<Record<RoomId, readonly AmbianceId[]>> = {
  room1: ['r01-candle', 'r01-wind'],
  room2: ['r02-kitchen', 'r02-fireplace'],
  room3: ['r03-wind'],
  room4: ['r04-drips'],
  room5: ['r03-wind'],
  room6: [],
  room7: ['r07-crowd', 'r07-tableware'],
};

export interface AudioManager {
  unlock(): void;
  playSfx(id: SfxId, volume?: number): void;
  playMusic(id: MusicId, volume?: number): void;
  playRoomAudio(roomId: RoomId): void;
  playAmbiances(ids: readonly AmbianceId[], volume?: number): void;
  setPaused(paused: boolean): void;
  isPaused(): boolean;
  stopAmbiances(): void;
  stopMusic(): void;
  stopAll(): void;
}

export function createAudioManager(): AudioManager {
  const sfxCache = new Map<SfxId, Howl>();
  const lastSfxAt = new Map<SfxId, number>();
  let currentMusicId: MusicId | null = null;
  let currentMusic: Howl | null = null;
  let currentAmbiances: Array<{ id: AmbianceId; howl: Howl }> = [];
  let paused = false;

  function stopAmbiances(): void {
    for (const item of currentAmbiances) {
      item.howl.stop();
      item.howl.unload();
    }
    currentAmbiances = [];
  }

  function stopMusic(): void {
    currentMusic?.stop();
    currentMusic?.unload();
    currentMusic = null;
    currentMusicId = null;
  }

  return {
    unlock(): void {
      unlockAudioContext();
      if (!paused && currentMusic && !currentMusic.playing()) {
        currentMusic.play();
      }
      if (!paused) {
        for (const item of currentAmbiances) {
          if (!item.howl.playing()) item.howl.play();
        }
      }
    },

    playSfx(id: SfxId, volume = 0.72): void {
      if (paused) return;
      const files = SFX_MANIFEST[id];
      if (!files || files.length === 0) return;
      const now = performance.now();
      const prev = lastSfxAt.get(id) ?? 0;
      if (now - prev < 55) return;
      lastSfxAt.set(id, now);

      const scaledVol = Math.max(0, Math.min(1, volume * 0.6));
      let howl = sfxCache.get(id);
      if (!howl) {
        howl = new Howl({
          src: files.map((f) => asset(f)),
          volume: scaledVol,
        });
        sfxCache.set(id, howl);
      }
      howl.volume(scaledVol);
      howl.play();
    },

    playMusic(id: MusicId, volume = 0.2): void {
      if (currentMusicId === id && currentMusic?.playing()) return;
      const prevMusic = currentMusic;
      if (prevMusic) {
        prevMusic.fade(prevMusic.volume(), 0, 350);
        window.setTimeout(() => {
          prevMusic.stop();
          prevMusic.unload();
        }, 380);
      }
      currentMusicId = id;
      const files = MUSIC_MANIFEST[id];
      const next = new Howl({
        src: files.map((f) => asset(f)),
        loop: id !== 'victory' && id !== 'defeat' && id !== 'intro',
        volume: 0,
      });
      currentMusic = next;
      if (!paused) {
        next.play();
        next.fade(0, volume, 450);
      } else {
        next.volume(volume);
      }
    },

    playAmbiances(ids: readonly AmbianceId[], volume = 0.13): void {
      stopAmbiances();
      for (const id of ids) {
        const files = AMBIANCE_MANIFEST[id];
        if (!files) continue;
        const howl = new Howl({
          src: files.map((f) => asset(f)),
          loop: true,
          volume,
        });
        if (!paused) howl.play();
        currentAmbiances.push({ id, howl });
      }
    },

    setPaused(nextPaused: boolean): void {
      if (paused === nextPaused) return;
      paused = nextPaused;
      if (paused) {
        if (currentMusic?.playing()) currentMusic.pause();
        for (const item of currentAmbiances) {
          if (item.howl.playing()) item.howl.pause();
        }
        for (const howl of sfxCache.values()) {
          howl.stop();
        }
      } else {
        if (currentMusic && !currentMusic.playing()) currentMusic.play();
        for (const item of currentAmbiances) {
          if (!item.howl.playing()) item.howl.play();
        }
      }
    },

    isPaused(): boolean {
      return paused;
    },

    playRoomAudio(roomId: RoomId): void {
      this.playMusic(roomId);
      this.playAmbiances(ROOM_AMBIANCES[roomId]);
    },

    stopAmbiances,
    stopMusic,

    stopAll(): void {
      stopMusic();
      stopAmbiances();
      for (const howl of sfxCache.values()) {
        howl.stop();
      }
    },
  };
}
