import { animate, type JSAnimation } from 'animejs';
import { asset } from '../engine/assets';
import { motionDuration, prefersReducedMotion } from '../engine/motion';
import type { PouchEntryId } from '../engine/pouch';
import type { GameStore } from '../engine/state';
import type { ItemId } from '../engine/types';
import {
  isEvidenceId,
  ITEM_VISUALS,
  mountPouchInventory,
  type PouchInventoryHandle,
} from './pouch-inventory';

export const POUCH_ICON_SRC = asset('common/common_ui_bourse-icone.webp');
export const CLOSE_ICON_SRC = asset('common/common_ui_fermer.webp');

export interface PouchHudHooks {
  /** Permet de bloquer temporairement l'ouverture (ex. mini-jeu actif) */
  canOpen?: () => boolean;
  /** Appelé avant d'ouvrir la bourse (ex. fermer une modale ou un dialogue ouvert) */
  onBeforeOpen?: () => void;
  /** Appelé à chaque changement d'état ouvert/fermé de la bourse */
  onOpenChange?: (open: boolean) => void;
  onCraft?: (a: ItemId, b: ItemId, result: ItemId) => void;
  onInspect?: (id: PouchEntryId) => void;
}

export interface PouchHudOptions extends PouchHudHooks {
  store: GameStore;
  /** Conteneur où monter le bouton sac (défaut : sceneEl ; permet de l'insérer dans le dock bas-gauche du HUD) */
  buttonParent?: HTMLElement;
  /** Libellé accessible du bouton de fermeture de la bourse (défaut : 'Fermer le sac') */
  closeLabel?: string;
}

export interface FlyToPouchOptions {
  /** Élément DOM ou rectangle d'écran d'où décolle l'objet */
  fromEl: Element | DOMRect;
  /** Sprite à faire voler (sinon résolu via ITEM_VISUALS[entryId]) */
  src?: string;
  /** Identifiant d'objet ou preuve à ajouter au store à l'arrivée */
  entryId?: PouchEntryId;
  /** Ajoute automatiquement l'entrée au store à l'impact dans le sac (défaut : true si entryId défini) */
  addToStore?: boolean;
  /** Callback exécuté à l'arrivée de l'objet dans le sac */
  onArrive?: () => void;
}

export interface PouchHudHandle {
  open(): void;
  close(): void;
  toggle(): void;
  isOpen(): boolean;
  setHidden(hidden: boolean): void;
  setHighlight(highlighted: boolean, tooltip?: string): void;
  setHooks(hooks: PouchHudHooks): void;
  flyToPouch(opts: FlyToPouchOptions): void;
  jigglePouch(kind?: 'in' | 'out'): void;
  getBagCenterInScene(): { x: number; y: number };
  destroy(): void;
}

function getRect(source: Element | DOMRect): DOMRect {
  return source instanceof Element ? source.getBoundingClientRect() : source;
}

function resolveSpriteSrc(entryId?: PouchEntryId, explicitSrc?: string): string | null {
  if (explicitSrc) return explicitSrc;
  if (!entryId) return null;
  const meta = ITEM_VISUALS[entryId];
  return meta.src ?? meta.composite?.[0]?.src ?? null;
}

/**
 * Bouton sac RP + modale d'inventaire (avec bouton Retour) + animation juicy de collecte
 * réutilisables sur toutes les salles.
 */
export function mountPouchHud(sceneEl: HTMLElement, options: PouchHudOptions): PouchHudHandle {
  const { store } = options;
  const closeLabel = (options.closeLabel ?? 'Fermer le sac').replace(/\s*[×✕]\s*$/, '').trim() || 'Fermer le sac';

  let pouchHandle: PouchInventoryHandle | null = null;
  let anims: JSAnimation[] = [];
  let flyers: HTMLElement[] = [];
  let inFlightCount = 0;
  let destroyed = false;
  let hooks: PouchHudHooks = {
    canOpen: options.canOpen,
    onBeforeOpen: options.onBeforeOpen,
    onOpenChange: options.onOpenChange,
    onCraft: options.onCraft,
    onInspect: options.onInspect,
  };

  const bagBtn = document.createElement('button');
  bagBtn.type = 'button';
  bagBtn.className = 'pouch-hud-btn';
  bagBtn.setAttribute('aria-label', 'Ouvrir le sac du Bouffon');
  bagBtn.title = 'Ouvrir le sac du Bouffon';
  bagBtn.innerHTML = `
    <img class="pouch-hud-icon" src="${POUCH_ICON_SRC}" alt="" draggable="false" />
    <span class="pouch-hud-count" data-slot="count">0</span>
    <span class="pouch-hud-dot" data-slot="dot" hidden></span>
  `;

  const modalEl = document.createElement('div');
  modalEl.className = 'pouch-hud-modal';
  modalEl.hidden = true;
  modalEl.setAttribute('role', 'dialog');
  modalEl.setAttribute('aria-modal', 'true');
  modalEl.setAttribute('aria-label', 'Sac et main du Bouffon');
  modalEl.innerHTML = `
    <div class="pouch-hud-host" data-slot="host"></div>
    <button type="button" class="ui-close-btn pouch-hud-close" data-action="close-pouch" aria-label="${closeLabel}" title="${closeLabel} (Échap)">
      <img src="${CLOSE_ICON_SRC}" alt="" draggable="false" />
    </button>
  `;

  (options.buttonParent ?? sceneEl).appendChild(bagBtn);
  sceneEl.appendChild(modalEl);

  const iconEl = bagBtn.querySelector<HTMLImageElement>('.pouch-hud-icon')!;
  const countEl = bagBtn.querySelector<HTMLElement>('[data-slot="count"]')!;
  const dotEl = bagBtn.querySelector<HTMLElement>('[data-slot="dot"]')!;
  const hostEl = modalEl.querySelector<HTMLElement>('[data-slot="host"]')!;
  const closeBtn = modalEl.querySelector<HTMLButtonElement>('[data-action="close-pouch"]')!;

  function trackAnim(a: JSAnimation): JSAnimation {
    anims.push(a);
    return a;
  }

  function syncCount(): void {
    const s = store.get();
    const total = Math.max(0, s.inventory.length + s.evidence.length - inFlightCount);
    countEl.textContent = String(total);
    bagBtn.setAttribute('aria-label', `Ouvrir le sac du Bouffon (${total} objet${total > 1 ? 's' : ''})`);
  }

  function jigglePouch(kind: 'in' | 'out' = 'in'): void {
    if (destroyed) return;
    if (prefersReducedMotion()) {
      trackAnim(animate(countEl, { scale: [1, 1.25, 1], duration: 140, ease: 'outQuad' }));
      return;
    }

    if (kind === 'in') {
      // Déformation organique : le sac s'écrase puis rebondit comme si un objet venait d'y tomber
      trackAnim(
        animate(iconEl, {
          scaleX: [1, 1.3, 0.84, 1.12, 0.96, 1],
          scaleY: [1, 0.74, 1.22, 0.92, 1.04, 1],
          rotate: [0, -9, 7, -3, 0],
          duration: 520,
          ease: 'outQuad',
        }),
      );
      trackAnim(
        animate(countEl, {
          scale: [1, 1.48, 0.92, 1.12, 1],
          duration: 420,
          ease: 'outBack',
        }),
      );
    } else {
      trackAnim(
        animate(iconEl, {
          scaleX: [1, 0.88, 1.14, 1],
          scaleY: [1, 1.16, 0.92, 1],
          rotate: [0, 6, -4, 0],
          duration: 340,
          ease: 'outQuad',
        }),
      );
    }
  }

  function getBagCenterInScene(): { x: number; y: number } {
    const sceneRect = sceneEl.getBoundingClientRect();
    const bagRect = bagBtn.getBoundingClientRect();
    if (bagRect.width > 0 && bagRect.height > 0) {
      return {
        x: bagRect.left - sceneRect.left + bagRect.width * 0.5,
        y: bagRect.top - sceneRect.top + bagRect.height * 0.38,
      };
    }
    return { x: sceneRect.width * 0.055, y: sceneRect.height * 0.9 };
  }

  function commitEntry(entryId?: PouchEntryId, addToStore?: boolean): boolean {
    if (!entryId || addToStore === false) return false;
    const s = store.get();
    if (isEvidenceId(entryId)) {
      if (s.evidence.includes(entryId)) return false;
      store.addEvidence(entryId);
      return true;
    }
    if (s.inventory.includes(entryId)) return false;
    store.addItem(entryId);
    return true;
  }

  function flyToPouch(opts: FlyToPouchOptions): void {
    if (destroyed) return;
    const src = resolveSpriteSrc(opts.entryId, opts.src);
    const sceneRect = sceneEl.getBoundingClientRect();
    const fromRect = getRect(opts.fromEl);

    // Commit immédiat dans le store pour ne jamais perdre un objet/preuve si le joueur quitte ou recharge pendant le vol
    const willAnimate = Boolean(src && sceneRect.width > 0 && fromRect.width > 0 && !prefersReducedMotion());
    let countedInFlight = false;
    if (willAnimate) {
      countedInFlight = commitEntry(opts.entryId, opts.addToStore);
      if (countedInFlight) {
        inFlightCount += 1;
        syncCount();
      }
    } else {
      commitEntry(opts.entryId, opts.addToStore);
      syncCount();
      jigglePouch('in');
      opts.onArrive?.();
      return;
    }

    const startX = fromRect.left - sceneRect.left + fromRect.width * 0.5;
    const startY = fromRect.top - sceneRect.top + fromRect.height * 0.5;
    const end = getBagCenterInScene();
    const baseSize = Math.max(44, Math.min(124, Math.max(fromRect.width, fromRect.height)));

    // Sommet de la courbe parabolique : l'objet décolle franchement vers le haut avant de plonger dans le sac
    const dist = Math.hypot(end.x - startX, end.y - startY);
    const ctrlX = (startX + end.x) * 0.5 + (startX > end.x ? -dist * 0.08 : dist * 0.08);
    const ctrlY = Math.min(startY, end.y) - Math.max(70, Math.min(180, dist * 0.36));

    const flyer = document.createElement('img');
    flyer.className = 'pouch-hud-flyer';
    flyer.src = src!;
    flyer.alt = '';
    flyer.draggable = false;
    flyer.style.width = `${baseSize.toFixed(1)}px`;
    flyer.style.height = `${baseSize.toFixed(1)}px`;
    sceneEl.appendChild(flyer);
    flyers.push(flyer);

    const proxy = { t: 0 };
    const spinDir = startX >= end.x ? -1 : 1;

    const updatePos = (t: number): void => {
      const omt = 1 - t;
      const x = omt * omt * startX + 2 * omt * t * ctrlX + t * t * end.x;
      const y = omt * omt * startY + 2 * omt * t * ctrlY + t * t * end.y;
      // Pop initial (grossit au décollage pour bien passer au premier plan), puis plonge dans le sac
      const scale = t < 0.24 ? 1 + (t / 0.24) * 0.34 : 1.34 - ((t - 0.24) / 0.76) * 1.06;
      const rot = spinDir * (t * 28 - Math.sin(t * Math.PI) * 16);
      const opacity = t > 0.84 ? Math.max(0, 1 - (t - 0.84) / 0.16) : 1;

      flyer.style.transform = `translate3d(${(x - baseSize * 0.5).toFixed(1)}px, ${(y - baseSize * 0.5).toFixed(1)}px, 0) scale(${scale.toFixed(3)}) rotate(${rot.toFixed(1)}deg)`;
      flyer.style.opacity = opacity.toFixed(3);
    };

    updatePos(0);

    const anim = animate(proxy, {
      t: [0, 1],
      duration: motionDuration(620),
      ease: 'inOutCubic',
      onUpdate: () => updatePos(proxy.t),
      onComplete: () => {
        flyer.remove();
        flyers = flyers.filter((f) => f !== flyer);
        if (destroyed) return;
        if (countedInFlight) {
          inFlightCount = Math.max(0, inFlightCount - 1);
        }
        syncCount();
        jigglePouch('in');
        opts.onArrive?.();
      },
    });
    trackAnim(anim);
  }

  function open(): void {
    if (destroyed || !modalEl.hidden) return;
    if (hooks.canOpen && !hooks.canOpen()) return;
    hooks.onBeforeOpen?.();
    modalEl.hidden = false;
    hooks.onOpenChange?.(true);
    pouchHandle?.destroy();
    pouchHandle = mountPouchInventory(hostEl, {
      store,
      onCraft: (a, b, result) => hooks.onCraft?.(a, b, result),
      onInspect: (id) => hooks.onInspect?.(id),
    });
    closeBtn.focus();
  }

  function close(): void {
    if (modalEl.hidden) return;
    pouchHandle?.destroy();
    pouchHandle = null;
    modalEl.hidden = true;
    hooks.onOpenChange?.(false);
    syncCount();
  }

  function toggle(): void {
    if (modalEl.hidden) open();
    else close();
  }

  const onBagClick = (e: MouseEvent): void => {
    e.stopPropagation();
    open();
  };

  const onCloseClick = (e: MouseEvent): void => {
    e.stopPropagation();
    close();
  };

  const onKeyDown = (e: KeyboardEvent): void => {
    if (e.key === 'Escape' && !modalEl.hidden) {
      // Si l'inspection interne de la bourse est ouverte, laissons pouch-inventory la fermer d'abord
      const inspectOpen = hostEl.querySelector<HTMLElement>('.pouch-inspect-modal:not([hidden])');
      if (inspectOpen) return;
      e.stopImmediatePropagation();
      close();
    }
  };

  bagBtn.addEventListener('click', onBagClick);
  closeBtn.addEventListener('click', onCloseClick);
  window.addEventListener('keydown', onKeyDown, true);
  const unsub = store.subscribe(syncCount);
  syncCount();

  return {
    open,
    close,
    toggle,
    isOpen: () => !modalEl.hidden,
    setHidden(hidden: boolean): void {
      bagBtn.hidden = hidden;
    },
    setHighlight(highlighted: boolean, tooltip?: string): void {
      dotEl.hidden = !highlighted;
      bagBtn.classList.toggle('is-ready', highlighted);
      if (tooltip) bagBtn.title = tooltip;
    },
    setHooks(nextHooks: PouchHudHooks): void {
      hooks = { ...nextHooks };
    },
    flyToPouch,
    jigglePouch,
    getBagCenterInScene,
    destroy(): void {
      destroyed = true;
      inFlightCount = 0;
      bagBtn.removeEventListener('click', onBagClick);
      closeBtn.removeEventListener('click', onCloseClick);
      window.removeEventListener('keydown', onKeyDown, true);
      unsub();
      pouchHandle?.destroy();
      pouchHandle = null;
      for (const a of anims) a.pause();
      anims = [];
      for (const f of flyers) f.remove();
      flyers = [];
      bagBtn.remove();
      modalEl.remove();
    },
  };
}
