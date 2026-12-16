import './style.css';
import { animate, type JSAnimation } from 'animejs';
import { asset, ensureGameFonts } from '../../engine/assets';
import { audioSettings } from '../../engine/audio-settings';
import { boxStyle, isEditableTarget } from '../../engine/dom';
import { bindVideoToAudioSettings } from '../../engine/media-audio';
import { motionDuration, prefersReducedMotion } from '../../engine/motion';
import type { GameContext, RoomModule } from '../../engine/types';
import {
  checkCookingCode,
  HYPOCRAS_STEPS,
  MEDIEVAL_UNIT_SECONDS,
  type CookingSortOrder,
  type MedievalTimeUnit,
} from '../../puzzles/cooking';
import { isSpotted, pickBackTurnedSeconds, type ChefPhase } from '../../puzzles/stealth';
import {
  BOOK_TABS,
  CHEST_LOOT_ITEMS,
  MARGIN_NOTES,
  PADLOCK_SLOTS_PCT,
  ROOM2_LAYOUT,
  UNIT_LABELS,
} from './data';

type Panel = 'livre' | 'affiche' | 'coffre';
type LayerName = keyof typeof ROOM2_LAYOUT;
type ChefClip = 'working' | 'alert' | 'angry' | 'returning';
type ChefState = 'working' | 'alert' | 'inspecting' | 'angry' | 'returning';

const CHEF_VIDEO_SRC: Record<ChefClip, string> = {
  working: asset('salle2/Cuisinier_1_working.webm'),
  alert: asset('salle2/Cuisinier_2_alert.webm'),
  angry: asset('salle2/Cuisinier_3_angry.webm'),
  returning: asset('salle2/Cuisinier_4_return_working.webm'),
};

const ALERT_CUT_AT_S = 2.05;
const INSPECT_LOOKING_AT_S = 0.55;
const INSPECT_PAUSE_AT_S = 0.9;
const INSPECT_HOLD_S = 2.0;
const RETURN_CLEAN_START_S = 0.18;
const RETURN_SAFE_AT_S = 0.55;
const RETURN_FALLBACK_DURATION_S = 1.25;

const BOOK_UI_SRC = asset('salle2/salle2_ui_livre-ouvert.webp');
const SHEET_UI_SRC = asset('salle2/salle2_ui_affiche-zoom.webp');
const CHEST_UI_SRC = asset('salle2/salle2_ui_coffre-cadenas.webp');
const CHEST_OPEN_INSIDE_SRC = asset('salle2/salle2_obj_coffre_ouvert-inside.webp');
const CHEST_OPEN_FRONT_SRC = asset('salle2/salle2_obj_coffre_ouvert-front.webp');
const CHEST_OPEN_TOP_SRC = asset('salle2/salle2_obj_coffre_ouvert-top.webp');

const formatDuration = (s: number): string => (s < 60 ? `${s} secondes` : `${s / 60} minute${s >= 120 ? 's' : ''}`);

type VideoWithFrameCallback = HTMLVideoElement & {
  requestVideoFrameCallback?: (cb: () => void) => number;
};

function onNextVideoFrame(video: HTMLVideoElement, cb: () => void): void {
  const v = video as VideoWithFrameCallback;
  if (typeof v.requestVideoFrameCallback === 'function') {
    v.requestVideoFrameCallback(() => cb());
  } else {
    requestAnimationFrame(() => requestAnimationFrame(cb));
  }
}

function createRoom2(): RoomModule {
  let rootEl: HTMLElement | null = null;
  let rafId = 0;
  let cleanups: Array<() => void> = [];
  let anims: JSAnimation[] = [];
  let destroyed = false;

  function play(target: Element, params: Parameters<typeof animate>[1]): JSAnimation {
    const a = animate(target, { ...params, duration: motionDuration(Number(params.duration ?? 400)) });
    anims.push(a);
    return a;
  }

  function mount(root: HTMLElement, ctx: GameContext): void {
    ensureGameFonts();
    rootEl = root;
    destroyed = false;
    const { store, hud, stage } = ctx;

    // Libère 100 % du tonneau en bas-gauche
    stage.classList.add('is-dock-top-left');
    cleanups.push(() => stage.classList.remove('is-dock-top-left'));

    const initialState = store.get();
    let order: CookingSortOrder = store.getFlag('room2.orderDesc') ? 'desc' : 'asc';
    let won = store.getFlag('room2.chestOpened');
    let hidden = true;
    let panel: Panel | null = null;
    let running = !won;
    let overlayPaused = false;
    let workDurationS = Math.max(5, pickBackTurnedSeconds() - ALERT_CUT_AT_S);
    let workElapsedS = 0;
    let stateElapsedS = 0;
    let inspectHoldElapsedS = 0;
    let inspectPaused = false;
    let clip: ChefClip = 'working';
    let state: ChefState = 'working';
    let phase: ChefPhase = 'back';
    let last = 0;
    let transitionToken = 0;
    let caughtTimer: number | null = null;
    const dials = [0, 0, 0];

    const collectedLoot = new Set<string>();
    if (initialState.evidence.includes('registre-reserve') || store.getFlag('room2.lootReserve')) {
      collectedLoot.add('registre-reserve');
    }
    if (
      initialState.inventory.includes('plan-table') ||
      initialState.notebook.includes('plan-table') ||
      store.getFlag('room2.lootPlan')
    ) {
      collectedLoot.add('plan-table');
    }
    const allLootTaken = collectedLoot.size >= CHEST_LOOT_ITEMS.length;

    cleanups.push(() => {
      if (caughtTimer !== null) {
        window.clearTimeout(caughtTimer);
        caughtTimer = null;
      }
    });

    const hot = (name: LayerName, label: string, open: Panel | 'hide'): string =>
      `<button type="button" class="s1-layer s1-hot" data-open="${open}" aria-label="${label}" style="${boxStyle(ROOM2_LAYOUT[name])}"><img src="${asset(`salle2/${name}.webp`)}" alt=""></button>`;
    const deco = (name: LayerName): string =>
      `<img class="s1-layer" src="${asset(`salle2/${name}.webp`)}" alt="" style="${boxStyle(ROOM2_LAYOUT[name])}">`;
    const chef = ROOM2_LAYOUT.salle2_perso_chef;

    root.innerHTML = `
      <div class="s1-scene s2-scene is-hidden" data-slot="scene">
        <img class="s1-bg" src="${asset('salle2/salle2_fond.webp')}" alt="La cuisine du château">
        <button type="button" class="s1-layer s2-door${won && allLootTaken ? ' s1-hot' : ''}" data-slot="door" data-action="leave" aria-label="Sortir par la porte de service" ${won && allLootTaken ? '' : 'aria-hidden="true" tabindex="-1"'} style="${boxStyle(ROOM2_LAYOUT.salle2_obj_porte)}"><img src="${asset('salle2/salle2_obj_porte.webp')}" alt=""></button>
        ${deco('salle2_obj_meubles')}
        ${hot('salle2_obj_affiche', 'Table des temps de cuisson, épinglée au mur', 'affiche')}
        ${hot('salle2_obj_livre', 'Livre de recettes du Maître Queux', 'livre')}
        <button type="button" class="s1-layer s1-hot" data-slot="chest-closed" data-open="coffre" ${won ? 'hidden' : ''} aria-label="Coffre à épices verrouillé" style="${boxStyle(ROOM2_LAYOUT.salle2_obj_coffre)}"><img src="${asset('salle2/salle2_obj_coffre.webp')}" alt=""></button>
        <div class="s2-chest-open" data-slot="chest-open" ${won ? '' : 'hidden'}>
          <img class="s2-chest-layer is-inside" src="${CHEST_OPEN_INSIDE_SRC}" alt="" draggable="false" />
          <div class="s2-chest-loot" data-slot="chest-loot">
            ${CHEST_LOOT_ITEMS.map(
              (item) => `
              <button type="button" class="s2-loot-item is-${item.id}" data-loot="${item.id}" ${collectedLoot.has(item.id) ? 'hidden disabled' : ''} aria-label="${item.label}">
                <img src="${item.src}" alt="${item.invLabel}" draggable="false" />
              </button>`,
            ).join('')}
          </div>
          <img class="s2-chest-layer is-front" src="${CHEST_OPEN_FRONT_SRC}" alt="" draggable="false" />
          <img class="s2-chest-layer is-top" data-slot="chest-top" src="${CHEST_OPEN_TOP_SRC}" alt="" draggable="false" />
        </div>
        ${deco('salle2_obj_mortier')}
        <button type="button" class="s1-layer s2-chef-hit${won && allLootTaken ? ' s1-hot' : ''}" data-slot="chef-hit" data-action="chef-poke" aria-label="Le Maître Queux" ${won && allLootTaken ? '' : 'aria-hidden="true" tabindex="-1"'} style="${boxStyle(chef)}"></button>
        <div class="s2-chef s2-chef-stage" data-slot="chef" aria-label="Le Maître Queux">
          <video class="s2-chef-video is-active" data-clip="working" src="${CHEF_VIDEO_SRC.working}" loop muted playsinline preload="auto" disablepictureinpicture disableremoteplayback aria-hidden="true"></video>
          <video class="s2-chef-video" data-clip="alert" src="${CHEF_VIDEO_SRC.alert}" muted playsinline preload="auto" disablepictureinpicture disableremoteplayback aria-hidden="true"></video>
          <video class="s2-chef-video" data-clip="angry" src="${CHEF_VIDEO_SRC.angry}" muted playsinline preload="auto" disablepictureinpicture disableremoteplayback aria-hidden="true"></video>
          <video class="s2-chef-video" data-clip="returning" src="${CHEF_VIDEO_SRC.returning}" muted playsinline preload="auto" disablepictureinpicture disableremoteplayback aria-hidden="true"></video>
        </div>
        <div class="s2-bubble" data-slot="bubble" style="left:${chef.x + chef.w * 0.72}%;top:${chef.y - 3}%" aria-hidden="true">♪ ♫</div>
        <div class="s1-layer s2-jester" data-slot="jester" aria-hidden="true" style="${boxStyle(ROOM2_LAYOUT.salle2_perso_bouffon_cache)}">
          <img src="${asset('salle2/salle2_perso_bouffon-cache.webp')}" alt="" draggable="false">
        </div>
        <div class="s1-layer s2-jester-run" data-slot="jester-run" aria-hidden="true" hidden style="${boxStyle(ROOM2_LAYOUT.salle2_perso_bouffon_fuite)}">
          <img src="${asset('salle2/salle2_perso_bouffon-fuite.webp')}" alt="" draggable="false">
        </div>
        ${hot('salle2_obj_tonneau', 'Se cacher derrière le tonneau (Espace)', 'hide')}
        <div class="s2-hidden-tag">Caché derrière le tonneau</div>
        <div class="s2-alert" data-slot="alert" role="alert" hidden></div>
        <div class="s2-overlay" data-slot="panel" hidden></div>
        <div class="s1-exit s2-out" data-slot="out" hidden></div>
      </div>
    `;

    const $ = <T extends HTMLElement>(slot: string): T => root.querySelector<T>(`[data-slot="${slot}"]`)!;
    const scene = $('scene');
    const bubble = $('bubble');
    const alertEl = $('alert');
    const panelEl = $('panel');
    const outEl = $('out');
    const chestClosedEl = $<HTMLButtonElement>('chest-closed');
    const chestOpenEl = $('chest-open');
    const chestTopEl = $('chest-top');
    const chestLootEl = $('chest-loot');

    const videos: Record<ChefClip, HTMLVideoElement> = {
      working: root.querySelector<HTMLVideoElement>('video[data-clip="working"]')!,
      alert: root.querySelector<HTMLVideoElement>('video[data-clip="alert"]')!,
      angry: root.querySelector<HTMLVideoElement>('video[data-clip="angry"]')!,
      returning: root.querySelector<HTMLVideoElement>('video[data-clip="returning"]')!,
    };
    const allVideos = Object.values(videos);

    // Synchronisation des 4 vidéos du chef avec le volume/muet global du HUD
    for (const v of allVideos) {
      cleanups.push(bindVideoToAudioSettings(v, audioSettings));
    }

    function safePlay(v: HTMLVideoElement): void {
      if (destroyed || overlayPaused || prefersReducedMotion()) {
        v.pause();
        return;
      }
      const s = audioSettings.get();
      v.volume = s.volume;
      v.muted = s.muted || s.volume <= 0;
      const promise = v.play();
      if (promise) {
        void promise.catch(() => {
          v.muted = true;
          void v.play().catch(() => undefined);
        });
      }
    }

    // Pause la furtivité du chef quand la Bourse ou le Carnet est ouvert
    hud.setRoomHooks({
      onOverlayChange: (isOpen) => {
        overlayPaused = isOpen;
        const active = videos[clip];
        if (isOpen) {
          active.pause();
        } else if ((running || won) && !inspectPaused && !document.hidden) {
          safePlay(active);
        }
      },
    });

    function syncVisualCues(): void {
      bubble.hidden = state !== 'working';
      if (state === 'working' || state === 'returning') {
        alertEl.hidden = true;
      } else if (state === 'alert') {
        alertEl.hidden = false;
        alertEl.textContent = 'Le chef s’arrête… Cache-toi vite derrière le tonneau !';
      } else if (state === 'inspecting') {
        alertEl.hidden = false;
        alertEl.textContent = 'Il scrute la cuisine… Ne bouge pas !';
      } else {
        alertEl.hidden = false;
        alertEl.textContent = '« HORS DE MA CUISINE ! »';
      }
    }

    function switchClip(
      next: ChefClip,
      nextState: ChefState,
      options: { startAt?: number; crossfade?: boolean } = {},
    ): void {
      const prevClip = clip;
      const prevVideo = videos[prevClip];
      const nextVideo = videos[next];
      const token = ++transitionToken;

      clip = next;
      state = nextState;
      stateElapsedS = 0;
      if (nextState === 'working') phase = 'back';
      else if (nextState === 'alert') phase = 'warning';
      else if (nextState === 'inspecting') phase = (options.startAt ?? 0) >= INSPECT_LOOKING_AT_S ? 'looking' : 'warning';
      else if (nextState === 'angry') phase = 'looking';
      else phase = 'looking';

      syncVisualCues();

      const targetTime = options.startAt ?? 0;
      if (Math.abs(nextVideo.currentTime - targetTime) > 0.04) {
        try {
          nextVideo.currentTime = targetTime;
        } catch {
          // métadonnées pas encore prêtes
        }
      }

      if (prevClip === next) {
        nextVideo.classList.add('is-active');
        safePlay(nextVideo);
        return;
      }

      nextVideo.classList.toggle('is-soft', Boolean(options.crossfade));
      for (const [k, v] of Object.entries(videos) as Array<[ChefClip, HTMLVideoElement]>) {
        if (k !== prevClip && k !== next) {
          v.classList.remove('is-active', 'is-under', 'is-soft');
          v.pause();
        }
      }
      prevVideo.classList.remove('is-active');
      prevVideo.classList.add('is-under');

      safePlay(nextVideo);

      const finishSwap = (): void => {
        if (token !== transitionToken || destroyed) return;
        nextVideo.classList.add('is-active');
        const cleanupPrev = (): void => {
          if (token !== transitionToken || destroyed) return;
          prevVideo.classList.remove('is-under', 'is-soft');
          prevVideo.pause();
          try {
            prevVideo.currentTime = 0;
          } catch {
            // ignoré
          }
        };
        if (options.crossfade && !prefersReducedMotion()) {
          window.setTimeout(cleanupPrev, 90);
        } else {
          requestAnimationFrame(cleanupPrev);
        }
      };

      if (prefersReducedMotion()) {
        finishSwap();
      } else {
        onNextVideoFrame(nextVideo, finishSwap);
      }
    }

    function startWorkingCycle(): void {
      workElapsedS = 0;
      inspectHoldElapsedS = 0;
      inspectPaused = false;
      workDurationS = Math.max(5, pickBackTurnedSeconds() - ALERT_CUT_AT_S);
      switchClip('working', 'working', { startAt: 0 });
    }

    function finishAlertAndInspect(): void {
      if (state !== 'alert') return;
      if (!running || won) {
        startWorkingCycle();
        return;
      }
      inspectHoldElapsedS = 0;
      inspectPaused = false;
      switchClip('angry', 'inspecting', { startAt: 0 });
      if (hidden) hud.notify('Il se retourne pour inspecter la cuisine… Ne bouge pas !');
    }

    const onAlertEnded = (): void => finishAlertAndInspect();
    const onAngryEnded = (): void => {
      if (state === 'angry') {
        videos.angry.pause();
      } else if (state === 'inspecting') {
        switchClip('returning', 'returning', { startAt: RETURN_CLEAN_START_S });
      }
    };
    const onReturningEnded = (): void => {
      if (state !== 'returning') return;
      startWorkingCycle();
      if (hidden && running) hud.notify('Il a de nouveau le dos tourné : c’est le moment !');
    };

    videos.alert.addEventListener('ended', onAlertEnded);
    videos.angry.addEventListener('ended', onAngryEnded);
    videos.returning.addEventListener('ended', onReturningEnded);
    cleanups.push(
      () => videos.alert.removeEventListener('ended', onAlertEnded),
      () => videos.angry.removeEventListener('ended', onAngryEnded),
      () => videos.returning.removeEventListener('ended', onReturningEnded),
    );

    const onVisibility = (): void => {
      const active = videos[clip];
      if (document.hidden) {
        active.pause();
      } else if ((running || won) && !inspectPaused && !overlayPaused) {
        safePlay(active);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    cleanups.push(() => document.removeEventListener('visibilitychange', onVisibility));

    let jesterShown = true;
    function syncJester(): void {
      if (hidden === jesterShown) return;
      jesterShown = hidden;
      const el = $('jester');
      if (hidden) play(el, { y: ['30%', '-4%', '0%'], opacity: [0, 1], duration: 420, ease: 'outQuad' });
      else play(el, { y: ['0%', '30%'], opacity: [1, 0], duration: 260, ease: 'inQuad' });
    }

    function runAway(): void {
      const el = $('jester-run');
      el.hidden = false;
      play(el, { x: ['0%', '-290%'], duration: 1300, delay: 250, ease: 'inQuad' });
      play(el.querySelector('img')!, {
        y: ['0%', '-5%'],
        rotate: [-3, 3],
        duration: 160,
        loop: 8,
        alternate: true,
        ease: 'outSine',
      });
    }

    function renderPanel(): void {
      panelEl.hidden = panel === null;
      scene.classList.toggle('is-hidden', hidden);
      syncJester();
      if (!panel) {
        panelEl.innerHTML = '';
        return;
      }

      if (panel === 'livre') {
        const potage = BOOK_TABS[0];
        const tourte = BOOK_TABS[1];
        const hypocras = BOOK_TABS[2];
        store.addNotebookEntry('recette-hypocras');
        panelEl.innerHTML = `
          <div class="s2-rp-book" role="dialog" aria-label="Livre de recettes du Maître Queux">
            <img class="s2-rp-art" src="${BOOK_UI_SRC}" alt="" draggable="false" />
            <div class="s2-book-page is-left">
              <section class="s2-recipe">
                <h3>${potage.title}</h3>
                <ul>${potage.lines.map((l) => `<li>${l}</li>`).join('')}</ul>
              </section>
              <hr class="s2-ink-rule" />
              <section class="s2-recipe">
                <h3>${tourte.title}</h3>
                <ul>${tourte.lines.map((l) => `<li>${l}</li>`).join('')}</ul>
              </section>
            </div>
            <div class="s2-book-page is-right">
              <div class="s2-bookmark-guard" aria-hidden="true"></div>
              <section class="s2-recipe">
                <h3>${hypocras.title}</h3>
                <ul>${hypocras.lines.map((l) => `<li>${l}</li>`).join('')}</ul>
              </section>
              <p class="s2-book-margin">${MARGIN_NOTES[order]}</p>
            </div>
          </div>`;
      } else if (panel === 'affiche') {
        panelEl.innerHTML = `
          <div class="s2-rp-sheet" role="dialog" aria-label="Table des temps de cuisson">
            <img class="s2-rp-art" src="${SHEET_UI_SRC}" alt="" draggable="false" />
            <div class="s2-sheet-ink">
              <h3>Temps de cuisson</h3>
              <ul>
                ${(Object.keys(MEDIEVAL_UNIT_SECONDS) as MedievalTimeUnit[])
                  .map(
                    (u) =>
                      `<li><span class="s2-unit-name">${UNIT_LABELS[u]}</span><span class="s2-unit-val">${formatDuration(MEDIEVAL_UNIT_SECONDS[u])}</span></li>`,
                  )
                  .join('')}
              </ul>
            </div>
          </div>`;
      } else if (won) {
        panelEl.innerHTML = `
          <div class="s2-rp-sheet is-loot" role="dialog" aria-label="Coffre à épices ouvert">
            <img class="s2-rp-art" src="${SHEET_UI_SRC}" alt="" draggable="false" />
            <div class="s2-sheet-ink">
              <h3>Coffre ouvert</h3>
              <p>Sous les sachets de safran reposaient le <b>registre de la réserve</b> et le <b>plan de table officiel</b>, « Établi par le Chambellan », scellé de cire rouge.</p>
            </div>
          </div>`;
      } else {
        panelEl.innerHTML = `
          <div class="s2-rp-chest" role="dialog" aria-label="Cadenas à 3 chiffres du coffre à épices">
            <img class="s2-rp-art" src="${CHEST_UI_SRC}" alt="" draggable="false" />
            <button type="button" class="s2-padlock-shackle" data-action="submit"
                    aria-label="Tirer sur l’anse du cadenas pour essayer le code"
                    title="Tirer sur le cadenas pour ouvrir"></button>
            ${PADLOCK_SLOTS_PCT.map(
              (s, i) => `
              <button type="button" class="s2-padlock-wheel" data-wheel="${i}"
                      aria-label="Molette ${i + 1} : chiffre ${dials[i]}"
                      title="Clic / molette pour tourner (clic droit : sens inverse)"
                      style="left:${s.left}%;top:${s.top}%;width:${s.width}%;height:${s.height}%;">
                <span class="s2-wheel-digit" aria-live="polite">${dials[i]}</span>
              </button>`,
            ).join('')}
          </div>`;
      }
    }

    function openPanel(p: Panel): void {
      if (!running && !won) return;
      hidden = false;
      panel = p;
      renderPanel();
      if (p === 'coffre' && !won) {
        hud.notify('À découvert ! Tourne les 3 molettes puis tire sur l’anse du cadenas.');
      } else {
        hud.notify('À découvert ! Lis vite, et file au tonneau (Espace) dès que l’alerte apparaît.');
      }
      if (running && isSpotted(phase, hidden)) caught('Tu sors de ta cachette sous son nez !');
    }

    function hide(): void {
      if (!running) return;
      hidden = true;
      panel = null;
      renderPanel();
      hud.notify('Accroupi derrière le tonneau. Le chef ne peut pas te voir.');
    }

    function caught(reason: string): void {
      if (!running) return;
      running = false;
      hidden = false;
      panel = null;
      inspectPaused = false;
      renderPanel();
      order = order === 'asc' ? 'desc' : 'asc';
      store.setFlag('room2.orderDesc', order === 'desc');
      store.recordError();
      ctx.audio.playSfx('r02-shout');
      if (state === 'inspecting') {
        state = 'angry';
        syncVisualCues();
        safePlay(videos.angry);
      } else {
        switchClip('angry', 'angry', { startAt: 0.25 });
      }
      play(scene, {
        x: [0, -8, 8, -5, 0],
        duration: 350,
        onComplete: () => {
          scene.style.transform = '';
        },
      });
      runAway();
      hud.notify(`Repéré ! ${reason}`, 'err');

      if (caughtTimer !== null) window.clearTimeout(caughtTimer);
      caughtTimer = window.setTimeout(() => {
        caughtTimer = null;
        if (destroyed || running || won) return;
        outEl.innerHTML = `<p>« HORS DE MA CUISINE, saltimbanque ! »<br><small>${reason} Le Maître Queux te jette dehors… et griffonne rageusement dans la marge de son livre.</small></p>
          <button type="button" class="lab-btn is-primary" data-action="return">Revenir discrètement par l'entrée de service</button>`;
        outEl.hidden = false;
      }, motionDuration(1800));
    }

    function comeBack(): void {
      if (caughtTimer !== null) {
        window.clearTimeout(caughtTimer);
        caughtTimer = null;
      }
      outEl.hidden = true;
      $('jester-run').hidden = true;
      hidden = true;
      running = true;
      startWorkingCycle();
      renderPanel();
      hud.notify('De retour derrière le tonneau. Le chef a inversé quelque chose dans son livre…');
    }

    function unlockExit(): void {
      const door = $('door');
      for (const el of [door, $('chef-hit')]) {
        el.classList.add('s1-hot');
        el.removeAttribute('aria-hidden');
        el.tabIndex = 0;
      }
    }

    function takeChestLoot(lootId: string): void {
      if (collectedLoot.has(lootId)) return;
      const meta = CHEST_LOOT_ITEMS.find((i) => i.id === lootId);
      const btn = chestLootEl.querySelector<HTMLButtonElement>(`[data-loot="${lootId}"]`);
      if (!meta || !btn) return;

      collectedLoot.add(lootId);
      if (lootId === 'registre-reserve') store.setFlag('room2.lootReserve', true);
      if (lootId === 'plan-table') {
        store.setFlag('room2.lootPlan', true);
        store.addNotebookEntry('plan-table');
      }
      btn.disabled = true;
      const fromRect = btn.getBoundingClientRect();
      btn.hidden = true;
      ctx.audio.playSfx('ramasser');

      hud.pouch.flyToPouch({
        fromEl: fromRect,
        src: meta.src,
        entryId: meta.id,
      });

      const remaining = CHEST_LOOT_ITEMS.length - collectedLoot.size;
      if (remaining === 0) {
        unlockExit();
        hud.notify('Registre de la réserve et Plan de table récupérés ! File par la porte de service.', 'ok');
      } else {
        hud.notify(`Récupéré : ${meta.invLabel}. Il reste encore 1 objet dans le coffre ouvert.`, 'ok');
      }
    }

    function submit(): void {
      if (checkCookingCode(dials, HYPOCRAS_STEPS, order)) {
        won = true;
        running = false;
        panel = null;
        store.setFlag('room2.chestOpened', true);
        ctx.audio.playSfx('r02-chest');
        if (caughtTimer !== null) {
          window.clearTimeout(caughtTimer);
          caughtTimer = null;
        }
        startWorkingCycle();
        renderPanel();
        chestClosedEl.hidden = true;
        chestOpenEl.hidden = false;
        play(chestTopEl, { y: [8, 0], opacity: [0.6, 1], duration: 240, ease: 'outBack' });
        chestLootEl.querySelectorAll<HTMLButtonElement>('[data-loot]').forEach((btn) => {
          play(btn, { y: [18, 0], opacity: [0, 1], duration: 280, ease: 'outBack' });
        });
        hud.notify('Le cadenas cède ! Clique sur le Registre de la réserve et le Plan de table dans le coffre.', 'ok');
      } else {
        caught('Le coffre claque bruyamment : mauvais code.');
      }
    }

    function frame(now: number): void {
      if (destroyed) return;
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;

      if (running && !overlayPaused && !document.hidden) {
        const reduced = prefersReducedMotion();
        stateElapsedS += dt;

        if (state === 'working') {
          workElapsedS += dt;
          if (workElapsedS >= workDurationS) {
            switchClip('alert', 'alert', { startAt: 0, crossfade: true });
            hud.notify('Le chef s’arrête net… vite derrière le tonneau (Espace) !');
          }
        } else if (state === 'alert') {
          const alertTime = reduced || videos.alert.paused ? stateElapsedS : videos.alert.currentTime;
          if (alertTime >= ALERT_CUT_AT_S) {
            finishAlertAndInspect();
          }
        } else if (state === 'inspecting') {
          const inspectTime = reduced || videos.angry.paused ? stateElapsedS : videos.angry.currentTime;
          const isNowLooking = inspectTime >= INSPECT_LOOKING_AT_S;
          phase = isNowLooking ? 'looking' : 'warning';
          if (isSpotted(phase, hidden)) {
            caught('Il t’a vu fouiller sa cuisine.');
          } else if (!inspectPaused && inspectTime >= INSPECT_PAUSE_AT_S) {
            inspectPaused = true;
            inspectHoldElapsedS = 0;
            videos.angry.pause();
            try {
              videos.angry.currentTime = INSPECT_PAUSE_AT_S;
            } catch {
              // ignoré
            }
          } else if (inspectPaused) {
            inspectHoldElapsedS += dt;
            if (inspectHoldElapsedS >= INSPECT_HOLD_S) {
              inspectPaused = false;
              switchClip('returning', 'returning', { startAt: RETURN_CLEAN_START_S });
              if (hidden) hud.notify('Il ne t’a pas vu et se remet aux fourneaux…');
            }
          }
        } else if (state === 'returning') {
          const retTime = reduced || videos.returning.paused ? stateElapsedS + RETURN_CLEAN_START_S : videos.returning.currentTime;
          phase = retTime >= RETURN_SAFE_AT_S ? 'back' : 'looking';
          if (isSpotted(phase, hidden)) {
            caught('Tu es sorti trop tôt : il te regardait encore !');
          } else if ((reduced || videos.returning.paused) && stateElapsedS >= RETURN_FALLBACK_DURATION_S) {
            onReturningEnded();
          }
        }
      }

      rafId = requestAnimationFrame(frame);
    }

    function stepWheel(index: number, delta: number): void {
      dials[index] = ((dials[index] ?? 0) + delta + 10) % 10;
      const wheel = panelEl.querySelector<HTMLButtonElement>(`[data-wheel="${index}"]`);
      const digitEl = wheel?.querySelector<HTMLElement>('.s2-wheel-digit');
      if (wheel && digitEl) {
        digitEl.textContent = String(dials[index]);
        wheel.setAttribute('aria-label', `Molette ${index + 1} : chiffre ${dials[index]}`);
        play(digitEl, { y: [delta > 0 ? 7 : -7, 0], opacity: [0.45, 1], duration: 110, ease: 'outQuad' });
      }
    }

    const onClick = (e: MouseEvent): void => {
      const target = e.target as HTMLElement;
      const el = target.closest<HTMLElement>('[data-open],[data-action],[data-wheel],[data-loot]');
      if (!el) {
        if (panel && target.closest('[data-slot="scene"]') && !target.closest('.s2-rp-book,.s2-rp-sheet,.s2-rp-chest')) {
          panel = null;
          renderPanel();
          if (running) hud.notify('Tu es à découvert. Retourne vite derrière le tonneau (Espace).');
        }
        return;
      }
      const { open, action, wheel, loot } = el.dataset;
      if (loot) {
        takeChestLoot(loot);
        return;
      }
      if (open === 'hide') hide();
      else if (open) openPanel(open as Panel);
      else if (wheel !== undefined) stepWheel(Number(wheel), e.shiftKey ? -1 : 1);
      else if (action === 'submit') submit();
      else if (action === 'return') comeBack();
      else if (action === 'chef-poke' && won && collectedLoot.size >= CHEST_LOOT_ITEMS.length) {
        hud.notify('Inutile de déranger le Maître Queux maintenant : file par la porte de service !');
      } else if (action === 'leave' && won && collectedLoot.size >= CHEST_LOOT_ITEMS.length) {
        void ctx.goTo('room3', { kind: 'fade' });
      }
    };

    const onWheel = (e: WheelEvent): void => {
      const w = (e.target as HTMLElement).closest<HTMLElement>('[data-wheel]');
      if (!w) return;
      e.preventDefault();
      stepWheel(Number(w.dataset.wheel), e.deltaY < 0 ? 1 : -1);
    };

    const onContextMenu = (e: MouseEvent): void => {
      const w = (e.target as HTMLElement).closest<HTMLElement>('[data-wheel]');
      if (!w) return;
      e.preventDefault();
      stepWheel(Number(w.dataset.wheel), -1);
    };

    const onKey = (e: KeyboardEvent): void => {
      if (isEditableTarget(e.target) || hud.isAnyOverlayOpen()) return;
      if (e.code === 'Space' && running) {
        e.preventDefault();
        hide();
      } else if (e.key === 'Escape' && panel) {
        e.preventDefault();
        panel = null;
        renderPanel();
      } else if (panel === 'coffre' && !won && e.key === 'Enter') {
        e.preventDefault();
        submit();
      } else if (panel === 'coffre' && !won && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
        const focused = document.activeElement as HTMLElement | null;
        if (focused?.dataset.wheel !== undefined) {
          e.preventDefault();
          stepWheel(Number(focused.dataset.wheel), e.key === 'ArrowUp' ? 1 : -1);
        }
      }
    };

    root.addEventListener('click', onClick);
    root.addEventListener('wheel', onWheel, { passive: false });
    root.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('keydown', onKey);
    cleanups.push(
      () => root.removeEventListener('click', onClick),
      () => root.removeEventListener('wheel', onWheel),
      () => root.removeEventListener('contextmenu', onContextMenu),
      () => window.removeEventListener('keydown', onKey),
      () => {
        for (const v of allVideos) {
          v.pause();
          v.removeAttribute('src');
          v.load();
        }
      },
    );

    startWorkingCycle();
    rafId = requestAnimationFrame(frame);

    if (won && allLootTaken) {
      hud.notify('La cuisine est calme. Tu peux filer par la porte de service vers la salle des armes.');
    } else if (won) {
      hud.notify('Le coffre est ouvert ! Récupère ce qu’il reste dedans avant de sortir.');
    } else {
      hud.notify('Tu entres en douce derrière le tonneau. Attends que le chef ait le dos tourné pour fouiller la cuisine.');
    }
  }

  function unmount(): void {
    destroyed = true;
    cancelAnimationFrame(rafId);
    for (const a of anims) a.pause();
    anims = [];
    for (const fn of cleanups) fn();
    cleanups = [];
    if (rootEl) {
      rootEl.innerHTML = '';
      rootEl = null;
    }
  }

  return { id: 'room2', mount, unmount };
}

export const room2 = createRoom2();
