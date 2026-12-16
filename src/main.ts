import './styles/ui-tokens.css';
import './styles/ui-hud.css';
import './styles/pouch.css';
import './styles/base.css';

import { ensureGameFonts } from './engine/assets';
import { createAudioManager } from './engine/audio';
import { getRoomDebugPreset, parseBootParams } from './engine/debug';
import { unlockAudioContext } from './engine/media-audio';
import { notebookNotes } from './engine/notebook-notes';
import { preloadRoom } from './engine/preload';
import { createSceneManager } from './engine/scenes';
import { gameStore } from './engine/state';
import { DEFAULT_CANDLE_DURATION_SEC } from './puzzles/candle-timer';
import { mountGameHud } from './ui/game-hud';
import { mountPrologueScreen } from './ui/prologue-screen';
import { mountVideoScreen } from './ui/video-screen';
import { mountWelcomeScreen, type ScreenHandle } from './ui/welcome-screen';

async function boot(): Promise<void> {
  const app = document.querySelector<HTMLDivElement>('#app');
  if (!app) throw new Error('#app introuvable');

  ensureGameFonts();
  const params = parseBootParams(window.location.search);

  // Mode lab isolé (?lab=1) : chargé dynamiquement hors bundle principal
  if (params.lab) {
    const { mountLabShell } = await import('./lab/shell');
    mountLabShell(app);
    return;
  }

  app.innerHTML = `
    <div class="game-viewport">
      <div class="game-stage" data-slot="stage" data-debug="${params.debug ? 'true' : 'false'}" data-overlay-open="false">
        <div class="stage-view-host" data-slot="view-host"></div>
      </div>
    </div>
  `;

  const stage = app.querySelector<HTMLElement>('[data-slot="stage"]');
  const viewHost = app.querySelector<HTMLElement>('[data-slot="view-host"]');
  if (!stage || !viewHost) throw new Error('Scène principale introuvable');

  const audio = createAudioManager();

  // HUD unifié (bougie de pression/lore sans défaite temps pour l’instant)
  const hud = mountGameHud(stage, {
    store: gameStore,
    audioManager: audio,
    initialRemainingSec: gameStore.get().remainingSec,
    startPaused: true,
    showCandle: true,
    showHint: true,
    onReturnHome: () => showWelcome(),
  });

  // Rideau de transition monté en dernier enfant pour couvrir le HUD durant les fondus
  const curtain = document.createElement('div');
  curtain.className = 'stage-curtain';
  curtain.dataset.slot = 'curtain';
  curtain.hidden = true;
  curtain.setAttribute('aria-hidden', 'true');
  stage.appendChild(curtain);

  let activeScreen: ScreenHandle | null = null;

  function clearNonRoomScreen(): void {
    if (activeScreen) {
      activeScreen.unmount();
      activeScreen = null;
    }
  }

  const scenes = createSceneManager({
    stage,
    viewHost,
    curtain,
    store: gameStore,
    hud,
    audio,
    debug: params.debug,
    onOpenCredits: () => playCredits(),
    onRestartGame: () => restartGame(),
  });

  function showWelcome(): void {
    scenes.unmountActive();
    clearNonRoomScreen();
    hud.pauseTimer();
    hud.setMode('welcome');
    audio.stopAmbiances();
    audio.playMusic('menu');
    const onWelcomeGesture = (): void => {
      audio.unlock();
      window.removeEventListener('pointerdown', onWelcomeGesture, true);
      window.removeEventListener('keydown', onWelcomeGesture, true);
    };
    window.addEventListener('pointerdown', onWelcomeGesture, true);
    window.addEventListener('keydown', onWelcomeGesture, true);
    activeScreen = mountWelcomeScreen(viewHost!, {
      hasSavedGame: gameStore.hasSavedGame(),
      onNewGame: () => startNewGame(),
      onResumeGame: () => resumeSavedGame(),
      onCredits: () => {
        unlockAudioContext();
        audio.unlock();
        playCredits();
      },
    });
  }

  function startNewGame(): void {
    unlockAudioContext();
    audio.unlock();
    gameStore.clearSavedGame();
    notebookNotes.clear();
    hud.setRemainingSeconds(DEFAULT_CANDLE_DURATION_SEC);
    void preloadRoom('room1');
    playIntro();
  }

  function resumeSavedGame(): void {
    unlockAudioContext();
    audio.unlock();
    clearNonRoomScreen();
    const saved = gameStore.get();
    hud.setRemainingSeconds(saved.remainingSec);
    void scenes.goTo(saved.currentRoom, { kind: 'from-black' });
  }

  function playIntro(): void {
    scenes.unmountActive();
    clearNonRoomScreen();
    hud.pauseTimer();
    hud.setMode('video');
    audio.stopMusic();
    audio.stopAmbiances();
    void preloadRoom('room1');
    activeScreen = mountVideoScreen(viewHost!, {
      videoPath: 'common/common_video_intro.webm',
      ariaLabel: 'Cinématique d’introduction',
      skipLabel: 'Passer l’intro ›',
      fallbackTitle: 'Dix minutes avant le banquet',
      fallbackText:
        'Un rat gît au sol de l’office près d’un flacon de belladone vide. Trouve la clé et remonte la piste du poison avant le premier toast.',
      onComplete: () => {
        showPrologue();
      },
    });
  }

  function showPrologue(): void {
    scenes.unmountActive();
    clearNonRoomScreen();
    hud.pauseTimer();
    hud.setMode('welcome');
    audio.playMusic('room1');
    activeScreen = mountPrologueScreen(viewHost!, {
      onStart: () => {
        clearNonRoomScreen();
        gameStore.setFlag('game.started', true);
        hud.setRemainingSeconds(DEFAULT_CANDLE_DURATION_SEC);
        void scenes.goTo('room1', { kind: 'from-black' });
      },
    });
  }

  function playCredits(): void {
    scenes.unmountActive();
    clearNonRoomScreen();
    hud.pauseTimer();
    hud.setMode('video');
    audio.stopAmbiances();
    audio.playMusic('victory');
    activeScreen = mountVideoScreen(viewHost!, {
      videoPath: 'common/common_video_generique.webm',
      ariaLabel: 'Générique de fin',
      skipLabel: 'Retour à l’accueil ›',
      fallbackTitle: 'Fin du banquet',
      fallbackText: 'Merci d’avoir joué à « Le Bouffon et le banquet empoisonné ».',
      onComplete: () => {
        showWelcome();
      },
    });
  }

  function restartGame(): void {
    scenes.unmountActive();
    clearNonRoomScreen();
    gameStore.clearSavedGame();
    notebookNotes.clear();
    hud.setRemainingSeconds(DEFAULT_CANDLE_DURATION_SEC);
    showWelcome();
  }

  // Persistance périodique du temps restant pendant la partie (toutes les 3 s + fermeture onglet)
  const syncRemainingSec = (): void => {
    if (scenes.getActiveRoomId() === null) return;
    const current = Math.round(hud.getRemainingSeconds());
    if (Math.abs(current - gameStore.get().remainingSec) >= 1) {
      gameStore.set({ remainingSec: current });
    }
  };
  window.setInterval(syncRemainingSec, 3000);
  window.addEventListener('pagehide', syncRemainingSec);

  // Raccourci de test : ?salle=1..7 ouvre directement la salle avec l'état attendu
  if (params.salle) {
    gameStore.reset(getRoomDebugPreset(params.salle));
    hud.setRemainingSeconds(gameStore.get().remainingSec);
    void scenes.goTo(params.salle, { kind: 'from-black' });
    return;
  }

  showWelcome();
}

void boot();
