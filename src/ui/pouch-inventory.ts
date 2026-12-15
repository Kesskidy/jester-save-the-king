import { animate, createTimeline } from 'animejs';
import { asset } from '../engine/assets';
import { motionDuration } from '../engine/motion';
import {
  clampInsideCircle,
  findCraftRecipe,
  stepPouchPhysics,
  type PouchBody,
} from '../engine/pouch';
import type { GameStore } from '../engine/state';
import type { ItemId } from '../engine/types';

export interface ItemVisualMeta {
  label: string;
  shortLabel: string;
  color: string;
  /** Asset réel détouré (sans bulle) si disponible */
  src?: string;
  /** Composition de plusieurs sprites superposés (ex. marionnette = crâne + chapeau) */
  composite?: ReadonlyArray<{ src: string; style: string }>;
  /** Ajustement fin optionnel par objet (défaut 1) */
  scaleBoost?: number;
}

export const ITEM_VISUALS: Record<ItemId, ItemVisualMeta> = {
  'tige-fer': {
    label: 'Tige de fer',
    shortLabel: 'Tige',
    color: '#586069',
    src: asset('salle1/salle1_obj_tige.webp'),
    scaleBoost: 1.15,
  },
  crochet: {
    label: 'Crochet',
    shortLabel: 'Crochet',
    color: '#7d8590',
    src: asset('salle1/salle1_obj_crochet.webp'),
  },
  'tige-crochet': {
    label: 'Tige + Crochet',
    shortLabel: 'Tige + Crochet',
    color: '#a67c52',
    src: asset('salle1/salle1_obj_tige-crochet.webp'),
    scaleBoost: 1.2,
  },
  'cle-couloir': {
    label: 'Clé du couloir',
    shortLabel: 'Clé',
    color: '#c99738',
    src: asset('salle1/salle1_obj_cle.webp'),
  },
  'plan-table': {
    label: 'Plan de table',
    shortLabel: 'Plan',
    color: '#b89b6a',
    src: asset('salle2/salle2_obj_plan-table.webp'),
  },
  'cle-cachots': {
    label: 'Clé des cachots',
    shortLabel: 'Clé cachots',
    color: '#6b7280',
    src: asset('salle3/salle3_obj_cle-cachots.webp'),
  },
  manivelle: {
    label: 'Manivelle en bronze',
    shortLabel: 'Manivelle',
    color: '#9c6644',
    src: asset('salle3/salle3_obj_manivelle.webp'),
  },
  'crane-bois': {
    label: 'Crâne en bois',
    shortLabel: 'Crâne',
    color: '#b08968',
    src: asset('salle4/salle4_obj_crane.webp'),
  },
  'chapeau-garde': {
    label: 'Chapeau de garde',
    shortLabel: 'Chapeau',
    color: '#3b5249',
    src: asset('salle4/salle4_obj_chapeau-garde.webp'),
  },
  marionnette: {
    label: 'Marionnette',
    shortLabel: 'Marionnette',
    color: '#7f4f24',
    scaleBoost: 1.12,
    composite: [
      {
        src: asset('salle4/salle4_obj_crane.webp'),
        style: 'position:absolute;left:12%;top:32%;width:76%;height:68%;object-fit:contain;',
      },
      {
        src: asset('salle4/salle4_obj_chapeau-garde.webp'),
        style: 'position:absolute;left:8%;top:2%;width:84%;height:56%;object-fit:contain;transform:rotate(-8deg);',
      },
    ],
  },
  'billet-chiffre': { label: 'Billet chiffré', shortLabel: 'Billet', color: '#c2a878' },
};

/**
 * Coordonnées exactes (%) mesurées sur public/assets/common/common_ui_inventaire-fond.webp (1920×1080)
 * - Disque sombre intérieur de la bourse (avec marge intérieure contre les plis du cuir)
 * - Creux de la paume ouverte du Bouffon
 */
const SCENE_ZONES = {
  pouch: { cxPct: 31.95, cyPct: 48.9, radiusHeightPct: 22.8 },
  palm: { cxPct: 75.2, cyPct: 59.5, radiusHeightPct: 16.5 },
} as const;

/** Échelle dynamique entre le fond sombre du sac (plus loin) et la paume de la main (plus proche) */
const SCALE_IN_POUCH = 0.72;
const SCALE_IN_PALM = 1.26;
const SCALE_LIFT_BONUS = 0.08;

export interface PouchInventoryOptions {
  store: GameStore;
  backgroundSrc?: string;
  onCraft?: (a: ItemId, b: ItemId, result: ItemId) => void;
}

export interface PouchInventoryHandle {
  syncFromStore(): void;
  destroy(): void;
}

interface RenderedPouchItem {
  body: PouchBody;
  el: HTMLElement;
  /** Facteur d'agrandissement auto pour compenser les silhouettes fines (tige, crochet, clé…) */
  visualScale: number;
  /** Échelle courante lissée (0.72 dans le sac → 1.26 dans la paume) */
  currentScale: number;
  cleanup: () => void;
}

/**
 * Mesure la proportion de pixels opaques d'un sprite sur un mini canvas 32×32
 * pour agrandir automatiquement les objets très fins (tige, crochet, clé) sans grossir les objets pleins.
 */
function computeAutoVisualScale(img: HTMLImageElement): number {
  if (!img.naturalWidth || !img.naturalHeight) return 1;
  try {
    const sampleSize = 32;
    const c = document.createElement('canvas');
    c.width = sampleSize;
    c.height = sampleSize;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return 1;

    const aspect = img.naturalWidth / img.naturalHeight;
    let drawW = sampleSize;
    let drawH = sampleSize;
    if (aspect > 1) {
      drawH = sampleSize / aspect;
    } else {
      drawW = sampleSize * aspect;
    }
    ctx.drawImage(
      img,
      (sampleSize - drawW) * 0.5,
      (sampleSize - drawH) * 0.5,
      drawW,
      drawH,
    );

    const data = ctx.getImageData(0, 0, sampleSize, sampleSize).data;
    let opaqueCount = 0;
    for (let i = 3; i < data.length; i += 4) {
      if ((data[i] ?? 0) > 25) opaqueCount += 1;
    }
    const fillRatio = opaqueCount / (sampleSize * sampleSize);
    // Cible ~42 % de remplissage visuel ; un objet fin (ex. 12 %) est boosté jusqu'à ×1.75
    const boost = Math.sqrt(0.42 / Math.max(0.09, fillRatio));
    return Math.max(0.95, Math.min(1.75, boost));
  } catch {
    return 1;
  }
}

function smoothstep(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

/**
 * Inventaire RP plein cadre 16:9 sans texte ni bulles :
 * - À gauche : bourse ouverte avec physique libre 2D dans le disque sombre.
 * - À droite : paume de la main ouverte pour assembler 2 objets.
 * - Échelle dynamique continue entre le fond de la bourse (petit) et la main (grand).
 */
export function mountPouchInventory(
  container: HTMLElement,
  options: PouchInventoryOptions,
): PouchInventoryHandle {
  const { store } = options;
  const bgSrc = options.backgroundSrc ?? asset('common/common_ui_inventaire-fond.webp');

  const items = new Map<ItemId, RenderedPouchItem>();
  let palmIds: ItemId[] = [];
  let crafting = false;
  let zCounter = 20;
  let rafId = 0;
  let activeAnims: Array<{ pause(): void }> = [];
  let destroyed = false;

  container.innerHTML = `
    <div class="pouch-rp-wrap">
      <div class="pouch-rp-stage" data-slot="arena">
        <img class="pouch-rp-bg" src="${bgSrc}" alt="Bourse et main du Bouffon" draggable="false" />
        <div class="pouch-palm-flash" data-slot="palm-flash"
             style="left:${SCENE_ZONES.palm.cxPct}%;top:${SCENE_ZONES.palm.cyPct}%;"></div>
        <div class="pouch-items-layer" data-slot="items-layer"></div>
      </div>
    </div>
  `;

  const arena = container.querySelector<HTMLElement>('[data-slot="arena"]');
  const palmFlashEl = container.querySelector<HTMLElement>('[data-slot="palm-flash"]');
  const itemsLayer = container.querySelector<HTMLElement>('[data-slot="items-layer"]');

  if (!arena || !itemsLayer) {
    return { syncFromStore: () => {}, destroy: () => {} };
  }

  function getSceneMetrics(): {
    width: number;
    height: number;
    baseItemSize: number;
    pouch: { cx: number; cy: number; r: number };
    palm: { cx: number; cy: number; r: number };
  } {
    const r = arena!.getBoundingClientRect();
    const width = Math.max(320, r.width);
    const height = Math.max(180, r.height);
    return {
      width,
      height,
      baseItemSize: height * 0.17,
      pouch: {
        cx: (width * SCENE_ZONES.pouch.cxPct) / 100,
        cy: (height * SCENE_ZONES.pouch.cyPct) / 100,
        r: (height * SCENE_ZONES.pouch.radiusHeightPct) / 100,
      },
      palm: {
        cx: (width * SCENE_ZONES.palm.cxPct) / 100,
        cy: (height * SCENE_ZONES.palm.cyPct) / 100,
        r: (height * SCENE_ZONES.palm.radiusHeightPct) / 100,
      },
    };
  }

  /**
   * Calcule l'échelle cible en fonction de la profondeur visuelle :
   * petit au fond du sac -> grandit fluidement en sortant vers la paume -> grand sur la main.
   */
  function computeTargetScale(body: PouchBody): number {
    const m = getSceneMetrics();
    if (!body.dragging) {
      return body.zone === 'palm' ? SCALE_IN_PALM : SCALE_IN_POUCH;
    }

    // Projection continue entre le centre de la bourse (0) et le centre de la paume (1)
    const vx = m.palm.cx - m.pouch.cx;
    const vy = m.palm.cy - m.pouch.cy;
    const lenSq = Math.max(1, vx * vx + vy * vy);
    const projT = ((body.x - m.pouch.cx) * vx + (body.y - m.pouch.cy) * vy) / lenSq;

    // Dès qu'on sort du disque sombre du sac, on prend aussi de la hauteur
    const distFromPouch = Math.hypot(body.x - m.pouch.cx, body.y - m.pouch.cy);
    const exitT = (distFromPouch - m.pouch.r * 0.55) / (m.pouch.r * 0.9);

    const depthT = smoothstep(Math.max(projT, exitT * 0.7));
    return SCALE_IN_POUCH + (SCALE_IN_PALM - SCALE_IN_POUCH) * depthT + SCALE_LIFT_BONUS;
  }

  function applyTransform(entry: RenderedPouchItem): void {
    const { baseItemSize } = getSceneMetrics();
    const boxSize = baseItemSize * entry.visualScale;
    const { x, y, rotation } = entry.body;
    const left = x - boxSize * 0.5;
    const top = y - boxSize * 0.5;
    entry.el.style.width = `${boxSize.toFixed(1)}px`;
    entry.el.style.height = `${boxSize.toFixed(1)}px`;
    entry.el.style.transform = `translate3d(${left.toFixed(1)}px, ${top.toFixed(1)}px, 0) scale(${entry.currentScale.toFixed(3)}) rotate(${rotation.toFixed(1)}deg)`;
  }

  function updateItemPhysicsRadius(entry: RenderedPouchItem): void {
    const { baseItemSize } = getSceneMetrics();
    // Rayon physique raisonnable (les objets fins boostés ne bloquent pas tout le sac)
    entry.body.radius = baseItemSize * SCALE_IN_POUCH * 0.42 * Math.min(1.22, entry.visualScale);
  }

  function arrangePalmItems(animateGlide: boolean): void {
    const { palm } = getSceneMetrics();

    palmIds.forEach((id, idx) => {
      const entry = items.get(id);
      if (!entry || entry.body.dragging) return;
      const offsetX = palmIds.length === 2 ? (idx === 0 ? -palm.r * 0.36 : palm.r * 0.36) : 0;
      const offsetY = palmIds.length === 2 ? (idx === 0 ? -palm.r * 0.1 : palm.r * 0.12) : 0;
      const targetX = palm.cx + offsetX;
      const targetY = palm.cy + offsetY;
      const targetRot = palmIds.length === 2 ? (idx === 0 ? -10 : 10) : 0;

      if (animateGlide) {
        const anim = animate(entry.body, {
          x: targetX,
          y: targetY,
          rotation: targetRot,
          duration: motionDuration(180),
          ease: 'outCubic',
          onUpdate: () => applyTransform(entry),
        });
        activeAnims.push(anim);
      } else {
        entry.body.x = targetX;
        entry.body.y = targetY;
        entry.body.rotation = targetRot;
        entry.body.vx = 0;
        entry.body.vy = 0;
        entry.body.vr = 0;
        applyTransform(entry);
      }
    });
  }

  function sendBackToPouch(entry: RenderedPouchItem): void {
    const { pouch } = getSceneMetrics();
    entry.body.zone = 'pouch';
    palmIds = palmIds.filter((id) => id !== entry.body.id);

    const targetX = pouch.cx + (Math.random() - 0.5) * pouch.r * 0.65;
    const targetY = pouch.cy + (Math.random() - 0.5) * pouch.r * 0.65;
    entry.body.vx = 0;
    entry.body.vy = 0;
    const anim = animate(entry.body, {
      x: targetX,
      y: targetY,
      duration: motionDuration(230),
      ease: 'outCubic',
      onUpdate: () => applyTransform(entry),
    });
    activeAnims.push(anim);
  }

  function tryCraftInPalm(): void {
    if (crafting || palmIds.length !== 2) return;
    const idA = palmIds[0];
    const idB = palmIds[1];
    if (!idA || !idB) return;

    const recipe = findCraftRecipe(idA, idB);
    if (!recipe) {
      // Pas de recette : il ne se passe rien
      return;
    }

    const entryA = items.get(idA);
    const entryB = items.get(idB);
    if (!entryA || !entryB) return;

    crafting = true;
    const { palm } = getSceneMetrics();
    const tl = createTimeline({ defaults: { ease: 'inOutQuad' } });

    tl.add(
      entryA.body,
      {
        x: palm.cx,
        y: palm.cy,
        rotation: 20,
        duration: motionDuration(210),
        onUpdate: () => applyTransform(entryA),
      },
      0,
    ).add(
      entryB.body,
      {
        x: palm.cx,
        y: palm.cy,
        rotation: -20,
        duration: motionDuration(210),
        onUpdate: () => applyTransform(entryB),
      },
      0,
    );

    if (palmFlashEl) {
      tl.add(
        palmFlashEl,
        {
          opacity: [0, 0.92, 0],
          scale: [0.35, 1.25, 1.45],
          duration: motionDuration(360),
          ease: 'outQuad',
        },
        motionDuration(140),
      );
    }

    tl.add(
      { done: 0 },
      {
        done: 1,
        duration: 1,
        onComplete: () => {
          palmIds = [recipe.result];
          store.combineItems(recipe.a, recipe.b, recipe.result);
          crafting = false;

          const created = items.get(recipe.result);
          if (created) {
            created.body.zone = 'palm';
            created.body.x = palm.cx;
            created.body.y = palm.cy;
            created.body.rotation = 0;
            created.currentScale = SCALE_IN_PALM * 0.72;
            applyTransform(created);
          }

          options.onCraft?.(recipe.a, recipe.b, recipe.result);
        },
      },
      motionDuration(220),
    );

    activeAnims.push(tl);
  }

  function createItemElement(id: ItemId, initialZone: 'pouch' | 'palm'): RenderedPouchItem {
    const meta = ITEM_VISUALS[id];
    const { pouch, palm, baseItemSize } = getSceneMetrics();

    const angle = Math.random() * Math.PI * 2;
    const dist = Math.random() * Math.max(8, pouch.r - baseItemSize * 0.42);
    const startX = initialZone === 'palm' ? palm.cx : pouch.cx + Math.cos(angle) * dist;
    const startY = initialZone === 'palm' ? palm.cy : pouch.cy + Math.sin(angle) * dist;

    const hasVisual = Boolean(meta.src || meta.composite);
    const el = document.createElement('div');
    el.className = hasVisual ? 'pouch-rp-item' : 'pouch-rp-item is-fallback';
    el.setAttribute('role', 'button');
    el.tabIndex = 0;
    el.setAttribute('aria-label', meta.label);
    el.title = meta.label;

    const body: PouchBody = {
      id,
      x: startX,
      y: startY,
      vx: 0,
      vy: 0,
      rotation: initialZone === 'palm' ? 0 : (Math.random() - 0.5) * 32,
      vr: 0,
      radius: baseItemSize * SCALE_IN_POUCH * 0.42,
      zone: initialZone,
      dragging: false,
    };

    const entry: RenderedPouchItem = {
      body,
      el,
      visualScale: meta.scaleBoost ?? 1,
      currentScale: initialZone === 'palm' ? SCALE_IN_PALM : SCALE_IN_POUCH,
      cleanup: () => {},
    };

    if (meta.composite) {
      for (const layer of meta.composite) {
        const img = document.createElement('img');
        img.src = layer.src;
        img.alt = '';
        img.draggable = false;
        img.style.cssText = `${layer.style}pointer-events:none;display:block;`;
        el.appendChild(img);
      }
    } else if (meta.src) {
      const img = document.createElement('img');
      img.src = meta.src;
      img.alt = meta.label;
      img.draggable = false;
      img.addEventListener('load', () => {
        if (destroyed) return;
        const autoBoost = computeAutoVisualScale(img);
        entry.visualScale = autoBoost * (meta.scaleBoost ?? 1);
        updateItemPhysicsRadius(entry);
        applyTransform(entry);
      });
      el.appendChild(img);
    } else {
      // Fallback sobre sans bulle circulaire en attendant le WebP détouré
      el.style.setProperty('--fallback-bg', meta.color);
      const span = document.createElement('span');
      span.className = 'pouch-rp-fallback-label';
      span.textContent = meta.shortLabel;
      el.appendChild(span);
    }

    zCounter += 1;
    el.style.zIndex = String(zCounter);
    itemsLayer!.appendChild(el);
    updateItemPhysicsRadius(entry);
    applyTransform(entry);

    let activePointerId: number | null = null;
    let offsetX = 0;
    let offsetY = 0;
    let lastX = 0;
    let lastY = 0;
    let lastT = 0;
    let throwVx = 0;
    let throwVy = 0;

    const onDown = (e: PointerEvent): void => {
      if (crafting) return;
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      e.preventDefault();

      activePointerId = e.pointerId;
      el.setPointerCapture(e.pointerId);
      body.dragging = true;
      body.vx = 0;
      body.vy = 0;
      body.vr = 0;
      zCounter += 1;
      el.style.zIndex = String(zCounter);
      el.classList.add('is-held');

      const aRect = arena!.getBoundingClientRect();
      offsetX = e.clientX - aRect.left - body.x;
      offsetY = e.clientY - aRect.top - body.y;
      lastX = e.clientX;
      lastY = e.clientY;
      lastT = performance.now();
      throwVx = 0;
      throwVy = 0;

      if (body.zone === 'palm') {
        palmIds = palmIds.filter((pid) => pid !== id);
        body.zone = 'pouch';
        arrangePalmItems(true);
      }
    };

    const onMove = (e: PointerEvent): void => {
      if (e.pointerId !== activePointerId) return;
      const aRect = arena!.getBoundingClientRect();
      body.x = e.clientX - aRect.left - offsetX;
      body.y = e.clientY - aRect.top - offsetY;

      const now = performance.now();
      const dt = Math.max(8, now - lastT) / 1000;
      throwVx = Math.max(-520, Math.min(520, (e.clientX - lastX) / dt));
      throwVy = Math.max(-520, Math.min(520, (e.clientY - lastY) / dt));
      lastX = e.clientX;
      lastY = e.clientY;
      lastT = now;

      applyTransform(entry);
    };

    const finishDrag = (e: PointerEvent): void => {
      if (e.pointerId !== activePointerId) return;
      activePointerId = null;
      if (el.hasPointerCapture(e.pointerId)) {
        el.releasePointerCapture(e.pointerId);
      }
      body.dragging = false;
      el.classList.remove('is-held');

      const m = getSceneMetrics();
      const distToPalm = Math.hypot(body.x - m.palm.cx, body.y - m.palm.cy);
      const distToPouch = Math.hypot(body.x - m.pouch.cx, body.y - m.pouch.cy);

      if (distToPalm <= m.palm.r * 1.18 && palmIds.length < 2) {
        body.zone = 'palm';
        body.vx = 0;
        body.vy = 0;
        body.vr = 0;
        palmIds.push(id);
        arrangePalmItems(true);
        tryCraftInPalm();
      } else if (distToPouch <= m.pouch.r * 1.08) {
        body.zone = 'pouch';
        body.vx = throwVx * 0.55;
        body.vy = throwVy * 0.55;
        body.vr = Math.max(-110, Math.min(110, throwVx * 0.18));
      } else {
        sendBackToPouch(entry);
      }
    };

    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', finishDrag);
    el.addEventListener('pointercancel', finishDrag);

    entry.cleanup = () => {
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', finishDrag);
      el.removeEventListener('pointercancel', finishDrag);
      el.remove();
    };

    return entry;
  }

  function syncFromStore(): void {
    const inv = store.get().inventory;
    const invSet = new Set(inv);

    for (const [id, entry] of items) {
      if (!invSet.has(id)) {
        entry.cleanup();
        items.delete(id);
      }
    }
    palmIds = palmIds.filter((id) => invSet.has(id));

    for (const id of inv) {
      if (!items.has(id)) {
        const zone: 'pouch' | 'palm' = palmIds.includes(id) ? 'palm' : 'pouch';
        items.set(id, createItemElement(id, zone));
      }
    }
  }

  let lastTime = performance.now();
  function tick(now: number): void {
    if (destroyed) return;
    const dt = Math.min(0.033, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;

    const m = getSceneMetrics();
    const allBodies = Array.from(items.values(), (it) => it.body);
    stepPouchPhysics(allBodies, { x: m.pouch.cx, y: m.pouch.cy }, m.pouch.r, dt);

    // Lissage exponentiel fluide de l'échelle entre la bourse (petit) et la main (grand)
    const scaleLerp = 1 - Math.exp(-13 * dt);
    for (const entry of items.values()) {
      const targetScale = computeTargetScale(entry.body);
      if (Math.abs(targetScale - entry.currentScale) > 0.001) {
        entry.currentScale += (targetScale - entry.currentScale) * scaleLerp;
      } else {
        entry.currentScale = targetScale;
      }
      applyTransform(entry);
    }

    rafId = window.requestAnimationFrame(tick);
  }

  const onResize = (): void => {
    const m = getSceneMetrics();
    for (const entry of items.values()) {
      updateItemPhysicsRadius(entry);
      if (entry.body.zone === 'pouch') {
        const c = clampInsideCircle(
          { x: entry.body.x, y: entry.body.y },
          { x: m.pouch.cx, y: m.pouch.cy },
          Math.max(8, m.pouch.r - entry.body.radius),
        );
        entry.body.x = c.x;
        entry.body.y = c.y;
      }
      applyTransform(entry);
    }
    arrangePalmItems(false);
  };

  window.addEventListener('resize', onResize);
  const unsubscribe = store.subscribe(syncFromStore);

  requestAnimationFrame(() => {
    if (destroyed) return;
    syncFromStore();
    rafId = window.requestAnimationFrame(tick);
  });

  return {
    syncFromStore,
    destroy(): void {
      destroyed = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      unsubscribe();
      for (const a of activeAnims) a.pause();
      activeAnims = [];
      for (const entry of items.values()) entry.cleanup();
      items.clear();
      container.innerHTML = '';
    },
  };
}
