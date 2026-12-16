import { animate, type JSAnimation } from 'animejs';
import { asset, ensureGameFonts } from '../engine/assets';
import { audioSettings, effectiveAudioVolume, type AudioSettingsStore } from '../engine/audio-settings';
import { motionDuration, prefersReducedMotion } from '../engine/motion';
import { notebookNotes, type NotebookNotesStore } from '../engine/notebook-notes';
import type { PouchEntryId } from '../engine/pouch';
import type { GameStore } from '../engine/state';
import type { ItemId } from '../engine/types';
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

export interface GameHudOptions {
  store: GameStore;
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
  /** Bloque temporairement l'ouverture du sac ou du carnet (ex. mini-jeu actif) */
  canOpenOverlays?: () => boolean;
  onBeforeOpenOverlay?: () => void;
  onCraft?: (a: ItemId, b: ItemId, result: ItemId) => void;
  onInspect?: (id: PouchEntryId) => void;
  onTimerExpire?: () => void;
}

export interface GameHudHandle {
  readonly pouch: PouchHudHandle;
  /** Conteneur flex bas-gauche (Bourse → Carnet → Outils contextuels de salle sans chevauchement) */
  readonly dockLeft: HTMLElement;
  /** Insère un outil contextuel de salle (ex. roue de déchiffrement S4) à droite du carnet dans le dock bas-gauche */
  attachDockTool(el: HTMLElement): void;
  openNotebook(): void;
  closeNotebook(): void;
  toggleNotebook(): void;
  isNotebookOpen(): boolean;
  getRemainingSeconds(): number;
  setRemainingSeconds(sec: number): void;
  applyPenalty(penaltySec: number): void;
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
 * - Bas-gauche : Bourse d'inventaire + Carnet libre du joueur (zoomé en haut, page physique scrollable, clic dehors pour quitter)
 * - Haut-droite : Son On/Off (icônes pierre/or) + slider volume au survol/focus
 * - Côté droit : Chrono bougie verticale à 4 calques qui fond + indicateur numérique MM:SS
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

  // --- Dock bas-gauche ordonné : [Bourse] [Carnet] [Outils contextuels de salle] ---
  const dockLeftEl = document.createElement('div');
  dockLeftEl.className = 'hud-dock-left';
  dockLeftEl.setAttribute('data-slot', 'hud-dock-left');
  sceneEl.appendChild(dockLeftEl);

  // --- 1. Bourse d'inventaire ---
  const pouch = mountPouchHud(sceneEl, {
    store: options.store,
    buttonParent: dockLeftEl,
    canOpen: options.canOpenOverlays,
    onBeforeOpen: () => {
      closeNotebook();
      options.onBeforeOpenOverlay?.();
    },
    onCraft: options.onCraft,
    onInspect: options.onInspect,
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
  const nbPage = notebookModal.querySelector<HTMLElement>('[data-slot="nb-page"]')!;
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

  /** Mesure la hauteur Y du curseur dans la feuille physique et fait monter l'asset du carnet au fil des lignes. */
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
    if (options.canOpenOverlays && !options.canOpenOverlays()) return;
    pouch.close();
    options.onBeforeOpenOverlay?.();
    resetClearConfirm();
    syncNotesUI();
    nbSaved.classList.remove('is-full');
    nbSaved.textContent = 'Enregistré';
    notebookModal.hidden = false;
    // Toujours démarrer bien zoomé en haut du carnet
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
    // Empêche d'écrire au-delà du bas physique de la page du carnet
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
  void nbPage;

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

  // --- 4. Chrono Bougie verticale à calques (côté droit) + indicateur numérique ---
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

  let resizeObserver: ResizeObserver | null = null;
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => {
      lastCrownPx = -1;
      renderCandle();
    });
    resizeObserver.observe(waxViewport);
  }

  // Clavier Escape pour fermer le carnet libre
  const onKeyDown = (e: KeyboardEvent): void => {
    if (e.key === 'Escape' && !notebookModal.hidden) {
      e.stopImmediatePropagation();
      closeNotebook();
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

  return {
    pouch,
    dockLeft: dockLeftEl,
    attachDockTool(el: HTMLElement): void {
      el.classList.add('hud-dock-tool');
      dockLeftEl.appendChild(el);
    },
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
    applyPenalty(penaltySec: number): void {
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
    },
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
      dockLeftEl.hidden = hidden;
      pouch.setHidden(hidden);
      notebookBtn.hidden = hidden;
      audioWrap.hidden = hidden;
      candleEl.hidden = hidden || options.showCandle === false;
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
      notebookBtn.remove();
      dockLeftEl.remove();
      notebookModal.remove();
      audioWrap.remove();
      candleEl.remove();
    },
  };
}
