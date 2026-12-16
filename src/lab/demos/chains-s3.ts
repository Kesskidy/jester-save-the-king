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
import { motionDuration } from '../../engine/motion';
import { createGameStore } from '../../engine/state';
import type { LabDemo, ShieldId } from '../../engine/types';
import { checkSeating } from '../../puzzles/seating';
import { mountPouchHud, type PouchHudHandle } from '../../ui/pouch-hud';

const SHIELD_META: Record<ShieldId, { label: string; src: string }> = {
  sanglier: { label: 'Sanglier', src: asset('salle3/salle3_obj_bouclier-sanglier.webp') },
  corbeau: { label: 'Corbeau', src: asset('salle3/salle3_obj_bouclier-corbeau.webp') },
  lion: { label: 'Lion', src: asset('salle3/salle3_obj_bouclier-lion.webp') },
  tour: { label: 'Tour', src: asset('salle3/salle3_obj_bouclier-tour.webp') },
  cerf: { label: 'Cerf', src: asset('salle3/salle3_obj_bouclier-cerf.webp') },
};

const INITIAL_ORDER: readonly ShieldId[] = ['sanglier', 'corbeau', 'lion', 'tour', 'cerf'];

/** Coordonnées exactes (%) des 4 silhouettes/crochets muraux sur salle3_fond.webp */
const WALL_SLOTS_PCT: ReadonlyArray<{ cx: number; cy: number; w: number; h: number }> = [
  { cx: 31.6, cy: 44.2, w: 10.1, h: 24.4 },
  { cx: 44.1, cy: 44.3, w: 10.1, h: 24.4 },
  { cx: 55.9, cy: 44.3, w: 10.1, h: 24.4 },
  { cx: 68.5, cy: 44.4, w: 10.1, h: 24.4 },
];

/** Emprise exacte (%) du coffre sur salle3_obj_coffre-connetable.webp (1920×1080 non croppé) */
const CHEST_BOX_PCT = { x: 42.35, y: 59.87, w: 15.26, h: 18.1 } as const;

/**
 * 4 chaînes de scellage qui ceinturent le coffre (une par emplacement mural 1..4).
 * À la résolution, elles se décrochent et tombent au sol une par une pour libérer le coffre.
 */
const SEAL_CHAINS_PCT: ReadonlyArray<{
  xTop: number;
  yTop: number;
  xBot: number;
  yBot: number;
}> = [
  { xTop: 43.4, yTop: 60.4, xBot: 43.2, yBot: 77.6 },
  { xTop: 46.8, yTop: 60.1, xBot: 46.6, yBot: 77.7 },
  { xTop: 53.2, yTop: 60.1, xBot: 53.4, yBot: 77.7 },
  { xTop: 56.6, yTop: 60.4, xBot: 56.8, yBot: 77.6 },
];

/** Limites calibrées (%) de la pièce sur salle3_fond.webp */
const ROOM3_BOUNDS = {
  leftPct: 16,
  rightPct: 84,
  floorPct: 80,
  pedestalWidthPct: 14.5,
  pedestalFloorPct: 76.5,
} as const;

/** Position calibrée (%) du levier mural caché derrière le heaume */
const LEVER_POS_PCT = {
  x: 22.5,
  y: 55,
  height: 11.5,
} as const;

/** Tolérance magnétique serrée autour de la silhouette murale (proportionnelle à la taille du slot) */
const SNAP_MARGIN_X_RATIO = 0.14;
const SNAP_MARGIN_Y_RATIO = 0.12;

/** Indice secret griffonné sur le papier froissé lâché par le mannequin */
const DUMMY_CLUE_LINES: readonly string[] = [
  'Si tu tombes sur ce mot, tu cherches sûrement comme moi à ouvrir le coffre du Connétable.',
  "J'ai trouvé un levier caché derrière le heaume, mais il n'actionne rien...",
  'Bonne chance !',
];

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

export function createChainsS3Demo(): LabDemo {
  const store = createGameStore('lab-chains-s3-v1');
  let backChainsRenderer: ChainCanvasRenderer | null = null;
  let sealChainsRenderer: ChainCanvasRenderer | null = null;
  let pouchHud: PouchHudHandle | null = null;
  let rootEl: HTMLElement | null = null;
  let physicsRafId = 0;
  let activeTimelines: Array<{ pause(): void }> = [];
  let cleanups: Array<() => void> = [];

  function stopAnimations(): void {
    for (const tl of activeTimelines) tl.pause();
    activeTimelines = [];
  }

  function mount(root: HTMLElement): void {
    ensureGameFonts();
    rootEl = root;
    const slots: Array<ShieldId | null> = [null, null, null, null];
    const bodies = new Map<ShieldId, ShieldBody>();
    let solved = false;
    let chestUnlocked = false;
    let chestLooted = false;
    let floorZCounter = 20;

    // État des gags interactifs (heaume cumulatif qui finit par tomber + levier derrière + mannequin 1 clic)
    let heaumeFallen = false;
    let heaumeAngle = 0;
    let heaumeVel = 0;
    let heaumeEnergy = 0;
    let leverDown = false;
    let leverResetTimer: number | null = null;
    cleanups.push(() => {
      if (leverResetTimer !== null) {
        window.clearTimeout(leverResetTimer);
        leverResetTimer = null;
      }
    });

    let dummyAngle = 0;
    let dummyVel = 0;
    let dummyNoteDropped = false;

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

    const collectedLoot = new Set<string>();

    root.innerHTML = `
      <div class="lab-hud">
        <span><strong>Salle 3 — La salle des armes</strong> (Solution : Tour, Lion, Cerf, Corbeau)</span>
        <div class="lab-hud-actions">
          <button type="button" class="lab-btn" data-action="reset">Reset</button>
        </div>
      </div>
      <div class="lab-body" style="display:flex;align-items:center;justify-content:center;background:#0b0d11;">
        <!-- Scène verrouillée en 16:9 pour aligner exactement les % sur salle3_fond.webp -->
        <div data-slot="arena"
             style="position:relative;height:100%;max-width:100%;aspect-ratio:16 / 9;user-select:none;overflow:hidden;">
          <img src="${asset('salle3/salle3_fond.webp')}" alt="Salle des armes" draggable="false"
               style="position:absolute;inset:0;width:100%;height:100%;object-fit:fill;display:block;pointer-events:none;z-index:0;" />

          <!-- Chaînes reliant les 5 blasons à l'arrière du coffre (z-index 2) -->
          <canvas data-slot="canvas" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:2;"></canvas>

          <!-- 4 emplacements invisibles alignés sur les silhouettes murales -->
          <div data-slot="wall-slots" style="position:absolute;inset:0;z-index:3;pointer-events:none;">
            ${WALL_SLOTS_PCT.map(
              (s, i) => `
              <div data-slot-index="${i}"
                   style="position:absolute;left:${s.cx - s.w / 2}%;top:${s.cy - s.h / 2}%;width:${s.w}%;height:${s.h}%;">
              </div>`,
            ).join('')}
          </div>

          <!-- Levier mural caché derrière le heaume (z-index 4) -->
          <button type="button" class="s3-lever" data-slot="lever-btn" aria-label="Actionner le levier mural"
                  style="left:${LEVER_POS_PCT.x}%;top:${LEVER_POS_PCT.y}%;height:${LEVER_POS_PCT.height}%;aspect-ratio:146 / 360;">
            <img data-slot="lever-img" src="${LEVER_UP_SRC}" alt="" draggable="false" />
          </button>

          <!-- Couche libre des 5 blasons (z-index 6) -->
          <div data-slot="shields-layer" style="position:absolute;inset:0;z-index:6;pointer-events:none;"></div>

          <!-- Coffre du Connétable au-dessus des blasons : fermé (z 7), puis ouvert en sandwich back (z 7) / objets dedans (z 8) / front (z 9) -->
          <button type="button" class="s3-gag-hit" data-gag="chest" aria-label="Coffre du Connétable"
                  style="left:${CHEST_BOX_PCT.x}%;top:${CHEST_BOX_PCT.y}%;width:${CHEST_BOX_PCT.w}%;height:${CHEST_BOX_PCT.h}%;"></button>
          <img class="s3-chest-img" data-slot="chest-img" src="${CHEST_CLOSED_SRC}"
               alt="" draggable="false" style="transform-origin:50% 77%;" />
          <img class="s3-chest-img" data-slot="chest-open-back" src="${CHEST_OPEN_BACK_SRC}"
               alt="" draggable="false" hidden style="transform-origin:50% 77%;" />
          <!-- Conteneur dédié aux 3 récompenses à l'intérieur du coffre (entre back z 7 et front z 9) -->
          <div class="s3-chest-loot" data-slot="chest-loot" hidden>
            <button type="button" class="s3-loot-item s3-loot-manivelle" data-loot="manivelle"
                    aria-label="Prendre la manivelle en bronze">
              <img src="${MANIVELLE_SRC}" alt="Manivelle en bronze" draggable="false" />
            </button>
            <button type="button" class="s3-loot-item s3-loot-cle" data-loot="cle-cachots"
                    aria-label="Prendre la clé des cachots">
              <img src="${CLE_CACHOTS_SRC}" alt="Clé des cachots" draggable="false" />
            </button>
            <button type="button" class="s3-loot-item s3-loot-registre" data-loot="registre-rondes"
                    aria-label="Prendre le registre des rondes (preuve)">
              <img src="${REGISTRE_RONDES_SRC}" alt="Registre des rondes" draggable="false" />
            </button>
          </div>
          <img class="s3-chest-front" data-slot="chest-open-front" src="${CHEST_OPEN_FRONT_SRC}"
               alt="" draggable="false" hidden style="transform-origin:50% 77%;" />

          <!-- Gags premier plan devant les blasons (img z-index 10, hitbox z-index 5) -->
          <button type="button" class="s3-gag-hit" data-gag="heaume" aria-label="Heaume sur son support"
                  style="left:18.93%;top:48.63%;width:7.68%;height:32.16%;"></button>
          <img class="s3-gag-img" data-gag-img="heaume" src="${asset('salle3/salle3_obj_heaume.webp')}"
               alt="" draggable="false" style="transform-origin:22.8% 80.5%;" />

          <button type="button" class="s3-gag-hit" data-gag="mannequin" aria-label="Mannequin d'entraînement"
                  style="left:71.91%;top:45.62%;width:13.31%;height:36.14%;"></button>
          <img class="s3-gag-img" data-gag-img="mannequin" src="${asset('salle3/salle3_obj_mannequin.webp')}"
               alt="" draggable="false" style="transform-origin:78.5% 81.5%;" />

          <!-- 4 chaînes de scellage par-dessus le coffre (z-index 11) qui tombent une par une à la résolution -->
          <canvas data-slot="seal-canvas" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:11;"></canvas>

          <!-- Boule de papier lâchée par le mannequin (z-index au-dessus de tous les éléments de la scène) -->
          <button type="button" class="s3-note-drop" data-slot="dummy-note" hidden
                  aria-label="Ramasser et déplier la boule de papier tombée du mannequin"
                  style="left:74%;top:80%;">
            <img src="${PAPER_BALL_SRC}" alt="" draggable="false" />
          </button>

          <!-- Modale RP : papier froissé déplié avec texte manuscrit intégré dans le grain -->
          <div class="s3-note-modal" data-slot="note-modal" hidden role="dialog" aria-modal="true" aria-label="Note manuscrite froissée">
            <div class="s3-note-sheet" data-slot="note-sheet">
              <img class="s3-note-paper" src="${PAPER_SHEET_SRC}" alt="" draggable="false" />
              <div class="s3-note-ink">
                ${DUMMY_CLUE_LINES.map((line, i) => `<p class="s3-note-line is-line-${i}">${line}</p>`).join('')}
              </div>
              <button type="button" class="s3-note-close" data-action="close-note" aria-label="Replier la note">×</button>
            </div>
          </div>
        </div>
      </div>
      <div class="lab-status" data-slot="status">
        Le coffre est scellé par 4 chaînes : accroche 4 des 5 blasons dans le bon ordre (Tour, Lion, Cerf, Corbeau) puis valide !
      </div>
    `;

    const arena = root.querySelector<HTMLElement>('[data-slot="arena"]');
    const canvas = root.querySelector<HTMLCanvasElement>('[data-slot="canvas"]');

    store.reset({
      currentRoom: 'room3',
      inventory: ['plan-table'],
      evidence: ['flacon-vide', 'registre-reserve'],
      notebook: ['poincon-iii', 'plan-table'],
    });
    if (arena) {
      pouchHud = mountPouchHud(arena, {
        store,
        closeLabel: 'Retour à la salle des armes ×',
      });
    }
    const sealCanvas = root.querySelector<HTMLCanvasElement>('[data-slot="seal-canvas"]');
    const chestImg = root.querySelector<HTMLImageElement>('[data-slot="chest-img"]');
    const chestOpenBack = root.querySelector<HTMLImageElement>('[data-slot="chest-open-back"]');
    const chestOpenFront = root.querySelector<HTMLImageElement>('[data-slot="chest-open-front"]');
    const chestLootEl = root.querySelector<HTMLElement>('[data-slot="chest-loot"]');
    const chestHit = root.querySelector<HTMLButtonElement>('[data-gag="chest"]');
    const shieldsLayer = root.querySelector<HTMLElement>('[data-slot="shields-layer"]');
    const statusEl = root.querySelector<HTMLElement>('[data-slot="status"]');
    const heaumeImg = root.querySelector<HTMLElement>('[data-gag-img="heaume"]');
    const heaumeHit = root.querySelector<HTMLButtonElement>('[data-gag="heaume"]');
    const leverBtn = root.querySelector<HTMLButtonElement>('[data-slot="lever-btn"]');
    const leverImg = root.querySelector<HTMLImageElement>('[data-slot="lever-img"]');
    const mannequinImg = root.querySelector<HTMLElement>('[data-gag-img="mannequin"]');
    const mannequinHit = root.querySelector<HTMLButtonElement>('[data-gag="mannequin"]');
    const dummyNoteBtn = root.querySelector<HTMLButtonElement>('[data-slot="dummy-note"]');
    const noteModalEl = root.querySelector<HTMLElement>('[data-slot="note-modal"]');
    const noteSheetEl = root.querySelector<HTMLElement>('[data-slot="note-sheet"]');

    if (!arena || !canvas || !sealCanvas || !shieldsLayer) return;

    function getMetrics(): {
      width: number;
      height: number;
      minX: number;
      maxX: number;
      floorY: number;
      pedestalLeftX: number;
      pedestalRightX: number;
      pedestalFloorY: number;
      shieldW: number;
      shieldH: number;
    } {
      const r = arena!.getBoundingClientRect();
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

    /** Retourne le niveau de sol applicable à un blason selon qu'il chevauche ou non la zone du piédestal. */
    function getEffectiveFloorY(shieldLeftX: number): number {
      const m = getMetrics();
      const overlapsPedestal =
        shieldLeftX + m.shieldW * 0.78 > m.pedestalLeftX &&
        shieldLeftX + m.shieldW * 0.22 < m.pedestalRightX;
      return overlapsPedestal ? Math.min(m.floorY, m.pedestalFloorY) : m.floorY;
    }

    function getSlotRectInArena(slotIndex: number): { cx: number; cy: number; w: number; h: number } | null {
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

    function getChestAnchor(ratio: number): { x: number; y: number } {
      const { width, height } = getMetrics();
      return {
        x: (width * (CHEST_BOX_PCT.x + CHEST_BOX_PCT.w * ratio)) / 100,
        y: (height * (CHEST_BOX_PCT.y + CHEST_BOX_PCT.h * 0.35)) / 100,
      };
    }

    function getSealEndpoints(index: number): { start: { x: number; y: number }; end: { x: number; y: number } } {
      const spec = SEAL_CHAINS_PCT[index] ?? SEAL_CHAINS_PCT[0]!;
      const { width, height } = getMetrics();
      return {
        start: { x: (width * spec.xTop) / 100, y: (height * spec.yTop) / 100 },
        end: { x: (width * spec.xBot) / 100, y: (height * spec.yBot) / 100 },
      };
    }

    function getShieldChainAnchor(body: ShieldBody): { x: number; y: number } {
      const { shieldW, shieldH } = getMetrics();
      return {
        x: body.x + shieldW * 0.5,
        y: body.y + shieldH * 0.78,
      };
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

    // 5 chaînes arrière (reliant chaque blason au coffre)
    const backChains: ChainInstance[] = INITIAL_ORDER.map((id, idx) => {
      const ratio = 0.14 + (idx / (INITIAL_ORDER.length - 1)) * 0.72;
      const end = getChestAnchor(ratio);
      return createChainInstance(`chain-${id}`, { x: end.x, y: end.y + 60 }, end, {
        segmentLength: 13,
        slackRatio: 1.12,
        minLinks: 24,
      });
    });

    // 4 chaînes de scellage devant le coffre (une par place 1..4)
    const sealChains: ChainInstance[] = SEAL_CHAINS_PCT.map((_, idx) => {
      const { start, end } = getSealEndpoints(idx);
      return createChainInstance(`seal-${idx}`, start, end, {
        segmentLength: 10,
        slackRatio: 1.04,
        minLinks: 8,
      });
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

    // Chargement automatique des 2 vrais maillons WebP pour les deux couches de chaînes
    const sprites: ChainSpriteSet = { front: null, side: null };
    function syncSprites(): void {
      backChainsRenderer?.setSprites({ ...sprites });
      sealChainsRenderer?.setSprites({ ...sprites });
    }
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

    function setStatus(msg: string, tone: 'neutral' | 'ok' | 'err' = 'neutral'): void {
      if (!statusEl) return;
      statusEl.textContent = msg;
      statusEl.className = `lab-status${tone === 'ok' ? ' is-ok' : tone === 'err' ? ' is-err' : ''}`;
    }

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
      for (const body of bodies.values()) {
        syncBodyChain(body);
      }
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

    function placeAllOnFloor(): void {
      const { minX, maxX, shieldW, shieldH } = getMetrics();
      const usableW = Math.max(shieldW, maxX - minX - 16);
      const startX = minX + 8;
      const step = usableW / INITIAL_ORDER.length;

      INITIAL_ORDER.forEach((id, idx) => {
        const body = bodies.get(id);
        if (!body) return;
        stopBodyGlide(body);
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
      shieldsLayer!.innerHTML = '';
      bodies.clear();

      INITIAL_ORDER.forEach((id, idx) => {
        const meta = SHIELD_META[id];
        const chain = backChains[idx];
        if (!chain) return;

        const chestAnchorRatio = 0.14 + (idx / (INITIAL_ORDER.length - 1)) * 0.72;
        const el = document.createElement('div');
        el.className = 's3-shield';
        el.setAttribute('role', 'button');
        el.tabIndex = 0;
        el.setAttribute('aria-label', `Bouclier ${meta.label}`);
        el.style.cssText = `
          position: absolute;
          left: 0;
          top: 0;
          touch-action: none;
          cursor: grab;
          user-select: none;
          filter: drop-shadow(0 6px 10px rgba(0, 0, 0, 0.45));
        `;

        const img = document.createElement('img');
        img.src = meta.src;
        img.alt = meta.label;
        img.draggable = false;
        img.style.cssText = 'width:100%;height:100%;object-fit:contain;display:block;pointer-events:none;';
        el.appendChild(img);
        shieldsLayer!.appendChild(el);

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

          const aRect = arena!.getBoundingClientRect();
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
          const aRect = arena!.getBoundingClientRect();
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
          if (el.hasPointerCapture(e.pointerId)) {
            el.releasePointerCapture(e.pointerId);
          }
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
                  glideBodyToSlot(displaced, originSlot, {
                    durationMs: 210,
                    arcLiftPx: 14,
                    zIndexDuring: '520',
                  });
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
            glideBodyToSlot(body, targetSlot, {
              durationMs: 110,
              arcLiftPx: 0,
              zIndexDuring: '500',
            });
            setStatus(`${meta.label} accroché sur la place ${targetSlot + 1}.`);
          } else {
            body.slotIndex = null;
            body.el.style.zIndex = '600';
            body.vx = Math.max(-220, Math.min(220, body.vx));
            body.vy = 20;
            setStatus(`${meta.label} lâché hors d'un emplacement : il retombe au sol.`);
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

      // Physique du mannequin : oscillateur amorti avec angle plafonné à ±9.5°
      if (mannequinImg && (Math.abs(dummyAngle) > 0.03 || Math.abs(dummyVel) > 0.05)) {
        const stiffness = 68;
        const damping = 4.6;
        const acc = -stiffness * dummyAngle - damping * dummyVel;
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
      } else if (mannequinImg && dummyAngle !== 0) {
        dummyAngle = 0;
        dummyVel = 0;
        mannequinImg.style.transform = '';
      }

      // Physique du heaume + support (tant qu'il n'est pas tombé) : tangue de plus en plus fort avant de basculer
      if (!heaumeFallen && heaumeImg) {
        if (Math.abs(heaumeAngle) > 0.03 || Math.abs(heaumeVel) > 0.05) {
          const stiffness = 62;
          const damping = 4.8;
          const acc = -stiffness * heaumeAngle - damping * heaumeVel;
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
        if (heaumeEnergy > 0) {
          heaumeEnergy = Math.max(0, heaumeEnergy - dt * 0.35);
        }
      }

      physicsRafId = window.requestAnimationFrame(stepShieldsPhysics);
    }

    function handleCheck(): void {
      if (solved) return;
      if (slots.some((s) => s === null)) {
        setStatus('Accroche 4 blasons sur les places 1 à 4 avant de valider.', 'err');
        return;
      }

      const result = checkSeating(slots);
      if (result.solved) {
        solved = true;
        // Énigme résolue : plus de halo doré sur les blasons ni sur le levier
        for (const b of bodies.values()) {
          b.el.classList.add('is-done');
        }
        leverBtn?.classList.add('is-done');
        setStatus('Bon ordre ! Les 4 chaînes scellant le coffre se décrochent et tombent une par une…', 'ok');

        // Séquence en cascade (Place 1 → 2 → 3 → 4) :
        // chaque chaîne murale se rétracte et la chaîne de scellage du coffre correspondante tombe au sol !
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
                onBegin: () => {
                  backChainsRenderer?.impulse(body.chain.id, 0, -220);
                },
              },
              atTime,
            );
          }

          if (seal) {
            // 1. La chaîne de scellage s'illumine, puis le haut se décroche et elle chute sur le sol
            const releaseDummy = { p: 0 };
            tl.add(
              releaseDummy,
              {
                p: 1,
                duration: motionDuration(180),
                onBegin: () => {
                  seal.litLinks = seal.nodes.length;
                  seal.pinStart = false;
                  const sideDir = idx < 2 ? -1 : 1;
                  sealChainsRenderer?.impulse(seal.id, sideDir * 240, -120);
                },
                onComplete: () => {
                  // Le bas se détache à son tour : toute la chaîne s'écroule sur le sol
                  seal.pinEnd = false;
                  const sideDir = idx < 2 ? -1 : 1;
                  sealChainsRenderer?.impulse(seal.id, sideDir * 160, 80);
                },
              },
              atTime + motionDuration(60),
            );

            // 2. Une fois au sol, elle disparaît doucement pour laisser le coffre net
            tl.add(
              seal,
              {
                opacity: 0,
                duration: motionDuration(420),
              },
              atTime + motionDuration(720),
            );
          }
        });

        // La 5e chaîne (Sanglier resté au sol) se rétracte aussi en fin de séquence
        for (const b of bodies.values()) {
          if (b.slotIndex === null) {
            tl.add(
              b.chain,
              {
                retract: 1,
                duration: motionDuration(360),
              },
              motionDuration(1100),
            );
          }
        }

        if (chestImg) {
          tl.add(
            chestImg,
            {
              scale: [1, 1.05, 1],
              duration: motionDuration(340),
              onComplete: () => {
                chestUnlocked = true;
                chestHit?.classList.add('is-priority');
                setStatus(
                  'Coffre déverrouillé ! Clique sur le coffre pour récupérer le Registre des rondes, la Clé des cachots et la Manivelle.',
                  'ok',
                );
              },
            },
            motionDuration(1550),
          );
        }

        activeTimelines.push(tl);
      } else {
        for (const c of backChains) c.litLinks = 0;
        for (const s of sealChains) s.litLinks = 0;

        // Illumine autant de chaînes de scellage (et de maillons arrière) que de blasons bien placés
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
          animate(placedEls, {
            opacity: [1, 0.72, 1],
            duration: motionDuration(260),
            ease: 'inOutSine',
          });
        }
        setStatus(
          `Mauvais ordre : ${result.correctCount} blason(s) bien placé(s) (${result.correctCount} chaîne(s) illuminée(s) en doré).`,
          'err',
        );
      }
    }

    function handleReset(): void {
      stopAnimations();
      if (leverResetTimer !== null) {
        window.clearTimeout(leverResetTimer);
        leverResetTimer = null;
      }
      solved = false;
      chestUnlocked = false;
      chestLooted = false;
      heaumeFallen = false;
      heaumeAngle = 0;
      heaumeVel = 0;
      heaumeEnergy = 0;
      leverDown = false;
      if (leverImg) leverImg.src = LEVER_UP_SRC;
      leverBtn?.classList.remove('is-done');
      if (chestHit) {
        chestHit.classList.remove('is-done', 'is-priority');
        chestHit.style.pointerEvents = '';
      }
      if (chestImg) chestImg.hidden = false;
      if (chestOpenBack) chestOpenBack.hidden = true;
      if (chestOpenFront) chestOpenFront.hidden = true;
      if (chestLootEl) chestLootEl.hidden = true;
      collectedLoot.clear();
      chestLootEl?.querySelectorAll<HTMLButtonElement>('[data-loot]').forEach((btn) => {
        btn.hidden = false;
        btn.disabled = false;
        btn.style.opacity = '';
        btn.style.transform = '';
      });
      mannequinHit?.classList.remove('is-done');
      for (const b of bodies.values()) {
        b.el.classList.remove('is-done');
      }
      dummyAngle = 0;
      dummyVel = 0;
      dummyNoteDropped = false;
      if (heaumeImg) heaumeImg.style.transform = '';
      if (heaumeHit) {
        heaumeHit.style.pointerEvents = '';
        heaumeHit.classList.remove('is-done');
      }
      if (mannequinImg) mannequinImg.style.transform = '';
      if (dummyNoteBtn) {
        dummyNoteBtn.hidden = true;
        dummyNoteBtn.style.transform = '';
      }
      if (noteModalEl) noteModalEl.hidden = true;
      for (let i = 0; i < 4; i += 1) slots[i] = null;
      for (const c of backChains) {
        c.litLinks = 0;
        c.retract = 0;
        c.opacity = 1;
      }
      placeAllOnFloor();
      rebuildAllChainsGeometry();
      setStatus('Réinitialisé : le coffre est de nouveau scellé par ses 4 chaînes.');
    }

    // Clic sur le levier : bascule en position basse et valide la combinaison des blasons
    leverBtn?.addEventListener('click', () => {
      if (solved) return;
      if (leverResetTimer !== null) {
        window.clearTimeout(leverResetTimer);
        leverResetTimer = null;
      }
      leverDown = !leverDown;
      if (leverImg) leverImg.src = leverDown ? LEVER_DOWN_SRC : LEVER_UP_SRC;

      if (leverDown) {
        handleCheck();
        // Si la combinaison n'est pas encore bonne, le levier remonte automatiquement
        if (!solved) {
          leverResetTimer = window.setTimeout(() => {
            leverDown = false;
            if (leverImg) leverImg.src = LEVER_UP_SRC;
            leverResetTimer = null;
          }, 550);
        }
      }
    });

    root.querySelector<HTMLButtonElement>('[data-action="reset"]')?.addEventListener('click', handleReset);

    // Clic sur le coffre : ne s'ouvre qu'au clic une fois les 4 chaînes tombées, puis passe en sandwich ouvert (back / loot / front)
    chestHit?.addEventListener('click', () => {
      if (chestLooted) return;
      if (chestUnlocked) {
        chestLooted = true;
        chestHit.classList.remove('is-priority');
        chestHit.classList.add('is-done');
        chestHit.style.pointerEvents = 'none';
        if (chestImg) chestImg.hidden = true;
        if (chestOpenBack) chestOpenBack.hidden = false;
        if (chestLootEl) chestLootEl.hidden = false;
        if (chestOpenFront) chestOpenFront.hidden = false;

        const openLayers = [chestOpenBack, chestOpenFront].filter(
          (el): el is HTMLImageElement => el !== null,
        );
        if (openLayers.length > 0) {
          const openAnim = animate(openLayers, {
            scale: [0.97, 1.03, 1],
            duration: motionDuration(240),
            ease: 'outQuad',
          });
          activeTimelines.push(openAnim);
        }
        const lootBtns = chestLootEl
          ? Array.from(chestLootEl.querySelectorAll<HTMLButtonElement>('[data-loot]'))
          : [];
        if (lootBtns.length > 0) {
          const lootAnim = animate(lootBtns, {
            y: [22, 0],
            opacity: [0, 1],
            duration: motionDuration(300),
            ease: 'outBack',
          });
          activeTimelines.push(lootAnim);
        }
        setStatus(
          'Coffre ouvert ! Clique sur les 3 objets dedans pour les récupérer : Manivelle en bronze, Clé des cachots et Registre des rondes.',
          'ok',
        );
      } else {
        for (const s of sealChains) {
          sealChainsRenderer?.impulse(s.id, (Math.random() - 0.5) * 180, 90);
        }
        setStatus('Pas de serrure… Le coffre est maintenu fermé par ces 4 chaînes reliées aux blasons.');
      }
    });

    const LOOT_LABELS: Record<string, string> = {
      manivelle: 'Manivelle en bronze (inventaire — servira en salle 5)',
      'cle-cachots': 'Clé des cachots (inventaire — ouvre la salle 4)',
      'registre-rondes': 'Registre des rondes (preuve — disculpe le Connétable en salle 7)',
    };
    chestLootEl?.querySelectorAll<HTMLButtonElement>('[data-loot]').forEach((btn) => {
      const lootId = btn.dataset.loot;
      if (!lootId) return;
      btn.addEventListener('click', () => {
        if (collectedLoot.has(lootId)) return;
        collectedLoot.add(lootId);
        btn.disabled = true;
        const fromRect = btn.getBoundingClientRect();
        btn.hidden = true;
        pouchHud?.flyToPouch({
          fromEl: fromRect,
          entryId: lootId as 'manivelle' | 'cle-cachots' | 'registre-rondes',
        });
        const remaining = 3 - collectedLoot.size;
        const label = LOOT_LABELS[lootId] ?? lootId;
        setStatus(
          remaining === 0
            ? `Récupéré : ${label}. Le coffre est vidé — direction les cachots (Salle 4) !`
            : `Récupéré : ${label}. Encore ${remaining} objet(s) dans le coffre.`,
          'ok',
        );
      });
    });

    // Gag 1 : Heaume + support — vacille de plus en plus au fil des clics répétés jusqu'à basculer et dévoiler le levier
    heaumeHit?.addEventListener('click', () => {
      if (heaumeFallen || !heaumeImg) return;
      heaumeEnergy = Math.min(1.4, heaumeEnergy + 0.36);

      if (heaumeEnergy >= 1.15) {
        heaumeFallen = true;
        const startAngle = heaumeAngle;
        heaumeAngle = 0;
        heaumeVel = 0;
        heaumeEnergy = 0;
        heaumeHit.classList.add('is-done');
        heaumeHit.style.pointerEvents = 'none';
        const tl = createTimeline();
        tl.add(heaumeImg, {
          rotate: [startAngle, 86],
          duration: motionDuration(480),
          ease: 'inQuad',
        }).add(heaumeImg, {
          rotate: [86, 79, 85],
          duration: motionDuration(240),
          ease: 'outQuad',
        });
        activeTimelines.push(tl);
        setStatus('BADABOUM ! Le support et son heaume s’effondrent au sol, dévoilant un levier caché derrière eux…', 'ok');
      } else {
        const pushDir =
          Math.abs(heaumeVel) > 6
            ? Math.sign(heaumeVel)
            : heaumeAngle >= 0
              ? -1
              : 1;
        const impulse = (22 + heaumeEnergy * 48) * (0.9 + Math.random() * 0.2);
        heaumeVel += pushDir * impulse;
        setStatus('Le support du heaume vacille… il est lourd, insiste pour le faire basculer !');
      }
    });

    // Gag 2 : Mannequin — lâche immédiatement la boule de papier dès le premier clic, puis continue de se balancer
    mannequinHit?.addEventListener('click', () => {
      const pushDir =
        Math.abs(dummyVel) > 6
          ? Math.sign(dummyVel)
          : dummyAngle >= 0
            ? -1
            : 1;
      const impulse = (56 + Math.random() * 20);
      dummyVel += pushDir * impulse;

      if (!dummyNoteDropped) {
        dummyNoteDropped = true;
        mannequinHit.classList.add('is-done');
        if (dummyNoteBtn) {
          dummyNoteBtn.hidden = false;
          const dropAnim = animate(dummyNoteBtn, {
            y: [-130, 0],
            x: [26, 0],
            rotate: [-165, 14],
            scale: [0.65, 1],
            opacity: [0, 1],
            duration: motionDuration(620),
            ease: 'outBounce',
          });
          activeTimelines.push(dropAnim);
        }
        setStatus('Une boule de papier vient de tomber de la paille du mannequin ! Clique dessus pour la déplier.', 'ok');
      } else {
        setStatus('Le mannequin d’entraînement encaisse sans broncher.');
      }
    });

    const openNoteModal = (): void => {
      if (!noteModalEl) return;
      noteModalEl.hidden = false;
      if (noteSheetEl) {
        const unfoldAnim = animate(noteSheetEl, {
          scale: [0.82, 1],
          rotate: [-4, -1.2],
          opacity: [0, 1],
          duration: motionDuration(240),
          ease: 'outBack',
        });
        activeTimelines.push(unfoldAnim);
      }
    };
    const closeNoteModal = (): void => {
      if (noteModalEl) noteModalEl.hidden = true;
    };

    dummyNoteBtn?.addEventListener('click', openNoteModal);
    root.querySelector<HTMLButtonElement>('[data-action="close-note"]')?.addEventListener('click', closeNoteModal);
    noteModalEl?.addEventListener('click', (e) => {
      if (e.target === noteModalEl) closeNoteModal();
    });
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' && noteModalEl && !noteModalEl.hidden) {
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
        if (body.slotIndex !== null) {
          snapBodyToSlot(body, body.slotIndex);
        } else {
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
      backChainsRenderer?.resize();
      sealChainsRenderer?.resize();
      placeAllOnFloor();
      rebuildAllChainsGeometry();
      physicsRafId = window.requestAnimationFrame(stepShieldsPhysics);
    });
  }

  function unmount(): void {
    stopAnimations();
    window.cancelAnimationFrame(physicsRafId);
    pouchHud?.destroy();
    pouchHud = null;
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

  return {
    id: 'chains-s3',
    label: 'Chaînes & Boucliers (S3)',
    roomTag: 'Salle 3',
    mount,
    unmount,
  };
}
