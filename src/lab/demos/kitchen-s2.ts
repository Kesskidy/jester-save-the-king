import { animate, type JSAnimation } from 'animejs';
import { asset, ensureGameFonts } from '../../engine/assets';
import { motionDuration, prefersReducedMotion } from '../../engine/motion';
import { createGameStore } from '../../engine/state';
import type { LabDemo } from '../../engine/types';
import { mountPouchHud, type PouchHudHandle } from '../../ui/pouch-hud';
import {
  checkCookingCode,
  computeCookingCode,
  HYPOCRAS_STEPS,
  MEDIEVAL_UNIT_SECONDS,
  type CookingSortOrder,
  type MedievalTimeUnit,
} from '../../puzzles/cooking';
import { isSpotted, pickBackTurnedSeconds, type ChefPhase } from '../../puzzles/stealth';
import type { LayerBox } from './room1-layout';
import { ROOM2_LAYOUT } from './room2-layout';

// Salle 2 : entrer en douce dans la cuisine et lire le livre de recettes pendant que le Maître Queux a le dos tourné.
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

/** Instant où l'on coupe Cuisinier_2_alert.webm (le « ! » + son finissent à 1,52 s ; les 2,98 s suivantes sont silencieuses et figées) */
const ALERT_CUT_AT_S = 2.05;
/** Instant dans Cuisinier_3_angry.webm où le chef a fini de pivoter et regarde la cuisine (avant la colère) */
const INSPECT_LOOKING_AT_S = 0.55;
/** Instant dans Cuisinier_3_angry.webm où l'on met en pause face à la cuisine (silence + sans symbole rouge 💢) */
const INSPECT_PAUSE_AT_S = 0.9;
/** Temps pendant lequel il scrute la cuisine avant de repartir aux fourneaux si personne n'est vu (s) */
const INSPECT_HOLD_S = 2.0;
/** Début de Cuisinier_4_return_working.webm sans le symbole rouge 💢 (raccord exact avec INSPECT_PAUSE_AT_S) */
const RETURN_CLEAN_START_S = 0.18;
/** Instant dans Cuisinier_4_return_working.webm où il a de nouveau le dos tourné (s) */
const RETURN_SAFE_AT_S = 0.55;

const BOOK_TABS = [
  {
    id: 'potage',
    title: "Potage de l'Écuyer",
    lines: ['<b>N° 2</b> : poireaux, trois Ave', '<b>N° 7</b> : navets, un Pater', '<b>N° 4</b> : lard, deux Miserere'],
  },
  {
    id: 'tourte',
    title: 'Tourte au héron',
    lines: ['<b>N° 6</b> : pâte, un Miserere', '<b>N° 1</b> : héron, six Pater', '<b>N° 9</b> : dorure, quatre Ave'],
  },
  {
    id: 'hypocras',
    title: 'Hypocras royal',
    lines: HYPOCRAS_STEPS.map((s) => `<b>N° ${s.recipeNumber}</b> : ${s.spice}, ${s.label.charAt(0).toLowerCase()}${s.label.slice(1)}`),
  },
] as const;
type TabId = (typeof BOOK_TABS)[number]['id'];

// annotation rageuse du chef dans la marge de l'hypocras ; elle s'inverse à chaque expulsion
const MARGIN: Record<CookingSortOrder, string> = {
  asc: 'Les épices, du plus COURT au plus long. Pas l’inverse, bougre d’âne !',
  desc: 'Changement ! Du plus LONG au plus court. Et qu’on ne fouille plus mon livre !',
};

const UNIT_LABELS: Record<MedievalTimeUnit, string> = { ave: 'Un Ave', pater: 'Un Pater', miserere: 'Un Miserere' };
const duration = (s: number): string => (s < 60 ? `${s} secondes` : `${s / 60} minute${s >= 120 ? 's' : ''}`);

const BOOK_UI_SRC = asset('salle2/salle2_ui_livre-ouvert.webp');
const SHEET_UI_SRC = asset('salle2/salle2_ui_affiche-zoom.webp');
const CHEST_UI_SRC = asset('salle2/salle2_ui_coffre-cadenas.webp');
const CHEST_OPEN_INSIDE_SRC = asset('salle2/salle2_obj_coffre_ouvert-inside.webp');
const CHEST_OPEN_FRONT_SRC = asset('salle2/salle2_obj_coffre_ouvert-front.webp');
const CHEST_OPEN_TOP_SRC = asset('salle2/salle2_obj_coffre_ouvert-top.webp');

const CHEST_LOOT_ITEMS: ReadonlyArray<{
  id: 'registre-reserve' | 'plan-table';
  label: string;
  invLabel: string;
  src: string;
}> = [
  {
    id: 'registre-reserve',
    label: 'Prendre le registre de la réserve (preuve)',
    invLabel: 'Registre de la réserve (preuve)',
    src: asset('salle2/salle2_obj_registre-reserve.webp'),
  },
  {
    id: 'plan-table',
    label: 'Prendre le plan de table officiel',
    invLabel: 'Plan de table officiel',
    src: asset('salle2/salle2_obj_plan-table.webp'),
  },
];

/** Coordonnées exactes (%) des 3 fenêtres du cadenas dans salle2_ui_coffre-cadenas.webp (1080×849) */
const PADLOCK_SLOTS_PCT: ReadonlyArray<{ left: number; top: number; width: number; height: number }> = [
  { left: 41.67, top: 69.14, width: 4.17, height: 8.48 },
  { left: 48.06, top: 69.14, width: 3.7, height: 8.48 },
  { left: 54.07, top: 69.14, width: 4.17, height: 8.48 },
];

function boxStyle(b: LayerBox): string {
  return `left:${b.x}%;top:${b.y}%;width:${b.w}%;height:${b.h}%`;
}

type VideoWithFrameCallback = HTMLVideoElement & {
  requestVideoFrameCallback?: (cb: () => void) => number;
};

/** Attend que le navigateur ait effectivement peint une frame de la vidéo entrante avant de masquer la précédente. */
function onNextVideoFrame(video: HTMLVideoElement, cb: () => void): void {
  const v = video as VideoWithFrameCallback;
  if (typeof v.requestVideoFrameCallback === 'function') {
    v.requestVideoFrameCallback(() => cb());
  } else {
    requestAnimationFrame(() => requestAnimationFrame(cb));
  }
}

export function createKitchenS2Demo(): LabDemo {
  const store = createGameStore('lab-kitchen-s2-v1');
  let rootEl: HTMLElement | null = null;
  let rafId = 0;
  let cleanups: Array<() => void> = [];
  let anims: JSAnimation[] = [];
  let pouchHud: PouchHudHandle | null = null;

  function play(target: Element, params: Parameters<typeof animate>[1]): JSAnimation {
    const a = animate(target, { ...params, duration: motionDuration(Number(params.duration ?? 400)) });
    anims.push(a);
    return a;
  }

  function mount(root: HTMLElement): void {
    ensureGameFonts();
    rootEl = root;
    let order: CookingSortOrder = 'asc';
    let hidden = true; // le Bouffon entre par l'entrée de service, déjà accroupi derrière le tonneau
    let panel: Panel | null = null;
    let running = true; // false : expulsé, ou coffre ouvert
    let won = false;
    let frozen = false; // triche : le chef ne se retourne plus
    let muted = false; // audio des vidéos du chef (se déverrouille au 1er clic si bloqué au chargement)
    let workDurationS = Math.max(5, pickBackTurnedSeconds() - ALERT_CUT_AT_S);
    let workElapsedS = 0;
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
    const inventory: string[] = [];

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
      <div class="lab-hud">
        <span><strong>Salle 2 — La cuisine : lire le livre sans être vu</strong> <small data-slot="timer"></small></span>
        <div class="lab-hud-actions">
          <button type="button" class="lab-btn" data-action="mute">🔊 Son chef</button>
          <button type="button" class="lab-btn" data-action="turn">Retourner le chef</button>
          <button type="button" class="lab-btn" data-action="freeze">Figer le chef</button>
          <button type="button" class="lab-btn" data-action="reveal">Révéler le code</button>
          <button type="button" class="lab-btn" data-action="open-chest">Ouvrir le coffre</button>
          <button type="button" class="lab-btn" data-action="reset">Reset</button>
        </div>
      </div>
      <div class="s1-wrap">
        <div class="s1-scene s2-scene is-hidden" data-slot="scene">
          <img class="s1-bg" src="${asset('salle2/salle2_fond.webp')}" alt="La cuisine du château">
          <button type="button" class="s1-layer s2-door" data-slot="door" data-action="leave" aria-label="Sortir par la porte de service" aria-hidden="true" tabindex="-1" style="${boxStyle(ROOM2_LAYOUT.salle2_obj_porte)}"><img src="${asset('salle2/salle2_obj_porte.webp')}" alt=""></button>
          ${deco('salle2_obj_meubles')}
          ${hot('salle2_obj_affiche', 'Table des temps de cuisson, épinglée au mur', 'affiche')}
          ${hot('salle2_obj_livre', 'Livre de recettes du Maître Queux', 'livre')}
          <button type="button" class="s1-layer s1-hot" data-slot="chest-closed" data-open="coffre" aria-label="Coffre à épices verrouillé" style="${boxStyle(ROOM2_LAYOUT.salle2_obj_coffre)}"><img src="${asset('salle2/salle2_obj_coffre.webp')}" alt=""></button>
          <!-- Coffre ouvert en sandwich : inside (z1) → objets dedans (z2) → front (z3) + top (z4) -->
          <div class="s2-chest-open" data-slot="chest-open" hidden>
            <img class="s2-chest-layer is-inside" src="${CHEST_OPEN_INSIDE_SRC}" alt="" draggable="false" />
            <div class="s2-chest-loot" data-slot="chest-loot">
              ${CHEST_LOOT_ITEMS.map(
                (item) => `
                <button type="button" class="s2-loot-item is-${item.id}" data-loot="${item.id}"
                        aria-label="${item.label}">
                  <img src="${item.src}" alt="${item.invLabel}" draggable="false" />
                </button>`,
              ).join('')}
            </div>
            <img class="s2-chest-layer is-front" src="${CHEST_OPEN_FRONT_SRC}" alt="" draggable="false" />
            <img class="s2-chest-layer is-top" data-slot="chest-top" src="${CHEST_OPEN_TOP_SRC}" alt="" draggable="false" />
          </div>
          ${deco('salle2_obj_mortier')}
          <button type="button" class="s1-layer s2-chef-hit" data-slot="chef-hit" aria-label="Le Maître Queux" aria-hidden="true" tabindex="-1" style="${boxStyle(chef)}"></button>
          <!-- 4 vidéos WebM VP9 alpha empilées plein cadre 16:9 : préchargées pour des transitions 0 flash -->
          <div class="s2-chef s2-chef-stage" data-slot="chef" aria-label="Le Maître Queux">
            <video class="s2-chef-video is-active" data-clip="working" src="${CHEF_VIDEO_SRC.working}" loop muted playsinline preload="auto" disablepictureinpicture disableremoteplayback aria-hidden="true"></video>
            <video class="s2-chef-video" data-clip="alert" src="${CHEF_VIDEO_SRC.alert}" muted playsinline preload="auto" disablepictureinpicture disableremoteplayback aria-hidden="true"></video>
            <video class="s2-chef-video" data-clip="angry" src="${CHEF_VIDEO_SRC.angry}" muted playsinline preload="auto" disablepictureinpicture disableremoteplayback aria-hidden="true"></video>
            <video class="s2-chef-video" data-clip="returning" src="${CHEF_VIDEO_SRC.returning}" muted playsinline preload="auto" disablepictureinpicture disableremoteplayback aria-hidden="true"></video>
          </div>
          <!-- Double visuel discret du sifflotement quand il travaille dos tourné (les ! et colère sont déjà dans les vidéos) -->
          <div class="s2-bubble" data-slot="bubble" style="left:${chef.x + chef.w * 0.72}%;top:${chef.y - 3}%" aria-hidden="true">♪ ♫</div>
          <!-- le Bouffon, dessiné AVANT le tonneau pour passer derrière lui -->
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
        <div class="s1-inventory" data-slot="inventory" aria-label="Inventaire"></div>
      </div>
      <div class="lab-status" data-slot="status">Tu es entré par l'entrée de service, caché derrière le tonneau. Attends que le chef travaille dos tourné, puis va lire son livre.</div>
    `;

    const $ = <T extends HTMLElement>(slot: string): T => root.querySelector<T>(`[data-slot="${slot}"]`)!;
    const scene = $('scene');
    const bubble = $('bubble');

    store.reset({
      currentRoom: 'room2',
      inventory: [],
      evidence: ['flacon-vide'],
      notebook: ['poincon-iii', 'bon-banquet'],
    });
    pouchHud = mountPouchHud(scene, {
      store,
      closeLabel: 'Retour à la cuisine ×',
    });
    const alertEl = $('alert');
    const panelEl = $('panel');
    const outEl = $('out');
    const timerEl = $('timer');
    const statusEl = $('status');
    const chestClosedEl = $<HTMLButtonElement>('chest-closed');
    const chestOpenEl = $('chest-open');
    const chestTopEl = $('chest-top');
    const chestLootEl = $('chest-loot');
    const muteBtn = root.querySelector<HTMLButtonElement>('[data-action="mute"]');

    const videos: Record<ChefClip, HTMLVideoElement> = {
      working: root.querySelector<HTMLVideoElement>('video[data-clip="working"]')!,
      alert: root.querySelector<HTMLVideoElement>('video[data-clip="alert"]')!,
      angry: root.querySelector<HTMLVideoElement>('video[data-clip="angry"]')!,
      returning: root.querySelector<HTMLVideoElement>('video[data-clip="returning"]')!,
    };
    const allVideos = Object.values(videos);

    function setStatus(msg: string, tone: 'neutral' | 'ok' | 'err' = 'neutral'): void {
      statusEl.textContent = msg;
      statusEl.className = `lab-status${tone === 'ok' ? ' is-ok' : tone === 'err' ? ' is-err' : ''}`;
    }

    function applyMuteToVideos(): void {
      for (const v of allVideos) {
        v.muted = muted;
      }
      if (muteBtn) {
        muteBtn.textContent = muted ? '🔇 Son chef' : '🔊 Son chef';
      }
    }

    /** Lance une vidéo avec repli muet automatique si le navigateur bloque l'autoplay sonore avant le 1er geste. */
    function safePlay(v: HTMLVideoElement): void {
      if (prefersReducedMotion()) {
        v.pause();
        return;
      }
      v.muted = muted;
      const promise = v.play();
      if (promise) {
        void promise.catch(() => {
          v.muted = true;
          void v.play().catch(() => undefined);
        });
      }
    }

    // Déverrouille l'audio dès la première interaction utilisateur si l'utilisateur n'a pas coupé le son
    const unlockAudio = (): void => {
      if (!muted) {
        const active = videos[clip];
        active.muted = false;
      }
    };
    window.addEventListener('pointerdown', unlockAudio, { once: true });
    window.addEventListener('keydown', unlockAudio, { once: true });
    cleanups.push(
      () => window.removeEventListener('pointerdown', unlockAudio),
      () => window.removeEventListener('keydown', unlockAudio),
    );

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

    /**
     * Enchaîne proprement vers la vidéo suivante sans flash noir/transparent :
     * la vidéo sortante reste visible dessous jusqu'à la 1re frame réellement peinte de la vidéo entrante,
     * puis est mise en pause et rembobinée à 0 en arrière-plan pour la boucle suivante.
     */
    function switchClip(next: ChefClip, nextState: ChefState, options: { startAt?: number; crossfade?: boolean } = {}): void {
      const prevClip = clip;
      const prevVideo = videos[prevClip];
      const nextVideo = videos[next];
      const token = ++transitionToken;

      clip = next;
      state = nextState;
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
          // métadonnées pas encore prêtes : repartira de 0
        }
      }

      if (prevClip === next) {
        nextVideo.classList.add('is-active');
        safePlay(nextVideo);
        return;
      }

      nextVideo.classList.toggle('is-soft', Boolean(options.crossfade));
      // Nettoie tout autre clip qui aurait pu rester en transition interrompue
      for (const [k, v] of Object.entries(videos) as Array<[ChefClip, HTMLVideoElement]>) {
        if (k !== prevClip && k !== next) {
          v.classList.remove('is-active', 'is-under', 'is-soft');
          v.pause();
        }
      }
      // Garde la vidéo précédente juste en dessous pendant 1 frame
      prevVideo.classList.remove('is-active');
      prevVideo.classList.add('is-under');

      safePlay(nextVideo);

      const finishSwap = (): void => {
        if (token !== transitionToken || rootEl !== root) return;
        nextVideo.classList.add('is-active');
        const cleanupPrev = (): void => {
          if (token !== transitionToken || rootEl !== root) return;
          prevVideo.classList.remove('is-under', 'is-soft');
          prevVideo.pause();
          try {
            prevVideo.currentTime = 0;
          } catch {
            // ignoré si non seekable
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
      if (!running || won || frozen) {
        startWorkingCycle();
        return;
      }
      inspectHoldElapsedS = 0;
      inspectPaused = false;
      switchClip('angry', 'inspecting', { startAt: 0 });
      if (hidden) setStatus('Il se retourne pour inspecter la cuisine… Ne bouge pas !');
    }

    // Chaînage exact à la fin de chaque clip :
    // alert (coupé à ALERT_CUT_AT_S) → inspecting (tourne sans colère, pause 2 s) → returning (sans 💢) → working
    // angry est joué UNIQUEMENT quand le joueur est repéré ou rate le code.
    const onAlertEnded = (): void => {
      finishAlertAndInspect();
    };

    const onAngryEnded = (): void => {
      if (state === 'angry') {
        // Fin de la colère : on fige sur la dernière image furieuse sous la modale d'expulsion
        videos.angry.pause();
      } else if (state === 'inspecting') {
        switchClip('returning', 'returning', { startAt: RETURN_CLEAN_START_S });
      }
    };

    const onReturningEnded = (): void => {
      if (state !== 'returning') return;
      startWorkingCycle();
      if (hidden && running) setStatus('Il a de nouveau le dos tourné : c’est le moment !');
    };

    videos.alert.addEventListener('ended', onAlertEnded);
    videos.angry.addEventListener('ended', onAngryEnded);
    videos.returning.addEventListener('ended', onReturningEnded);
    cleanups.push(
      () => videos.alert.removeEventListener('ended', onAlertEnded),
      () => videos.angry.removeEventListener('ended', onAngryEnded),
      () => videos.returning.removeEventListener('ended', onReturningEnded),
    );

    // Pause / reprise propre si l'onglet passe en arrière-plan
    const onVisibility = (): void => {
      const active = videos[clip];
      if (document.hidden) {
        active.pause();
      } else if ((running || won) && !inspectPaused) {
        safePlay(active);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    cleanups.push(() => document.removeEventListener('visibilitychange', onVisibility));

    /** Le Bouffon : accroupi derrière le tonneau quand il est caché, sinon parti lire (hors du tonneau). */
    let jesterShown = true;
    function syncJester(): void {
      if (hidden === jesterShown) return;
      jesterShown = hidden;
      const el = $('jester');
      if (hidden) play(el, { y: ['30%', '-4%', '0%'], opacity: [0, 1], duration: 420, ease: 'outQuad' });
      else play(el, { y: ['0%', '30%'], opacity: [1, 0], duration: 260, ease: 'inQuad' });
    }
    /** Repéré : il détale vers l'entrée de service, les mains sur la tête. */
    function runAway(): void {
      const el = $('jester-run');
      el.hidden = false;
      play(el, { x: ['0%', '-290%'], duration: 1300, delay: 250, ease: 'inQuad' });
      play(el.querySelector('img')!, { y: ['0%', '-5%'], rotate: [-3, 3], duration: 160, loop: 8, alternate: true, ease: 'outSine' });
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
              <p class="s2-book-margin">${MARGIN[order]}</p>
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
                      `<li><span class="s2-unit-name">${UNIT_LABELS[u]}</span><span class="s2-unit-val">${duration(MEDIEVAL_UNIT_SECONDS[u])}</span></li>`,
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

    function renderInventory(): void {
      $('inventory').innerHTML = inventory.length
        ? inventory.map((i) => `<span class="wire-card">${i}</span>`).join('')
        : '<small>Inventaire vide</small>';
    }

    // tout ce qui n'est pas le tonneau met le Bouffon à découvert
    function openPanel(p: Panel): void {
      if (!running && !won) return;
      hidden = false;
      panel = p;
      renderPanel();
      if (p === 'coffre' && !won) {
        setStatus('À découvert ! Clique ou utilise la molette sur les 3 chiffres, puis clique sur l’anse du cadenas pour l’ouvrir.');
      } else {
        setStatus('À découvert ! Lis vite, et file au tonneau (Espace) dès que le « ! » apparaît.');
      }
      if (running && isSpotted(phase, hidden)) caught('Tu sors de ta cachette sous son nez !');
    }

    function hide(): void {
      if (!running) return;
      hidden = true;
      panel = null;
      renderPanel();
      setStatus('Accroupi derrière le tonneau. Le chef ne peut pas te voir.');
    }

    function caught(reason: string): void {
      if (!running) return;
      running = false;
      hidden = false;
      panel = null;
      inspectPaused = false;
      renderPanel();
      order = order === 'asc' ? 'desc' : 'asc';
      // Déclenche le vrai passage colère (symbole rouge 💢 + cri) uniquement quand le joueur est repéré
      if (state === 'inspecting') {
        state = 'angry';
        syncVisualCues();
        safePlay(videos.angry);
      } else {
        switchClip('angry', 'angry', { startAt: 0.25 });
      }
      play(scene, { x: [0, -8, 8, -5, 0], duration: 350 });
      runAway();
      setStatus(`Repéré ! ${reason}`, 'err');

      // Laisse le temps au Maître Queux d'exploser de colère avant d'afficher l'écran d'expulsion
      if (caughtTimer !== null) window.clearTimeout(caughtTimer);
      caughtTimer = window.setTimeout(() => {
        caughtTimer = null;
        if (rootEl !== root || running || won) return;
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
      setStatus('De retour derrière le tonneau. Le chef a modifié quelque chose dans son livre…');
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
      btn.disabled = true;
      const fromRect = btn.getBoundingClientRect();
      btn.hidden = true;
      inventory.push(meta.invLabel);
      renderInventory();

      pouchHud?.flyToPouch({
        fromEl: fromRect,
        src: meta.src,
        entryId: meta.id,
      });

      const remaining = CHEST_LOOT_ITEMS.length - collectedLoot.size;
      if (remaining === 0) {
        unlockExit();
        setStatus('Tout est récupéré (Registre de la réserve + Plan de table) ! File par la porte de service.', 'ok');
      } else {
        setStatus(`Récupéré : ${meta.invLabel}. Il reste encore 1 objet dans le coffre ouvert.`, 'ok');
      }
    }

    function submit(): void {
      if (checkCookingCode(dials, HYPOCRAS_STEPS, order)) {
        won = true;
        running = false;
        panel = null;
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
        setStatus('Le cadenas cède et le coffre s’ouvre ! Clique sur le Registre de la réserve et le Plan de table dedans.', 'ok');
      } else {
        caught('Le coffre claque bruyamment : mauvais code.');
      }
    }

    function frame(now: number): void {
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0; // onglet en arrière-plan = temps figé
      last = now;

      if (running && !frozen) {
        if (state === 'working') {
          workElapsedS += dt;
          if (workElapsedS >= workDurationS) {
            switchClip('alert', 'alert', { startAt: 0, crossfade: true });
            setStatus('Le chef s’arrête net… vite derrière le tonneau (Espace) !');
          }
        } else if (state === 'alert') {
          if (videos.alert.currentTime >= ALERT_CUT_AT_S) {
            finishAlertAndInspect();
          }
        } else if (state === 'inspecting') {
          const isNowLooking = videos.angry.currentTime >= INSPECT_LOOKING_AT_S || prefersReducedMotion();
          phase = isNowLooking ? 'looking' : 'warning';
          if (isSpotted(phase, hidden)) {
            caught('Il t’a vu fouiller sa cuisine.');
          } else if (!inspectPaused && (videos.angry.currentTime >= INSPECT_PAUSE_AT_S || prefersReducedMotion())) {
            // Il regarde la cuisine sans se mettre en colère : pause propre avant le retour au travail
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
              if (hidden) setStatus('Il ne t’a pas vu et se remet aux fourneaux…');
            }
          }
        } else if (state === 'returning') {
          phase = videos.returning.currentTime >= RETURN_SAFE_AT_S ? 'back' : 'looking';
          if (isSpotted(phase, hidden)) {
            caught('Tu es sorti trop tôt : il te regardait encore !');
          }
        }
      }

      if (!running) {
        timerEl.textContent = '';
      } else if (frozen) {
        timerEl.textContent = '(chef figé dos tourné)';
      } else if (state === 'working') {
        timerEl.textContent = `(alerte dans ${Math.max(0, workDurationS - workElapsedS).toFixed(0)} s)`;
      } else if (state === 'alert') {
        const rem = Math.max(0, ALERT_CUT_AT_S - videos.alert.currentTime);
        timerEl.textContent = `(il se retourne dans ${rem.toFixed(1)} s !)`;
      } else if (state === 'inspecting') {
        const rem = inspectPaused ? Math.max(0, INSPECT_HOLD_S - inspectHoldElapsedS) : INSPECT_HOLD_S;
        timerEl.textContent = `(il scrute la cuisine : ${rem.toFixed(1)} s)`;
      } else if (state === 'returning') {
        timerEl.textContent = '(il se retourne vers l’évier…)';
      } else {
        timerEl.textContent = '';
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
        // Clic à côté d'un document RP ouvert dans la scène : le referme sans avoir besoin d'un bouton ×
        if (panel && target.closest('[data-slot="scene"]') && !target.closest('.s2-rp-book,.s2-rp-sheet,.s2-rp-chest')) {
          panel = null;
          renderPanel();
          if (running) setStatus('Tu es à découvert. Retourne vite derrière le tonneau (Espace).');
        }
        return;
      }
      const { open, action, wheel, loot } = el.dataset;
      if (loot) { takeChestLoot(loot); return; }
      if (open === 'hide') hide();
      else if (open) openPanel(open as Panel);
      else if (wheel !== undefined) {
        stepWheel(Number(wheel), e.shiftKey ? -1 : 1);
      } else if (action === 'submit') submit();
      else if (action === 'return') comeBack();
      else if (action === 'leave' && won) {
        outEl.innerHTML = '<p>Tu te faufiles hors de la cuisine, les preuves sous le bras…<br><small>Salle 3 (salle des armes) : à brancher ici</small></p>';
        outEl.hidden = false;
      } else if (action === 'mute') {
        muted = !muted;
        applyMuteToVideos();
      } else if (action === 'turn' && running) {
        frozen = false;
        el.parentElement?.querySelector('[data-action="freeze"]')?.classList.remove('is-primary');
        if (state === 'working') {
          switchClip('alert', 'alert', { startAt: 0, crossfade: true });
          setStatus('Le chef s’arrête net… vite derrière le tonneau (Espace) !');
        }
      } else if (action === 'freeze') {
        frozen = !frozen;
        el.classList.toggle('is-primary', frozen);
        if (frozen && running) startWorkingCycle();
        setStatus(frozen ? 'Triche : le chef reste dos tourné.' : 'Le chef reprend sa surveillance.');
      } else if (action === 'reveal') {
        setStatus(`Triche : code actuel ${computeCookingCode(HYPOCRAS_STEPS, order).join(' – ')} (${order === 'asc' ? 'du plus court au plus long' : 'du plus long au plus court'}).`);
      } else if (action === 'open-chest' && !won) {
        computeCookingCode(HYPOCRAS_STEPS, order).forEach((d, i) => (dials[i] = d));
        outEl.hidden = true;
        submit();
      } else if (action === 'reset') { unmount(); mount(root); }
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
      if (e.code === 'Space' && running) { e.preventDefault(); hide(); }
      else if (e.key === 'Escape' && panel) { panel = null; renderPanel(); }
      else if (panel === 'coffre' && !won && e.key === 'Enter') { e.preventDefault(); submit(); }
      else if (panel === 'coffre' && !won && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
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

    renderInventory();
    applyMuteToVideos();
    startWorkingCycle();
    rafId = requestAnimationFrame(frame);
  }

  function unmount(): void {
    cancelAnimationFrame(rafId);
    pouchHud?.destroy();
    pouchHud = null;
    for (const a of anims) a.pause();
    anims = [];
    for (const fn of cleanups) fn();
    cleanups = [];
    if (rootEl) {
      rootEl.innerHTML = '';
      rootEl = null;
    }
  }

  return { id: 'kitchen-s2', label: 'Cuisine : furtivité (S2)', roomTag: 'Salle 2', mount, unmount };
}
