import './style.css';
import { animate, createTimeline } from 'animejs';
import { asset } from '../../engine/assets';
import { isEditableTarget } from '../../engine/dom';
import { createCrankTracker } from '../../engine/interactions';
import { motionDuration, prefersReducedMotion } from '../../engine/motion';
import { preloadRoom } from '../../engine/preload';
import type { GameContext, RoomModule } from '../../engine/types';
import { stepPortraitSequence, type PortraitId } from '../../puzzles/portraits';
import { CLOSE_ICON_SRC } from '../../ui/pouch-hud';
import { ROOM6_LAYOUT } from '../room6-cabinet/data';
import {
  ARCH_COUNT,
  ARCH_GAP,
  BEYOND_REST_SCALE,
  CAM_ENTER,
  CAM_STOP,
  CLOTH_ARCH,
  CRANK_TARGET_TURNS,
  FADE_FROM,
  FADE_TO,
  KING_BOX,
  LEDGER_ARCH,
  LOOK_RANGE,
  PORTRAITS,
  S6_PROPS,
  WALL_DEPTH,
} from './data';

type Room5Phase = 'gallery' | 'push' | 'tunnel';

const GALLERY_BG_SRC = asset('salle5/salle5_fond_galerie.webp');
const GALLERY_FG_SRC = asset('salle5/salle5_fg_piliers.webp');
const PORTRAIT_BACK_SRC = asset('salle5/salle5_obj_portrait-dos.webp');
const NICHE_ZOOM_SRC = asset('salle5/salle5_ui_niche-mecanisme.webp');
const NICHE_COLLAPSED_SRC = asset('salle5/salle5_obj_niche-effondree.webp');
const STONE_CHUNK_SRCS = [1, 2, 3, 4, 5, 6].map((i) => asset(`salle5/salle5_fx_eclat-${i}.webp`));
const DUST_CLOUD_SRCS = [1, 2, 3].map((i) => asset(`salle5/salle5_fx_poussiere-${i}.webp`));
const GEAR_SRC = asset('salle5/salle5_obj_engrenage.webp');
const CRANK_ITEM_SRC = asset('salle3/salle3_obj_manivelle.webp');
const CRANK_TOP_SRC = asset('salle5/salle5_obj_manivelle-top.webp');
const TUNNEL_ARCH_SRC = asset('salle5/salle5_obj_arche-boyau.webp');
const CURTAIN_ROD_SRC = asset('salle5/salle5_obj_tenture-barre.webp');
const CURTAIN_LEFT_SRC = asset('salle5/salle5_obj_tenture-gauche.webp');
const CURTAIN_RIGHT_SRC = asset('salle5/salle5_obj_tenture-droite.webp');
const CLOTH_SRC = asset('salle5/salle5_obj_lambeau-bleu.webp');
const LEDGER_SRC = asset('salle5/salle5_obj_livre-comptes.webp');
const S6_BG_SRC = asset('salle6/salle6_fond.webp');

interface PortraitAnimState {
  id: PortraitId;
  slotEl: HTMLElement;
  btnEl: HTMLButtonElement;
  depth: number;
  anim: { pause(): void } | null;
}

function createRoom5(): RoomModule {
  let rootEl: HTMLElement | null = null;
  let rafId = 0;
  let cleanups: Array<() => void> = [];
  let activeAnims: Array<{ pause(): void }> = [];
  let destroyed = false;

  function stopAnims(): void {
    for (const a of activeAnims) a.pause();
    activeAnims = [];
  }

  function mount(root: HTMLElement, ctx: GameContext): void {
    rootEl = root;
    destroyed = false;
    const { store, hud } = ctx;

    const initialState = store.get();
    let crankSolved = store.getFlag('room5.crankSolved');
    let portraitsSolved = store.getFlag('room5.portraitsSolved') || crankSolved;
    let crankEquipped = store.getFlag('room5.crankEquipped') || crankSolved;
    let phase: Room5Phase = crankSolved ? 'tunnel' : 'gallery';
    let pressed: readonly PortraitId[] = portraitsSolved ? ['roi', 'reine', 'prince'] : [];
    let portraitsResetting = false;
    let resetTimer: number | null = null;
    cleanups.push(() => {
      if (resetTimer !== null) {
        window.clearTimeout(resetTimer);
        resetTimer = null;
      }
    });
    let crankZoomOpen = false;
    let crankEquipping = false;

    let tunnelProgress = 0;
    let tunnelTarget = 0;
    let clothCollected = initialState.evidence.includes('lambeau-bleu');
    let ledgerCollected = initialState.evidence.includes('livre-comptes');
    let curtainOpened = store.getFlag('room5.curtainOpened');
    let curtainRatio = curtainOpened ? 1 : 0;
    let cam = 0;
    let camOverride: number | null = null;
    let look = 0;
    let lookTarget = 0;
    let bobAmp = 0;
    let vpX = 0;
    let vpY = 0;
    let panCurrent = 0.5;
    let panTarget = 0.5;

    const crank = createCrankTracker({ targetTurns: CRANK_TARGET_TURNS, minRadiusPx: 22, direction: 1 });

    root.innerHTML = `
      <div class="s5-stage" data-slot="stage">
        <div class="s5-gallery" data-slot="gallery" ${phase === 'tunnel' ? 'hidden' : ''}>
          <div class="s5-pan-bg" data-slot="pan-bg">
            <img class="s5-gal-img" src="${GALLERY_BG_SRC}" alt="Galerie des portraits du château" draggable="false" />
            <div class="s5-wall-hit" data-slot="wall-hit" aria-hidden="true"></div>

            <div class="s5-king-niche" data-slot="king-niche" ${portraitsSolved ? '' : 'hidden'}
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

            ${PORTRAITS.map((p) => {
              if (p.id === 'roi') {
                return `
                <div class="s5-portrait-slot is-king-slot" data-slot-id="roi" style="left:${p.x}%;top:${p.y}%;width:${p.w}%;height:${p.h}%;">
                  <button type="button" class="s5-portrait is-king" data-portrait="roi" aria-label="${p.label}">
                    <span class="s5-king-door" data-slot="king-door">
                      <img class="s5-king-front" src="${p.src}" alt="" draggable="false" />
                      <img class="s5-king-back" src="${PORTRAIT_BACK_SRC}" alt="" draggable="false" aria-hidden="true" />
                    </span>
                  </button>
                </div>`;
              }
              return `
              <div class="s5-portrait-slot" data-slot-id="${p.id}" style="left:${p.x}%;top:${p.y}%;width:${p.w}%;height:${p.h}%;">
                <button type="button" class="s5-portrait" data-portrait="${p.id}" aria-label="${p.label}">
                  <img src="${p.src}" alt="" draggable="false" />
                </button>
              </div>`;
            }).join('')}
          </div>

          <div class="s5-pan-fg" data-slot="pan-fg" aria-hidden="true">
            <img class="s5-gal-img" src="${GALLERY_FG_SRC}" alt="" draggable="false" />
          </div>
          <div class="s5-fx-layer" data-slot="fx-layer" aria-hidden="true"></div>
        </div>

        <div class="s5-gear-modal" data-slot="gear-modal" hidden role="dialog" aria-modal="true" aria-label="Mécanisme à engrenages secret">
          <img class="s5-gear-scene-bg" src="${NICHE_ZOOM_SRC}" alt="Cavité secrète dans le mur de pierre" draggable="false" />
          <button type="button" class="ui-close-btn s5-gear-close" data-action="close-gear" aria-label="Fermer le mécanisme" title="Fermer (Échap)">
            <img src="${CLOSE_ICON_SRC}" alt="" draggable="false" />
          </button>
          <div class="s5-gear-glow" data-slot="gear-glow" aria-hidden="true"></div>

          <div class="s5-gear-alcove${crankEquipped ? ' is-equipped' : ''}" data-slot="gear-alcove">
            <div class="s5-niche-gears">
              <img class="s5-sat-gear is-tl" data-slot="sat-tl" src="${GEAR_SRC}" alt="" draggable="false" />
              <img class="s5-sat-gear is-br" data-slot="sat-br" src="${GEAR_SRC}" alt="" draggable="false" />
              <img class="s5-sat-gear is-tr" data-slot="sat-tr" src="${GEAR_SRC}" alt="" draggable="false" />
              <div class="s5-gear-rotor" data-slot="gear-rotor">
                <img class="s5-gear-img" data-slot="gear-img" src="${GEAR_SRC}" alt="Engrenage principal en bronze" draggable="false" />
                <img class="s5-crank-img" data-slot="crank-img" src="${CRANK_TOP_SRC}" alt="" draggable="false" ${crankEquipped ? '' : 'hidden'} />
              </div>
              <div class="s5-gear-spark" data-slot="gear-spark" aria-hidden="true"></div>
            </div>
          </div>
          <div class="s5-gear-dust-layer" data-slot="gear-dust" aria-hidden="true"></div>
        </div>

        <div class="s5-tunnel" data-slot="tunnel" ${phase === 'tunnel' ? '' : 'hidden'}>
          <div class="s5-tunnel-shade" data-slot="tunnel-shade" aria-hidden="true"></div>
          ${Array.from({ length: ARCH_COUNT }, (_, k) => {
            const last = k === ARCH_COUNT - 1;
            return `
            <div class="s5-arch" data-arch="${k}" style="z-index:${ARCH_COUNT - k}">
              ${
                last
                  ? `<div class="s5-beyond" style="background-image:url('${S6_BG_SRC}')"></div>
                     <div class="s5-beyond-art" data-slot="beyond-art">
                       <img src="${S6_BG_SRC}" alt="" draggable="false" />
                       ${S6_PROPS.map(([key, file]) => {
                         const b = ROOM6_LAYOUT[key];
                         return `<img class="s5-beyond-prop" src="${asset(`salle6/${file}.webp`)}" alt="" draggable="false" style="left:${b.x}%;top:${b.y}%;width:${b.w}%;height:${b.h}%" />`;
                       }).join('')}
                     </div>`
                  : '<div class="s5-fog"></div>'
              }
              <img class="s5-arch-art" src="${TUNNEL_ARCH_SRC}" alt="" draggable="false" />
              ${
                k === CLOTH_ARCH
                  ? `<button type="button" class="s5-tunnel-item is-cloth" data-collect="cloth" data-arch-item="${k}" ${clothCollected ? 'hidden' : ''} disabled aria-label="Ramasser le lambeau de tissu bleu roi (preuve)">
                       <img src="${CLOTH_SRC}" alt="" draggable="false" /></button>`
                  : ''
              }
              ${
                k === LEDGER_ARCH
                  ? `<button type="button" class="s5-tunnel-item is-ledger" data-collect="ledger" data-arch-item="${k}" ${ledgerCollected ? 'hidden' : ''} disabled aria-label="Ramasser le livre de comptes falsifié (preuve)">
                       <img src="${LEDGER_SRC}" alt="" draggable="false" /></button>`
                  : ''
              }
              ${
                last
                  ? `<div class="s5-curtain" data-slot="curtain" role="button" tabindex="-1" aria-label="Tenture brodée : glisse-la de côté pour l’écarter (ou Entrée)">
                       <img class="s5-curtain-rod" src="${CURTAIN_ROD_SRC}" alt="" draggable="false" />
                       <img class="s5-curtain-half is-left" data-slot="curtain-l" src="${CURTAIN_LEFT_SRC}" alt="" draggable="false" />
                       <img class="s5-curtain-half is-right" data-slot="curtain-r" src="${CURTAIN_RIGHT_SRC}" alt="" draggable="false" />
                     </div>
                     <button type="button" class="s5-enter" data-action="enter-s6" hidden aria-label="Entrer dans le cabinet du Chambellan (Salle 6)"><span>Entrer dans le cabinet</span></button>`
                  : ''
              }
            </div>`;
          }).join('')}

          <div class="s5-tunnel-nav" data-slot="tunnel-nav">
            <button type="button" class="s5-step-btn" data-step="0.16" aria-label="Avancer dans le boyau">↑</button>
            <button type="button" class="s5-step-btn" data-step="-0.16" aria-label="Reculer dans le boyau">↓</button>
          </div>
        </div>

        <img class="s5-flying-item" data-slot="flying-item" alt="" draggable="false" hidden />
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
    [NICHE_COLLAPSED_SRC, ...STONE_CHUNK_SRCS, ...DUST_CLOUD_SRCS].forEach((src) => {
      new Image().src = src;
    });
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
    const tunnelShadeEl = $('tunnel-shade');
    const curtainLEl = $('curtain-l');
    const curtainREl = $('curtain-r');
    const beyondArtEl = $('beyond-art');
    const tunnelExitBtn = root.querySelector<HTMLButtonElement>('[data-action="enter-s6"]');
    const clothBtn = root.querySelector<HTMLButtonElement>('[data-collect="cloth"]');
    const ledgerBtn = root.querySelector<HTMLButtonElement>('[data-collect="ledger"]');
    const flyingItemEl = $<HTMLImageElement>('flying-item');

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

    hud.setRoomHooks({
      canOpenOverlays: () => !crankZoomOpen && phase !== 'push',
    });

    function syncPouchIndicator(): void {
      const hasCrank = store.get().inventory.includes('manivelle') && !crankEquipped;
      hud.pouch.setHighlight(hasCrank && portraitsSolved, hasCrank ? 'Manivelle en bronze dans la bourse' : 'Ouvrir le sac du Bouffon');
    }
    cleanups.push(store.subscribe(syncPouchIndicator));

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

      activeAnims.push(
        animate(prog, {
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
            if (!destroyed) options.onArrive();
          },
        }),
      );
    }

    function getStageCenterOf(el: Element): { x: number; y: number } {
      const sr = stageEl.getBoundingClientRect();
      const er = el.getBoundingClientRect();
      return { x: er.left - sr.left + er.width * 0.5, y: er.top - sr.top + er.height * 0.5 };
    }

    function renderPortraitDepth(st: PortraitAnimState): void {
      if (st.id === 'roi' && portraitsSolved) return;
      const d = st.depth;
      st.slotEl.classList.toggle('is-recessed', d > 0.04);
      st.btnEl.classList.toggle('is-pressed', d > 0.5);
      const scale = 1.06 - d * 0.13;
      const holeParallaxPx = (panCurrent - 0.5) * 3.5 * d;
      st.btnEl.style.transform = `translate3d(${holeParallaxPx.toFixed(2)}px, 0, 0) scale(${scale.toFixed(3)})`;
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
        activeAnims.push(
          animate(puff, {
            y: [0, 26 + Math.random() * 28],
            x: [0, (Math.random() - 0.5) * 28],
            scale: [0.5, 1.4],
            opacity: [0.85, 0],
            duration: motionDuration(520 + Math.random() * 260),
            ease: 'outQuad',
            onComplete: () => puff.remove(),
          }),
        );
      }
    }

    wallHitEl.addEventListener('click', (e) => {
      if (portraitsSolved || crankZoomOpen) return;
      const rect = panBgEl.getBoundingClientRect();
      const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
      if (relX >= 0.19 && relX <= 0.81) {
        ctx.audio.playSfx('frappe-creux');
        spawnDustAt(e.clientX, e.clientY);
        hud.notify('Toc, toc… Ça sonne creux derrière le mur des portraits ! Des grains de poussière tombent.');
      } else {
        ctx.audio.playSfx('frappe-plein');
        hud.notify('Toc. Ici c’est de la pierre pleine.');
      }
    });

    function openKingSecretDoor(instant = false): void {
      portraitsSolved = true;
      store.setFlag('room5.portraitsSolved', true);
      if (store.consumeItem('billet-chiffre')) {
        hud.pouch.jigglePouch('out');
      }
      pressed = ['roi', 'reine', 'prince'];
      for (const st of portraitStates.values()) {
        st.btnEl.classList.add('is-done');
        if (st.id === 'reine' || st.id === 'prince') {
          animatePortraitDepth(st, 1, instant ? 0 : 220);
        }
      }

      kingState.anim?.pause();
      kingState.depth = 0;
      kingState.slotEl.classList.remove('is-recessed');
      kingState.slotEl.classList.add('is-door-open');
      kingState.btnEl.classList.remove('is-pressed');
      kingState.btnEl.style.transform = 'scale(1.06)';
      kingState.btnEl.style.pointerEvents = 'none';

      kingNicheEl.hidden = false;
      panTarget = 0.5;
      syncPouchIndicator();

      if (instant || prefersReducedMotion()) {
        kingDoorEl.style.transform = 'rotateY(-118deg)';
      } else {
        const hinge = { deg: 0 };
        activeAnims.push(
          animate(hinge, {
            deg: -118,
            duration: motionDuration(780),
            ease: 'outBack',
            onUpdate: () => {
              kingDoorEl.style.transform = `rotateY(${hinge.deg.toFixed(1)}deg)`;
            },
          }),
        );
      }

      if (!instant) {
        ctx.audio.playSfx('grincement');
        hud.notify('CLAC ! Le portrait du Roi pivote et dévoile un mécanisme d’engrenages. Clique dessus !', 'ok');
      }
    }

    for (const st of portraitStates.values()) {
      st.btnEl.addEventListener('click', () => {
        if (portraitsSolved || portraitsResetting || crankZoomOpen) return;
        if (pressed.includes(st.id)) return;

        const res = stepPortraitSequence(pressed, st.id);
        pressed = res.pressed;

        if (res.status === 'reset') {
          store.recordError();
          ctx.audio.playSfx('erreur');
          portraitsResetting = true;
          animatePortraitDepth(st, 1, 200);
          hud.notify('Clac… mauvaise combinaison : les portraits reviennent en place.', 'err');
          resetTimer = window.setTimeout(() => {
            resetTimer = null;
            if (destroyed) return;
            portraitsResetting = false;
            for (const other of portraitStates.values()) {
              if (other.depth > 0.01) animatePortraitDepth(other, 0, 260);
            }
          }, motionDuration(460));
        } else if (res.status === 'solved') {
          animatePortraitDepth(st, 1, 180);
          openKingSecretDoor(false);
        } else {
          ctx.audio.playSfx('claquement');
          animatePortraitDepth(st, 1, 220);
          hud.notify(`Déclic (${pressed.length}/3) : le portrait s’enfonce dans la niche…`);
        }
      });
    }

    function spawnGearLintelDust(intensity: number): void {
      if (prefersReducedMotion()) return;
      const sr = stageEl.getBoundingClientRect();
      const curve = intensity * intensity;
      const dustCount = 2 + Math.round(curve * 10);
      for (let i = 0; i < dustCount; i += 1) {
        const puff = document.createElement('span');
        puff.className = 's5-dust-puff';
        puff.style.left = `${(sr.width * (0.24 + Math.random() * 0.52)).toFixed(1)}px`;
        puff.style.top = `${(sr.height * (0.12 + Math.random() * 0.14)).toFixed(1)}px`;
        gearDustEl.appendChild(puff);
        activeAnims.push(
          animate(puff, {
            y: [0, 55 + Math.random() * (85 + curve * 165)],
            x: [0, (Math.random() - 0.5) * (18 + curve * 42)],
            scale: [0.45 + curve * 0.6, 1.2 + curve * 1.4],
            opacity: [0.35 + curve * 0.6, 0],
            duration: motionDuration(520 + Math.random() * 340),
            ease: 'inQuad',
            onComplete: () => puff.remove(),
          }),
        );
      }

      if (intensity > 0.4) {
        const pNorm = (intensity - 0.4) / 0.6;
        const pebbleCount = 1 + Math.round(pNorm * pNorm * 6);
        for (let i = 0; i < pebbleCount; i += 1) {
          const pebble = document.createElement('span');
          pebble.className = 's5-pebble';
          pebble.style.left = `${(sr.width * (0.22 + Math.random() * 0.56)).toFixed(1)}px`;
          pebble.style.top = `${(sr.height * (0.1 + Math.random() * 0.12)).toFixed(1)}px`;
          gearDustEl.appendChild(pebble);
          activeAnims.push(
            animate(pebble, {
              y: [0, sr.height * (0.45 + Math.random() * 0.42)],
              x: [0, (Math.random() - 0.5) * (28 + pNorm * 45)],
              rotate: [0, (Math.random() - 0.5) * 460],
              opacity: [1, 1, 0],
              duration: motionDuration(500 + Math.random() * 240),
              ease: 'inQuad',
              onComplete: () => pebble.remove(),
            }),
          );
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

      const p3 = snap.progress * snap.progress * snap.progress;
      gearGlowEl.style.opacity = Math.min(0.85, snap.progress * 0.12 + p3 * 0.78).toFixed(2);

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
      activeAnims.push(animate(gearModalEl, { opacity: [0, 1], duration: motionDuration(220), ease: 'outQuad' }));
      hud.notify(
        crankEquipped
          ? 'Fais tourner la manivelle dans le sens horaire pour faire céder le mur secret !'
          : 'Un axe carré attend au centre… Clique sur l’engrenage pour y emboîter ta manivelle en bronze !',
      );
    }

    function closeGearZoom(): void {
      if (crankEquipping) return;
      crankZoomOpen = false;
      gearModalEl.hidden = true;
    }

    function equipCrankFromPouch(): void {
      if (crankEquipped || crankEquipping) return;
      if (!store.get().inventory.includes('manivelle')) {
        hud.notify('Hmm… on dirait qu’il te manque une manivelle pour faire tourner ce mécanisme !', 'err');
        return;
      }
      crankEquipping = true;
      store.consumeItem('manivelle');
      store.setFlag('room5.crankEquipped', true);
      syncPouchIndicator();
      hud.pouch.jigglePouch('out');

      const fromPt = hud.pouch.getBagCenterInScene();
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

          activeAnims.push(
            animate(gearSparkEl, { opacity: [0, 0.95, 0], scale: [0.3, 1.35, 1.6], duration: motionDuration(360), ease: 'outQuad' }),
            animate(gearAlcoveEl, { scale: [1, 1.03, 1], duration: motionDuration(200), ease: 'outQuad' }),
          );
          hud.notify('La manivelle s’emboîte ! Tourne-la en cercle dans le sens horaire.', 'ok');
        },
      });
    }

    function collapseNiche(): void {
      kingNicheEl.style.backgroundImage = `url('${NICHE_COLLAPSED_SRC}')`;
      kingNicheEl.classList.add('is-collapsed');
      const sr = stageEl.getBoundingClientRect();
      const r = kingNicheEl.getBoundingClientRect();
      const x0 = r.left - sr.left;
      const y0 = r.top - sr.top;
      const spawn = (src: string, cls: string, size: number, fx: number, fy: number): HTMLImageElement => {
        const img = document.createElement('img');
        img.src = src;
        img.alt = '';
        img.className = cls;
        img.style.width = `${size.toFixed(1)}px`;
        img.style.left = `${(x0 + r.width * fx - size / 2).toFixed(1)}px`;
        img.style.top = `${(y0 + r.height * fy - size / 2).toFixed(1)}px`;
        fxLayerEl.appendChild(img);
        return img;
      };
      DUST_CLOUD_SRCS.forEach((src, i) => {
        const cloud = spawn(src, 's5-dust-cloud', r.width * (0.7 + i * 0.25), 0.3 + i * 0.2, 0.55 + (i % 2) * 0.12);
        activeAnims.push(
          animate(cloud, {
            scale: [0.35, 1.25 + i * 0.15],
            y: [0, -r.height * 0.08],
            opacity: [{ from: 0, to: 0.95, duration: 140 }, { to: 0, duration: 1500, ease: 'inQuad' }],
            delay: i * 90,
            duration: 1640,
            ease: 'outQuad',
            onComplete: () => cloud.remove(),
          }),
        );
      });
      STONE_CHUNK_SRCS.forEach((src, i) => {
        const fx = 0.22 + (i / (STONE_CHUNK_SRCS.length - 1)) * 0.56;
        const chunk = spawn(src, 's5-stone-chunk', r.width * (0.16 + Math.random() * 0.1), fx, 0.36 + Math.random() * 0.08);
        const spin = (Math.random() < 0.5 ? -1 : 1) * (90 + Math.random() * 220);
        activeAnims.push(
          animate(chunk, {
            x: [0, (fx - 0.5) * r.width * (0.9 + Math.random() * 0.6)],
            y: [0, r.height * (0.85 + Math.random() * 0.5)],
            rotate: [0, spin],
            scale: [0.8, 1.15],
            opacity: [{ from: 1, to: 1, duration: 600 }, { to: 0, duration: 300 }],
            delay: Math.random() * 160,
            duration: 900,
            ease: 'inQuad',
            onComplete: () => chunk.remove(),
          }),
        );
      });
    }

    function cutNicheHole(): void {
      const img = panBgEl.querySelector<HTMLElement>('.s5-gal-img');
      if (!img) return;
      const w = img.clientWidth;
      const h = img.clientHeight;
      const x = ((KING_BOX.x + KING_BOX.w * 0.06) / 100) * w;
      const y = ((KING_BOX.y + KING_BOX.h * 0.05) / 100) * h;
      const hw = ((KING_BOX.w * 0.88) / 100) * w;
      const hh = ((KING_BOX.h * 0.9) / 100) * h;
      img.style.clipPath = `path(evenodd, "M0 0H${w}V${h}H0Z M${x.toFixed(1)} ${y.toFixed(1)}h${hw.toFixed(1)}v${hh.toFixed(1)}h${(-hw).toFixed(1)}Z")`;
    }

    function enterTunnelScene(instant = false): void {
      crankSolved = true;
      store.setFlag('room5.crankSolved', true);
      crankZoomOpen = false;
      gearModalEl.hidden = true;
      preloadRoom('room6');

      const startTunnel = (): void => {
        if (destroyed) return;
        phase = 'tunnel';
        galleryEl.hidden = true;
        galleryEl.style.transform = '';
        stageEl.classList.remove('is-pushing');
        tunnelEl.hidden = false;
        tunnelShadeEl.style.opacity = '0';
        vpX = 0;
        vpY = 0;
        cam = 0;
        tunnelProgress = 0;
        tunnelTarget = 0;
        renderTunnel();
        hud.notify('Passage ouvert ! Avance dans le boyau (molette ou ↑/↓) et récupère les 2 preuves.', 'ok', 5500);
      };

      if (instant || prefersReducedMotion()) {
        startTunnel();
        return;
      }

      phase = 'push';
      panCurrent = 0.5;
      panTarget = 0.5;
      applyGalleryPan();
      const sr = stageEl.getBoundingClientRect();
      const nr = kingNicheEl.getBoundingClientRect();
      const nx = nr.left - sr.left + nr.width / 2;
      const ny = nr.top - sr.top + nr.height / 2;
      const cx = sr.width / 2;
      const cy = sr.height / 2;
      cutNicheHole();
      galleryEl.style.transformOrigin = `${nx.toFixed(1)}px ${ny.toFixed(1)}px`;
      stageEl.classList.add('is-pushing');
      tunnelEl.hidden = false;

      const c0 = WALL_DEPTH - 1;
      const prog = { c: c0 };
      const place = (): void => {
        cam = prog.c;
        const u = (cam - c0) / -c0;
        const s = 1 / (WALL_DEPTH - cam);
        galleryEl.style.transform = `translate3d(${((cx - nx) * u).toFixed(1)}px, ${((cy - ny) * u).toFixed(1)}px, 0) scale(${s.toFixed(4)})`;
        vpX = (nx - cx) * (1 - u);
        vpY = (ny - cy) * (1 - u);
        tunnelShadeEl.style.opacity = (0.85 * (1 - u) ** 1.5).toFixed(3);
        renderTunnel();
      };
      place();

      hud.notify('GRONDEMENT DE PIERRE ! Le fond de la niche s’effondre…', 'ok');
      const crumble = window.setInterval(() => {
        if (destroyed) return;
        const r = kingNicheEl.getBoundingClientRect();
        spawnDustAt(r.left + r.width * (0.15 + Math.random() * 0.7), r.top + r.height * (0.05 + Math.random() * 0.2));
      }, 120);
      cleanups.push(() => window.clearInterval(crumble));

      const tl = createTimeline();
      tl.add(stageEl, { x: [0, -6, 6, -4, 4, -2, 0], y: [0, 3, -3, 2, -1, 0], duration: 700, ease: 'inOutSine' })
        .call(collapseNiche, 300)
        .add(kingNicheEl, { opacity: [1, 0], duration: 700, ease: 'inQuad' }, 3000)
        .add(panFgEl, { opacity: [1, 0], duration: 900, ease: 'inQuad' }, 1300)
        .add(
          prog,
          {
            c: 0,
            duration: 2600,
            ease: 'inOutSine',
            onBegin: () => {
              window.clearInterval(crumble);
              hud.notify('Tu te glisses dans le boyau secret…', 'ok');
            },
            onUpdate: place,
            onComplete: startTunnel,
          },
          1100,
        );
      activeAnims.push(tl);
    }

    root.querySelector<HTMLButtonElement>('[data-action="open-gear"]')?.addEventListener('click', openGearZoom);
    root.querySelector<HTMLButtonElement>('[data-action="close-gear"]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      closeGearZoom();
    });
    gearModalEl.addEventListener('click', (e) => {
      if (e.target === gearModalEl || (e.target as HTMLElement).classList.contains('s5-gear-scene-bg')) closeGearZoom();
    });

    let crankPointerId: number | null = null;
    const getRotorCenter = () => {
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
        const p = snap.progress;
        const j = 0.4 + p * p * p * 8.5;
        gearModalEl.style.translate = `${((Math.random() - 0.5) * j).toFixed(1)}px ${((Math.random() - 0.5) * j).toFixed(1)}px`;
      }

      if (snap.completed) {
        crankPointerId = null;
        if (gearAlcoveEl.hasPointerCapture(e.pointerId)) gearAlcoveEl.releasePointerCapture(e.pointerId);
        gearAlcoveEl.classList.remove('is-turning');
        gearModalEl.style.translate = '';
        crank.end();
        ctx.audio.playSfx('grincement');
        enterTunnelScene(false);
      }
    };

    const onGearUp = (e: PointerEvent): void => {
      if (e.pointerId !== crankPointerId) return;
      crankPointerId = null;
      if (gearAlcoveEl.hasPointerCapture(e.pointerId)) gearAlcoveEl.releasePointerCapture(e.pointerId);
      gearAlcoveEl.classList.remove('is-turning');
      gearModalEl.style.translate = '';
      crank.end();
    };

    gearAlcoveEl.addEventListener('pointerdown', onGearDown);
    gearAlcoveEl.addEventListener('pointermove', onGearMove);
    gearAlcoveEl.addEventListener('pointerup', onGearUp);
    gearAlcoveEl.addEventListener('pointercancel', onGearUp);
    cleanups.push(
      () => gearAlcoveEl.removeEventListener('pointerdown', onGearDown),
      () => gearAlcoveEl.removeEventListener('pointermove', onGearMove),
      () => gearAlcoveEl.removeEventListener('pointerup', onGearUp),
      () => gearAlcoveEl.removeEventListener('pointercancel', onGearUp),
    );

    const archScale = (k: number): number => {
      const d = 1 + k * ARCH_GAP - cam;
      return d > 0.05 ? 1 / d : Infinity;
    };

    function renderTunnel(): void {
      const w = stageEl.clientWidth;
      const h = stageEl.clientHeight;
      const bob = Math.sin((cam / ARCH_GAP) * Math.PI * 2) * 0.006 * bobAmp;
      archEls.forEach((el, k) => {
        const s = archScale(k);
        const op = s >= FADE_TO ? 0 : s <= FADE_FROM ? 1 : (FADE_TO - s) / (FADE_TO - FADE_FROM);
        el.style.visibility = op > 0 ? 'visible' : 'hidden';
        if (op <= 0) return;
        el.style.opacity = op.toFixed(3);
        const x = vpX - look * LOOK_RANGE * s * w;
        const y = vpY + bob * s * h;
        el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${s.toFixed(4)})`;
      });

      for (const btn of itemEls) {
        const s = archScale(Number(btn.dataset.archItem));
        btn.disabled = camOverride !== null || s < 0.7 || s > 1.65;
      }

      const atCurtain = cam >= CAM_STOP - 0.03 && camOverride === null;
      curtainEl.classList.toggle('is-interactive', atCurtain && !curtainOpened);
      curtainEl.tabIndex = atCurtain && !curtainOpened ? 0 : -1;
      if (tunnelExitBtn) tunnelExitBtn.hidden = !curtainOpened || !atCurtain || camOverride !== null;
    }

    function applyCurtainVisual(): void {
      const gather = 1 - curtainRatio * 0.8;
      const sway = curtainRatio * 3;
      curtainLEl.style.transform = `scaleX(${gather.toFixed(3)}) skewY(${(-sway).toFixed(2)}deg)`;
      curtainREl.style.transform = `scaleX(${gather.toFixed(3)}) skewY(${sway.toFixed(2)}deg)`;
    }

    function animateCurtainTo(target: number, durationMs: number, ease: string, onDone?: () => void): void {
      const prog = { r: curtainRatio };
      activeAnims.push(
        animate(prog, {
          r: target,
          duration: motionDuration(durationMs),
          ease,
          onUpdate: () => {
            curtainRatio = prog.r;
            applyCurtainVisual();
          },
          onComplete: () => {
            if (!destroyed) onDone?.();
          },
        }),
      );
    }

    function openCurtain(): void {
      if (curtainOpened) return;
      curtainOpened = true;
      store.setFlag('room5.curtainOpened', true);
      curtainEl.classList.remove('is-interactive');
      animateCurtainTo(1, 700, 'outQuart', () => {
        renderTunnel();
        tunnelExitBtn?.focus();
        const missing = [!clothCollected ? 'le lambeau bleu' : '', !ledgerCollected ? 'le livre de comptes' : ''].filter(Boolean);
        hud.notify(
          missing.length > 0
            ? `La tenture s’écarte sur le cabinet. Recule pour ramasser ${missing.join(' et ')} avant d’entrer !`
            : 'La tenture s’écarte sur le cabinet du Chambellan. Clique pour entrer !',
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

      const fromRect = btn.getBoundingClientRect();
      btn.hidden = true;
      ctx.audio.playSfx('ramasser');
      hud.pouch.flyToPouch({ fromEl: fromRect, src, entryId: which === 'cloth' ? 'lambeau-bleu' : 'livre-comptes' });

      hud.notify(
        which === 'cloth'
          ? 'Lambeau de tissu bleu roi récupéré (preuve) ! Cette couleur rappelle la cape du Chambellan…'
          : 'Livre de comptes falsifié récupéré (preuve) ! De la poudre d’or brille entre ses pages…',
        'ok',
      );
    }

    clothBtn?.addEventListener('click', () => collectTunnelProof('cloth'));
    ledgerBtn?.addEventListener('click', () => collectTunnelProof('ledger'));

    function stepTunnel(delta: number): void {
      if (camOverride !== null) return;
      tunnelTarget = Math.max(0, Math.min(1, tunnelTarget + delta));
      if (tunnelTarget >= 0.97 && !curtainOpened) {
        hud.notify('Une lourde tenture brodée ferme le boyau. Glisse-la de côté pour l’écarter.');
      }
    }

    const onTunnelWheel = (e: WheelEvent): void => {
      if (phase !== 'tunnel' || hud.isAnyOverlayOpen() || e.deltaY === 0) return;
      e.preventDefault();
      const step = Math.max(-0.08, Math.min(0.08, e.deltaY * 0.0007));
      stepTunnel(step);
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
          curtainRatio = 0.12;
          applyCurtainVisual();
          animateCurtainTo(0, 650, 'outElastic(1, .4)');
          hud.notify('La tenture est lourde : glisse-la de côté pour l’écarter.');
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
    cleanups.push(
      () => curtainEl.removeEventListener('pointerdown', onCurtainDown),
      () => curtainEl.removeEventListener('pointermove', onCurtainMove),
      () => curtainEl.removeEventListener('pointerup', onCurtainUp),
      () => curtainEl.removeEventListener('pointercancel', onCurtainUp),
    );

    function enterCabinet(): void {
      if (!curtainOpened || camOverride !== null) return;
      // Anti-softlock : les deux preuves du boyau sont indispensables au verdict final (Salle 7)
      const ev = store.get().evidence;
      const missing: string[] = [];
      if (!ev.includes('lambeau-bleu')) missing.push('le lambeau bleu roi');
      if (!ev.includes('livre-comptes')) missing.push('le livre de comptes falsifié');
      if (missing.length > 0) {
        hud.notify(`Psst ! Tu devrais reculer dans le boyau pour ramasser ${missing.join(' et ')} avant d’entrer !`, 'err', 5400);
        return;
      }

      camOverride = cam;
      const prog = { c: cam, k: BEYOND_REST_SCALE, look };
      lookTarget = 0;
      activeAnims.push(
        animate(prog, {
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
            if (destroyed) return;
            void ctx.goTo('room6', { kind: 'instant' }).then(() => {
              if (destroyed) return;
              camOverride = null;
              beyondArtEl.style.transform = '';
              renderTunnel();
            });
          },
        }),
      );
      hud.notify('Tu te glisses dans le cabinet du Chambellan…', 'ok', 1700);
    }

    tunnelExitBtn?.addEventListener('click', enterCabinet);

    const onStagePointerMove = (e: PointerEvent): void => {
      if (crankZoomOpen || hud.isAnyOverlayOpen()) return;
      const r = stageEl.getBoundingClientRect();
      const raw = Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(1, r.width)));
      if (phase === 'tunnel') {
        if (camOverride === null) lookTarget = raw - 0.5;
        return;
      }
      panTarget = raw * raw * (3 - 2 * raw);
    };
    stageEl.addEventListener('pointermove', onStagePointerMove);
    cleanups.push(() => stageEl.removeEventListener('pointermove', onStagePointerMove));

    const onKeyDown = (e: KeyboardEvent): void => {
      if (isEditableTarget(e.target) || hud.isAnyOverlayOpen()) return;
      if (e.key === 'Escape' && crankZoomOpen) {
        e.preventDefault();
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

    function applyGalleryPan(): void {
      const stageW = stageEl.clientWidth;
      const bgOverflow = Math.max(0, panBgEl.clientWidth - stageW);
      const fgOverflow = Math.max(0, panFgEl.clientWidth - stageW);
      panBgEl.style.transform = `translate3d(${(-panCurrent * bgOverflow).toFixed(1)}px, 0, 0)`;
      panFgEl.style.transform = `translate3d(${(-panCurrent * fgOverflow).toFixed(1)}px, 0, 0)`;
      for (const st of portraitStates.values()) {
        if (st.depth > 0.01) renderPortraitDepth(st);
      }
      if (portraitsSolved) {
        nicheCavityEl.style.transform = `translate3d(${((panCurrent - 0.5) * 5).toFixed(1)}px, 0, 0)`;
      }
    }

    let lastNow = performance.now();
    function tick(now: number): void {
      if (destroyed) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;

      if (phase === 'gallery') {
        panCurrent += (panTarget - panCurrent) * (1 - Math.exp(-3.2 * dt));
        applyGalleryPan();
      } else if (phase === 'tunnel') {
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

    if (portraitsSolved && !crankSolved) {
      openKingSecretDoor(true);
    }
    if (phase === 'tunnel') {
      preloadRoom('room6');
      renderTunnel();
    }
    syncPouchIndicator();
    for (const st of portraitStates.values()) renderPortraitDepth(st);
    applyCurtainVisual();
    rafId = window.requestAnimationFrame(tick);

    if (phase === 'tunnel') {
      hud.notify('Dans le boyau secret : avance (molette ou ↑/↓), récupère les 2 preuves puis écarte la tenture.');
    } else if (portraitsSolved) {
      hud.notify('Le mécanisme d’engrenages est découvert derrière le Roi. Clique dessus !');
    } else {
      hud.notify('Galerie des portraits : relis ton billet déchiffré dans ta bourse et clique sur les 3 bons portraits.');
    }
  }

  function unmount(): void {
    destroyed = true;
    window.cancelAnimationFrame(rafId);
    stopAnims();
    for (const fn of cleanups) fn();
    cleanups = [];
    if (rootEl) {
      rootEl.innerHTML = '';
      rootEl = null;
    }
  }

  return { id: 'room5', mount, unmount };
}

export const room5 = createRoom5();
