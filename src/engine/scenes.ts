import { animate, createTimer, utils } from 'animejs';
import type { AudioManager } from './audio';
import { motionDuration } from './motion';
import { getNextRoomId, preloadRoom, ROOM_LOADERS } from './preload';
import type { GameStore } from './state';
import type { GameContext, RoomId, RoomModule, TransitionOptions } from './types';
import type { GameHudHandle } from '../ui/game-hud';

export interface SceneManagerOptions {
  stage: HTMLElement;
  viewHost: HTMLElement;
  curtain: HTMLElement;
  store: GameStore;
  hud: GameHudHandle;
  audio: AudioManager;
  debug: boolean;
  onOpenCredits: () => void;
  onRestartGame: () => void;
}

export interface SceneManager {
  goTo(roomId: RoomId, options?: TransitionOptions): Promise<void>;
  retryRoom7(): Promise<void>;
  getActiveRoomId(): RoomId | null;
  unmountActive(): void;
}

export function createSceneManager(opts: SceneManagerOptions): SceneManager {
  let active: RoomModule | null = null;
  let busy = false;

  const ctx: GameContext = {
    stage: opts.stage,
    store: opts.store,
    hud: opts.hud,
    audio: opts.audio,
    debug: opts.debug,
    goTo: (roomId, trans) => goTo(roomId, trans),
    openCredits: opts.onOpenCredits,
    retryRoom7: () => retryRoom7(),
    restartGame: opts.onRestartGame,
  };

  function resetHudForTransition(): void {
    opts.hud.pouch.close();
    opts.hud.closeNotebook();
    opts.hud.closeHint();
    opts.hud.clearDockTools();
    opts.hud.clearToast();
    opts.hud.setRoomHooks({});
    opts.hud.pouch.setHighlight(false, 'Ouvrir le sac du Bouffon');
    opts.hud.pouch.setHidden(false);
    opts.stage.classList.remove('is-dock-top-left');
    opts.stage.dataset.overlayOpen = 'false';
  }

  function unmountActive(): void {
    if (active) {
      active.unmount();
      active = null;
    }
    opts.audio.stopAmbiances();
    opts.viewHost.innerHTML = '';
    resetHudForTransition();
  }

  async function fadeCurtain(from: number, to: number, durationMs: number): Promise<void> {
    if (to > 0) {
      opts.curtain.hidden = false;
      opts.curtain.setAttribute('aria-hidden', 'false');
    }
    utils.set(opts.curtain, { opacity: from });
    await animate(opts.curtain, {
      opacity: [from, to],
      duration: motionDuration(durationMs),
      ease: 'inOutQuad',
    });
    if (to <= 0) {
      opts.curtain.innerHTML = '';
      opts.curtain.hidden = true;
      opts.curtain.setAttribute('aria-hidden', 'true');
    }
  }

  async function goTo(roomId: RoomId, options: TransitionOptions = { kind: 'fade' }): Promise<void> {
    if (busy) return;
    busy = true;
    opts.stage.inert = true;

    try {
      // 1. Sauvegarde immédiate du temps restant
      opts.store.set({ remainingSec: opts.hud.getRemainingSeconds() });

      // 2. Précharge le module dynamique AVANT de démonter la salle actuelle (résilience réseau)
      const nextModulePromise = ROOM_LOADERS[roomId]();

      if (options.kind === 'fade') {
        opts.curtain.innerHTML = '';
        await fadeCurtain(0, 1, options.durationMs ?? 300);
      } else if (options.kind === 'narrative') {
        opts.audio.playSfx('ui-transition', 0.45);
        opts.curtain.innerHTML = `
          <div class="stage-narrative-card">
            <h2 class="stage-narrative-title">${options.title}</h2>
            ${options.subtitle ? `<p class="stage-narrative-sub">${options.subtitle}</p>` : ''}
          </div>`;
        await fadeCurtain(0, 1, 360);
      } else if (options.kind === 'from-black') {
        opts.curtain.innerHTML = '';
        opts.curtain.hidden = false;
        opts.curtain.setAttribute('aria-hidden', 'false');
        utils.set(opts.curtain, { opacity: 1 });
      }

      const nextModule = await nextModulePromise;

      // 3. Démontage propre de la salle précédente
      unmountActive();

      // 4. Mise à jour du store (currentRoom + visited)
      opts.store.set({ currentRoom: roomId });
      opts.store.markVisited(roomId);
      opts.store.setFlag('game.started', true);

      // 5. Montage de la nouvelle salle + musique & ambiance
      opts.hud.setMode('hidden');
      opts.hud.setMode('playing');
      opts.hud.resumeTimer();
      opts.audio.playRoomAudio(roomId);
      active = nextModule;
      await active.mount(opts.viewHost, ctx);

      // 6. Lecture éventuelle du carton narratif (non raccourci par prefers-reduced-motion)
      if (options.kind === 'narrative') {
        await createTimer({ duration: options.holdMs ?? 1700 });
      }

      // 7. Ouverture du rideau
      if (options.kind === 'fade' || options.kind === 'narrative') {
        await fadeCurtain(1, 0, options.kind === 'fade' ? (options.durationMs ?? 300) : 380);
      } else if (options.kind === 'from-black') {
        await fadeCurtain(1, 0, options.durationMs ?? 450);
      } else {
        opts.curtain.innerHTML = '';
        opts.curtain.hidden = true;
        opts.curtain.setAttribute('aria-hidden', 'true');
      }

      // 8. Préchargement asynchrone de la salle N+1
      const nextId = getNextRoomId(roomId);
      if (nextId) preloadRoom(nextId);
    } catch (err) {
      opts.curtain.innerHTML = '';
      opts.curtain.hidden = true;
      opts.curtain.setAttribute('aria-hidden', 'true');
      opts.hud.notify('Impossible de charger la salle suivante. Réessaie.', 'err', 4500);
      console.error('[scenes] Erreur de transition vers', roomId, err);
    } finally {
      opts.stage.inert = false;
      busy = false;
    }
  }

  async function retryRoom7(): Promise<void> {
    opts.store.set({ currentRoom: 'room7' });
    await goTo('room7', { kind: 'fade', durationMs: 280 });
  }

  return {
    goTo,
    retryRoom7,
    getActiveRoomId: () => active?.id ?? null,
    unmountActive,
  };
}
