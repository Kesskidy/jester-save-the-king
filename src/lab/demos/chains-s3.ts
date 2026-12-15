import { animate, createTimeline } from 'animejs';
import { asset } from '../../engine/assets';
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
import type { LabDemo, ShieldId } from '../../engine/types';
import { checkSeating } from '../../puzzles/seating';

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

/** Limites calibrées (%) de la pièce sur salle3_fond.webp */
const ROOM3_BOUNDS = {
  leftPct: 16,
  rightPct: 84,
  floorPct: 80,
} as const;

/** Tolérance magnétique serrée autour de la silhouette murale (proportionnelle à la taille du slot) */
const SNAP_MARGIN_X_RATIO = 0.14;
const SNAP_MARGIN_Y_RATIO = 0.12;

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
  let renderer: ChainCanvasRenderer | null = null;
  let rootEl: HTMLElement | null = null;
  let physicsRafId = 0;
  let activeTimelines: Array<{ pause(): void }> = [];
  let cleanups: Array<() => void> = [];

  function stopAnimations(): void {
    for (const tl of activeTimelines) tl.pause();
    activeTimelines = [];
  }

  function mount(root: HTMLElement): void {
    rootEl = root;
    const slots: Array<ShieldId | null> = [null, null, null, null];
    const bodies = new Map<ShieldId, ShieldBody>();
    let solved = false;
    let floorZCounter = 20;

    root.innerHTML = `
      <div class="lab-hud">
        <span><strong>Salle 3 — La salle des armes</strong> (Solution : Tour, Lion, Cerf, Corbeau)</span>
        <div class="lab-hud-actions">
          <button type="button" class="lab-btn is-primary" data-action="check">Valider l'ordre</button>
          <button type="button" class="lab-btn" data-action="reset">Reset</button>
        </div>
      </div>
      <div class="lab-body" style="display:flex;align-items:center;justify-content:center;background:#0b0d11;">
        <!-- Scène verrouillée en 16:9 pour aligner exactement les % sur salle3_fond.webp -->
        <div data-slot="arena"
             style="position:relative;height:100%;max-width:100%;aspect-ratio:16 / 9;user-select:none;overflow:hidden;">
          <img src="${asset('salle3/salle3_fond.webp')}" alt="Salle des armes" draggable="false"
               style="position:absolute;inset:0;width:100%;height:100%;object-fit:fill;display:block;pointer-events:none;z-index:0;" />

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

          <!-- Coffre placeholder calé sur le socle en pierre du fond -->
          <div data-slot="chest"
               style="position:absolute;left:50%;top:69.5%;transform:translateX(-50%);z-index:4;width:20%;height:11.5%;border:2px solid #8c5a36;border-radius:6px;background:rgba(43,30,22,0.88);display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;pointer-events:none;">
            <strong style="font-size:12px;">Coffre (placeholder)</strong>
            <small data-slot="chest-state" style="font-size:10px;color:var(--muted);">Verrouillé par chaînes</small>
          </div>

          <!-- Couche libre des 5 blasons -->
          <div data-slot="shields-layer" style="position:absolute;inset:0;z-index:6;pointer-events:none;"></div>
        </div>
      </div>
      <div class="lab-status" data-slot="status">
        Accroche 4 des 5 blasons dans le bon ordre sur le mur (Tour, Lion, Cerf, Corbeau), puis valide !
      </div>
    `;

    const arena = root.querySelector<HTMLElement>('[data-slot="arena"]');
    const canvas = root.querySelector<HTMLCanvasElement>('[data-slot="canvas"]');
    const chestEl = root.querySelector<HTMLElement>('[data-slot="chest"]');
    const chestStateEl = root.querySelector<HTMLElement>('[data-slot="chest-state"]');
    const shieldsLayer = root.querySelector<HTMLElement>('[data-slot="shields-layer"]');
    const statusEl = root.querySelector<HTMLElement>('[data-slot="status"]');

    if (!arena || !canvas || !chestEl || !shieldsLayer) return;

    function getMetrics(): {
      width: number;
      height: number;
      minX: number;
      maxX: number;
      floorY: number;
      shieldW: number;
      shieldH: number;
    } {
      const r = arena!.getBoundingClientRect();
      const width = Math.max(320, r.width);
      const height = Math.max(180, r.height);
      return {
        width,
        height,
        minX: (width * ROOM3_BOUNDS.leftPct) / 100,
        maxX: (width * ROOM3_BOUNDS.rightPct) / 100,
        floorY: (height * ROOM3_BOUNDS.floorPct) / 100,
        shieldW: width * 0.101,
        shieldH: height * 0.244,
      };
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
      const aRect = arena!.getBoundingClientRect();
      const cRect = chestEl!.getBoundingClientRect();
      return {
        x: cRect.left - aRect.left + cRect.width * ratio,
        y: cRect.top - aRect.top + cRect.height * 0.24,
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

    const chains: ChainInstance[] = INITIAL_ORDER.map((id, idx) => {
      const ratio = 0.14 + (idx / (INITIAL_ORDER.length - 1)) * 0.72;
      const end = getChestAnchor(ratio);
      return createChainInstance(`chain-${id}`, { x: end.x, y: end.y + 60 }, end, {
        segmentLength: 13,
        slackRatio: 1.12,
        minLinks: 24,
      });
    });

    const m0 = getMetrics();
    renderer = createChainCanvasRenderer(canvas, chains, {
      linkWidth: 16,
      linkHeight: 22,
      floorY: m0.floorY,
      minX: m0.minX,
      maxX: m0.maxX,
    });

    // Chargement automatique des 2 vrais maillons WebP
    const sprites: ChainSpriteSet = { front: null, side: null };
    const frontImg = new Image();
    frontImg.onload = () => {
      sprites.front = frontImg;
      renderer?.setSprites({ ...sprites });
    };
    frontImg.src = asset('salle3/salle3_obj_maillon-face.webp');

    const sideImg = new Image();
    sideImg.onload = () => {
      sprites.side = sideImg;
      renderer?.setSprites({ ...sprites });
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

    /**
     * Glisse un blason en douceur vers un emplacement mural (avec légère courbe et
     * synchronisation continue de la chaîne Verlet pour éviter tout « TP » brutal).
     */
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
      body.el.style.zIndex = options.zIndexDuring ?? '32';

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
      const { minX, maxX, floorY, shieldW, shieldH } = getMetrics();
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
        body.y = floorY - shieldH;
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
      renderer?.setBounds({ minX, maxX, floorY });

      for (const body of bodies.values()) {
        const start = getShieldChainAnchor(body);
        const end = getChestAnchor(body.chestAnchorRatio);
        const reach = computeRequiredChainReach(body.chestAnchorRatio);
        const currentDist = Math.max(1, Math.hypot(end.x - start.x, end.y - start.y));
        const ratio = Math.max(1.08, reach / currentDist);
        resetChainGeometry(body.chain, start, end, ratio);
      }
    }

    function createShieldBodies(): void {
      shieldsLayer!.innerHTML = '';
      bodies.clear();

      INITIAL_ORDER.forEach((id, idx) => {
        const meta = SHIELD_META[id];
        const chain = chains[idx];
        if (!chain) return;

        const chestAnchorRatio = 0.14 + (idx / (INITIAL_ORDER.length - 1)) * 0.72;
        const el = document.createElement('div');
        el.setAttribute('role', 'button');
        el.setAttribute('aria-label', `Bouclier ${meta.label}`);
        el.style.cssText = `
          position: absolute;
          left: 0;
          top: 0;
          pointer-events: auto;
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

          for (const c of chains) c.litLinks = 0;
        };

        const onMove = (e: PointerEvent): void => {
          if (e.pointerId !== activePointerId) return;
          const aRect = arena!.getBoundingClientRect();
          const { minX, maxX, floorY, shieldW, shieldH } = getMetrics();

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
          nextY = Math.max(4, Math.min(floorY - shieldH, nextY));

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
                  // Switch doux en arc rapide (~210 ms) : la chaîne glisse sans TP brutal
                  glideBodyToSlot(displaced, originSlot, {
                    durationMs: 210,
                    arcLiftPx: 14,
                    zIndexDuring: '520',
                  });
                } else {
                  // Le blason remplacé passe toujours devant (600 > 10) comme s'il était poussé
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
            // Calage doux et nerveux (110 ms) du blason posé sur son crochet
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
      const { minX, maxX, floorY, shieldW, shieldH } = getMetrics();
      const maxY = floorY - shieldH;

      for (const body of bodies.values()) {
        if (body.dragging || body.slotIndex !== null) {
          syncBodyChain(body);
          continue;
        }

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

          if (body.y >= maxY) {
            body.y = maxY;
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
        setStatus('Parfait ! Tour → Lion → Cerf → Corbeau : les chaînes se rétractent une par une !', 'ok');
        if (chestStateEl) chestStateEl.textContent = 'Ouvert ! (Registre, Clé, Manivelle)';

        const orderedChains: ChainInstance[] = [];
        for (const id of slots) {
          if (id) {
            const b = bodies.get(id);
            if (b) orderedChains.push(b.chain);
          }
        }
        for (const b of bodies.values()) {
          if (!orderedChains.includes(b.chain)) orderedChains.push(b.chain);
        }

        const tl = createTimeline({ defaults: { ease: 'inOutQuad' } });
        orderedChains.forEach((chain, i) => {
          chain.litLinks = chain.nodes.length;
          tl.add(
            chain,
            {
              retract: 1,
              duration: motionDuration(460),
              onBegin: () => {
                renderer?.impulse(chain.id, 0, -240);
              },
            },
            i === 0 ? 0 : '-=180',
          );
        });
        if (chestEl) {
          tl.add(chestEl, {
            scale: [1, 1.06, 1],
            duration: motionDuration(320),
          });
        }
        activeTimelines.push(tl);
      } else {
        for (const c of chains) c.litLinks = 0;
        for (const id of slots) {
          if (!id) continue;
          const body = bodies.get(id);
          if (!body) continue;
          body.chain.litLinks = result.correctCount * 3;
          renderer?.impulse(body.chain.id, (Math.random() - 0.5) * 300, 120);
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
          `Mauvais ordre : ${result.correctCount} blason(s) bien placé(s) (maillons illuminés en doré).`,
          'err',
        );
      }
    }

    function handleReset(): void {
      stopAnimations();
      solved = false;
      for (let i = 0; i < 4; i += 1) slots[i] = null;
      for (const c of chains) {
        c.litLinks = 0;
        c.retract = 0;
      }
      if (chestStateEl) chestStateEl.textContent = 'Verrouillé par chaînes';
      placeAllOnFloor();
      rebuildAllChainsGeometry();
      setStatus('Réinitialisé : les 5 blasons sont au sol.');
    }

    root.querySelector<HTMLButtonElement>('[data-action="check"]')?.addEventListener('click', handleCheck);
    root.querySelector<HTMLButtonElement>('[data-action="reset"]')?.addEventListener('click', handleReset);

    const onResize = (): void => {
      renderer?.resize();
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
      renderer?.resize();
      placeAllOnFloor();
      rebuildAllChainsGeometry();
      physicsRafId = window.requestAnimationFrame(stepShieldsPhysics);
    });
  }

  function unmount(): void {
    stopAnimations();
    window.cancelAnimationFrame(physicsRafId);
    for (const fn of cleanups) fn();
    cleanups = [];
    renderer?.destroy();
    renderer = null;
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
