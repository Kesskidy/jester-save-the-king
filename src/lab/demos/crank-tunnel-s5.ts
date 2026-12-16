import { animate, createTimeline } from 'animejs';
import { asset } from '../../engine/assets';
import { createCrankTracker } from '../../engine/interactions';
import { motionDuration, prefersReducedMotion } from '../../engine/motion';
import type { LabDemo } from '../../engine/types';
import { stepPortraitSequence, type PortraitId } from '../../puzzles/portraits';
import { ROOM6_LAYOUT } from './room6-data';

type Room5Phase = 'gallery' | 'tunnel';

interface PortraitSpec {
  id: PortraitId;
  label: string;
  src: string;
  /** Coordonnées exactes (%) des 5 niches mesurées sur salle5_fond_galerie.webp (2560×1097) */
  x: number;
  y: number;
  w: number;
  h: number;
}

const PORTRAITS: readonly PortraitSpec[] = [
  {
    id: 'duc',
    label: 'Portrait du Duc (coupe vide)',
    src: asset('salle5/salle5_obj_portrait-duc.webp'),
    x: 21.95,
    y: 24.98,
    w: 7.7,
    h: 25.98,
  },
  {
    id: 'reine',
    label: 'Portrait de la Reine (bague d’argent)',
    src: asset('salle5/salle5_obj_portrait-reine.webp'),
    x: 33.98,
    y: 24.98,
    w: 7.77,
    h: 25.89,
  },
  {
    id: 'roi',
    label: 'Portrait du Roi (coupe pleine)',
    src: asset('salle5/salle5_obj_portrait-roi.webp'),
    x: 46.09,
    y: 24.98,
    w: 7.73,
    h: 25.98,
  },
  {
    id: 'prince',
    label: 'Portrait du Prince (épée nue)',
    src: asset('salle5/salle5_obj_portrait-prince.webp'),
    x: 58.2,
    y: 25.07,
    w: 7.7,
    h: 25.8,
  },
  {
    id: 'comtesse',
    label: 'Portrait de la Comtesse (bague d’or)',
    src: asset('salle5/salle5_obj_portrait-comtesse.webp'),
    x: 70.35,
    y: 24.98,
    w: 7.7,
    h: 25.98,
  },
];

const GALLERY_BG_SRC = asset('salle5/salle5_fond_galerie.webp');
const GALLERY_FG_SRC = asset('salle5/salle5_fg_piliers.webp');
const PORTRAIT_BACK_SRC = asset('salle5/salle5_obj_portrait-dos.webp');
const NICHE_ZOOM_SRC = asset('salle5/salle5_ui_niche-mecanisme.webp');
const GEAR_SRC = asset('salle5/salle5_obj_engrenage.webp');
const CRANK_ITEM_SRC = asset('salle3/salle3_obj_manivelle.webp');
const CRANK_TOP_SRC = asset('salle5/salle5_obj_manivelle-top.webp');
const TUNNEL_ARCH_SRC = asset('salle5/salle5_obj_arche-boyau.webp');
const CURTAIN_SRC = asset('salle5/salle5_obj_tenture.webp');
const CLOTH_SRC = asset('salle5/salle5_obj_lambeau-bleu.webp');
const LEDGER_SRC = asset('salle5/salle5_obj_livre-comptes.webp');
const S6_BG_SRC = asset('salle6/salle6_fond.webp');

const KING_BOX = PORTRAITS[2]!;
const CRANK_TARGET_TURNS = 5.5;

// Boyau en vraie perspective : l'arche k est à la profondeur 1 + k·ARCH_GAP, échelle = 1 / (profondeur − caméra).
// ARCH_GAP ≤ 0,19 garantit que chaque arche cache les bords de la suivante (ouverture = 45 % × 69 % de l'image).
const ARCH_COUNT = 6;
const ARCH_GAP = 0.19;
const LAST_ARCH_DEPTH = 1 + ARCH_GAP * (ARCH_COUNT - 1);
// arrêt devant la tenture : l'arche précédente y est déjà entièrement effacée (échelle > FADE_TO), pas de pierres en double
const CAM_STOP = LAST_ARCH_DEPTH - 0.94;
const ENTER_SCALE = 2.1; // échelle où l'ouverture de la dernière arche remplit tout l'écran
const CAM_ENTER = LAST_ARCH_DEPTH - 1 / ENTER_SCALE;
const FADE_FROM = 1.6; // une arche qu'on traverse s'efface entre ces deux échelles
const FADE_TO = 1.75;
const LOOK_RANGE = 0.075; // regard latéral à la souris ; ≤ 0,08 pour ne jamais montrer le bord du débord de 4 %
const BEYOND_REST_SCALE = 1.6; // la Salle 6 vue par l'ouverture, recadrée pour remplir l'arche
/** Les objets de la Salle 6 aux mêmes coordonnées que dans cabinet-s6 : aucun « pop » au changement de salle. */
const S6_PROPS = [
  ['decret', 'salle6_obj_decret'],
  ['registre', 'salle6_obj_registre-balance'],
  ['coffret', 'salle6_obj_coffret'],
] as const;
const CLOTH_ARCH = 1;
const LEDGER_ARCH = 3;

/** Icône de bourse en cuir médiévale (en attendant un éventuel common_ui_bourse-icone.webp) */
const POUCH_ICON_SVG = `
  <svg viewBox="0 0 64 64" width="100%" height="100%" aria-hidden="true">
    <path d="M22 14 C24 8 40 8 42 14 L39 21 L25 21 Z" fill="#8b5a2b" stroke="#1b120b" stroke-width="3" stroke-linejoin="round"/>
    <path d="M23 21 C12 27 9 43 15 52 C20 58 44 58 49 52 C55 43 52 27 41 21 Z" fill="#6f411d" stroke="#1b120b" stroke-width="3" stroke-linejoin="round"/>
    <path d="M21 23 Q32 27 43 23" fill="none" stroke="#d9a441" stroke-width="3.2" stroke-linecap="round"/>
    <circle cx="32" cy="25" r="3" fill="#f4b942" stroke="#1b120b" stroke-width="1.6"/>
  </svg>
`;

interface PortraitAnimState {
  id: PortraitId;
  slotEl: HTMLElement;
  btnEl: HTMLButtonElement;
  /** 0 = affleurant/légèrement en relief sur le mur, 1 = profondément enfoncé dans la niche */
  depth: number;
  anim: { pause(): void } | null;
}

export function createCrankTunnelS5Demo(): LabDemo {
  let rootEl: HTMLElement | null = null;
  let rafId = 0;
  let cleanups: Array<() => void> = [];
  let activeAnims: Array<{ pause(): void }> = [];

  function stopAnims(): void {
    for (const a of activeAnims) a.pause();
    activeAnims = [];
  }

  function mount(root: HTMLElement): void {
    rootEl = root;
    let phase: Room5Phase = 'gallery';
    let pressed: readonly PortraitId[] = [];
    let portraitsSolved = false;
    let portraitsResetting = false;
    let resetTimer: number | null = null;
    cleanups.push(() => {
      if (resetTimer !== null) {
        window.clearTimeout(resetTimer);
        resetTimer = null;
      }
    });
    let crankZoomOpen = false;
    let hasCrankInPouch = true;
    let crankEquipped = false;
    let crankEquipping = false;
    let crankSolved = false;

    let tunnelProgress = 0;
    let tunnelTarget = 0;
    let clothCollected = false;
    let ledgerCollected = false;
    let curtainRatio = 0;
    let curtainOpened = false;
    let cam = 0;
    let camOverride: number | null = null; // pendant l'entrée dans la Salle 6
    let look = 0;
    let lookTarget = 0;
    let bobAmp = 0;

    // Parallaxe horizontale très douce (0 = bord gauche bloqué, 0.5 = centre, 1 = bord droit bloqué)
    let panCurrent = 0.5;
    let panTarget = 0.5;

    const crank = createCrankTracker({
      targetTurns: CRANK_TARGET_TURNS,
      minRadiusPx: 22,
      direction: 1,
    });

    root.innerHTML = `
      <div class="lab-hud">
        <span><strong>Salle 5 — Couloirs &amp; Boyau</strong> <small>(Roi → Reine → Prince · puis manivelle · puis boyau 3D)</small></span>
        <div class="lab-hud-actions">
          <button type="button" class="lab-btn" data-jump="gallery">1. Galerie</button>
          <button type="button" class="lab-btn" data-jump="gear">2. Engrenage</button>
          <button type="button" class="lab-btn" data-jump="tunnel">3. Boyau 3D</button>
          <button type="button" class="lab-btn" data-action="reset">Reset</button>
        </div>
      </div>
      <div class="lab-body" style="display:flex;align-items:center;justify-content:center;background:#0b0d11;">
        <div class="s5-stage" data-slot="stage">
          <!-- ===== PHASE 1 : GALERIE DES 5 PORTRAITS ===== -->
          <div class="s5-gallery" data-slot="gallery">
            <div class="s5-pan-bg" data-slot="pan-bg">
              <img class="s5-gal-img" src="${GALLERY_BG_SRC}" alt="Galerie des portraits du château" draggable="false" />
              <!-- Zone murale discrète : cliquer sur les pierres autour des tableaux fait tomber de la poussière -->
              <div class="s5-wall-hit" data-slot="wall-hit" aria-hidden="true"></div>

              <!-- Niche en pierre maçonnée derrière le portrait du Roi (même cavité que le gros plan) -->
              <div class="s5-king-niche" data-slot="king-niche" hidden
                   style="left:${KING_BOX.x}%;top:${KING_BOX.y}%;width:${KING_BOX.w}%;height:${KING_BOX.h}%;background-image:url('${NICHE_ZOOM_SRC}');">
                <div class="s5-niche-cavity" data-slot="niche-cavity">
                  <img class="s5-mini-gear is-g2" src="${GEAR_SRC}" alt="" draggable="false" />
                  <img class="s5-mini-gear is-g3" src="${GEAR_SRC}" alt="" draggable="false" />
                  <button type="button" class="s5-niche-gear-btn" data-action="open-gear"
                          aria-label="Examiner le mécanisme d’engrenages caché derrière le portrait du Roi">
                    <img src="${GEAR_SRC}" alt="Engrenage principal" draggable="false" />
                  </button>
                </div>
              </div>

              <!-- Les 5 emplacements de portraits calés exactement sur les 5 niches de salle5_fond_galerie.webp -->
              ${PORTRAITS.map((p) => {
                if (p.id === 'roi') {
                  return `
                  <div class="s5-portrait-slot is-king-slot" data-slot-id="roi"
                       style="left:${p.x}%;top:${p.y}%;width:${p.w}%;height:${p.h}%;">
                    <button type="button" class="s5-portrait is-king" data-portrait="roi" aria-label="${p.label}">
                      <span class="s5-king-door" data-slot="king-door">
                        <img class="s5-king-front" src="${p.src}" alt="" draggable="false" />
                        <img class="s5-king-back" src="${PORTRAIT_BACK_SRC}" alt="" draggable="false" aria-hidden="true" />
                      </span>
                    </button>
                  </div>`;
                }
                return `
                <div class="s5-portrait-slot" data-slot-id="${p.id}"
                     style="left:${p.x}%;top:${p.y}%;width:${p.w}%;height:${p.h}%;">
                  <button type="button" class="s5-portrait" data-portrait="${p.id}" aria-label="${p.label}">
                    <img src="${p.src}" alt="" draggable="false" />
                  </button>
                </div>`;
              }).join('')}
            </div>

            <!-- Plan avant parallaxe (piliers + candélabres) : légèrement plus large pour ne jamais se couper sur les bords -->
            <div class="s5-pan-fg" data-slot="pan-fg" aria-hidden="true">
              <img class="s5-gal-img" src="${GALLERY_FG_SRC}" alt="" draggable="false" />
            </div>

            <!-- Couche particules de poussière (mur creux) -->
            <div class="s5-fx-layer" data-slot="fx-layer" aria-hidden="true"></div>
          </div>

          <!-- ===== GROS PLAN PLEIN CADRE 16:9 : CAVITÉ DE PIERRE + ENGRENAGES + MANIVELLE ===== -->
          <div class="s5-gear-modal" data-slot="gear-modal" hidden role="dialog" aria-modal="true" aria-label="Mécanisme à engrenages secret">
            <img class="s5-gear-scene-bg" src="${NICHE_ZOOM_SRC}" alt="Cavité secrète dans le mur de pierre" draggable="false" />
            <!-- Lueur chaude qui s'intensifie crescendo au fond de la cavité -->
            <div class="s5-gear-glow" data-slot="gear-glow" aria-hidden="true"></div>

            <!-- Zone interactive centrée sur l'ouverture de pierre (overflow: visible = manivelle jamais coupée) -->
            <div class="s5-gear-alcove" data-slot="gear-alcove">
              <div class="s5-niche-gears">
                <img class="s5-sat-gear is-tl" data-slot="sat-tl" src="${GEAR_SRC}" alt="" draggable="false" />
                <img class="s5-sat-gear is-br" data-slot="sat-br" src="${GEAR_SRC}" alt="" draggable="false" />
                <img class="s5-sat-gear is-tr" data-slot="sat-tr" src="${GEAR_SRC}" alt="" draggable="false" />
                <div class="s5-gear-rotor" data-slot="gear-rotor">
                  <img class="s5-gear-img" data-slot="gear-img" src="${GEAR_SRC}" alt="Engrenage principal en bronze" draggable="false" />
                  <img class="s5-crank-img" data-slot="crank-img" src="${CRANK_TOP_SRC}" alt="" draggable="false" hidden />
                </div>
                <div class="s5-gear-spark" data-slot="gear-spark" aria-hidden="true"></div>
              </div>
            </div>

            <!-- Particules de poussière de pierre qui tombent du linteau quand les engrenages travaillent -->
            <div class="s5-gear-dust-layer" data-slot="gear-dust" aria-hidden="true"></div>
          </div>

          <!-- ===== PHASE 2 : BOYAU SECRET EN PERSPECTIVE 3D ===== -->
          <div class="s5-tunnel" data-slot="tunnel" hidden>
            <!-- Arches posées à des profondeurs croissantes ; la plus proche au-dessus. La dernière porte la tenture, la Salle 6 derrière. -->
            ${Array.from({ length: ARCH_COUNT }, (_, k) => {
              const last = k === ARCH_COUNT - 1;
              return `
              <div class="s5-arch" data-arch="${k}" style="z-index:${ARCH_COUNT - k}">
                ${last
                  ? `<div class="s5-beyond" style="background-image:url('${S6_BG_SRC}')"></div>
                     <div class="s5-beyond-art" data-slot="beyond-art">
                       <img src="${S6_BG_SRC}" alt="" draggable="false" />
                       ${S6_PROPS.map(([key, file]) => {
                         const b = ROOM6_LAYOUT[key];
                         return `<img class="s5-beyond-prop" src="${asset(`salle6/${file}.webp`)}" alt="" draggable="false"
                                      style="left:${b.x}%;top:${b.y}%;width:${b.w}%;height:${b.h}%" />`;
                       }).join('')}
                     </div>`
                  : '<div class="s5-fog"></div>'}
                <img class="s5-arch-art" src="${TUNNEL_ARCH_SRC}" alt="" draggable="false" />
                ${k === CLOTH_ARCH
                  ? `<button type="button" class="s5-tunnel-item is-cloth" data-collect="cloth" data-arch-item="${k}" disabled
                       aria-label="Ramasser le lambeau de tissu bleu roi accroché à la pierre (preuve)">
                       <img src="${CLOTH_SRC}" alt="" draggable="false" /></button>`
                  : ''}
                ${k === LEDGER_ARCH
                  ? `<button type="button" class="s5-tunnel-item is-ledger" data-collect="ledger" data-arch-item="${k}" disabled
                       aria-label="Ramasser le livre de comptes falsifié tombé au sol (preuve)">
                       <img src="${LEDGER_SRC}" alt="" draggable="false" /></button>`
                  : ''}
                ${last
                  ? `<div class="s5-curtain" data-slot="curtain" role="button" tabindex="-1"
                          aria-label="Tenture brodée : glisse-la de côté pour l’écarter (ou Entrée)">
                       <img class="s5-curtain-rod" src="${CURTAIN_SRC}" alt="" draggable="false" />
                       <img class="s5-curtain-half is-left" data-slot="curtain-l" src="${CURTAIN_SRC}" alt="" draggable="false" />
                       <img class="s5-curtain-half is-right" data-slot="curtain-r" src="${CURTAIN_SRC}" alt="" draggable="false" />
                     </div>
                     <button type="button" class="s5-enter" data-action="enter-s6" hidden
                             aria-label="Entrer dans le cabinet du Chambellan (Salle 6)"><span>Entrer dans le cabinet</span></button>`
                  : ''}
              </div>`;
            }).join('')}

            <div class="s5-tunnel-nav" data-slot="tunnel-nav">
              <button type="button" class="s5-step-btn" data-step="-0.16" aria-label="Reculer dans le boyau">↓</button>
              <button type="button" class="s5-step-btn" data-step="0.16" aria-label="Avancer dans le boyau">↑</button>
            </div>
          </div>

          <!-- ===== ICÔNE BOURSE HUD ===== -->
          <div class="s5-pouch-hud" data-slot="pouch-hud" aria-label="Bourse du Bouffon">
            ${POUCH_ICON_SVG}
            <span class="s5-pouch-dot" data-slot="pouch-dot" title="Manivelle en bronze dans la bourse"></span>
          </div>

          <img class="s5-flying-item" data-slot="flying-item" alt="" draggable="false" hidden />
          <div class="s5-fade" data-slot="fade" aria-hidden="true"></div>
        </div>
      </div>
      <div class="lab-status" data-slot="status">
        Galerie des portraits : clique sur les 3 portraits correspondant au billet décodé (Coupe pleine → Bague d’argent → Épée nue).
      </div>
    `;

    const $ = <T extends HTMLElement>(slot: string): T => root.querySelector<T>(`[data-slot="${slot}"]`)!;
    const stageEl = $('stage');
    const galleryEl = $('gallery');
    const panBgEl = $('pan-bg');
    const panFgEl = $('pan-fg');
    const wallHitEl = $('wall-hit');
    const fxLayerEl = $('fx-layer');
    const kingNicheEl = $('king-niche');
    const nicheCavityEl = $('niche-cavity');
    const kingDoorEl = $('king-door');
    const gearModalEl = $('gear-modal');
    const gearAlcoveEl = $('gear-alcove');
    const gearGlowEl = $('gear-glow');
    const gearDustEl = $('gear-dust');
    const gearRotorEl = $('gear-rotor');
    const gearImgEl = $<HTMLImageElement>('gear-img');
    const crankImgEl = $<HTMLImageElement>('crank-img');
    const satTlEl = $<HTMLImageElement>('sat-tl');
    const satBrEl = $<HTMLImageElement>('sat-br');
    const satTrEl = $<HTMLImageElement>('sat-tr');
    const gearSparkEl = $('gear-spark');
    const tunnelEl = $('tunnel');
    const curtainEl = $('curtain');
    const curtainLEl = $('curtain-l');
    const curtainREl = $('curtain-r');
    const beyondArtEl = $('beyond-art');
    const tunnelExitBtn = root.querySelector<HTMLButtonElement>('[data-action="enter-s6"]');
    const clothBtn = root.querySelector<HTMLButtonElement>('[data-collect="cloth"]');
    const ledgerBtn = root.querySelector<HTMLButtonElement>('[data-collect="ledger"]');
    const pouchHudEl = $('pouch-hud');
    const pouchDotEl = $('pouch-dot');
    const flyingItemEl = $<HTMLImageElement>('flying-item');
    const fadeEl = $('fade');
    const statusEl = $('status');
    const archEls = Array.from(root.querySelectorAll<HTMLElement>('[data-arch]'));
    const itemEls = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-arch-item]'));

    const portraitStates = new Map<PortraitId, PortraitAnimState>();
    for (const p of PORTRAITS) {
      const slotEl = root.querySelector<HTMLElement>(`[data-slot-id="${p.id}"]`)!;
      const btnEl = root.querySelector<HTMLButtonElement>(`[data-portrait="${p.id}"]`)!;
      portraitStates.set(p.id, { id: p.id, slotEl, btnEl, depth: 0, anim: null });
    }
    const kingState = portraitStates.get('roi')!;
    let lastDustStep = 0;

    function setStatus(msg: string, tone: 'neutral' | 'ok' | 'err' = 'neutral'): void {
      statusEl.textContent = msg;
      statusEl.className = `lab-status${tone === 'ok' ? ' is-ok' : tone === 'err' ? ' is-err' : ''}`;
    }

    function syncPouchIndicator(): void {
      pouchDotEl.hidden = !hasCrankInPouch;
      pouchHudEl.classList.toggle('has-crank', hasCrankInPouch);
    }

    function pulsePouch(): void {
      const a = animate(pouchHudEl, {
        scale: [1, 1.2, 0.94, 1],
        rotate: [0, -8, 6, 0],
        duration: motionDuration(320),
        ease: 'outQuad',
      });
      activeAnims.push(a);
    }

    function flyItemBetween(
      src: string,
      fromCenter: { x: number; y: number },
      toCenter: { x: number; y: number },
      options: { startScale: number; endScale: number; durationMs: number; onArrive: () => void },
    ): void {
      flyingItemEl.src = src;
      flyingItemEl.hidden = false;
      const prog = { t: 0 };
      const arcHeight = Math.max(48, Math.hypot(toCenter.x - fromCenter.x, toCenter.y - fromCenter.y) * 0.28);

      const anim = animate(prog, {
        t: 1,
        duration: motionDuration(options.durationMs),
        ease: 'inOutCubic',
        onUpdate: () => {
          const t = prog.t;
          const x = fromCenter.x + (toCenter.x - fromCenter.x) * t;
          const y = fromCenter.y + (toCenter.y - fromCenter.y) * t - Math.sin(t * Math.PI) * arcHeight;
          const s = options.startScale + (options.endScale - options.startScale) * t;
          const rot = (1 - t) * -32;
          flyingItemEl.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%) scale(${s.toFixed(3)}) rotate(${rot.toFixed(1)}deg)`;
          flyingItemEl.style.opacity = String(Math.min(1, t * 4));
        },
        onComplete: () => {
          flyingItemEl.hidden = true;
          options.onArrive();
        },
      });
      activeAnims.push(anim);
    }

    function getStageCenterOf(el: Element): { x: number; y: number } {
      const sr = stageEl.getBoundingClientRect();
      const er = el.getBoundingClientRect();
      return {
        x: er.left - sr.left + er.width * 0.5,
        y: er.top - sr.top + er.height * 0.5,
      };
    }

    // =========================================================
    // PHASE 1 : GALERIE, NICHES ENFONCÉES & PARALLAXE DE TROU
    // =========================================================

    function renderPortraitDepth(st: PortraitAnimState): void {
      // Le portrait du Roi ne s'enfonce plus une fois qu'il a pivoté en porte secrète
      if (st.id === 'roi' && portraitsSolved) return;

      const d = st.depth;
      const isRecessed = d > 0.04;
      st.slotEl.classList.toggle('is-recessed', isRecessed);
      st.btnEl.classList.toggle('is-pressed', d > 0.5);

      // En position normale (d=0) : légèrement en relief devant la niche (scale 1.06).
      // Enfoncé (d=1) : s'enfonce délicatement dans la niche (scale 0.93) + très léger décalage parallaxe de profondeur.
      const scale = 1.06 - d * 0.13;
      const holeParallaxPx = (panCurrent - 0.5) * 3.5 * d;
      st.btnEl.style.transform = `translate3d(${holeParallaxPx.toFixed(2)}px, 0, 0) scale(${scale.toFixed(3)})`;
      st.btnEl.style.filter = '';
    }

    function animatePortraitDepth(st: PortraitAnimState, targetDepth: number, durationMs: number): void {
      st.anim?.pause();
      st.anim = animate(st, {
        depth: targetDepth,
        duration: motionDuration(durationMs),
        ease: targetDepth > st.depth ? 'outBack' : 'outQuad',
        onUpdate: () => renderPortraitDepth(st),
      });
      activeAnims.push(st.anim);
    }

    function spawnDustAt(clientX: number, clientY: number): void {
      const sr = stageEl.getBoundingClientRect();
      const x = clientX - sr.left;
      const y = clientY - sr.top;
      for (let i = 0; i < 6; i += 1) {
        const puff = document.createElement('span');
        puff.className = 's5-dust-puff';
        puff.style.left = `${(x + (Math.random() - 0.5) * 24).toFixed(1)}px`;
        puff.style.top = `${(y + (Math.random() - 0.5) * 14).toFixed(1)}px`;
        fxLayerEl.appendChild(puff);
        const a = animate(puff, {
          y: [0, 26 + Math.random() * 28],
          x: [0, (Math.random() - 0.5) * 28],
          scale: [0.5, 1.4],
          opacity: [0.85, 0],
          duration: motionDuration(520 + Math.random() * 260),
          ease: 'outQuad',
          onComplete: () => puff.remove(),
        });
        activeAnims.push(a);
      }
    }

    wallHitEl.addEventListener('click', (e) => {
      if (portraitsSolved || crankZoomOpen) return;
      const rect = panBgEl.getBoundingClientRect();
      const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
      if (relX >= 0.19 && relX <= 0.81) {
        spawnDustAt(e.clientX, e.clientY);
        setStatus('Toc, toc… Ça sonne creux derrière le mur des portraits ! Des grains de poussière tombent.');
      } else {
        setStatus('Toc. Ici c’est de la pierre pleine.');
      }
    });

    function openKingSecretDoor(instant = false): void {
      portraitsSolved = true;
      pressed = ['roi', 'reine', 'prince'];
      for (const st of portraitStates.values()) {
        st.btnEl.classList.add('is-done');
        if (st.id === 'reine' || st.id === 'prince') {
          animatePortraitDepth(st, 1, instant ? 0 : 220);
        }
      }

      // Le portrait du Roi ressort à plat pour pivoter sur ses charnières (avec un vrai dos en bois !)
      kingState.anim?.pause();
      kingState.depth = 0;
      kingState.slotEl.classList.remove('is-recessed');
      kingState.slotEl.classList.add('is-door-open');
      kingState.btnEl.classList.remove('is-pressed');
      kingState.btnEl.style.transform = 'scale(1.06)';
      kingState.btnEl.style.filter = '';
      kingState.btnEl.style.pointerEvents = 'none';

      kingNicheEl.hidden = false;
      panTarget = 0.5;

      if (instant || prefersReducedMotion()) {
        kingDoorEl.style.transform = 'rotateY(-118deg)';
      } else {
        const hinge = { deg: 0 };
        const swing = animate(hinge, {
          deg: -118,
          duration: motionDuration(780),
          ease: 'outBack',
          onUpdate: () => {
            kingDoorEl.style.transform = `rotateY(${hinge.deg.toFixed(1)}deg)`;
          },
        });
        activeAnims.push(swing);
      }

      setStatus(
        'CLAC ! Le cadre du Roi pivote sur ses charnières et dévoile un mécanisme d’engrenages dans la pierre. Clique dessus !',
        'ok',
      );
    }

    for (const st of portraitStates.values()) {
      st.btnEl.addEventListener('click', () => {
        if (portraitsSolved || portraitsResetting || crankZoomOpen) return;
        const alreadyPressed = pressed.includes(st.id);
        if (alreadyPressed) return;

        const res = stepPortraitSequence(pressed, st.id);
        pressed = res.pressed;

        if (res.status === 'reset') {
          // On laisse d'abord le 3e portrait s'enfoncer, puis les 3 ressortent proprement à leur place par défaut
          portraitsResetting = true;
          animatePortraitDepth(st, 1, 200);
          setStatus('Clac… mauvaise combinaison : les portraits reviennent en place.', 'err');
          resetTimer = window.setTimeout(() => {
            resetTimer = null;
            portraitsResetting = false;
            for (const other of portraitStates.values()) {
              if (other.depth > 0.01) {
                animatePortraitDepth(other, 0, 260);
              }
            }
          }, motionDuration(460));
        } else if (res.status === 'solved') {
          animatePortraitDepth(st, 1, 180);
          openKingSecretDoor(false);
        } else {
          animatePortraitDepth(st, 1, 220);
          setStatus(`Déclic (${pressed.length}/3) : le portrait s’enfonce dans la niche…`);
        }
      });
    }

    // =========================================================
    // PHASE 2 : GROS PLAN TRAIN D'ENGRENAGES + MANIVELLE DU SAC
    // =========================================================

    function spawnGearLintelDust(intensity: number): void {
      if (prefersReducedMotion()) return;
      const sr = stageEl.getBoundingClientRect();
      // Crescendo cubique : presque rien au tout début, puis pluie de poussière et éclats sur la fin
      const curve = intensity * intensity;
      const dustCount = 2 + Math.round(curve * 10);
      for (let i = 0; i < dustCount; i += 1) {
        const puff = document.createElement('span');
        puff.className = 's5-dust-puff';
        puff.style.left = `${(sr.width * (0.24 + Math.random() * 0.52)).toFixed(1)}px`;
        puff.style.top = `${(sr.height * (0.12 + Math.random() * 0.14)).toFixed(1)}px`;
        gearDustEl.appendChild(puff);
        const a = animate(puff, {
          y: [0, 55 + Math.random() * (85 + curve * 165)],
          x: [0, (Math.random() - 0.5) * (18 + curve * 42)],
          scale: [0.45 + curve * 0.6, 1.2 + curve * 1.4],
          opacity: [0.35 + curve * 0.6, 0],
          duration: motionDuration(520 + Math.random() * 340),
          ease: 'inQuad',
          onComplete: () => puff.remove(),
        });
        activeAnims.push(a);
      }

      // Éclats de pierre crescendo à partir de 40 %
      if (intensity > 0.4) {
        const pNorm = (intensity - 0.4) / 0.6;
        const pebbleCount = 1 + Math.round(pNorm * pNorm * 6);
        for (let i = 0; i < pebbleCount; i += 1) {
          const pebble = document.createElement('span');
          pebble.className = 's5-pebble';
          pebble.style.left = `${(sr.width * (0.22 + Math.random() * 0.56)).toFixed(1)}px`;
          pebble.style.top = `${(sr.height * (0.10 + Math.random() * 0.12)).toFixed(1)}px`;
          gearDustEl.appendChild(pebble);
          const a = animate(pebble, {
            y: [0, sr.height * (0.45 + Math.random() * 0.42)],
            x: [0, (Math.random() - 0.5) * (28 + pNorm * 45)],
            rotate: [0, (Math.random() - 0.5) * 460],
            opacity: [1, 1, 0],
            duration: motionDuration(500 + Math.random() * 240),
            ease: 'inQuad',
            onComplete: () => pebble.remove(),
          });
          activeAnims.push(a);
        }
      }
    }

    function updateCrankVisuals(): void {
      const snap = crank.getSnapshot();
      const deg = (snap.angleRad * 180) / Math.PI;
      gearRotorEl.style.transform = `rotate(${deg.toFixed(1)}deg)`;
      satTlEl.style.transform = `rotate(${(-deg * 1.52 + 12).toFixed(1)}deg)`;
      satBrEl.style.transform = `rotate(${(-deg * 1.7 + 20).toFixed(1)}deg)`;
      satTrEl.style.transform = `rotate(${(-deg * 2.2 + 6).toFixed(1)}deg)`;

      // Crescendo cubique de la lueur au fond de la cavité (discret au début, intense sur les derniers tours)
      const p3 = snap.progress * snap.progress * snap.progress;
      gearGlowEl.style.opacity = Math.min(0.85, snap.progress * 0.12 + p3 * 0.78).toFixed(2);

      // Salves de poussière/cailloux qui s'accélèrent progressivement (2 → 6 salves par tour)
      const dustFreq = 2 + Math.floor(snap.progress * 4);
      const dustStep = Math.floor(snap.turns * dustFreq);
      if (dustStep > lastDustStep) {
        lastDustStep = dustStep;
        spawnGearLintelDust(snap.progress);
      }
    }

    function openGearZoom(): void {
      if (!portraitsSolved || crankSolved) return;
      crankZoomOpen = true;
      gearModalEl.hidden = false;
      gearAlcoveEl.classList.toggle('is-equipped', crankEquipped);
      updateCrankVisuals();
      const pop = animate(gearModalEl, {
        opacity: [0, 1],
        duration: motionDuration(220),
        ease: 'outQuad',
      });
      activeAnims.push(pop);
      setStatus(
        crankEquipped
          ? 'Fais tourner la manivelle dans le sens horaire pour faire céder le mur secret !'
          : 'Un axe carré attend au centre du mécanisme… Clique sur l’engrenage pour y emboîter ta manivelle en bronze !',
      );
    }

    function closeGearZoom(): void {
      if (crankEquipping) return;
      crankZoomOpen = false;
      gearModalEl.hidden = true;
    }

    function equipCrankFromPouch(): void {
      if (crankEquipped || crankEquipping || !hasCrankInPouch) return;
      crankEquipping = true;
      hasCrankInPouch = false;
      syncPouchIndicator();
      pulsePouch();

      const fromPt = getStageCenterOf(pouchHudEl);
      const toPt = getStageCenterOf(gearImgEl);

      flyItemBetween(CRANK_ITEM_SRC, fromPt, toPt, {
        startScale: 0.35,
        endScale: 1.05,
        durationMs: 520,
        onArrive: () => {
          crankEquipping = false;
          crankEquipped = true;
          crankImgEl.hidden = false;
          gearAlcoveEl.classList.add('is-equipped');

          const spark = animate(gearSparkEl, {
            opacity: [0, 0.95, 0],
            scale: [0.3, 1.35, 1.6],
            duration: motionDuration(360),
            ease: 'outQuad',
          });
          const clack = animate(gearAlcoveEl, {
            scale: [1, 1.03, 1],
            duration: motionDuration(200),
            ease: 'outQuad',
          });
          activeAnims.push(spark, clack);
          setStatus('La manivelle s’emboîte ! Tourne-la en cercle dans le sens horaire jusqu’à l’ouverture du passage.', 'ok');
        },
      });
    }

    function enterTunnelScene(instant = false): void {
      crankSolved = true;
      crankZoomOpen = false;
      gearModalEl.hidden = true;
      phase = 'tunnel';

      const switchToTunnel = (): void => {
        galleryEl.hidden = true;
        tunnelEl.hidden = false;
        renderTunnel();
        setStatus(
          'Le passage secret s’est ouvert ! Scrolle (molette ou flèches ↑/↓) pour avancer dans le boyau et récupère les 2 preuves.',
          'ok',
        );
      };

      if (instant || prefersReducedMotion()) {
        fadeEl.style.opacity = '0';
        switchToTunnel();
        return;
      }

      const tl = createTimeline();
      tl.add(stageEl, {
        x: [0, -7, 7, -5, 5, -3, 0],
        y: [0, 3, -3, 2, -2, 0],
        duration: motionDuration(520),
        ease: 'inOutSine',
      })
        .add(
          fadeEl,
          {
            opacity: [0, 1],
            duration: motionDuration(340),
            ease: 'inQuad',
            onComplete: switchToTunnel,
          },
          motionDuration(340),
        )
        .add(fadeEl, {
          opacity: [1, 0],
          duration: motionDuration(420),
          ease: 'outQuad',
        });
      activeAnims.push(tl);
    }

    root.querySelector<HTMLButtonElement>('[data-action="open-gear"]')?.addEventListener('click', openGearZoom);

    gearModalEl.addEventListener('click', (e) => {
      if (e.target === gearModalEl || (e.target as HTMLElement).classList.contains('s5-gear-scene-bg')) {
        closeGearZoom();
      }
    });

    let crankPointerId: number | null = null;
    const getRotorCenter = (): { x: number; y: number } => {
      const r = gearRotorEl.getBoundingClientRect();
      return { x: r.left + r.width * 0.5, y: r.top + r.height * 0.5 };
    };

    const onGearDown = (e: PointerEvent): void => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      if (crankSolved || crankEquipping) return;
      e.preventDefault();

      if (!crankEquipped) {
        equipCrankFromPouch();
        return;
      }

      crankPointerId = e.pointerId;
      gearAlcoveEl.setPointerCapture(e.pointerId);
      gearAlcoveEl.classList.add('is-turning');
      crank.start({ x: e.clientX, y: e.clientY }, getRotorCenter());
      updateCrankVisuals();
    };

    const onGearMove = (e: PointerEvent): void => {
      if (e.pointerId !== crankPointerId || crankSolved) return;
      const snap = crank.move({ x: e.clientX, y: e.clientY }, getRotorCenter());
      updateCrankVisuals();

      if (snap.progress > 0.08 && !prefersReducedMotion()) {
        // Tremblement crescendo cubique (imperceptible au début → gronde fort dans le dernier quart)
        const p = snap.progress;
        const j = 0.4 + p * p * p * 8.5;
        gearModalEl.style.translate = `${((Math.random() - 0.5) * j).toFixed(1)}px ${((Math.random() - 0.5) * j).toFixed(1)}px`;
      }

      if (snap.completed) {
        crankPointerId = null;
        if (gearAlcoveEl.hasPointerCapture(e.pointerId)) {
          gearAlcoveEl.releasePointerCapture(e.pointerId);
        }
        gearAlcoveEl.classList.remove('is-turning');
        gearModalEl.style.translate = '';
        crank.end();
        setStatus('GRONDEMENT DE PIERRE ! Le pan de mur se dérobe et dévoile un boyau obscur…', 'ok');
        enterTunnelScene(false);
      } else if (snap.progress > 0.72) {
        setStatus('Le mur vibre et se fissure… encore un effort, le passage cède !', 'ok');
      } else if (snap.progress > 0.35) {
        setStatus('Des pierres grincent derrière la paroi… continue de tourner !');
      } else {
        setStatus('Les engrenages s’enclenchent… tourne la manivelle dans le sens horaire.');
      }
    };

    const onGearUp = (e: PointerEvent): void => {
      if (e.pointerId !== crankPointerId) return;
      crankPointerId = null;
      if (gearAlcoveEl.hasPointerCapture(e.pointerId)) {
        gearAlcoveEl.releasePointerCapture(e.pointerId);
      }
      gearAlcoveEl.classList.remove('is-turning');
      gearModalEl.style.translate = '';
      crank.end();
    };

    gearAlcoveEl.addEventListener('pointerdown', onGearDown);
    gearAlcoveEl.addEventListener('pointermove', onGearMove);
    gearAlcoveEl.addEventListener('pointerup', onGearUp);
    gearAlcoveEl.addEventListener('pointercancel', onGearUp);
    cleanups.push(() => {
      gearAlcoveEl.removeEventListener('pointerdown', onGearDown);
      gearAlcoveEl.removeEventListener('pointermove', onGearMove);
      gearAlcoveEl.removeEventListener('pointerup', onGearUp);
      gearAlcoveEl.removeEventListener('pointercancel', onGearUp);
    });

    // =========================================================
    // PHASE 3 : BOYAU 3D MULTI-ARCHES + 2 PREUVES + TENTURE
    // =========================================================

    /** Échelle d'une arche (ou de ce qui y est accroché) vue depuis la caméra. */
    const archScale = (k: number): number => {
      const d = 1 + k * ARCH_GAP - cam;
      return d > 0.05 ? 1 / d : Infinity;
    };

    function renderTunnel(): void {
      const w = stageEl.clientWidth;
      const h = stageEl.clientHeight;
      // Hochement de marche : une oscillation par arche franchie, amplitude liée à la vitesse
      const bob = Math.sin((cam / ARCH_GAP) * Math.PI * 2) * 0.006 * bobAmp;
      archEls.forEach((el, k) => {
        const s = archScale(k);
        const op = s >= FADE_TO ? 0 : s <= FADE_FROM ? 1 : (FADE_TO - s) / (FADE_TO - FADE_FROM);
        el.style.visibility = op > 0 ? 'visible' : 'hidden';
        if (op <= 0) return;
        el.style.opacity = op.toFixed(3);
        // Parallaxe : le décalage du regard est proportionnel à l'échelle (le proche bouge plus que le lointain)
        const x = -look * LOOK_RANGE * s * w;
        const y = bob * s * h;
        el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${s.toFixed(4)})`;
      });

      for (const btn of itemEls) {
        const s = archScale(Number(btn.dataset.archItem));
        btn.disabled = camOverride !== null || s < 0.7 || s > 1.65;
      }

      const atCurtain = cam >= CAM_STOP - 0.03 && camOverride === null;
      curtainEl.classList.toggle('is-interactive', atCurtain && !curtainOpened);
      curtainEl.tabIndex = atCurtain && !curtainOpened ? 0 : -1;
      if (tunnelExitBtn) tunnelExitBtn.hidden = !curtainOpened || camOverride !== null;
    }

    /** r = 0 tenture fermée, 1 = les deux pans ramassés contre les montants. */
    function applyCurtainVisual(): void {
      const gather = 1 - curtainRatio * 0.8;
      const sway = curtainRatio * 3;
      curtainLEl.style.transform = `scaleX(${gather.toFixed(3)}) skewY(${(-sway).toFixed(2)}deg)`;
      curtainREl.style.transform = `scaleX(${gather.toFixed(3)}) skewY(${sway.toFixed(2)}deg)`;
    }

    function animateCurtainTo(target: number, durationMs: number, ease: string, onDone?: () => void): void {
      const prog = { r: curtainRatio };
      const anim = animate(prog, {
        r: target,
        duration: motionDuration(durationMs),
        ease,
        onUpdate: () => {
          curtainRatio = prog.r;
          applyCurtainVisual();
        },
        onComplete: () => onDone?.(),
      });
      activeAnims.push(anim);
    }

    function openCurtain(): void {
      if (curtainOpened) return;
      curtainOpened = true;
      curtainEl.classList.remove('is-interactive');
      animateCurtainTo(1, 700, 'outQuart', () => {
        renderTunnel();
        tunnelExitBtn?.focus();
        const missing = [!clothCollected ? 'le lambeau bleu' : '', !ledgerCollected ? 'le livre de comptes' : ''].filter(Boolean);
        setStatus(
          missing.length > 0
            ? `La tenture s’écarte sur le cabinet du Chambellan. (Tu peux encore reculer pour ramasser ${missing.join(' et ')}.)`
            : 'La tenture s’écarte sur le cabinet du Chambellan. Avance pour y entrer.',
          'ok',
        );
      });
    }

    function collectTunnelProof(which: 'cloth' | 'ledger'): void {
      const btn = which === 'cloth' ? clothBtn : ledgerBtn;
      const src = which === 'cloth' ? CLOTH_SRC : LEDGER_SRC;
      if (!btn) return;
      if (which === 'cloth') {
        if (clothCollected) return;
        clothCollected = true;
      } else {
        if (ledgerCollected) return;
        ledgerCollected = true;
      }

      const fromPt = getStageCenterOf(btn);
      const toPt = getStageCenterOf(pouchHudEl);
      btn.hidden = true;

      flyItemBetween(src, fromPt, toPt, {
        startScale: 0.9,
        endScale: 0.28,
        durationMs: 420,
        onArrive: () => {
          pulsePouch();
        },
      });

      if (which === 'cloth') {
        setStatus('Lambeau de tissu bleu roi récupéré (preuve) ! Tiens… cette couleur rappelle la cape du Chambellan…', 'ok');
      } else {
        setStatus('Livre de comptes falsifié récupéré (preuve) ! De la poudre d’or brille entre ses pages…', 'ok');
      }
    }

    clothBtn?.addEventListener('click', () => collectTunnelProof('cloth'));
    ledgerBtn?.addEventListener('click', () => collectTunnelProof('ledger'));

    function stepTunnel(delta: number): void {
      if (camOverride !== null) return;
      tunnelTarget = Math.max(0, Math.min(1, tunnelTarget + delta));
      if (tunnelTarget >= 0.97 && !curtainOpened) {
        setStatus('Une lourde tenture brodée ferme le boyau. Glisse-la de côté pour l’écarter.');
      }
    }

    const onTunnelWheel = (e: WheelEvent): void => {
      if (phase !== 'tunnel') return;
      e.preventDefault();
      stepTunnel(e.deltaY > 0 ? 0.07 : -0.07);
    };
    tunnelEl.addEventListener('wheel', onTunnelWheel, { passive: false });
    cleanups.push(() => tunnelEl.removeEventListener('wheel', onTunnelWheel));

    root.querySelectorAll<HTMLButtonElement>('[data-step]').forEach((btn) => {
      btn.addEventListener('click', () => stepTunnel(Number(btn.dataset.step ?? '0')));
    });

    let curtainPtrId: number | null = null;
    let curtainStartX = 0;
    let curtainMoved = false;

    const onCurtainDown = (e: PointerEvent): void => {
      if (!curtainEl.classList.contains('is-interactive')) return;
      e.preventDefault();
      curtainPtrId = e.pointerId;
      curtainEl.setPointerCapture(e.pointerId);
      curtainStartX = e.clientX;
      curtainMoved = false;
    };

    const onCurtainMove = (e: PointerEvent): void => {
      if (e.pointerId !== curtainPtrId || curtainOpened) return;
      const w = Math.max(120, curtainEl.getBoundingClientRect().width);
      const dx = Math.abs(e.clientX - curtainStartX);
      if (dx > 4) curtainMoved = true;
      // Le tissu résiste : on tire sur 40 % de sa largeur pour l'ouvrir en grand
      curtainRatio = Math.min(1, dx / (w * 0.4));
      applyCurtainVisual();
    };

    const onCurtainUp = (e: PointerEvent): void => {
      if (e.pointerId !== curtainPtrId) return;
      curtainPtrId = null;
      if (curtainEl.hasPointerCapture(e.pointerId)) curtainEl.releasePointerCapture(e.pointerId);
      if (curtainOpened) return;
      if (curtainRatio >= 0.4) {
        openCurtain();
      } else {
        animateCurtainTo(0, 650, 'outElastic(1, .45)');
        if (!curtainMoved) {
          // Simple clic : la tenture ondule pour montrer qu'elle se tire
          curtainRatio = 0.12;
          applyCurtainVisual();
          animateCurtainTo(0, 650, 'outElastic(1, .4)');
          setStatus('La tenture est lourde : glisse-la de côté pour l’écarter.');
        }
      }
    };

    curtainEl.addEventListener('pointerdown', onCurtainDown);
    curtainEl.addEventListener('pointermove', onCurtainMove);
    curtainEl.addEventListener('pointerup', onCurtainUp);
    curtainEl.addEventListener('pointercancel', onCurtainUp);
    curtainEl.addEventListener('keydown', (e) => {
      if ((e.key === 'Enter' || e.key === ' ') && curtainEl.classList.contains('is-interactive')) {
        e.preventDefault();
        openCurtain();
      }
    });
    cleanups.push(() => {
      curtainEl.removeEventListener('pointerdown', onCurtainDown);
      curtainEl.removeEventListener('pointermove', onCurtainMove);
      curtainEl.removeEventListener('pointerup', onCurtainUp);
      curtainEl.removeEventListener('pointercancel', onCurtainUp);
    });

    /** La caméra franchit l'arche : l'ouverture grandit jusqu'à ce que le cabinet remplisse exactement l'écran. */
    function enterCabinet(): void {
      if (!curtainOpened || camOverride !== null) return;
      camOverride = cam;
      const prog = { c: cam, k: BEYOND_REST_SCALE, look };
      lookTarget = 0;
      const anim = animate(prog, {
        c: CAM_ENTER,
        k: 1,
        look: 0,
        duration: motionDuration(1800),
        ease: 'inOutSine',
        onUpdate: () => {
          camOverride = prog.c;
          look = prog.look;
          beyondArtEl.style.transform = `scale(${prog.k.toFixed(4)})`;
        },
        onComplete: () => {
          // Le cabinet occupe maintenant l'écran au pixel près : on passe la main à la Salle 6, tenture déjà écartée
          sessionStorage.setItem('lab:s6-from-s5', '1');
          root.dispatchEvent(new CustomEvent('lab:goto', { detail: 'cabinet-s6', bubbles: true }));
        },
      });
      activeAnims.push(anim);
      setStatus('Tu passes sous l’arche et te glisses dans le cabinet du Chambellan…', 'ok');
    }

    tunnelExitBtn?.addEventListener('click', enterCabinet);

    // Parallaxe souris douce avec légère courbe d'amorti (moins brute aux extrémités)
    const onStagePointerMove = (e: PointerEvent): void => {
      if (crankZoomOpen) return;
      const r = stageEl.getBoundingClientRect();
      const raw = Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width)));
      if (phase === 'tunnel') {
        if (camOverride === null) lookTarget = raw - 0.5;
        return;
      }
      // Smoothstep léger pour des mouvements très progressifs
      panTarget = raw * raw * (3 - 2 * raw);
    };
    stageEl.addEventListener('pointermove', onStagePointerMove);
    cleanups.push(() => stageEl.removeEventListener('pointermove', onStagePointerMove));

    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' && crankZoomOpen) {
        closeGearZoom();
      } else if (phase === 'tunnel') {
        if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W' || e.key === 'z' || e.key === 'Z') {
          e.preventDefault();
          stepTunnel(0.08);
        } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
          e.preventDefault();
          stepTunnel(-0.08);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    cleanups.push(() => window.removeEventListener('keydown', onKeyDown));

    // Boucle RAF : parallaxe douce verrouillée sur les bords + effet de profondeur sur les portraits enfoncés
    let lastNow = performance.now();
    function tick(now: number): void {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;

      if (phase === 'gallery') {
        // Amortissement doux (3.2/s au lieu de 8/s) → glisse fluide et jamais brutale
        const panLerp = 1 - Math.exp(-3.2 * dt);
        panCurrent += (panTarget - panCurrent) * panLerp;

        const stageW = stageEl.clientWidth;
        const bgOverflow = Math.max(0, panBgEl.clientWidth - stageW);
        const fgOverflow = Math.max(0, panFgEl.clientWidth - stageW);
        // Verrouillage strict : 0 au bord gauche, -overflow au bord droit → aucun pilier coupé !
        const bgOffset = -panCurrent * bgOverflow;
        const fgOffset = -panCurrent * fgOverflow;
        panBgEl.style.transform = `translate3d(${bgOffset.toFixed(1)}px, 0, 0)`;
        panFgEl.style.transform = `translate3d(${fgOffset.toFixed(1)}px, 0, 0)`;

        // Parallaxe interne des portraits enfoncés + de la cavité d'engrenages derrière le Roi
        for (const st of portraitStates.values()) {
          if (st.depth > 0.01) {
            renderPortraitDepth(st);
          }
        }
        if (portraitsSolved) {
          const cavityShift = (panCurrent - 0.5) * 5;
          nicheCavityEl.style.transform = `translate3d(${cavityShift.toFixed(1)}px, 0, 0)`;
        }
      } else {
        // Marche amortie : les crans de molette s'enchaînent en un pas continu
        tunnelProgress += (tunnelTarget - tunnelProgress) * (1 - Math.exp(-4 * dt));
        if (Math.abs(tunnelTarget - tunnelProgress) <= 0.0005) tunnelProgress = tunnelTarget;
        const prevCam = cam;
        cam = camOverride ?? tunnelProgress * CAM_STOP;
        if (camOverride === null) look += (lookTarget - look) * (1 - Math.exp(-3 * dt));
        const speed = Math.abs(cam - prevCam) / dt;
        const bobTarget = prefersReducedMotion() || camOverride !== null ? 0 : Math.min(1, speed * 3);
        bobAmp += (bobTarget - bobAmp) * (1 - Math.exp(-6 * dt));
        renderTunnel();
      }

      rafId = window.requestAnimationFrame(tick);
    }

    root.querySelectorAll<HTMLButtonElement>('[data-jump]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const dest = btn.dataset.jump;
        if (dest === 'gallery') {
          unmount();
          mount(root);
        } else if (dest === 'gear') {
          phase = 'gallery';
          galleryEl.hidden = false;
          tunnelEl.hidden = true;
          openKingSecretDoor(true);
          openGearZoom();
        } else if (dest === 'tunnel') {
          enterTunnelScene(true);
        }
      });
    });

    root.querySelector<HTMLButtonElement>('[data-action="reset"]')?.addEventListener('click', () => {
      unmount();
      mount(root);
    });

    syncPouchIndicator();
    for (const st of portraitStates.values()) renderPortraitDepth(st);
    applyCurtainVisual();
    rafId = window.requestAnimationFrame(tick);
  }

  function unmount(): void {
    window.cancelAnimationFrame(rafId);
    stopAnims();
    for (const fn of cleanups) fn();
    cleanups = [];
    if (rootEl) {
      rootEl.innerHTML = '';
      rootEl = null;
    }
  }

  return {
    id: 'crank-tunnel-s5',
    label: 'Couloirs & Boyau (S5)',
    roomTag: 'Salle 5',
    mount,
    unmount,
  };
}
