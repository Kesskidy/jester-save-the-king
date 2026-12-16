import { animate, type JSAnimation } from 'animejs';
import { asset, ensureGameFonts } from '../engine/assets';
import type { AudioManager } from '../engine/audio';
import { audioSettings, effectiveAudioVolume, type AudioSettingsStore } from '../engine/audio-settings';
import { isEditableTarget } from '../engine/dom';
import { computeNextHint } from '../engine/hints';
import { motionDuration, prefersReducedMotion } from '../engine/motion';
import { notebookNotes, type NotebookNotesStore } from '../engine/notebook-notes';
import type { PouchEntryId } from '../engine/pouch';
import type { GameStore } from '../engine/state';
import type { HudMode, ItemId, RoomHudHooks, ToastTone } from '../engine/types';
import {
  applyTimerPenalty,
  clampRemainingSeconds,
  computeCandleVisualState,
  DEFAULT_CANDLE_DURATION_SEC,
} from '../puzzles/candle-timer';
import { mountPouchHud, type PouchHudHandle } from './pouch-hud';

export const SOUND_ON_ICON_SRC = asset('common/common_ui_son-on.webp');
export const SOUND_OFF_ICON_SRC = asset('common/common_ui_son-off.webp');
export const NOTEBOOK_ICON_SRC = asset('common/common_ui_carnet-icone.webp');
export const NOTEBOOK_OPEN_SRC = asset('common/common_ui_carnet-ouvert.webp');

export const CANDLE_LAYER_SRCS = {
  holder: asset('common/common_ui_bougie-socle.webp'),
  wax: asset('common/common_ui_bougie-corps.webp'),
  crown: asset('common/common_ui_bougie-sommet.webp'),
  flame: asset('common/common_ui_bougie-flamme.webp'),
} as const;

export const RAT_SPRITE_SRCS = {
  peek: asset('common/rat_fantome_01_tete.webp'),
  sniff: asset('common/rat_fantome_02_renifle.webp'),
  walkSheet: asset('common/rat_fantome_03_marche_sheet.webp'),
  stop: asset('common/rat_fantome_04_arret.webp'),
  standUp: asset('common/rat_fantome_05_redresse.webp'),
  idle: asset('common/rat_fantome_06_debout.webp'),
} as const;

const RAT_FIRST_DELAY_MS = 8500;
const RAT_ROOM_DELAY_MS = 14000;
const RAT_STAND_X_PCT = -18; // reste bien dans le coin bas-droit, sous la bougie

export interface GameHudOptions {
  store: GameStore;
  audioManager?: AudioManager;
  audioStore?: AudioSettingsStore;
  notesStore?: NotebookNotesStore;
  /** Durée totale de la bougie en secondes (défaut : 25 min = 1500 s) */
  totalDurationSec?: number;
  /** Temps restant initial en secondes (défaut : totalDurationSec) */
  initialRemainingSec?: number;
  /** Démarre le chrono en pause si true */
  startPaused?: boolean;
  /** Masque la bougie si la salle ne l'utilise pas */
  showCandle?: boolean;
  /** Affiche le bouton « Indice du rat » (défaut : true) */
  showHint?: boolean;
  /** Affiche le bouton Pause en jeu (défaut : true) */
  showPause?: boolean;
  /** Bloque temporairement l'ouverture du sac ou du carnet (ex. mini-jeu actif) */
  canOpenOverlays?: () => boolean;
  onBeforeOpenOverlay?: () => void;
  onOverlayChange?: (open: boolean) => void;
  onPauseChange?: (paused: boolean) => void;
  onReturnHome?: () => void;
  onCraft?: (a: ItemId, b: ItemId, result: ItemId) => void;
  onInspect?: (id: PouchEntryId) => void;
  onTimerExpire?: () => void;
}

export interface GameHudHandle {
  readonly pouch: PouchHudHandle;
  /** Conteneur flex bas-gauche (Bourse → Carnet → Rat → Outils contextuels de salle sans chevauchement) */
  readonly dockLeft: HTMLElement;
  /** Insère un outil contextuel de salle (ex. roue de déchiffrement S4) dans le dock */
  attachDockTool(el: HTMLElement): void;
  detachDockTool(el: HTMLElement): void;
  clearDockTools(): void;
  setMode(mode: HudMode): void;
  setRoomHooks(hooks: RoomHudHooks): void;
  isAnyOverlayOpen(): boolean;
  notify(msg: string, tone?: ToastTone, durationMs?: number): void;
  clearToast(): void;
  openHint(): void;
  closeHint(): void;
  showRatNow(): void;
  openNotebook(): void;
  closeNotebook(): void;
  toggleNotebook(): void;
  isNotebookOpen(): boolean;
  getRemainingSeconds(): number;
  setRemainingSeconds(sec: number): void;
  applyPenalty(penaltySec: number): void;
  setPaused(paused: boolean): void;
  isPaused(): boolean;
  togglePause(): void;
  pauseTimer(): void;
  resumeTimer(): void;
  isTimerPaused(): boolean;
  /** Accélérateur de démonstration (1 = temps réel, 60 = 1 min par seconde) */
  setTimeScale(scale: number): void;
  setHidden(hidden: boolean): void;
  destroy(): void;
}

/**
 * Monte le HUD complet et harmonisé dans une scène 16:9 :
 * - Bas-gauche (ou haut-gauche en S2) : Bourse + Carnet libre + Indice du rat + Outils contextuels
 * - Haut-centre : Toast discret (retours narratifs & équivalents visuels d'indices sonores)
 * - Haut-droite : Son On/Off (icônes pierre/or) + slider volume au survol/focus
 * - Bas-droite : Chrono bougie verticale à 4 calques qui fond + indicateur numérique MM:SS
 */
export function mountGameHud(sceneEl: HTMLElement, options: GameHudOptions): GameHudHandle {
  ensureGameFonts();

  const audio = options.audioStore ?? audioSettings;
  const notes = options.notesStore ?? notebookNotes;
  const totalSec = options.totalDurationSec ?? DEFAULT_CANDLE_DURATION_SEC;
  let remainingSec = clampRemainingSeconds(options.initialRemainingSec ?? totalSec, totalSec);
  let paused = options.startPaused ?? false;
  let timeScale = 1;
  let expiredNotified = remainingSec <= 0;
  let destroyed = false;
  let rafId = 0;
  let lastTickMs = performance.now();
  let anims: JSAnimation[] = [];
  let cleanups: Array<() => void> = [];
  const dockTools = new Set<HTMLElement>();

  let roomHooks: RoomHudHooks = {
    canOpenOverlays: options.canOpenOverlays,
    onBeforeOpenOverlay: options.onBeforeOpenOverlay,
    onOverlayChange: options.onOverlayChange,
    onCraft: options.onCraft,
    onInspect: options.onInspect,
  };

  function syncOverlayVideos(open: boolean): void {
    if (open) {
      for (const v of sceneEl.querySelectorAll('video')) {
        if (!v.paused && !v.ended) {
          pausedVideos.add(v);
          v.pause();
        }
      }
    } else {
      for (const v of pausedVideos) {
        if (v.isConnected) {
          void v.play().catch(() => {});
        }
      }
      pausedVideos.clear();
    }
  }

  function syncOverlayAttribute(): void {
    const open = pouch.isOpen() || !notebookModal.hidden || gamePaused;
    sceneEl.dataset.overlayOpen = open ? 'true' : 'false';
    syncOverlayVideos(open);
    roomHooks.onOverlayChange?.(open);
  }

  // --- Dock bas-gauche ordonné : [Bourse] [Carnet] [Outils contextuels de salle] ---
  const dockLeftEl = document.createElement('div');
  dockLeftEl.className = 'hud-dock-left';
  dockLeftEl.setAttribute('data-slot', 'hud-dock-left');
  sceneEl.appendChild(dockLeftEl);

  // --- 1. Bourse d'inventaire ---
  const pouch = mountPouchHud(sceneEl, {
    store: options.store,
    buttonParent: dockLeftEl,
    canOpen: () => (roomHooks.canOpenOverlays ? roomHooks.canOpenOverlays() : true),
    onBeforeOpen: () => {
      closeNotebook();
      closeHint();
      roomHooks.onBeforeOpenOverlay?.();
    },
    onOpenChange: () => syncOverlayAttribute(),
    onCraft: (a, b, result) => roomHooks.onCraft?.(a, b, result),
    onInspect: (id) => roomHooks.onInspect?.(id),
  });

  // --- 2. Carnet libre du joueur (dans le dock bas-gauche, juste après la bourse) ---
  const notebookBtn = document.createElement('button');
  notebookBtn.type = 'button';
  notebookBtn.className = 'notebook-hud-btn';
  notebookBtn.setAttribute('aria-label', 'Ouvrir mon carnet de notes');
  notebookBtn.title = 'Carnet du Bouffon';
  notebookBtn.innerHTML = `
    <img class="notebook-hud-icon" src="${NOTEBOOK_ICON_SRC}" alt="" draggable="false" />
    <span class="notebook-hud-badge" data-slot="nb-badge" hidden></span>
  `;

  const notebookModal = document.createElement('div');
  notebookModal.className = 'notebook-modal';
  notebookModal.hidden = true;
  notebookModal.setAttribute('role', 'dialog');
  notebookModal.setAttribute('aria-modal', 'true');
  notebookModal.setAttribute('aria-label', 'Carnet du Bouffon');
  notebookModal.innerHTML = `
    <div class="notebook-viewport" data-slot="nb-viewport">
      <div class="notebook-sheet" data-slot="nb-page">
        <img class="notebook-page-bg" src="${NOTEBOOK_OPEN_SRC}" alt="" draggable="false" />
        <div class="notebook-page-inner">
          <div class="notebook-page-head">
            <h3 class="notebook-page-title">Carnet du Bouffon</h3>
            <div class="notebook-page-tools">
              <span class="notebook-saved-tag" data-slot="nb-saved">Enregistré</span>
              <button type="button" class="notebook-clear-btn" data-action="clear-notes">Effacer</button>
            </div>
          </div>
          <div class="notebook-editor-wrap" data-slot="nb-editor-wrap">
            <textarea
              class="notebook-textarea"
              data-slot="nb-textarea"
              spellcheck="false"
              placeholder="Note ici tes indices, codes, décalages lunaires…"
            ></textarea>
            <div class="notebook-caret-mirror" data-slot="nb-mirror" aria-hidden="true"></div>
          </div>
        </div>
      </div>
    </div>
  `;

  dockLeftEl.appendChild(notebookBtn);
  sceneEl.appendChild(notebookModal);

  const nbBadge = notebookBtn.querySelector<HTMLElement>('[data-slot="nb-badge"]')!;
  const nbViewport = notebookModal.querySelector<HTMLElement>('[data-slot="nb-viewport"]')!;
  const nbEditorWrap = notebookModal.querySelector<HTMLElement>('[data-slot="nb-editor-wrap"]')!;
  const nbTextarea = notebookModal.querySelector<HTMLTextAreaElement>('[data-slot="nb-textarea"]')!;
  const nbMirror = notebookModal.querySelector<HTMLElement>('[data-slot="nb-mirror"]')!;
  const nbSaved = notebookModal.querySelector<HTMLElement>('[data-slot="nb-saved"]')!;
  const nbClearBtn = notebookModal.querySelector<HTMLButtonElement>('[data-action="clear-notes"]')!;

  let clearConfirmTimer = 0;
  let clearConfirming = false;
  let lastValidText = notes.getText();

  function resetClearConfirm(): void {
    if (clearConfirmTimer) {
      window.clearTimeout(clearConfirmTimer);
      clearConfirmTimer = 0;
    }
    clearConfirming = false;
    nbClearBtn.textContent = 'Effacer';
    nbClearBtn.classList.remove('is-confirm');
  }

  function scrollSheetToCaret(smooth = true): void {
    if (notebookModal.hidden) return;
    const caretIdx = nbTextarea.selectionStart ?? nbTextarea.value.length;
    const before = nbTextarea.value.slice(0, caretIdx);
    nbMirror.textContent = '';
    nbMirror.appendChild(document.createTextNode(before));
    const marker = document.createElement('span');
    marker.textContent = '\u200b';
    nbMirror.appendChild(marker);

    const caretYInSheet = nbEditorWrap.offsetTop + marker.offsetTop;
    const viewH = nbViewport.clientHeight;
    if (viewH <= 0) return;

    const currentTop = nbViewport.scrollTop;
    const lowerTrigger = currentTop + viewH * 0.68;
    const upperTrigger = currentTop + viewH * 0.16;

    if (caretYInSheet > lowerTrigger || caretYInSheet < upperTrigger) {
      const targetTop = Math.max(0, caretYInSheet - viewH * 0.56);
      nbViewport.scrollTo({
        top: targetTop,
        behavior: smooth && !prefersReducedMotion() ? 'smooth' : 'auto',
      });
    }
  }

  function syncNotesUI(): void {
    const val = notes.getText();
    if (nbTextarea.value !== val) nbTextarea.value = val;
    lastValidText = val;
    const hasNotes = val.trim().length > 0;
    nbBadge.hidden = !hasNotes;
    nbClearBtn.hidden = !hasNotes;
    if (!hasNotes) {
      resetClearConfirm();
      nbSaved.classList.remove('is-full');
      nbSaved.textContent = 'Enregistré';
    }
  }

  function openNotebook(): void {
    if (destroyed || !notebookModal.hidden) return;
    if (roomHooks.canOpenOverlays && !roomHooks.canOpenOverlays()) return;
    pouch.close();
    closeHint();
    roomHooks.onBeforeOpenOverlay?.();
    resetClearConfirm();
    syncNotesUI();
    nbSaved.classList.remove('is-full');
    nbSaved.textContent = 'Enregistré';
    notebookModal.hidden = false;
    syncOverlayAttribute();
    nbViewport.scrollTop = 0;
    if (!prefersReducedMotion()) {
      const a = animate(nbViewport, {
        scale: [0.95, 1],
        opacity: [0, 1],
        duration: motionDuration(210),
        ease: 'outBack',
      });
      anims.push(a);
    }
    nbTextarea.focus({ preventScroll: true });
  }

  function closeNotebook(): void {
    if (notebookModal.hidden) return;
    const restoreFocus = notebookModal.contains(document.activeElement);
    resetClearConfirm();
    notebookModal.hidden = true;
    syncOverlayAttribute();
    if (restoreFocus && !notebookBtn.hidden) {
      notebookBtn.focus();
    }
  }

  function toggleNotebook(): void {
    if (notebookModal.hidden) openNotebook();
    else closeNotebook();
  }

  const onNbBtnClick = (e: MouseEvent): void => {
    e.stopPropagation();
    toggleNotebook();
  };
  const onNbModalClick = (e: MouseEvent): void => {
    if (e.target === notebookModal) {
      closeNotebook();
    }
  };
  const onNbInput = (): void => {
    resetClearConfirm();
    if (nbTextarea.clientHeight > 0 && nbTextarea.scrollHeight > nbTextarea.clientHeight + 2) {
      const diff = Math.max(0, nbTextarea.value.length - lastValidText.length);
      const restorePos = Math.max(0, (nbTextarea.selectionStart ?? lastValidText.length) - diff);
      nbTextarea.value = lastValidText;
      nbTextarea.setSelectionRange(restorePos, restorePos);
      nbSaved.textContent = 'Page pleine';
      nbSaved.classList.add('is-full');
      nbViewport.scrollTo({
        top: nbViewport.scrollHeight,
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      });
      return;
    }

    lastValidText = nbTextarea.value;
    notes.setText(lastValidText);
    nbSaved.classList.remove('is-full');
    nbSaved.textContent = 'Enregistré';
    scrollSheetToCaret(true);
  };
  const onNbKeyUp = (e: KeyboardEvent): void => {
    if (
      e.key === 'ArrowUp' ||
      e.key === 'ArrowDown' ||
      e.key === 'Enter' ||
      e.key === 'Home' ||
      e.key === 'End'
    ) {
      scrollSheetToCaret(true);
    }
  };
  const onNbClear = (e: MouseEvent): void => {
    e.stopPropagation();
    if (!clearConfirming) {
      clearConfirming = true;
      nbClearBtn.textContent = 'Confirmer ?';
      nbClearBtn.classList.add('is-confirm');
      clearConfirmTimer = window.setTimeout(resetClearConfirm, 3000);
      return;
    }
    resetClearConfirm();
    notes.clear();
    nbViewport.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    nbTextarea.focus({ preventScroll: true });
  };

  notebookBtn.addEventListener('click', onNbBtnClick);
  notebookModal.addEventListener('click', onNbModalClick);
  nbTextarea.addEventListener('input', onNbInput);
  nbTextarea.addEventListener('keyup', onNbKeyUp);
  nbClearBtn.addEventListener('click', onNbClear);
  const unsubNotes = notes.subscribe(syncNotesUI);
  syncNotesUI();

  cleanups.push(
    resetClearConfirm,
    () => notebookBtn.removeEventListener('click', onNbBtnClick),
    () => notebookModal.removeEventListener('click', onNbModalClick),
    () => nbTextarea.removeEventListener('input', onNbInput),
    () => nbTextarea.removeEventListener('keyup', onNbKeyUp),
    () => nbClearBtn.removeEventListener('click', onNbClear),
    unsubNotes,
  );

  // --- 2b. Rat fantôme (bord droit, apparaît après un moment) + bulle légère ---
  const ratHud = document.createElement('div');
  ratHud.className = 'rat-hud';
  ratHud.hidden = true;
  ratHud.innerHTML = `
    <button type="button" class="rat-actor" data-slot="rat-actor" aria-label="Parler au rat fantôme">
      <span class="rat-sprite" data-slot="rat-sprite"></span>
    </button>
  `;
  sceneEl.appendChild(ratHud);

  const ratActor = ratHud.querySelector<HTMLButtonElement>('[data-slot="rat-actor"]')!;
  const ratSprite = ratHud.querySelector<HTMLElement>('[data-slot="rat-sprite"]')!;

  const hintBubbleWrap = document.createElement('div');
  hintBubbleWrap.className = 'hint-bubble-wrap';
  hintBubbleWrap.hidden = true;
  hintBubbleWrap.setAttribute('role', 'status');
  hintBubbleWrap.setAttribute('aria-live', 'polite');
  sceneEl.appendChild(hintBubbleWrap);

  let ratMode: HudMode = 'playing';
  let gamePaused = false;
  let timerWasPausedBeforePause = false;
  const pausedVideos = new Set<HTMLVideoElement>();
  let ratAppearTimer = 0;
  let ratWalkTimer = 0;
  let ratSequenceId = 0;
  let ratPresent = false;
  let ratAnimating = false;
  let pendingRatMessage: string | null = null;
  let ratBubbleLockedUntil = 0;
  let hintKind: 'none' | 'text' | 'prompt' = 'none';
  const notifyCounts = new Map<string, number>();

  function getActiveHintKey(): string {
    return roomHooks.getHintKey?.() ?? options.store.get().currentRoom;
  }

  function clearRatTimers(): void {
    if (ratAppearTimer) {
      window.clearTimeout(ratAppearTimer);
      ratAppearTimer = 0;
    }
    if (ratWalkTimer) {
      window.clearInterval(ratWalkTimer);
      ratWalkTimer = 0;
    }
  }

  function closeHint(): void {
    hintKind = 'none';
    if (hintBubbleWrap.hidden) return;
    hintBubbleWrap.hidden = true;
    hintBubbleWrap.innerHTML = '';
  }

  function hideRat(): void {
    ratSequenceId++;
    clearRatTimers();
    ratPresent = false;
    ratAnimating = false;
    pendingRatMessage = null;
    ratActor.classList.remove('is-walking', 'is-floating');
    ratActor.style.transform = '';
    ratActor.style.opacity = '';
    ratHud.hidden = true;
    closeHint();
  }

  function waitRatMs(ms: number, seqId: number): Promise<boolean> {
    return new Promise((resolve) => {
      window.setTimeout(() => {
        resolve(!destroyed && seqId === ratSequenceId);
      }, ms);
    });
  }

  function renderRatBubble(text: string, minHoldMs = 0): void {
    hintKind = 'text';
    ratBubbleLockedUntil = minHoldMs > 0 ? performance.now() + minHoldMs : 0;
    hintBubbleWrap.innerHTML = `
      <div class="ui-bubble has-tail-br hint-bubble">
        <p class="ui-bubble-text">${text}</p>
      </div>
    `;
    hintBubbleWrap.hidden = false;
    if (!prefersReducedMotion()) {
      anims.push(animate(hintBubbleWrap, { opacity: [0, 1], y: [6, 0], duration: 170, ease: 'outQuad' }));
    }
  }

  function renderRatPrompt(): void {
    hintKind = 'prompt';
    hintBubbleWrap.innerHTML = `
      <div class="ui-bubble has-tail-br hint-bubble is-prompt">
        <div class="hint-prompt-row">
          <span class="ui-bubble-text">Veux-tu plus d’aides ?</span>
          <button type="button" class="ui-choice-btn is-accent hint-inline-btn" data-action="hint-more">Oui</button>
        </div>
      </div>
    `;
    hintBubbleWrap.hidden = false;
    if (!prefersReducedMotion()) {
      anims.push(animate(hintBubbleWrap, { opacity: [0, 1], y: [6, 0], duration: 150, ease: 'outQuad' }));
    }
  }

  function revealHintStep(withIntro = false): void {
    const key = getActiveHintKey();
    const currentCount = options.store.get().hintTiers[key] ?? 0;
    const res = computeNextHint(key, currentCount);

    if (res.nextStoredCount > currentCount) {
      if (res.costSec > 0) {
        applyPenaltyInternal(res.costSec);
        options.store.set({ remainingSec: Math.round(remainingSec) });
      }
      options.store.recordHint(res.key, res.nextStoredCount, res.isNewPaid);
    }

    let text = res.text;
    if (withIntro && !options.store.getFlag('game.ratIntroduced')) {
      options.store.setFlag('game.ratIntroduced', true);
      text = `Coucou, moi c’est le rat fantôme ! ${res.text}`;
    }
    renderRatBubble(text);
  }

  async function spawnRatSequence(autoBubble: boolean): Promise<void> {
    if (destroyed || options.showHint === false || ratMode !== 'playing') return;
    if (ratAnimating || ratPresent) return;

    const seqId = ++ratSequenceId;
    ratAnimating = true;
    ratActor.classList.remove('is-walking', 'is-floating');
    ratHud.hidden = false;

    const setPose = (src: string, walking = false): void => {
      ratActor.classList.toggle('is-walking', walking);
      ratSprite.style.backgroundImage = `url('${src}')`;
      ratSprite.style.backgroundPosition = '0 0';
    };

    if (prefersReducedMotion()) {
      setPose(RAT_SPRITE_SRCS.idle, false);
      ratActor.style.opacity = '0.74';
      ratActor.style.transform = `translateX(${RAT_STAND_X_PCT}%)`;
      ratAnimating = false;
      ratPresent = true;
      if (pendingRatMessage) {
        const msg = pendingRatMessage;
        pendingRatMessage = null;
        renderRatBubble(msg, 1800);
      } else if (autoBubble) {
        const key = getActiveHintKey();
        if ((options.store.get().hintTiers[key] ?? 0) === 0 || !options.store.getFlag('game.ratIntroduced')) {
          revealHintStep(true);
        }
      }
      return;
    }

    // 1. Apparition (01_tete — 0,8 s) : glisse depuis le bord droit
    setPose(RAT_SPRITE_SRCS.peek);
    ratActor.style.opacity = '0';
    ratActor.style.transform = 'translateX(100%)';
    anims.push(animate(ratActor, { translateX: ['100%', '0%'], opacity: [0, 0.72], duration: 800, ease: 'outQuad' }));
    if (!(await waitRatMs(820, seqId))) return;

    // 2. Sortie (02_renifle — 0,5 s)
    setPose(RAT_SPRITE_SRCS.sniff);
    anims.push(animate(ratActor, { translateX: ['0%', '-22%'], duration: 500, ease: 'inOutQuad' }));
    if (!(await waitRatMs(500, seqId))) return;

    // 3. Marche (03_marche_sheet — 1,5 s à 8 img/s) vers la gauche de la bougie
    setPose(RAT_SPRITE_SRCS.walkSheet, true);
    let walkFrame = 0;
    ratWalkTimer = window.setInterval(() => {
      walkFrame = (walkFrame + 1) % 4;
      ratSprite.style.backgroundPosition = `${(walkFrame * 100) / 3}% 0`;
    }, 125);
    anims.push(animate(ratActor, { translateX: ['-22%', `${RAT_STAND_X_PCT}%`], duration: 1500, ease: 'linear' }));
    if (!(await waitRatMs(1500, seqId))) return;
    if (ratWalkTimer) {
      window.clearInterval(ratWalkTimer);
      ratWalkTimer = 0;
    }

    // 4. Arrêt (04_arret — 0,5 s)
    setPose(RAT_SPRITE_SRCS.stop, false);
    if (!(await waitRatMs(500, seqId))) return;

    // 5. Redressement (05_redresse — 0,25 s)
    setPose(RAT_SPRITE_SRCS.standUp, false);
    if (!(await waitRatMs(250, seqId))) return;

    // 6. Pose finale (06_debout + légère flottaison de fantôme)
    setPose(RAT_SPRITE_SRCS.idle, false);
    ratActor.style.opacity = '0.74';
    ratActor.style.transform = `translateX(${RAT_STAND_X_PCT}%)`;
    ratActor.classList.add('is-floating');
    ratAnimating = false;
    ratPresent = true;

    if (pendingRatMessage) {
      const msg = pendingRatMessage;
      pendingRatMessage = null;
      renderRatBubble(msg, 1800);
    } else if (autoBubble) {
      const key = getActiveHintKey();
      if ((options.store.get().hintTiers[key] ?? 0) === 0 || !options.store.getFlag('game.ratIntroduced')) {
        revealHintStep(true);
      }
    }
  }

  function scheduleRatForRoom(): void {
    hideRat();
    if (destroyed || options.showHint === false || ratMode !== 'playing') return;
    const delay = options.store.getFlag('game.ratIntroduced') ? RAT_ROOM_DELAY_MS : RAT_FIRST_DELAY_MS;
    ratAppearTimer = window.setTimeout(() => {
      ratAppearTimer = 0;
      void spawnRatSequence(true);
    }, delay);
  }

  function showRatNow(): void {
    clearRatTimers();
    if (ratMode !== 'playing') return;
    if (ratPresent || ratAnimating) {
      hideRat();
    }
    void spawnRatSequence(true);
  }

  function openHint(): void {
    if (destroyed || options.showHint === false) return;
    if (!ratPresent && !ratAnimating) {
      showRatNow();
      return;
    }
    if (!ratPresent) return;

    const key = getActiveHintKey();
    const currentCount = options.store.get().hintTiers[key] ?? 0;

    if (hintKind === 'prompt') {
      closeHint();
      return;
    }
    if (currentCount === 0) {
      revealHintStep(true);
      return;
    }
    if (currentCount < 3) {
      renderRatPrompt();
      return;
    }
    if (!hintBubbleWrap.hidden) {
      closeHint();
    } else {
      const last = computeNextHint(key, currentCount - 1);
      renderRatBubble(last.text);
    }
  }

  const onRatClick = (e: MouseEvent): void => {
    e.stopPropagation();
    openHint();
  };
  const onHintBubbleClick = (e: MouseEvent): void => {
    e.stopPropagation();
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-action="hint-more"]');
    if (btn) {
      revealHintStep(false);
    } else if (hintKind === 'text') {
      closeHint();
    }
  };
  const onSceneDismissHint = (e: PointerEvent): void => {
    if (hintBubbleWrap.hidden) return;
    if (performance.now() < ratBubbleLockedUntil) return;
    const target = e.target as Node | null;
    if (target && (hintBubbleWrap.contains(target) || ratActor.contains(target))) return;
    closeHint();
  };

  ratActor.addEventListener('click', onRatClick);
  hintBubbleWrap.addEventListener('click', onHintBubbleClick);
  sceneEl.addEventListener('pointerdown', onSceneDismissHint);

  cleanups.push(
    clearRatTimers,
    () => ratActor.removeEventListener('click', onRatClick),
    () => hintBubbleWrap.removeEventListener('click', onHintBubbleClick),
    () => sceneEl.removeEventListener('pointerdown', onSceneDismissHint),
  );

  // --- 2c. Toast discret centré en haut de la scène ---
  const toastHost = document.createElement('div');
  toastHost.className = 'ui-toast-host';
  toastHost.hidden = true;
  toastHost.setAttribute('aria-live', 'polite');
  sceneEl.appendChild(toastHost);

  let toastTimer = 0;

  function clearToast(): void {
    if (toastTimer) {
      window.clearTimeout(toastTimer);
      toastTimer = 0;
    }
    notifyCounts.clear();
    toastHost.hidden = true;
    toastHost.innerHTML = '';
  }

  /**
   * Plus de bandeau intrusif en haut d'écran : si le joueur s'acharne (8 clics+)
   * sur la même action bloquée, le rat fantôme lui souffle l'information.
   */
  function notify(msg: string, _tone: ToastTone = 'neutral', _durationMs = 4600): void {
    if (destroyed || options.showHint === false || ratMode !== 'playing') return;
    const clean = msg.trim();
    if (!clean) return;
    const nextCount = (notifyCounts.get(clean) ?? 0) + 1;
    notifyCounts.set(clean, nextCount);
    if (nextCount === 8 || (nextCount > 8 && (nextCount - 8) % 5 === 0)) {
      if (ratPresent) {
        renderRatBubble(clean, 1800);
      } else {
        pendingRatMessage = clean;
        if (!ratAnimating) {
          clearRatTimers();
          void spawnRatSequence(false);
        }
      }
    }
  }
  cleanups.push(clearToast);

  // --- 3. Contrôle Son On/Off + Slider Volume au hover (haut-droite) ---
  const audioWrap = document.createElement('div');
  audioWrap.className = 'audio-hud-wrap';
  audioWrap.innerHTML = `
    <button type="button" class="audio-hud-btn" data-slot="audio-btn" aria-label="Couper le son" aria-pressed="false" title="Son actif — cliquer pour couper">
      <img data-slot="audio-icon" src="${SOUND_ON_ICON_SRC}" alt="" draggable="false" />
    </button>
    <div class="audio-hud-drawer" role="group" aria-label="Réglage du volume">
      <input
        type="range"
        class="audio-hud-slider"
        data-slot="audio-slider"
        min="0"
        max="100"
        step="1"
        value="75"
        aria-label="Volume sonore"
      />
      <span class="audio-hud-pct" data-slot="audio-pct">75%</span>
    </div>
  `;
  sceneEl.appendChild(audioWrap);

  const audioBtn = audioWrap.querySelector<HTMLButtonElement>('[data-slot="audio-btn"]')!;
  const audioIcon = audioWrap.querySelector<HTMLImageElement>('[data-slot="audio-icon"]')!;
  const audioSlider = audioWrap.querySelector<HTMLInputElement>('[data-slot="audio-slider"]')!;
  const audioPct = audioWrap.querySelector<HTMLElement>('[data-slot="audio-pct"]')!;

  function syncAudioUI(): void {
    const s = audio.get();
    const eff = Math.round(effectiveAudioVolume(s) * 100);
    const isMuted = s.muted || eff === 0;
    audioIcon.src = isMuted ? SOUND_OFF_ICON_SRC : SOUND_ON_ICON_SRC;
    audioBtn.setAttribute('aria-pressed', String(isMuted));
    audioBtn.setAttribute('aria-label', isMuted ? 'Réactiver le son' : 'Couper le son');
    audioBtn.title = isMuted ? 'Son coupé — cliquer pour réactiver' : `Volume : ${eff}% — cliquer pour couper`;
    audioSlider.value = String(eff);
    audioSlider.style.setProperty('--vol-pct', `${eff}%`);
    audioPct.textContent = `${eff}%`;
  }

  let audioCloseTimer = 0;

  function openAudioDrawer(): void {
    if (audioCloseTimer) {
      window.clearTimeout(audioCloseTimer);
      audioCloseTimer = 0;
    }
    audioWrap.classList.add('is-open');
  }

  function closeAudioDrawerNow(): void {
    if (audioCloseTimer) {
      window.clearTimeout(audioCloseTimer);
      audioCloseTimer = 0;
    }
    audioWrap.classList.remove('is-open');
  }

  function scheduleCloseAudioDrawer(): void {
    if (audioCloseTimer) window.clearTimeout(audioCloseTimer);
    audioCloseTimer = window.setTimeout(() => {
      audioCloseTimer = 0;
      if (!audioWrap.matches(':focus-within')) {
        audioWrap.classList.remove('is-open');
      }
    }, 180);
  }

  const onAudioBtnClick = (e: MouseEvent): void => {
    e.stopPropagation();
    audio.toggleMute();
    openAudioDrawer();
  };
  const onAudioSliderInput = (): void => {
    const pct = Number(audioSlider.value);
    audio.setVolume(pct / 100);
  };
  const onAudioSliderStop = (e: Event): void => {
    e.stopPropagation();
  };
  const onAudioBtnEnter = (e: PointerEvent): void => {
    if (e.pointerType !== 'touch') openAudioDrawer();
  };
  const onAudioWrapEnter = (e: PointerEvent): void => {
    if (e.pointerType !== 'touch' && audioWrap.classList.contains('is-open')) {
      openAudioDrawer();
    }
  };
  const onAudioWrapLeave = (e: PointerEvent): void => {
    if (e.pointerType !== 'touch') scheduleCloseAudioDrawer();
  };
  const onAudioFocusOut = (e: FocusEvent): void => {
    const next = e.relatedTarget as Node | null;
    if (!next || !audioWrap.contains(next)) {
      closeAudioDrawerNow();
    }
  };
  const onDocPointerDown = (e: PointerEvent): void => {
    if (audioWrap.classList.contains('is-open') && !audioWrap.contains(e.target as Node)) {
      closeAudioDrawerNow();
    }
    if (
      !hintBubbleWrap.hidden &&
      performance.now() >= ratBubbleLockedUntil &&
      !hintBubbleWrap.contains(e.target as Node) &&
      !ratActor.contains(e.target as Node)
    ) {
      closeHint();
    }
  };

  audioBtn.addEventListener('click', onAudioBtnClick);
  audioBtn.addEventListener('pointerenter', onAudioBtnEnter);
  audioWrap.addEventListener('pointerenter', onAudioWrapEnter);
  audioWrap.addEventListener('pointerleave', onAudioWrapLeave);
  audioWrap.addEventListener('focusout', onAudioFocusOut);
  audioSlider.addEventListener('input', onAudioSliderInput);
  audioSlider.addEventListener('pointerdown', onAudioSliderStop);
  audioSlider.addEventListener('click', onAudioSliderStop);
  document.addEventListener('pointerdown', onDocPointerDown);
  const unsubAudio = audio.subscribe(syncAudioUI);
  syncAudioUI();

  cleanups.push(
    closeAudioDrawerNow,
    () => audioBtn.removeEventListener('click', onAudioBtnClick),
    () => audioBtn.removeEventListener('pointerenter', onAudioBtnEnter),
    () => audioWrap.removeEventListener('pointerenter', onAudioWrapEnter),
    () => audioWrap.removeEventListener('pointerleave', onAudioWrapLeave),
    () => audioWrap.removeEventListener('focusout', onAudioFocusOut),
    () => audioSlider.removeEventListener('input', onAudioSliderInput),
    () => audioSlider.removeEventListener('pointerdown', onAudioSliderStop),
    () => audioSlider.removeEventListener('click', onAudioSliderStop),
    () => document.removeEventListener('pointerdown', onDocPointerDown),
    unsubAudio,
  );

  // --- 4. Chrono Bougie verticale à calques (bas-droite) + indicateur numérique ---
  const candleEl = document.createElement('aside');
  candleEl.className = 'candle-hud';
  candleEl.hidden = options.showCandle === false;
  candleEl.setAttribute('aria-label', 'Chronomètre bougie');
  candleEl.innerHTML = `
    <div class="candle-stage" data-slot="candle-stage" aria-hidden="true">
      <div class="candle-halo"></div>

      <div class="candle-wax-viewport" data-slot="wax-viewport">
        <div class="candle-wax-column">
          <img class="candle-wax-img" src="${CANDLE_LAYER_SRCS.wax}" alt="" draggable="false" />
        </div>
      </div>

      <div class="candle-crown">
        <img class="candle-crown-img" src="${CANDLE_LAYER_SRCS.crown}" alt="" draggable="false" />
      </div>

      <div class="candle-flame-track">
        <div class="candle-flame-inner">
          <img class="candle-flame-art" src="${CANDLE_LAYER_SRCS.flame}" alt="" draggable="false" />
        </div>
      </div>

      <div class="candle-smoke">
        <svg viewBox="0 0 50 74" fill="none">
          <path d="M25 68 C19 56 32 46 24 34 C17 24 28 14 23 4" stroke="rgba(210,214,224,0.75)" stroke-width="3.2" stroke-linecap="round"/>
        </svg>
      </div>

      <div class="candle-holder">
        <img class="candle-holder-img" src="${CANDLE_LAYER_SRCS.holder}" alt="" draggable="false" />
      </div>
    </div>
    <span class="candle-digital" data-slot="candle-digital">25:00</span>
  `;
  sceneEl.appendChild(candleEl);

  const candleStage = candleEl.querySelector<HTMLElement>('[data-slot="candle-stage"]')!;
  const waxViewport = candleEl.querySelector<HTMLElement>('[data-slot="wax-viewport"]')!;
  const candleDigital = candleEl.querySelector<HTMLElement>('[data-slot="candle-digital"]')!;

  let lastRenderedDigital = '';
  let lastRenderedUrgency = '';
  let lastCrownPx = -1;

  function renderCandle(): void {
    const snap = computeCandleVisualState(remainingSec, totalSec);
    const measuredHeight = waxViewport.getBoundingClientRect().height;
    if (measuredHeight > 0) {
      const crownPx = Math.round(snap.crownTravelRatio * measuredHeight * 10) / 10;
      if (crownPx !== lastCrownPx) {
        candleStage.style.setProperty('--crown-y', `${crownPx}px`);
        lastCrownPx = crownPx;
      }
    } else {
      lastCrownPx = -1;
    }
    candleStage.style.setProperty('--flame-scale', snap.flameScale.toFixed(3));
    candleStage.style.setProperty('--flame-opacity', String(snap.flameOpacity));
    candleStage.style.setProperty('--smoke-opacity', String(snap.smokeOpacity));

    if (snap.digital !== lastRenderedDigital) {
      candleDigital.textContent = snap.digital;
      candleEl.setAttribute('aria-label', `Temps restant : ${snap.digital}`);
      lastRenderedDigital = snap.digital;
    }

    if (snap.urgency !== lastRenderedUrgency) {
      candleEl.classList.toggle('is-warn', snap.urgency === 'warn');
      candleEl.classList.toggle('is-critical', snap.urgency === 'critical');
      candleEl.classList.toggle('is-out', snap.urgency === 'out');
      lastRenderedUrgency = snap.urgency;
    }
  }

  function applyPenaltyInternal(penaltySec: number): void {
    remainingSec = applyTimerPenalty(remainingSec, penaltySec, totalSec);
    renderCandle();
    if (!prefersReducedMotion()) {
      const a = animate(candleDigital, {
        scale: [1, 1.24, 1],
        duration: motionDuration(280),
        ease: 'outBack',
      });
      anims.push(a);
    }
    if (remainingSec <= 0 && !expiredNotified) {
      expiredNotified = true;
      options.onTimerExpire?.();
    }
  }

  let resizeObserver: ResizeObserver | null = null;
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => {
      lastCrownPx = -1;
      renderCandle();
    });
    resizeObserver.observe(waxViewport);
  }

  // --- 3b. Bouton Pause (haut-droite, à gauche du son) + modale Pause ---
  const pauseBtn = document.createElement('button');
  pauseBtn.type = 'button';
  pauseBtn.className = 'pause-hud-btn';
  pauseBtn.hidden = options.showPause === false;
  pauseBtn.setAttribute('aria-label', 'Mettre le jeu en pause');
  pauseBtn.title = 'Pause (P)';
  pauseBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>`;
  sceneEl.appendChild(pauseBtn);

  const pauseModal = document.createElement('div');
  pauseModal.className = 'pause-modal';
  pauseModal.hidden = true;
  pauseModal.setAttribute('role', 'dialog');
  pauseModal.setAttribute('aria-modal', 'true');
  pauseModal.setAttribute('aria-label', 'Jeu en pause');
  pauseModal.innerHTML = `
    <div class="ui-card pause-card">
      <h2 class="ui-card-title">Jeu en pause</h2>
      <p class="ui-card-muted">La bougie, les sons et la musique sont suspendus.</p>
      <div class="pause-actions">
        <button type="button" class="ui-btn is-primary" data-action="pause-resume">Reprendre</button>
        ${options.onReturnHome ? `<button type="button" class="ui-btn" data-action="pause-home">Accueil</button>` : ''}
      </div>
    </div>
  `;
  sceneEl.appendChild(pauseModal);

  function setPaused(nextPaused: boolean): void {
    if (destroyed || gamePaused === nextPaused) return;
    if (nextPaused && ratMode !== 'playing') return;

    gamePaused = nextPaused;
    pauseModal.hidden = !gamePaused;
    pauseBtn.setAttribute('aria-pressed', String(gamePaused));

    if (gamePaused) {
      timerWasPausedBeforePause = paused;
      paused = true;
      options.audioManager?.setPaused(true);
      pauseModal.querySelector<HTMLButtonElement>('[data-action="pause-resume"]')?.focus({ preventScroll: true });
    } else {
      if (!timerWasPausedBeforePause) {
        paused = false;
        lastTickMs = performance.now();
      }
      options.audioManager?.setPaused(false);
    }

    syncOverlayAttribute();
    options.onPauseChange?.(gamePaused);
  }

  function togglePause(): void {
    setPaused(!gamePaused);
  }

  const onPauseBtnClick = (e: MouseEvent): void => {
    e.stopPropagation();
    togglePause();
  };
  const onPauseModalClick = (e: MouseEvent): void => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-action]');
    if (!btn) return;
    if (btn.dataset.action === 'pause-resume') setPaused(false);
    else if (btn.dataset.action === 'pause-home') {
      setPaused(false);
      options.onReturnHome?.();
    }
  };
  pauseBtn.addEventListener('click', onPauseBtnClick);
  pauseModal.addEventListener('click', onPauseModalClick);
  cleanups.push(
    () => pauseBtn.removeEventListener('click', onPauseBtnClick),
    () => pauseModal.removeEventListener('click', onPauseModalClick),
  );

  // Clavier Escape / P pour fermer le carnet, la bulle ou basculer la pause
  const onKeyDown = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') {
      if (gamePaused) {
        e.stopImmediatePropagation();
        setPaused(false);
      } else if (!notebookModal.hidden) {
        e.stopImmediatePropagation();
        closeNotebook();
      } else if (!hintBubbleWrap.hidden) {
        e.stopImmediatePropagation();
        closeHint();
      }
    } else if (
      (e.key === 'p' || e.key === 'P') &&
      options.showPause !== false &&
      ratMode === 'playing' &&
      !isEditableTarget(e.target) &&
      notebookModal.hidden &&
      !pouch.isOpen()
    ) {
      e.preventDefault();
      togglePause();
    }
  };
  window.addEventListener('keydown', onKeyDown, true);
  cleanups.push(() => window.removeEventListener('keydown', onKeyDown, true));

  const tick = (nowMs: number): void => {
    if (destroyed) return;
    const dt = Math.min(0.25, Math.max(0, (nowMs - lastTickMs) / 1000));
    lastTickMs = nowMs;

    if (!paused && remainingSec > 0) {
      remainingSec = clampRemainingSeconds(remainingSec - dt * timeScale, totalSec);
      renderCandle();
      if (remainingSec <= 0 && !expiredNotified) {
        expiredNotified = true;
        options.onTimerExpire?.();
      }
    }
    rafId = requestAnimationFrame(tick);
  };

  renderCandle();
  rafId = requestAnimationFrame(tick);

  function setMode(mode: HudMode): void {
    const prevMode = ratMode;
    ratMode = mode;
    const showPlayUi = mode === 'playing';
    const showAudio = mode !== 'hidden';
    dockLeftEl.hidden = !showPlayUi;
    pouch.setHidden(!showPlayUi);
    notebookBtn.hidden = !showPlayUi;
    pauseBtn.hidden = !showPlayUi || options.showPause === false;
    candleEl.hidden = !showPlayUi || options.showCandle === false;
    audioWrap.hidden = !showAudio;
    if (!showPlayUi) {
      if (gamePaused) setPaused(false);
      pouch.close();
      closeNotebook();
      hideRat();
      clearToast();
    } else {
      lastCrownPx = -1;
      renderCandle();
      if (prevMode !== 'playing' || !ratAppearTimer) {
        scheduleRatForRoom();
      }
    }
  }

  return {
    pouch,
    dockLeft: dockLeftEl,
    attachDockTool(el: HTMLElement): void {
      el.classList.add('hud-dock-tool');
      dockTools.add(el);
      dockLeftEl.appendChild(el);
    },
    detachDockTool(el: HTMLElement): void {
      dockTools.delete(el);
      if (el.parentElement === dockLeftEl) el.remove();
    },
    clearDockTools(): void {
      for (const el of dockTools) {
        if (el.parentElement === dockLeftEl) el.remove();
      }
      dockTools.clear();
    },
    setMode,
    setRoomHooks(nextHooks: RoomHudHooks): void {
      roomHooks = { ...nextHooks };
      pouch.setHooks({
        canOpen: () => (roomHooks.canOpenOverlays ? roomHooks.canOpenOverlays() : true),
        onBeforeOpen: () => {
          closeNotebook();
          closeHint();
          roomHooks.onBeforeOpenOverlay?.();
        },
        onOpenChange: () => syncOverlayAttribute(),
        onCraft: (a, b, result) => roomHooks.onCraft?.(a, b, result),
        onInspect: (id) => roomHooks.onInspect?.(id),
      });
    },
    isAnyOverlayOpen: () => pouch.isOpen() || !notebookModal.hidden || gamePaused,
    notify,
    clearToast,
    openHint,
    closeHint,
    showRatNow,
    openNotebook,
    closeNotebook,
    toggleNotebook,
    isNotebookOpen: () => !notebookModal.hidden,
    getRemainingSeconds: () => remainingSec,
    setRemainingSeconds(sec: number): void {
      remainingSec = clampRemainingSeconds(sec, totalSec);
      expiredNotified = remainingSec <= 0;
      lastCrownPx = -1;
      renderCandle();
    },
    applyPenalty: applyPenaltyInternal,
    setPaused,
    isPaused: () => gamePaused,
    togglePause,
    pauseTimer(): void {
      paused = true;
    },
    resumeTimer(): void {
      paused = false;
      lastTickMs = performance.now();
    },
    isTimerPaused: () => paused,
    setTimeScale(scale: number): void {
      timeScale = Number.isFinite(scale) && scale > 0 ? scale : 1;
    },
    setHidden(hidden: boolean): void {
      setMode(hidden ? 'hidden' : 'playing');
    },
    destroy(): void {
      destroyed = true;
      cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      resizeObserver = null;
      pouch.destroy();
      for (const a of anims) a.pause();
      anims = [];
      for (const fn of cleanups) fn();
      cleanups = [];
      dockTools.clear();
      notebookBtn.remove();
      ratHud.remove();
      dockLeftEl.remove();
      notebookModal.remove();
      hintBubbleWrap.remove();
      toastHost.remove();
      pauseBtn.remove();
      pauseModal.remove();
      audioWrap.remove();
      candleEl.remove();
    },
  };
}
