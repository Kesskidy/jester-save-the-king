import './style.css';
import { animate, createTimeline } from 'animejs';
import { asset, ensureGameFonts } from '../../engine/assets';
import {
  createChainCanvasRenderer,
  createChainInstance,
  getChainMaxLength,
  resetChainGeometry,
  type ChainCanvasRenderer,
  type ChainInstance,
  type ChainSpriteSet,
} from '../../engine/chain';
import { boxStyle, isEditableTarget } from '../../engine/dom';
import { motionDuration } from '../../engine/motion';
import type { GameContext, RoomModule, ShieldId } from '../../engine/types';
import { checkSeating } from '../../puzzles/seating';
import {
  CHEST_BOX_PCT,
  DUMMY_CLUE_LINES,
  EXIT_ARCH_PCT,
  INITIAL_ORDER,
  LEVER_POS_PCT,
  LOOT_LABELS,
  ROOM3_BOUNDS,
  SEAL_CHAINS_PCT,
  SHIELD_META,
  SNAP_MARGIN_X_RATIO,
  SNAP_MARGIN_Y_RATIO,
  SOLVED_SLOTS,
  WALL_SLOTS_PCT,
} from './data';

interface ShieldBody {
  id: ShieldId;
  el: HTMLElement;
  chain: ChainInstance;
  chestAnchorRatio: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rotation: number;
  slotIndex: number | null;
  dragging: boolean;
  floorZ: number;
  glideAnim: { pause(): void } | null;
}

function createRoom3(): RoomModule {
  let backChainsRenderer: ChainCanvasRenderer | null = null;
  let sealChainsRenderer: ChainCanvasRenderer | null = null;
  let rootEl: HTMLElement | null = null;
  let physicsRafId = 0;
  let activeTimelines: Array<{ pause(): void }> = [];
  let cleanups: Array<() => void> = [];
  let destroyed = false;

  function stopAnimations(): void {
    for (const tl of activeTimelines) tl.pause();
    activeTimelines = [];
  }

  function mount(root: HTMLElement, ctx: GameContext): void {
    ensureGameFonts();
    rootEl = root;
    destroyed = false;
    const { store, hud } = ctx;

    const initialState = store.get();
    const slots: Array<ShieldId | null> = [null, null, null, null];
    const bodies = new Map<ShieldId, ShieldBody>();

    let solved = store.getFlag('room3.solved');
    let chestUnlocked = solved;
    let chestLooted = store.getFlag('room3.chestOpen');
    let doorUnlocked = store.getFlag('room3.doorUnlocked');
    let floorZCounter = 20;

    let heaumeFallen = store.getFlag('room3.heaumeFallen') || solved;
    let heaumeAngle = 0;
    let heaumeVel = 0;
    let heaumeEnergy = 0;
    let leverDown = solved;
    let leverResetTimer: number | null = null;
    cleanups.push(() => {
      if (leverResetTimer !== null) {
        window.clearTimeout(leverResetTimer);
        leverResetTimer = null;
      }
    });

    let dummyAngle = 0;
    let dummyVel = 0;
    let dummyNoteDropped = store.getFlag('room3.dummyDropped');

    const collectedLoot = new Set<string>();
    if (initialState.inventory.includes('manivelle') || store.getFlag('room3.lootManivelle')) collectedLoot.add('manivelle');
    if (initialState.inventory.includes('cle-cachots') || doorUnlocked || store.getFlag('room3.lootCle')) collectedLoot.add('cle-cachots');
    if (initialState.evidence.includes('registre-rondes') || store.getFlag('room3.lootRegistre')) collectedLoot.add('registre-rondes');

    const LEVER_UP_SRC = asset('salle3/salle3_obj_levier-haut.webp');
    const LEVER_DOWN_SRC = asset('salle3/salle3_obj_levier-bas.webp');
    const CHEST_CLOSED_SRC = asset('salle3/salle3_obj_coffre-connetable.webp');
    const CHEST_OPEN_BACK_SRC = asset('salle3/salle3_obj_coffre-connetable_ouvert-back.webp');
    const CHEST_OPEN_FRONT_SRC = asset('salle3/salle3_obj_coffre-connetable_ouvert-front.webp');
    const MANIVELLE_SRC = asset('salle3/salle3_obj_manivelle.webp');
    const CLE_CACHOTS_SRC = asset('salle3/salle3_obj_cle-cachots.webp');
    const REGISTRE_RONDES_SRC = asset('salle3/salle3_obj_registre-rondes.webp');
    const PAPER_BALL_SRC = asset('salle3/salle3_obj_boule-papier.webp');
    const PAPER_SHEET_SRC = asset('salle3/salle3_ui_papier-froisse.webp');

    root.innerHTML = `
      <div class="s3-arena" data-slot="arena">
        <img src="${asset('salle3/salle3_fond.webp')}" alt="Salle des armes" draggable="false"
             style="position:absolute;inset:0;width:100%;height:100%;object-fit:fill;display:block;pointer-events:none;z-index:0;" />

        <canvas data-slot="canvas" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:2;"></canvas>

        <div data-slot="wall-slots" style="position:absolute;inset:0;z-index:3;pointer-events:none;">
          ${WALL_SLOTS_PCT.map(
            (s, i) => `
            <div data-slot-index="${i}"
                 style="position:absolute;left:${s.cx - s.w / 2}%;top:${s.cy - s.h / 2}%;width:${s.w}%;height:${s.h}%;">
            </div>`,
          ).join('')}
        </div>

        <button type="button" class="s3-lever${solved ? ' is-done' : ''}" data-slot="lever-btn" tabindex="${heaumeFallen && !solved ? '0' : '-1'}" aria-label="Actionner le levier mural"
                style="left:${LEVER_POS_PCT.x}%;top:${LEVER_POS_PCT.y}%;height:${LEVER_POS_PCT.height}%;aspect-ratio:146 / 360;">
          <img data-slot="lever-img" src="${leverDown ? LEVER_DOWN_SRC : LEVER_UP_SRC}" alt="" draggable="false" />
        </button>

        <!-- Arche en pierre droite → accès aux cachots (Salle 4) -->
        <button type="button" class="s3-exit-arch${doorUnlocked || collectedLoot.size === 3 ? ' is-ready' : ''}" data-slot="exit-arch"
                aria-label="Arche vers les cachots" style="${boxStyle(EXIT_ARCH_PCT)}"></button>

        <div data-slot="shields-layer" style="position:absolute;inset:0;z-index:6;pointer-events:none;"></div>

        <button type="button" class="s3-gag-hit${chestLooted ? ' is-done' : chestUnlocked ? ' is-priority' : ''}" data-gag="chest" aria-label="Coffre du Connétable"
                style="${boxStyle(CHEST_BOX_PCT)};${chestLooted ? 'pointer-events:none;' : ''}"></button>
        <img class="s3-chest-img" data-slot="chest-img" src="${CHEST_CLOSED_SRC}" alt="" draggable="false" ${chestLooted ? 'hidden' : ''} style="transform-origin:50% 77%;" />
        <img class="s3-chest-img" data-slot="chest-open-back" src="${CHEST_OPEN_BACK_SRC}" alt="" draggable="false" ${chestLooted ? '' : 'hidden'} style="transform-origin:50% 77%;" />

        <div class="s3-chest-loot" data-slot="chest-loot" ${chestLooted ? '' : 'hidden'}>
          <button type="button" class="s3-loot-item s3-loot-manivelle" data-loot="manivelle" ${collectedLoot.has('manivelle') ? 'hidden disabled' : ''} aria-label="Prendre la manivelle en bronze">
            <img src="${MANIVELLE_SRC}" alt="Manivelle en bronze" draggable="false" />
          </button>
          <button type="button" class="s3-loot-item s3-loot-cle" data-loot="cle-cachots" ${collectedLoot.has('cle-cachots') ? 'hidden disabled' : ''} aria-label="Prendre la clé des cachots">
            <img src="${CLE_CACHOTS_SRC}" alt="Clé des cachots" draggable="false" />
          </button>
          <button type="button" class="s3-loot-item s3-loot-registre" data-loot="registre-rondes" ${collectedLoot.has('registre-rondes') ? 'hidden disabled' : ''} aria-label="Prendre le registre des rondes (preuve)">
            <img src="${REGISTRE_RONDES_SRC}" alt="Registre des rondes" draggable="false" />
          </button>
        </div>
        <img class="s3-chest-front" data-slot="chest-open-front" src="${CHEST_OPEN_FRONT_SRC}" alt="" draggable="false" ${chestLooted ? '' : 'hidden'} style="transform-origin:50% 77%;" />

        <button type="button" class="s3-gag-hit${heaumeFallen ? ' is-done' : ''}" data-gag="heaume" aria-label="Heaume sur son support"
                style="left:18.93%;top:48.63%;width:7.68%;height:32.16%;${heaumeFallen ? 'pointer-events:none;' : ''}"></button>
        <img class="s3-gag-img" data-gag-img="heaume" src="${asset('salle3/salle3_obj_heaume.webp')}" alt="" draggable="false"
             style="transform-origin:22.8% 80.5%;${heaumeFallen ? 'transform:rotate(85deg);' : ''}" />

        <button type="button" class="s3-gag-hit${dummyNoteDropped ? ' is-done' : ''}" data-gag="mannequin" aria-label="Mannequin d'entraînement"
                style="left:71.91%;top:45.62%;width:13.31%;height:36.14%;"></button>
        <img class="s3-gag-img" data-gag-img="mannequin" src="${asset('salle3/salle3_obj_mannequin.webp')}" alt="" draggable="false"
             style="transform-origin:78.5% 81.5%;" />

        <canvas data-slot="seal-canvas" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:11;"></canvas>

        <button type="button" class="s3-note-drop" data-slot="dummy-note" ${dummyNoteDropped ? '' : 'hidden'}
                aria-label="Ramasser et déplier la boule de papier tombée du mannequin"
                style="left:74%;top:80%;">
          <img src="${PAPER_BALL_SRC}" alt="" draggable="false" />
        </button>

        <div class="s3-note-modal" data-slot="note-modal" hidden role="dialog" aria-modal="true" aria-label="Note manuscrite froissée">
          <div class="s3-note-sheet" data-slot="note-sheet">
            <img class="s3-note-paper" src="${PAPER_SHEET_SRC}" alt="" draggable="false" />
            <div class="s3-note-ink">
              ${DUMMY_CLUE_LINES.map((line, i) => `<p class="s3-note-line is-line-${i}">${line}</p>`).join('')}
            </div>
          </div>
        </div>
      </div>
    `;

    const arena = root.querySelector<HTMLElement>('[data-slot="arena"]')!;
    const canvas = root.querySelector<HTMLCanvasElement>('[data-slot="canvas"]')!;
    const sealCanvas = root.querySelector<HTMLCanvasElement>('[data-slot="seal-canvas"]')!;
    const chestImg = root.querySelector<HTMLImageElement>('[data-slot="chest-img"]')!;
    const chestOpenBack = root.querySelector<HTMLImageElement>('[data-slot="chest-open-back"]')!;
    const chestOpenFront = root.querySelector<HTMLImageElement>('[data-slot="chest-open-front"]')!;
    const chestLootEl = root.querySelector<HTMLElement>('[data-slot="chest-loot"]')!;
    const chestHit = root.querySelector<HTMLButtonElement>('[data-gag="chest"]')!;
    const exitArchBtn = root.querySelector<HTMLButtonElement>('[data-slot="exit-arch"]')!;
    const shieldsLayer = root.querySelector<HTMLElement>('[data-slot="shields-layer"]')!;
    const heaumeImg = root.querySelector<HTMLElement>('[data-gag-img="heaume"]')!;
    const heaumeHit = root.querySelector<HTMLButtonElement>('[data-gag="heaume"]')!;
    const leverBtn = root.querySelector<HTMLButtonElement>('[data-slot="lever-btn"]')!;
    const leverImg = root.querySelector<HTMLImageElement>('[data-slot="lever-img"]')!;
    const mannequinImg = root.querySelector<HTMLElement>('[data-gag-img="mannequin"]')!;
    const mannequinHit = root.querySelector<HTMLButtonElement>('[data-gag="mannequin"]')!;
    const dummyNoteBtn = root.querySelector<HTMLButtonElement>('[data-slot="dummy-note"]')!;
    const noteModalEl = root.querySelector<HTMLElement>('[data-slot="note-modal"]')!;
    const noteSheetEl = root.querySelector<HTMLElement>('[data-slot="note-sheet"]')!;

    function getMetrics() {
      const r = arena.getBoundingClientRect();
      const width = Math.max(320, r.width);
      const height = Math.max(180, r.height);
      const pedLeftPct = 50 - ROOM3_BOUNDS.pedestalWidthPct / 2;
      const pedRightPct = 50 + ROOM3_BOUNDS.pedestalWidthPct / 2;
      return {
        width,
        height,
        minX: (width * ROOM3_BOUNDS.leftPct) / 100,
        maxX: (width * ROOM3_BOUNDS.rightPct) / 100,
        floorY: (height * ROOM3_BOUNDS.floorPct) / 100,
        pedestalLeftX: (width * pedLeftPct) / 100,
        pedestalRightX: (width * pedRightPct) / 100,
        pedestalFloorY: (height * ROOM3_BOUNDS.pedestalFloorPct) / 100,
        shieldW: width * 0.101,
        shieldH: height * 0.244,
      };
    }

    function getEffectiveFloorY(shieldLeftX: number): number {
      const m = getMetrics();
      const overlapsPedestal =
        shieldLeftX + m.shieldW * 0.78 > m.pedestalLeftX &&
        shieldLeftX + m.shieldW * 0.22 < m.pedestalRightX;
      return overlapsPedestal ? Math.min(m.floorY, m.pedestalFloorY) : m.floorY;
    }

    function getSlotRectInArena(slotIndex: number) {
      const s = WALL_SLOTS_PCT[slotIndex];
      if (!s) return null;
      const { width, height } = getMetrics();
      return {
        cx: (width * s.cx) / 100,
        cy: (height * s.cy) / 100,
        w: (width * s.w) / 100,
        h: (height * s.h) / 100,
      };
    }

    function getChestAnchor(ratio: number) {
      const { width, height } = getMetrics();
      return {
        x: (width * (CHEST_BOX_PCT.x + CHEST_BOX_PCT.w * ratio)) / 100,
        y: (height * (CHEST_BOX_PCT.y + CHEST_BOX_PCT.h * 0.35)) / 100,
      };
    }

    function getSealEndpoints(index: number) {
      const spec = SEAL_CHAINS_PCT[index] ?? SEAL_CHAINS_PCT[0]!;
      const { width, height } = getMetrics();
      return {
        start: { x: (width * spec.xTop) / 100, y: (height * spec.yTop) / 100 },
        end: { x: (width * spec.xBot) / 100, y: (height * spec.yBot) / 100 },
      };
    }

    function getShieldChainAnchor(body: ShieldBody) {
      const { shieldW, shieldH } = getMetrics();
      return { x: body.x + shieldW * 0.5, y: body.y + shieldH * 0.78 };
    }

    function computeRequiredChainReach(chestRatio: number): number {
      const chestPt = getChestAnchor(chestRatio);
      const { shieldH } = getMetrics();
      let maxDist = 240;
      for (let i = 0; i < 4; i += 1) {
        const sr = getSlotRectInArena(i);
        if (!sr) continue;
        const d = Math.hypot(sr.cx - chestPt.x, sr.cy + shieldH * 0.28 - chestPt.y);
        if (d > maxDist) maxDist = d;
      }
      return maxDist * 1.1;
    }

    const backChains: ChainInstance[] = INITIAL_ORDER.map((id, idx) => {
      const ratio = 0.14 + (idx / (INITIAL_ORDER.length - 1)) * 0.72;
      const end = getChestAnchor(ratio);
      const chain = createChainInstance(`chain-${id}`, { x: end.x, y: end.y + 60 }, end, {
        segmentLength: 13,
        slackRatio: 1.12,
        minLinks: 24,
      });
      if (solved) chain.retract = 1;
      return chain;
    });

    const sealChains: ChainInstance[] = SEAL_CHAINS_PCT.map((_, idx) => {
      const { start, end } = getSealEndpoints(idx);
      const seal = createChainInstance(`seal-${idx}`, start, end, {
        segmentLength: 10,
        slackRatio: 1.04,
        minLinks: 8,
      });
      if (solved) seal.opacity = 0;
      return seal;
    });

    const m0 = getMetrics();
    backChainsRenderer = createChainCanvasRenderer(canvas, backChains, {
      linkWidth: 16,
      linkHeight: 22,
      floorY: m0.floorY,
      minX: m0.minX,
      maxX: m0.maxX,
    });
    sealChainsRenderer = createChainCanvasRenderer(sealCanvas, sealChains, {
      linkWidth: 13,
      linkHeight: 17,
      floorY: m0.floorY,
      minX: m0.minX,
      maxX: m0.maxX,
    });

    const sprites: ChainSpriteSet = { front: null, side: null };
    const syncSprites = (): void => {
      backChainsRenderer?.setSprites({ ...sprites });
      sealChainsRenderer?.setSprites({ ...sprites });
    };
    const frontImg = new Image();
    frontImg.onload = () => {
      sprites.front = frontImg;
      syncSprites();
    };
    frontImg.src = asset('salle3/salle3_obj_maillon-face.webp');

    const sideImg = new Image();
    sideImg.onload = () => {
      sprites.side = sideImg;
      syncSprites();
    };
    sideImg.src = asset('salle3/salle3_obj_maillon-profil.webp');

    function findSnappableSlot(centerX: number, centerY: number): number | null {
      let bestIdx: number | null = null;
      let bestDist = Number.POSITIVE_INFINITY;
      for (let i = 0; i < 4; i += 1) {
        const sr = getSlotRectInArena(i);
        if (!sr) continue;
        const halfW = sr.w * (0.5 + SNAP_MARGIN_X_RATIO);
        const halfH = sr.h * (0.5 + SNAP_MARGIN_Y_RATIO);
        if (Math.abs(centerX - sr.cx) <= halfW && Math.abs(centerY - sr.cy) <= halfH) {
          const dist = Math.hypot(centerX - sr.cx, centerY - sr.cy);
          if (dist < bestDist) {
            bestDist = dist;
            bestIdx = i;
          }
        }
      }
      return bestIdx;
    }

    function applyShieldSizeAndTransform(body: ShieldBody): void {
      const { shieldW, shieldH } = getMetrics();
      body.el.style.width = `${shieldW.toFixed(1)}px`;
      body.el.style.height = `${shieldH.toFixed(1)}px`;
      body.el.style.transform = `translate3d(${body.x.toFixed(1)}px, ${body.y.toFixed(1)}px, 0) rotate(${body.rotation.toFixed(1)}deg)`;
    }

    function syncBodyChain(body: ShieldBody): void {
      body.chain.start = getShieldChainAnchor(body);
      body.chain.end = getChestAnchor(body.chestAnchorRatio);
    }

    function syncAllChains(): void {
      for (const body of bodies.values()) syncBodyChain(body);
    }

    function stopBodyGlide(body: ShieldBody): void {
      if (body.glideAnim) {
        body.glideAnim.pause();
        body.glideAnim = null;
      }
    }

    function snapBodyToSlot(body: ShieldBody, slotIndex: number): void {
      stopBodyGlide(body);
      const sr = getSlotRectInArena(slotIndex);
      const { shieldW, shieldH } = getMetrics();
      if (!sr) return;
      body.slotIndex = slotIndex;
      body.x = sr.cx - shieldW * 0.5;
      body.y = sr.cy - shieldH * 0.5;
      body.vx = 0;
      body.vy = 0;
      body.rotation = 0;
      body.el.style.zIndex = '10';
      slots[slotIndex] = body.id;
      applyShieldSizeAndTransform(body);
      syncBodyChain(body);
    }

    function glideBodyToSlot(
      body: ShieldBody,
      slotIndex: number,
      options: { durationMs: number; arcLiftPx?: number; zIndexDuring?: string },
    ): void {
      stopBodyGlide(body);
      const sr = getSlotRectInArena(slotIndex);
      const { shieldW, shieldH } = getMetrics();
      if (!sr) return;
      const startX = body.x;
      const startY = body.y;
      const targetX = sr.cx - shieldW * 0.5;
      const targetY = sr.cy - shieldH * 0.5;
      const arcLift = options.arcLiftPx ?? 0;
      const dirSign = targetX >= startX ? 1 : -1;

      body.slotIndex = slotIndex;
      body.vx = 0;
      body.vy = 0;
      slots[slotIndex] = body.id;
      body.el.style.zIndex = options.zIndexDuring ?? '500';

      const progress = { t: 0 };
      const anim = animate(progress, {
        t: 1,
        duration: motionDuration(options.durationMs),
        ease: 'outCubic',
        onUpdate: () => {
          const t = progress.t;
          const arc = Math.sin(t * Math.PI);
          body.x = startX + (targetX - startX) * t;
          body.y = startY + (targetY - startY) * t - arc * arcLift;
          body.rotation = arc * dirSign * 4.5;
          applyShieldSizeAndTransform(body);
          syncBodyChain(body);
        },
        onComplete: () => {
          body.glideAnim = null;
          body.x = targetX;
          body.y = targetY;
          body.rotation = 0;
          body.el.style.zIndex = '10';
          applyShieldSizeAndTransform(body);
          syncBodyChain(body);
        },
      });
      body.glideAnim = anim;
      activeTimelines.push(anim);
    }

    function placeInitialShields(): void {
      const { minX, maxX, shieldW, shieldH } = getMetrics();
      const usableW = Math.max(shieldW, maxX - minX - 16);
      const startX = minX + 8;
      const step = usableW / INITIAL_ORDER.length;

      INITIAL_ORDER.forEach((id, idx) => {
        const body = bodies.get(id);
        if (!body) return;
        stopBodyGlide(body);
        if (solved) {
          const solvedIdx = SOLVED_SLOTS.indexOf(id);
          if (solvedIdx >= 0) {
            snapBodyToSlot(body, solvedIdx);
            return;
          }
        }
        body.slotIndex = null;
        body.dragging = false;
        body.x = Math.max(minX, Math.min(maxX - shieldW, startX + idx * step + (step - shieldW) * 0.5));
        body.y = getEffectiveFloorY(body.x) - shieldH;
        body.vx = 0;
        body.vy = 0;
        body.rotation = (idx - 2) * 3;
        body.floorZ = 20 + idx;
        body.el.style.zIndex = String(body.floorZ);
        applyShieldSizeAndTransform(body);
      });
      floorZCounter = 20 + INITIAL_ORDER.length;
    }

    function rebuildAllChainsGeometry(): void {
      const { minX, maxX, floorY } = getMetrics();
      backChainsRenderer?.setBounds({ minX, maxX, floorY });
      sealChainsRenderer?.setBounds({ minX, maxX, floorY });

      for (const body of bodies.values()) {
        const start = getShieldChainAnchor(body);
        const end = getChestAnchor(body.chestAnchorRatio);
        const reach = computeRequiredChainReach(body.chestAnchorRatio);
        const currentDist = Math.max(1, Math.hypot(end.x - start.x, end.y - start.y));
        const ratio = Math.max(1.08, reach / currentDist);
        resetChainGeometry(body.chain, start, end, ratio);
        if (solved) body.chain.retract = 1;
      }

      if (!solved) {
        sealChains.forEach((seal, idx) => {
          const { start, end } = getSealEndpoints(idx);
          seal.pinStart = true;
          seal.pinEnd = true;
          seal.opacity = 1;
          seal.retract = 0;
          seal.litLinks = 0;
          resetChainGeometry(seal, start, end, 1.04);
        });
      }
    }

    function createShieldBodies(): void {
      shieldsLayer.innerHTML = '';
      bodies.clear();

      INITIAL_ORDER.forEach((id, idx) => {
        const meta = SHIELD_META[id];
        const chain = backChains[idx];
        if (!chain) return;

        const chestAnchorRatio = 0.14 + (idx / (INITIAL_ORDER.length - 1)) * 0.72;
        const el = document.createElement('div');
        el.className = `s3-shield${solved ? ' is-done' : ''}`;
        el.setAttribute('role', 'button');
        el.tabIndex = solved ? -1 : 0;
        el.setAttribute('aria-label', `Bouclier ${meta.label}`);
        el.style.cssText =
          'position:absolute;left:0;top:0;touch-action:none;cursor:grab;user-select:none;filter:drop-shadow(0 6px 10px rgba(0,0,0,0.45));';

        const img = document.createElement('img');
        img.src = meta.src;
        img.alt = meta.label;
        img.draggable = false;
        img.style.cssText = 'width:100%;height:100%;object-fit:contain;display:block;pointer-events:none;';
        el.appendChild(img);
        shieldsLayer.appendChild(el);

        const body: ShieldBody = {
          id,
          el,
          chain,
          chestAnchorRatio,
          x: 0,
          y: 0,
          vx: 0,
          vy: 0,
          rotation: 0,
          slotIndex: null,
          dragging: false,
          floorZ: 20 + idx,
          glideAnim: null,
        };
        bodies.set(id, body);

        let activePointerId: number | null = null;
        let grabOffsetX = 0;
        let grabOffsetY = 0;
        let originSlot: number | null = null;
        let lastMoveX = 0;
        let lastMoveTime = 0;

        const onDown = (e: PointerEvent): void => {
          if (solved) return;
          if (e.button !== 0 && e.pointerType === 'mouse') return;
          e.preventDefault();

          activePointerId = e.pointerId;
          el.setPointerCapture(e.pointerId);
          stopBodyGlide(body);
          body.dragging = true;
          body.vx = 0;
          body.vy = 0;
          body.rotation = 0;
          floorZCounter += 1;
          body.floorZ = floorZCounter;
          el.style.zIndex = '1000';
          el.style.cursor = 'grabbing';

          const aRect = arena.getBoundingClientRect();
          grabOffsetX = e.clientX - aRect.left - body.x;
          grabOffsetY = e.clientY - aRect.top - body.y;
          lastMoveX = e.clientX;
          lastMoveTime = performance.now();

          originSlot = body.slotIndex;
          if (originSlot !== null) {
            slots[originSlot] = null;
            body.slotIndex = null;
          }

          for (const c of backChains) c.litLinks = 0;
          for (const s of sealChains) s.litLinks = 0;
        };

        const onMove = (e: PointerEvent): void => {
          if (e.pointerId !== activePointerId) return;
          const aRect = arena.getBoundingClientRect();
          const { minX, maxX, shieldW, shieldH } = getMetrics();

          let nextX = e.clientX - aRect.left - grabOffsetX;
          let nextY = e.clientY - aRect.top - grabOffsetY;

          const chestEnd = getChestAnchor(body.chestAnchorRatio);
          const maxLen = getChainMaxLength(body.chain) * 0.98;
          const anchorX = nextX + shieldW * 0.5;
          const anchorY = nextY + shieldH * 0.78;
          const dx = anchorX - chestEnd.x;
          const dy = anchorY - chestEnd.y;
          const dist = Math.hypot(dx, dy);
          if (dist > maxLen && dist > 0.01) {
            const scale = maxLen / dist;
            nextX = chestEnd.x + dx * scale - shieldW * 0.5;
            nextY = chestEnd.y + dy * scale - shieldH * 0.78;
          }

          nextX = Math.max(minX, Math.min(maxX - shieldW, nextX));
          const effectiveFloorY = getEffectiveFloorY(nextX);
          nextY = Math.max(4, Math.min(effectiveFloorY - shieldH, nextY));

          const now = performance.now();
          const dt = Math.max(8, now - lastMoveTime);
          body.vx = ((e.clientX - lastMoveX) / dt) * 180;
          lastMoveX = e.clientX;
          lastMoveTime = now;

          body.x = nextX;
          body.y = nextY;
          applyShieldSizeAndTransform(body);
          syncBodyChain(body);
        };

        const finishDrag = (e: PointerEvent): void => {
          if (e.pointerId !== activePointerId) return;
          activePointerId = null;
          if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
          body.dragging = false;
          el.style.zIndex = '';
          el.style.cursor = 'grab';

          const { shieldW, shieldH } = getMetrics();
          const targetSlot = findSnappableSlot(body.x + shieldW * 0.5, body.y + shieldH * 0.5);

          if (targetSlot !== null) {
            const displacedId = slots[targetSlot];
            if (displacedId && displacedId !== body.id) {
              const displaced = bodies.get(displacedId);
              if (displaced) {
                if (originSlot !== null) {
                  glideBodyToSlot(displaced, originSlot, { durationMs: 210, arcLiftPx: 14, zIndexDuring: '520' });
                } else {
                  stopBodyGlide(displaced);
                  displaced.slotIndex = null;
                  floorZCounter += 1;
                  displaced.floorZ = floorZCounter;
                  displaced.el.style.zIndex = '600';
                  displaced.vx = (Math.random() < 0.5 ? -1 : 1) * (65 + Math.random() * 45);
                  displaced.vy = 50;
                }
              }
            }
            ctx.audio.playSfx('claquement');
            glideBodyToSlot(body, targetSlot, { durationMs: 110, arcLiftPx: 0, zIndexDuring: '500' });
            hud.notify(`${meta.label} accroché sur la place ${targetSlot + 1}.`, 'neutral', 2400);
          } else {
            body.slotIndex = null;
            body.el.style.zIndex = '600';
            body.vx = Math.max(-220, Math.min(220, body.vx));
            body.vy = 20;
          }

          originSlot = null;
          syncAllChains();
        };

        el.addEventListener('pointerdown', onDown);
        el.addEventListener('pointermove', onMove);
        el.addEventListener('pointerup', finishDrag);
        el.addEventListener('pointercancel', finishDrag);

        cleanups.push(() => {
          el.removeEventListener('pointerdown', onDown);
          el.removeEventListener('pointermove', onMove);
          el.removeEventListener('pointerup', finishDrag);
          el.removeEventListener('pointercancel', finishDrag);
        });
      });
    }

    let lastPhysTime = performance.now();
    function stepShieldsPhysics(now: number): void {
      if (destroyed) return;
      const dt = Math.min(0.03, (now - lastPhysTime) / 1000);
      lastPhysTime = now;
      const { minX, maxX, shieldW, shieldH } = getMetrics();

      for (const body of bodies.values()) {
        if (body.dragging || body.slotIndex !== null) {
          syncBodyChain(body);
          continue;
        }

        const maxY = getEffectiveFloorY(body.x) - shieldH;
        const settled = body.y >= maxY - 0.5 && Math.abs(body.vy) < 12 && Math.abs(body.vx) < 4;
        if (settled && body.el.style.zIndex !== String(body.floorZ)) {
          body.el.style.zIndex = String(body.floorZ);
        }
        if (!settled) {
          body.vy += 1950 * dt;
          body.x += body.vx * dt;
          body.y += body.vy * dt;

          const chestEnd = getChestAnchor(body.chestAnchorRatio);
          const maxLen = getChainMaxLength(body.chain) * 0.98;
          const ax = body.x + shieldW * 0.5;
          const ay = body.y + shieldH * 0.78;
          const dx = ax - chestEnd.x;
          const dy = ay - chestEnd.y;
          const dist = Math.hypot(dx, dy);
          if (dist > maxLen && dist > 0.01) {
            const scale = maxLen / dist;
            body.x = chestEnd.x + dx * scale - shieldW * 0.5;
            body.y = chestEnd.y + dy * scale - shieldH * 0.78;
          }

          if (body.x < minX) {
            body.x = minX;
            body.vx = -body.vx * 0.35;
          } else if (body.x > maxX - shieldW) {
            body.x = maxX - shieldW;
            body.vx = -body.vx * 0.35;
          }

          const floorAfterX = getEffectiveFloorY(body.x) - shieldH;
          if (body.y >= floorAfterX) {
            body.y = floorAfterX;
            if (Math.abs(body.vy) > 95) {
              body.vy = -body.vy * 0.22;
              body.vx *= 0.65;
              body.rotation = Math.max(-8, Math.min(8, body.vx * 0.04));
            } else {
              body.vy = 0;
              body.vx *= 0.72;
            }
          } else {
            body.rotation = Math.max(-14, Math.min(14, body.vx * 0.045));
          }

          applyShieldSizeAndTransform(body);
        }

        syncBodyChain(body);
      }

      if (Math.abs(dummyAngle) > 0.03 || Math.abs(dummyVel) > 0.05) {
        const acc = -68 * dummyAngle - 4.6 * dummyVel;
        dummyVel += acc * dt;
        dummyAngle += dummyVel * dt;
        if (dummyAngle > 9.5) {
          dummyAngle = 9.5;
          dummyVel = -Math.abs(dummyVel) * 0.45;
        } else if (dummyAngle < -9.5) {
          dummyAngle = -9.5;
          dummyVel = Math.abs(dummyVel) * 0.45;
        }
        mannequinImg.style.transform = `rotate(${dummyAngle.toFixed(2)}deg)`;
      } else if (dummyAngle !== 0) {
        dummyAngle = 0;
        dummyVel = 0;
        mannequinImg.style.transform = '';
      }

      if (!heaumeFallen) {
        if (Math.abs(heaumeAngle) > 0.03 || Math.abs(heaumeVel) > 0.05) {
          const acc = -62 * heaumeAngle - 4.8 * heaumeVel;
          heaumeVel += acc * dt;
          heaumeAngle += heaumeVel * dt;
          if (heaumeAngle > 11) {
            heaumeAngle = 11;
            heaumeVel = -Math.abs(heaumeVel) * 0.4;
          } else if (heaumeAngle < -11) {
            heaumeAngle = -11;
            heaumeVel = Math.abs(heaumeVel) * 0.4;
          }
          heaumeImg.style.transform = `rotate(${heaumeAngle.toFixed(2)}deg)`;
        } else if (heaumeAngle !== 0) {
          heaumeAngle = 0;
          heaumeVel = 0;
          heaumeImg.style.transform = '';
        }
        if (heaumeEnergy > 0) heaumeEnergy = Math.max(0, heaumeEnergy - dt * 0.35);
      }

      physicsRafId = window.requestAnimationFrame(stepShieldsPhysics);
    }

    function handleCheck(): void {
      if (solved) return;
      if (slots.some((s) => s === null)) {
        hud.notify('Accroche 4 blasons sur les places 1 à 4 avant d’actionner le levier.', 'err');
        return;
      }

      const result = checkSeating(slots);
      if (result.solved) {
        solved = true;
        store.setFlag('room3.solved', true);
        if (store.consumeItem('plan-table')) {
          hud.pouch.jigglePouch('out');
        }
        for (const b of bodies.values()) b.el.classList.add('is-done');
        leverBtn.classList.add('is-done');
        ctx.audio.playSfx('claquement');
        hud.notify('Bon ordre ! Les 4 chaînes scellant le coffre se décrochent une par une…', 'ok');

        const tl = createTimeline({ defaults: { ease: 'inOutQuad' } });
        slots.forEach((shieldId, idx) => {
          const body = shieldId ? bodies.get(shieldId) : undefined;
          const seal = sealChains[idx];
          const atTime = idx * motionDuration(340);

          if (body) {
            body.chain.litLinks = body.chain.nodes.length;
            tl.add(
              body.chain,
              {
                retract: 1,
                duration: motionDuration(380),
                onBegin: () => backChainsRenderer?.impulse(body.chain.id, 0, -220),
              },
              atTime,
            );
          }

          if (seal) {
            const releaseDummy = { p: 0 };
            tl.add(
              releaseDummy,
              {
                p: 1,
                duration: motionDuration(180),
                onBegin: () => {
                  seal.litLinks = seal.nodes.length;
                  seal.pinStart = false;
                  sealChainsRenderer?.impulse(seal.id, (idx < 2 ? -1 : 1) * 240, -120);
                },
                onComplete: () => {
                  seal.pinEnd = false;
                  sealChainsRenderer?.impulse(seal.id, (idx < 2 ? -1 : 1) * 160, 80);
                },
              },
              atTime + motionDuration(60),
            );
            tl.add(seal, { opacity: 0, duration: motionDuration(420) }, atTime + motionDuration(720));
          }
        });

        for (const b of bodies.values()) {
          if (b.slotIndex === null) {
            tl.add(b.chain, { retract: 1, duration: motionDuration(360) }, motionDuration(1100));
          }
        }

        tl.add(
          chestImg,
          {
            scale: [1, 1.05, 1],
            duration: motionDuration(340),
            onComplete: () => {
              if (destroyed) return;
              chestUnlocked = true;
              chestHit.classList.add('is-priority');
              hud.notify('Coffre déverrouillé ! Clique dessus pour récupérer son contenu.', 'ok');
            },
          },
          motionDuration(1550),
        );
        activeTimelines.push(tl);
      } else {
        store.recordError();
        ctx.audio.playSfx('erreur');
        for (const c of backChains) c.litLinks = 0;
        for (const s of sealChains) s.litLinks = 0;

        for (let i = 0; i < result.correctCount; i += 1) {
          const seal = sealChains[i];
          if (seal) {
            seal.litLinks = seal.nodes.length;
            sealChainsRenderer?.impulse(seal.id, (Math.random() - 0.5) * 260, 120);
          }
        }
        for (const id of slots) {
          if (!id) continue;
          const body = bodies.get(id);
          if (!body) continue;
          body.chain.litLinks = result.correctCount * 3;
          backChainsRenderer?.impulse(body.chain.id, (Math.random() - 0.5) * 300, 120);
        }
        const placedEls = slots
          .map((id) => (id ? bodies.get(id)?.el : null))
          .filter((el): el is HTMLElement => el !== null && el !== undefined);
        if (placedEls.length > 0) {
          activeTimelines.push(animate(placedEls, { opacity: [1, 0.72, 1], duration: motionDuration(260), ease: 'inOutSine' }));
        }
        hud.notify(
          `Mauvais ordre : ${result.correctCount} blason(s) bien placé(s) (${result.correctCount} chaîne(s) illuminée(s) en doré).`,
          'err',
        );
      }
    }

    leverBtn.addEventListener('click', () => {
      if (solved) return;
      if (leverResetTimer !== null) {
        window.clearTimeout(leverResetTimer);
        leverResetTimer = null;
      }
      leverDown = !leverDown;
      leverImg.src = leverDown ? LEVER_DOWN_SRC : LEVER_UP_SRC;

      if (leverDown) {
        handleCheck();
        if (!solved) {
          leverResetTimer = window.setTimeout(() => {
            if (destroyed) return;
            leverDown = false;
            leverImg.src = LEVER_UP_SRC;
            leverResetTimer = null;
          }, 550);
        }
      }
    });

    chestHit.addEventListener('click', () => {
      if (chestLooted) return;
      if (chestUnlocked) {
        chestLooted = true;
        store.setFlag('room3.chestOpen', true);
        chestHit.classList.remove('is-priority');
        chestHit.classList.add('is-done');
        chestHit.style.pointerEvents = 'none';
        chestImg.hidden = true;
        chestOpenBack.hidden = false;
        chestLootEl.hidden = false;
        chestOpenFront.hidden = false;

        activeTimelines.push(
          animate([chestOpenBack, chestOpenFront], {
            scale: [0.97, 1.03, 1],
            duration: motionDuration(240),
            ease: 'outQuad',
          }),
        );
        const lootBtns = Array.from(chestLootEl.querySelectorAll<HTMLButtonElement>('[data-loot]'));
        if (lootBtns.length > 0) {
          activeTimelines.push(
            animate(lootBtns, { y: [22, 0], opacity: [0, 1], duration: motionDuration(300), ease: 'outBack' }),
          );
        }
        hud.notify('Coffre ouvert ! Récupère la Manivelle, la Clé des cachots et le Registre des rondes.', 'ok');
      } else {
        for (const s of sealChains) sealChainsRenderer?.impulse(s.id, (Math.random() - 0.5) * 180, 90);
        hud.notify('Pas de serrure… Le coffre est scellé par ces 4 chaînes reliées aux blasons.');
      }
    });

    chestLootEl.querySelectorAll<HTMLButtonElement>('[data-loot]').forEach((btn) => {
      const lootId = btn.dataset.loot;
      if (!lootId) return;
      btn.addEventListener('click', () => {
        if (collectedLoot.has(lootId)) return;
        collectedLoot.add(lootId);
        if (lootId === 'manivelle') store.setFlag('room3.lootManivelle', true);
        if (lootId === 'cle-cachots') store.setFlag('room3.lootCle', true);
        if (lootId === 'registre-rondes') store.setFlag('room3.lootRegistre', true);

        btn.disabled = true;
        const fromRect = btn.getBoundingClientRect();
        btn.hidden = true;
        ctx.audio.playSfx('ramasser');
        hud.pouch.flyToPouch({
          fromEl: fromRect,
          entryId: lootId as 'manivelle' | 'cle-cachots' | 'registre-rondes',
        });

        const remaining = 3 - collectedLoot.size;
        const label = LOOT_LABELS[lootId] ?? lootId;
        if (remaining === 0) {
          exitArchBtn.classList.add('is-ready');
          hud.notify(`Récupéré : ${label}. Le coffre est vidé — emprunte l’arche en pierre à droite !`, 'ok');
        } else {
          hud.notify(`Récupéré : ${label}. Encore ${remaining} objet(s) dans le coffre.`, 'ok');
        }
      });
    });

    // Sortie vers les cachots (arche droite)
    exitArchBtn.addEventListener('click', () => {
      if (doorUnlocked) {
        void ctx.goTo('room4', { kind: 'fade' });
        return;
      }
      const s = store.get();
      if (!s.inventory.includes('cle-cachots')) {
        hud.notify('Une lourde grille ferme l’escalier des cachots. Il te faut la clé du Connétable.', 'err');
        return;
      }
      if (!s.evidence.includes('registre-rondes') || !s.inventory.includes('manivelle')) {
        hud.notify('N’oublie pas de tout prendre dans le coffre ouvert avant de descendre aux cachots !', 'err');
        return;
      }
      doorUnlocked = true;
      store.setFlag('room3.doorUnlocked', true);
      store.consumeItem('cle-cachots');
      hud.pouch.jigglePouch('out');
      ctx.audio.playSfx('cadenas');
      hud.notify('La clé des cachots déverrouille la grille…', 'ok', 1400);
      void ctx.goTo('room4', { kind: 'fade' });
    });

    heaumeHit.addEventListener('click', () => {
      if (heaumeFallen) return;
      heaumeEnergy = Math.min(1.4, heaumeEnergy + 0.36);

      if (heaumeEnergy >= 1.15) {
        heaumeFallen = true;
        store.setFlag('room3.heaumeFallen', true);
        if (!solved) leverBtn.tabIndex = 0;
        const startAngle = heaumeAngle;
        heaumeAngle = 0;
        heaumeVel = 0;
        heaumeEnergy = 0;
        heaumeHit.classList.add('is-done');
        heaumeHit.style.pointerEvents = 'none';
        ctx.audio.playSfx('fracas');
        const tl = createTimeline();
        tl.add(heaumeImg, { rotate: [startAngle, 86], duration: motionDuration(480), ease: 'inQuad' }).add(heaumeImg, {
          rotate: [86, 79, 85],
          duration: motionDuration(240),
          ease: 'outQuad',
        });
        activeTimelines.push(tl);
        hud.notify('BADABOUM ! Le support du heaume s’effondre, dévoilant un levier mural caché derrière…', 'ok');
      } else {
        const pushDir = Math.abs(heaumeVel) > 6 ? Math.sign(heaumeVel) : heaumeAngle >= 0 ? -1 : 1;
        heaumeVel += pushDir * (22 + heaumeEnergy * 48) * (0.9 + Math.random() * 0.2);
        hud.notify('Le support du heaume vacille… insiste pour le faire basculer !');
      }
    });

    mannequinHit.addEventListener('click', () => {
      const pushDir = Math.abs(dummyVel) > 6 ? Math.sign(dummyVel) : dummyAngle >= 0 ? -1 : 1;
      dummyVel += pushDir * (56 + Math.random() * 20);

      if (!dummyNoteDropped) {
        dummyNoteDropped = true;
        store.setFlag('room3.dummyDropped', true);
        mannequinHit.classList.add('is-done');
        dummyNoteBtn.hidden = false;
        activeTimelines.push(
          animate(dummyNoteBtn, {
            y: [-130, 0],
            x: [26, 0],
            rotate: [-165, 14],
            scale: [0.65, 1],
            opacity: [0, 1],
            duration: motionDuration(620),
            ease: 'outBounce',
          }),
        );
        hud.notify('Une boule de papier tombe du mannequin ! Clique dessus pour la déplier.', 'ok');
      } else {
        hud.notify('Le mannequin d’entraînement encaisse sans broncher.');
      }
    });

    const openNoteModal = (): void => {
      noteModalEl.hidden = false;
      activeTimelines.push(
        animate(noteSheetEl, {
          scale: [0.82, 1],
          rotate: [-4, -1.2],
          opacity: [0, 1],
          duration: motionDuration(240),
          ease: 'outBack',
        }),
      );
    };
    const closeNoteModal = (): void => {
      noteModalEl.hidden = true;
    };

    dummyNoteBtn.addEventListener('click', openNoteModal);
    noteModalEl.addEventListener('click', (e) => {
      if (e.target === noteModalEl) closeNoteModal();
    });
    const onKeyDown = (e: KeyboardEvent): void => {
      if (isEditableTarget(e.target) || hud.isAnyOverlayOpen()) return;
      if (e.key === 'Escape' && !noteModalEl.hidden) {
        e.preventDefault();
        closeNoteModal();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    cleanups.push(() => window.removeEventListener('keydown', onKeyDown));

    const onResize = (): void => {
      backChainsRenderer?.resize();
      sealChainsRenderer?.resize();
      const { minX, maxX, floorY, shieldW, shieldH } = getMetrics();
      for (const body of bodies.values()) {
        if (body.slotIndex !== null) snapBodyToSlot(body, body.slotIndex);
        else {
          body.x = Math.max(minX, Math.min(maxX - shieldW, body.x));
          body.y = Math.min(body.y, floorY - shieldH);
          applyShieldSizeAndTransform(body);
        }
      }
      rebuildAllChainsGeometry();
    };
    window.addEventListener('resize', onResize);
    cleanups.push(() => window.removeEventListener('resize', onResize));

    createShieldBodies();
    requestAnimationFrame(() => {
      if (destroyed) return;
      backChainsRenderer?.resize();
      sealChainsRenderer?.resize();
      placeInitialShields();
      rebuildAllChainsGeometry();
      physicsRafId = window.requestAnimationFrame(stepShieldsPhysics);
    });

    if (doorUnlocked) {
      hud.notify('La grille des cachots est ouverte. Emprunte l’arche en pierre à droite.');
    } else if (solved) {
      hud.notify('Les chaînes sont tombées ! Récupère le contenu du coffre et ouvre l’arche à droite.');
    } else {
      hud.notify('Le coffre est scellé par 4 chaînes. Consulte le plan de table dans ta bourse et place 4 blasons !');
    }
  }

  function unmount(): void {
    destroyed = true;
    stopAnimations();
    window.cancelAnimationFrame(physicsRafId);
    for (const fn of cleanups) fn();
    cleanups = [];
    backChainsRenderer?.destroy();
    backChainsRenderer = null;
    sealChainsRenderer?.destroy();
    sealChainsRenderer = null;
    if (rootEl) {
      rootEl.innerHTML = '';
      rootEl = null;
    }
  }

  return { id: 'room3', mount, unmount };
}

export const room3 = createRoom3();
