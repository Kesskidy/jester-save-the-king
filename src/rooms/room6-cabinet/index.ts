import './style.css';
import { animate, stagger, utils } from 'animejs';
import { asset } from '../../engine/assets';
import { boxStyle, isEditableTarget } from '../../engine/dom';
import { normalizeAngleDelta } from '../../engine/interactions';
import { motionDuration, prefersReducedMotion } from '../../engine/motion';
import type { GameContext, RoomModule } from '../../engine/types';
import { checkCoffer, dealCoins, FAKE_WEIGHT, weigh, WEIGHINGS_PER_TRY } from '../../puzzles/coins';
import { checkDialCode, DIAL_NOTCHES, dialDigit, NOTCH_DEG, snapDial } from '../../puzzles/dial';
import { COFFER_CODE, COFFER_PLATE, COIN_ITEMS, DECREE_HTML, ROOM6_LAYOUT } from './data';

type Zone = 'drawer' | 'left' | 'right' | 'slot0' | 'slot1' | 'slot2';
const SLOTS = ['slot0', 'slot1', 'slot2'] as const;
const HOOK_ARM = 1053 / 2270;

// Bornes du feutre rouge dans le tiroir (coordonnées normalisées 0..1)
const FELT_Y_MIN = 0.30;
const FELT_Y_MAX = 0.57;
const COIN_RADIUS_X = 0.036;
const COIN_RADIUS_Y = 0.125;

interface DrawerCoinState {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

function feltXBounds(y: number): [number, number] {
  const t = Math.max(0, Math.min(1, (y - FELT_Y_MIN) / (FELT_Y_MAX - FELT_Y_MIN)));
  const left = 0.175 - t * 0.045 + COIN_RADIUS_X;
  const right = 0.825 + t * 0.045 - COIN_RADIUS_X;
  return [left, right];
}

function initialDrawerPositions(): DrawerCoinState[] {
  return COIN_ITEMS.map((_, i) => {
    const x = 0.22 + (i / (COIN_ITEMS.length - 1)) * 0.56 + ((i % 2 === 0 ? -1 : 1) * 0.008);
    const y = i % 2 === 0 ? 0.37 : 0.48;
    return { x, y, vx: 0, vy: 0 };
  });
}

function createRoom6(): RoomModule {
  let rootEl: HTMLElement | null = null;
  let cleanups: Array<() => void> = [];
  let running: Array<{ pause(): unknown }> = [];
  let rafId: number | null = null;
  let destroyed = false;

  function listen<K extends keyof HTMLElementEventMap>(
    el: HTMLElement | Window,
    type: K,
    fn: (e: HTMLElementEventMap[K]) => void,
  ): void {
    el.addEventListener(type, fn as EventListener);
    cleanups.push(() => el.removeEventListener(type, fn as EventListener));
  }

  function track<T extends { pause(): unknown }>(a: T): T {
    running.push(a);
    return a;
  }

  function stopPhysics(): void {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function mount(root: HTMLElement, ctx: GameContext): void {
    rootEl = root;
    destroyed = false;
    const { store, hud } = ctx;

    const initialState = store.get();
    const weights = dealCoins();
    let codeRevealed = store.getFlag('room6.codeRevealed');
    let boxOpen = store.getFlag('room6.boxOpen');
    let rewardsTaken =
      store.getFlag('room6.rewardsTaken') ||
      (initialState.evidence.includes('sceau-or') &&
        initialState.evidence.includes('flacon-belladone-2') &&
        initialState.evidence.includes('ordre-requisition'));
    let chamberlainLeft = store.getFlag('room6.chamberlainLeft') || rewardsTaken;

    const loc: Zone[] = weights.map((w) => {
      if (codeRevealed && w === FAKE_WEIGHT) {
        return 'slot0'; // réassigné ci-dessous dans les 3 fentes
      }
      return 'drawer';
    });
    if (codeRevealed) {
      let sIdx = 0;
      weights.forEach((w, i) => {
        if (w === FAKE_WEIGHT && sIdx < SLOTS.length) {
          loc[i] = SLOTS[sIdx]!;
          sIdx += 1;
        }
      });
    }

    const coinPos: DrawerCoinState[] = initialDrawerPositions();
    let weighingsLeft = WEIGHINGS_PER_TRY;
    let tokens: HTMLElement[] = [];
    let checking = false;
    let benchSession = 0;
    let draggingCoin: number | null = null;
    let draggingInDrawer = false;
    let activeDragCleanup: (() => void) | null = null;
    let dialDeg = 0;
    let entered: number[] = [];
    let leaving = false;

    const layer = (key: 'decret' | 'coffret' | 'registre', file: string, label: string): string =>
      `<button type="button" class="s1-layer s1-hot" data-hot="${key}" aria-label="${label}" style="${boxStyle(ROOM6_LAYOUT[key])}"><img src="${asset(`salle6/${file}.webp`)}" alt=""></button>`;

    root.innerHTML = `
      <div class="s1-scene s6-scene" data-slot="scene">
        <img class="s1-bg" src="${asset('salle6/salle6_fond.webp')}" alt="Le cabinet privé du Chambellan">
        <div class="s6-passage" data-slot="passage" style="${boxStyle(ROOM6_LAYOUT.passage)}">
          <div class="s6-chamberlain" data-slot="chamberlain">
            <div class="s6-ch-view s6-ch-back" data-slot="ch-back">
              <img class="s6-ch-leg-l" data-slot="ch-leg-l" src="${asset('salle6/salle6_perso_chambellan-dos.svg')}" alt="">
              <img class="s6-ch-leg-r" data-slot="ch-leg-r" src="${asset('salle6/salle6_perso_chambellan-dos.svg')}" alt="">
              <img class="s6-ch-body" data-slot="ch-body" src="${asset('salle6/salle6_perso_chambellan-dos.svg')}" alt="">
            </div>
            <div class="s6-ch-view s6-ch-side" data-slot="ch-side">
              ${(['back', 'front'] as const)
                .map(
                  (side) => `
                <div class="s6-ch-leg is-${side}" data-slot="ch-side-${side}">
                  <img class="s6-ch-shin" data-slot="ch-side-${side}-shin" src="${asset('salle6/salle6_perso_chambellan-profil-mollet.svg')}" alt="">
                  <img src="${asset('salle6/salle6_perso_chambellan-profil-cuisse.svg')}" alt="">
                </div>`,
                )
                .join('')}
              <img class="s6-ch-side-body" data-slot="ch-side-body" src="${asset('salle6/salle6_perso_chambellan-profil-corps.svg')}" alt="">
            </div>
          </div>
        </div>
        <button type="button" class="s1-layer s6-exit-hit${chamberlainLeft ? ' s1-hot' : ''}" data-slot="exit-hit" ${chamberlainLeft ? '' : 'hidden'} aria-label="Suivre le Chambellan vers la salle de banquet" style="${boxStyle(ROOM6_LAYOUT.passage)}"></button>
        ${layer('decret', 'salle6_obj_decret', 'Décret royal')}
        ${layer('registre', 'salle6_obj_registre-balance', 'Trébuchet et pièces d’or')}
        ${layer('coffret', 'salle6_obj_coffret', 'Coffret verrouillé')}
        <div class="s1-zoom" data-slot="zoom" hidden></div>
      </div>
    `;

    const q = <T extends HTMLElement>(sel: string): T => root.querySelector<T>(sel)!;
    const zoom = q('[data-slot="zoom"]');
    const chamberlain = q('[data-slot="chamberlain"]');
    const passage = q('[data-slot="passage"]');
    const legL = q('[data-slot="ch-leg-l"]');
    const legR = q('[data-slot="ch-leg-r"]');
    const body = q('[data-slot="ch-body"]');
    const backView = q('[data-slot="ch-back"]');
    const sideView = q('[data-slot="ch-side"]');
    const sideBackLeg = q('[data-slot="ch-side-back"]');
    const sideFrontLeg = q('[data-slot="ch-side-front"]');
    const sideBody = q('[data-slot="ch-side-body"]');
    const sideBackShin = q('[data-slot="ch-side-back-shin"]');
    const sideFrontShin = q('[data-slot="ch-side-front-shin"]');
    const exitHit = q('[data-slot="exit-hit"]');
    const hot = (key: string): HTMLElement => q(`[data-hot="${key}"]`);

    hud.setRoomHooks({
      onBeforeOpenOverlay: () => closeZoom(),
    });

    function closeZoom(): void {
      benchSession += 1;
      checking = false;
      activeDragCleanup?.();
      activeDragCleanup = null;
      draggingCoin = null;
      draggingInDrawer = false;
      stopPhysics();
      tokens = [];
      zoom.hidden = true;
      zoom.innerHTML = '';
    }

    function openFramelessZoom(html: string): void {
      closeZoom();
      zoom.innerHTML = `<div class="s1-panel s6-frameless-panel">${html}</div>`;
      zoom.hidden = false;
    }

    listen(zoom, 'click', (e) => {
      const target = e.target as HTMLElement;
      if (target === zoom || target.classList.contains('s6-frameless-panel') || target.classList.contains('s6-bench-rp') || target.classList.contains('s6-bench-top')) {
        closeZoom();
      }
    });

    listen(window, 'keydown', (e) => {
      if (isEditableTarget(e.target) || hud.isAnyOverlayOpen()) return;
      if (e.key === 'Escape' && !zoom.hidden) {
        const noteOverlay = zoom.querySelector<HTMLElement>('[data-slot="note-overlay"]');
        if (noteOverlay) {
          noteOverlay.remove();
          e.preventDefault();
          return;
        }
        e.preventDefault();
        closeZoom();
      }
    });

    // --- Décret royal ---
    listen(hot('decret'), 'click', () => {
      openFramelessZoom(`
        <div class="s6-decree-zoom">
          <img class="s6-decree-sheet" src="${asset('salle6/salle6_ui_decret-grand.webp')}" alt="" draggable="false">
          <div class="s6-decree-copy">${DECREE_HTML}</div>
        </div>
      `);
      ctx.audio.playSfx('r06-parchment');
      store.addNotebookEntry('decret-royal');
      hud.notify('Un audit demain matin… Les fausses pièces sont plus légères que l’or pur.');
    });

    const inSlots = (): number[] => SLOTS.map((s) => loc.indexOf(s)).filter((i) => i >= 0);
    const coinsIn = (z: Zone): number[] => loc.flatMap((l, i) => (l === z ? [i] : []));
    const zq = (s: string): HTMLElement | null => zoom.querySelector<HTMLElement>(`[data-slot="${s}"]`);

    function openNoteOverlay(): void {
      if (zoom.querySelector('[data-slot="note-overlay"]')) return;
      ctx.audio.playSfx('r06-parchment');
      const overlay = document.createElement('div');
      overlay.className = 's6-note-overlay';
      overlay.dataset.slot = 'note-overlay';
      overlay.innerHTML = `
        <div class="s6-note-zoom">
          <img class="s6-note-sheet" src="${asset('salle6/salle6_obj_papier-code.webp')}" alt="Billet du code" draggable="false">
          <div class="s6-note-copy">
            <span class="s6-note-code">${COFFER_PLATE}</span>
          </div>
        </div>
      `;
      overlay.addEventListener('click', () => overlay.remove());
      zoom.appendChild(overlay);
      track(animate(overlay.querySelector('.s6-note-zoom')!, { scale: [0.85, 1], opacity: [0, 1], duration: motionDuration(260), ease: 'outBack' }));
    }

    function renderBoitierLayers(animateDrawer = false): void {
      const box = zq('boitier');
      if (!box) return;
      box.classList.toggle('is-open', codeRevealed);
      const artHost = zq('boitier-art');
      if (!artHost) return;
      if (codeRevealed) {
        artHost.innerHTML = `
          <img class="s6-boitier-layer is-back" src="${asset('salle6/salle6_obj_boitier-ouvert-back.webp')}" alt="Boîtier à contrepoids ouvert" draggable="false">
          <button type="button" class="s6-peeking-note" data-slot="peeking-note" aria-label="Lire le billet du code dans le tiroir">
            <img src="${asset('salle6/salle6_obj_papier-code.webp')}" alt="" draggable="false">
            <span class="s6-peeking-code">${COFFER_PLATE}</span>
          </button>
          <img class="s6-boitier-layer is-front" src="${asset('salle6/salle6_obj_boitier-ouvert-front.webp')}" alt="" draggable="false">
        `;
        const noteBtn = zq('peeking-note');
        noteBtn?.addEventListener('click', (e) => {
          e.stopPropagation();
          openNoteOverlay();
        });
        if (animateDrawer && noteBtn) {
          track(animate(noteBtn, { y: [18, 0], opacity: [0, 1], duration: motionDuration(480), ease: 'outBack' }));
        }
      } else {
        artHost.innerHTML = `
          <img class="s6-boitier-layer is-back" src="${asset('salle6/salle6_obj_boitier-ferme.webp')}" alt="Boîtier à contrepoids fermé" draggable="false">
        `;
      }
    }

    function placeTokens(): void {
      const drawerCoins = zq('drawer-coins');
      tokens.forEach((t, i) => {
        const l = loc[i]!;
        const isSlot = l.startsWith('slot');
        const isDrawer = l === 'drawer';
        t.style.transform = '';
        t.classList.toggle('is-in-slot', isSlot);
        t.classList.toggle('is-in-pan', l === 'left' || l === 'right');
        t.classList.toggle('is-in-drawer', isDrawer);

        if (isDrawer) {
          if (drawerCoins && t.parentElement !== drawerCoins) drawerCoins.appendChild(t);
          const p = coinPos[i]!;
          t.style.left = `${p.x * 100}%`;
          t.style.top = `${p.y * 100}%`;
        } else {
          t.style.left = '';
          t.style.top = '';
          const host = zoom.querySelector<HTMLElement>(`[data-coins="${l}"]`);
          if (host && t.parentElement !== host) host.appendChild(t);
        }
      });
    }

    function refreshScale(): void {
      const tally = zq('tally');
      if (tally) {
        [...tally.children].forEach((d, k) => d.classList.toggle('is-on', k < weighingsLeft));
      }
      const btn = zq('weigh-action') as HTMLButtonElement | null;
      if (btn) {
        const isReset = weighingsLeft === 0;
        btn.textContent = isReset ? 'Réinitialiser' : 'Peser';
        btn.classList.toggle('is-reset', isReset);
        btn.disabled = checking || codeRevealed;
      }
    }

    function tilt(deg: number, ms: number, ease: string): void {
      const beam = zq('beam');
      if (!beam) return;
      const dy = Math.sin((deg * Math.PI) / 180) * beam.offsetWidth * HOOK_ARM;
      track(animate(beam, { rotate: deg, duration: motionDuration(ms), ease }));
      track(animate(zq('pan-left')!, { y: -dy, duration: motionDuration(ms), ease }));
      track(animate(zq('pan-right')!, { y: dy, duration: motionDuration(ms), ease }));
    }

    function levelBeam(): void {
      tilt(0, 300, 'outQuad');
      const c = zq('caption');
      if (c) c.textContent = '';
    }

    function nudgeDrawerCoin(i: number, nx: number, ny: number, vx = 0, vy = 0): void {
      const cy = Math.max(FELT_Y_MIN, Math.min(FELT_Y_MAX, ny));
      const [minX, maxX] = feltXBounds(cy);
      const cx = Math.max(minX, Math.min(maxX, nx));
      coinPos[i] = { x: cx, y: cy, vx, vy };
    }

    function moveCoin(i: number, z: Zone, dropNorm?: { x: number; y: number; vx: number; vy: number }): void {
      if (checking) return;
      if (codeRevealed && (z.startsWith('slot') || loc[i]!.startsWith('slot'))) return;
      const prev = loc[i]!;

      if (z.startsWith('slot')) {
        const occupant = loc.indexOf(z);
        if (occupant >= 0 && occupant !== i) {
          loc[occupant] = 'drawer';
          nudgeDrawerCoin(occupant, 0.3 + Math.random() * 0.4, 0.42, (Math.random() - 0.5) * 0.2, 0.15);
        }
      }

      const touchedPan = prev === 'left' || prev === 'right' || z === 'left' || z === 'right';
      loc[i] = z;
      if (z === 'drawer' && dropNorm) {
        nudgeDrawerCoin(i, dropNorm.x, dropNorm.y, dropNorm.vx, dropNorm.vy);
      } else if (z === 'drawer' && prev !== 'drawer') {
        nudgeDrawerCoin(i, 0.25 + (i / 7) * 0.5, 0.42, 0, 0.08);
      }

      ctx.audio.playSfx('pieces', 0.28);
      placeTokens();

      if (z.startsWith('slot') && tokens[i]) {
        const img = tokens[i]!.querySelector<HTMLElement>('img');
        if (img) track(animate(img, { scale: [1.16, 1], duration: motionDuration(240), ease: 'outBack' }));
      }
      if (touchedPan) levelBeam();
      refreshScale();

      if (!codeRevealed && inSlots().length === SLOTS.length) {
        void tryCoffer();
      }
    }

    function startDrawerPhysics(): void {
      stopPhysics();
      let lastTs = performance.now();
      const step = (now: number): void => {
        if (destroyed || zoom.hidden) {
          rafId = null;
          return;
        }
        const dt = Math.min(0.033, Math.max(0.001, (now - lastTs) / 1000));
        lastTs = now;

        const drawerIds = loc.flatMap((l, i) => (l === 'drawer' && (draggingCoin !== i || draggingInDrawer) ? [i] : []));
        // Frottement feutre (un peu plus résistant que la bourse)
        const damp = Math.exp(-8.5 * dt);

        for (const i of drawerIds) {
          if (i === draggingCoin) continue;
          const p = coinPos[i]!;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vx *= damp;
          p.vy *= damp;
          if (Math.abs(p.vx) < 0.0015) p.vx = 0;
          if (Math.abs(p.vy) < 0.0015) p.vy = 0;
        }

        // Séparation douce entre pièces (la pièce tenue repousse les autres en temps réel)
        const minDx = COIN_RADIUS_X * 1.95;
        const minDy = COIN_RADIUS_Y * 1.65;
        for (let a = 0; a < drawerIds.length; a++) {
          for (let b = a + 1; b < drawerIds.length; b++) {
            const id1 = drawerIds[a]!;
            const id2 = drawerIds[b]!;
            const p1 = coinPos[id1]!;
            const p2 = coinPos[id2]!;
            const dx = (p2.x - p1.x) / minDx;
            const dy = (p2.y - p1.y) / minDy;
            const distSq = dx * dx + dy * dy;
            if (distSq < 1) {
              const dist = Math.sqrt(distSq) || 0.01;
              const nx = dx / dist;
              const ny = dy / dist;
              const overlap = (1 - dist) * 0.45;
              const drag1 = id1 === draggingCoin;
              const drag2 = id2 === draggingCoin;
              const w1 = drag1 ? 0 : drag2 ? 1 : 0.5;
              const w2 = drag2 ? 0 : drag1 ? 1 : 0.5;
              p1.x -= nx * overlap * minDx * w1 * 2;
              p1.y -= ny * overlap * minDy * w1 * 2;
              p2.x += nx * overlap * minDx * w2 * 2;
              p2.y += ny * overlap * minDy * w2 * 2;
              if (drag1) {
                p2.vx += nx * 0.35;
                p2.vy += ny * 0.35;
              } else if (drag2) {
                p1.vx -= nx * 0.35;
                p1.vy -= ny * 0.35;
              }
            }
          }
        }

        // Contrainte dans les bords du feutre
        for (const i of drawerIds) {
          const p = coinPos[i]!;
          if (p.y < FELT_Y_MIN) { p.y = FELT_Y_MIN; p.vy = Math.abs(p.vy) * 0.2; }
          if (p.y > FELT_Y_MAX) { p.y = FELT_Y_MAX; p.vy = -Math.abs(p.vy) * 0.2; }
          const [minX, maxX] = feltXBounds(p.y);
          if (p.x < minX) { p.x = minX; p.vx = Math.abs(p.vx) * 0.2; }
          if (p.x > maxX) { p.x = maxX; p.vx = -Math.abs(p.vx) * 0.2; }

          const el = tokens[i];
          if (el && el.parentElement === zq('drawer-coins')) {
            el.style.left = `${p.x * 100}%`;
            el.style.top = `${p.y * 100}%`;
          }
        }

        rafId = requestAnimationFrame(step);
      };
      rafId = requestAnimationFrame(step);
    }

    function wireCoinDrag(btn: HTMLElement, coinIndex: number): void {
      btn.addEventListener('pointerdown', (downEvent) => {
        if (downEvent.button !== 0 || checking) return;
        if (codeRevealed && loc[coinIndex]!.startsWith('slot')) return;
        downEvent.preventDefault();
        downEvent.stopPropagation();

        activeDragCleanup?.();

        const pointerId = downEvent.pointerId;
        const startX = downEvent.clientX;
        const startY = downEvent.clientY;
        let prevX = startX;
        let prevY = startY;
        let prevT = performance.now();
        let velX = 0;
        let velY = 0;
        let dragged = false;
        let hoveredZone: HTMLElement | null = null;

        const clearHover = (): void => {
          hoveredZone?.classList.remove('is-s6-drop');
          hoveredZone = null;
        };

        const findDropzone = (cx: number, cy: number): HTMLElement | null => {
          const zones = [...zoom.querySelectorAll<HTMLElement>('[data-dropzone]')];
          const order = (id: string): number => (id.startsWith('slot') ? 0 : id === 'left' || id === 'right' ? 1 : 2);
          zones.sort((a, b) => order(a.dataset.dropzone ?? '') - order(b.dataset.dropzone ?? ''));
          for (const z of zones) {
            if (codeRevealed && (z.dataset.dropzone ?? '').startsWith('slot')) continue;
            const r = z.getBoundingClientRect();
            if (cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom) return z;
          }
          return null;
        };

        const onMove = (e: PointerEvent): void => {
          if (e.pointerId !== pointerId) return;
          const now = performance.now();
          const dt = Math.max(4, now - prevT) / 1000;
          velX = velX * 0.5 + ((e.clientX - prevX) / dt) * 0.5;
          velY = velY * 0.5 + ((e.clientY - prevY) / dt) * 0.5;
          prevX = e.clientX;
          prevY = e.clientY;
          prevT = now;

          if (!dragged && Math.hypot(e.clientX - startX, e.clientY - startY) > 4) {
            dragged = true;
            draggingCoin = coinIndex;
          }
          if (!dragged) return;

          const drawerStage = zq('drawer-stage');
          const drawerCoins = zq('drawer-coins');
          const dragLayer = zq('drag-layer');
          const dr = drawerStage?.getBoundingClientRect();
          const insideDrawer =
            loc[coinIndex] === 'drawer' &&
            dr !== undefined &&
            e.clientY >= dr.top + dr.height * 0.16 &&
            e.clientX >= dr.left &&
            e.clientX <= dr.right;

          if (insideDrawer && dr && drawerCoins) {
            draggingInDrawer = true;
            if (btn.parentElement !== drawerCoins) {
              btn.classList.remove('is-lifted', 'is-in-slot', 'is-in-pan');
              btn.classList.add('is-in-drawer');
              drawerCoins.appendChild(btn);
            }
            const nx = (e.clientX - dr.left) / dr.width;
            const ny = (e.clientY - dr.top) / dr.height;
            nudgeDrawerCoin(coinIndex, nx, ny, 0, 0);
            btn.style.left = `${coinPos[coinIndex]!.x * 100}%`;
            btn.style.top = `${coinPos[coinIndex]!.y * 100}%`;
            clearHover();
          } else if (dragLayer) {
            draggingInDrawer = false;
            if (btn.parentElement !== dragLayer) {
              btn.style.transform = '';
              btn.classList.remove('is-in-slot', 'is-in-pan', 'is-in-drawer');
              btn.classList.add('is-lifted');
              dragLayer.appendChild(btn);
            }
            const r = dragLayer.getBoundingClientRect();
            btn.style.left = `${e.clientX - r.left}px`;
            btn.style.top = `${e.clientY - r.top}px`;

            const hit = findDropzone(e.clientX, e.clientY);
            const highlight = hit && hit.dataset.dropzone !== 'drawer' ? hit : null;
            if (highlight !== hoveredZone) {
              clearHover();
              hoveredZone = highlight;
              hoveredZone?.classList.add('is-s6-drop');
            }
          }
        };

        const cleanup = (): void => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          window.removeEventListener('pointercancel', onUp);
          clearHover();
          if (activeDragCleanup === cleanup) activeDragCleanup = null;
        };

        const onUp = (e: PointerEvent): void => {
          if (e.pointerId !== pointerId) return;
          cleanup();

          if (!dragged) {
            draggingCoin = null;
            draggingInDrawer = false;
            return;
          }

          btn.classList.remove('is-lifted');
          const wasInDrawer = draggingInDrawer;
          draggingCoin = null;
          draggingInDrawer = false;

          const drawerStage = zq('drawer-stage');
          const hit = wasInDrawer ? drawerStage : findDropzone(e.clientX, e.clientY);
          const zoneId = (hit?.dataset.dropzone as Zone | undefined) ?? 'drawer';

          if (zoneId === 'drawer' && drawerStage) {
            const dr = drawerStage.getBoundingClientRect();
            const nx = (e.clientX - dr.left) / dr.width;
            const ny = (e.clientY - dr.top) / dr.height;
            const nvx = Math.max(-1.8, Math.min(1.8, velX / dr.width));
            const nvy = Math.max(-1.8, Math.min(1.8, velY / dr.height));
            if (loc[coinIndex] === 'drawer') {
              nudgeDrawerCoin(coinIndex, nx, ny, nvx, nvy);
              placeTokens();
              ctx.audio.playSfx('pieces', 0.16);
              return;
            }
            moveCoin(coinIndex, 'drawer', { x: nx, y: ny, vx: nvx, vy: nvy });
            return;
          }
          moveCoin(coinIndex, zoneId);
        };

        activeDragCleanup = cleanup;
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
      });

      // Double-clic rapide sur une pièce posée sur un plateau/slot -> retour dans le tiroir
      btn.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        if (checking || loc[coinIndex] === 'drawer') return;
        if (codeRevealed && loc[coinIndex]!.startsWith('slot')) return;
        moveCoin(coinIndex, 'drawer');
      });
    }

    function openBench(): void {
      openFramelessZoom(`
        <div class="s6-bench-rp" data-slot="bench-rp">
          <div class="s6-bench-top">
            <section class="s6-trebuchet-rp" aria-label="Trébuchet">
              <div class="s6-scale">
                <img class="s6-socle" src="${asset('salle6/salle6_obj_balance-socle.webp')}" alt="" draggable="false">
                <span class="s6-tally" data-slot="tally" aria-hidden="true">${'<i></i>'.repeat(WEIGHINGS_PER_TRY)}</span>
                <img class="s6-beam" data-slot="beam" src="${asset('salle6/salle6_obj_balance-fleau.webp')}" alt="" draggable="false">
                <div class="s6-pan is-left" data-slot="pan-left" data-dropzone="left" aria-label="Plateau gauche">
                  <img class="s6-pan-art" src="${asset('salle6/salle6_obj_balance-plateau-gauche.webp')}" alt="" draggable="false">
                  <div class="s6-pan-coins" data-coins="left"></div>
                </div>
                <div class="s6-pan is-right" data-slot="pan-right" data-dropzone="right" aria-label="Plateau droit">
                  <img class="s6-pan-art" src="${asset('salle6/salle6_obj_balance-plateau-droit.webp')}" alt="" draggable="false">
                  <div class="s6-pan-coins" data-coins="right"></div>
                </div>
              </div>
              <p class="s6-scale-caption" data-slot="caption" aria-live="polite"></p>
              <button type="button" class="s6-weigh-btn" data-slot="weigh-action">Peser</button>
            </section>

            <section class="s6-boitier-rp" data-slot="boitier" aria-label="Boîtier à contrepoids">
              <div class="s6-boitier-stage">
                <div class="s6-boitier-art" data-slot="boitier-art"></div>
                <div class="s6-ring-slot is-0" data-dropzone="slot0" data-coins="slot0" aria-label="Empreinte 1"></div>
                <div class="s6-ring-slot is-1" data-dropzone="slot1" data-coins="slot1" aria-label="Empreinte 2"></div>
                <div class="s6-ring-slot is-2" data-dropzone="slot2" data-coins="slot2" aria-label="Empreinte 3"></div>
              </div>
            </section>
          </div>

          <section class="s6-drawer-rp" data-slot="drawer-stage" data-dropzone="drawer" aria-label="Tiroir des pièces">
            <img class="s6-drawer-layer is-back" src="${asset('salle6/salle6_ui_tiroir-back.webp')}" alt="" draggable="false">
            <img class="s6-drawer-layer is-fond" src="${asset('salle6/salle6_ui_tiroir-fond.webp')}" alt="" draggable="false">
            <div class="s6-drawer-coins" data-slot="drawer-coins"></div>
            <img class="s6-drawer-layer is-front" src="${asset('salle6/salle6_ui_tiroir-front.webp')}" alt="" draggable="false">
          </section>

          <div class="s6-drag-layer" data-slot="drag-layer"></div>
        </div>
      `);

      tokens = COIN_ITEMS.map((item) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 's6-coin';
        b.dataset.coin = String(item.id);
        b.setAttribute('aria-label', `Pièce ${item.name}`);
        b.innerHTML = `<img src="${asset(`salle6/${item.file}.webp`)}" alt="" draggable="false">`;
        wireCoinDrag(b, item.id);
        return b;
      });

      zq('weigh-action')!.addEventListener('click', (e) => {
        e.stopPropagation();
        if (weighingsLeft === 0) rearm();
        else weighNow();
      });

      renderBoitierLayers(false);
      placeTokens();
      refreshScale();
      startDrawerPhysics();
    }

    function weighNow(): void {
      if (weighingsLeft === 0 || checking || codeRevealed) return;
      const left = coinsIn('left');
      const right = coinsIn('right');
      if (!left.length && !right.length) {
        hud.notify('Pose d’abord des pièces sur les plateaux pour peser.');
        return;
      }
      weighingsLeft -= 1;
      const r = weigh(left.map((i) => weights[i]!), right.map((i) => weights[i]!));
      tilt(r === 'left' ? -12 : r === 'right' ? 12 : 0, 1400, 'outElastic(1, .6)');
      zq('caption')!.textContent =
        r === 'equal'
          ? 'Équilibre parfait.'
          : r === 'left'
            ? 'Le plateau gauche est plus lourd.'
            : 'Le plateau droit est plus lourd.';
      if (weighingsLeft === 0) {
        hud.notify('Dernière pesée effectuée : place tes 3 pièces sur le boîtier ou réinitialise.');
      }
      refreshScale();
    }

    function rearm(): void {
      if (checking || codeRevealed) return;
      loc.forEach((_, i) => {
        loc[i] = 'drawer';
      });
      const fresh = initialDrawerPositions();
      fresh.forEach((p, i) => { coinPos[i] = p; });
      weighingsLeft = WEIGHINGS_PER_TRY;
      placeTokens();
      levelBeam();
      refreshScale();
      hud.notify(`Trébuchet réarmé (${WEIGHINGS_PER_TRY} pesées).`);
    }

    async function tryCoffer(): Promise<void> {
      const box = zq('boitier');
      if (!box) return;
      const session = benchSession;
      checking = true;
      refreshScale();
      const ids = inSlots();
      await track(animate(box, { scale: [1, 1.03, 1], duration: motionDuration(380), ease: 'inOutSine' }));
      if (destroyed || session !== benchSession) return;

      if (checkCoffer(ids.map((i) => weights[i]!))) {
        codeRevealed = true;
        store.setFlag('room6.codeRevealed', true);
        checking = false;
        ctx.audio.playSfx('cadenas');
        renderBoitierLayers(true);
        refreshScale();
        hud.notify('Le contrepoids bascule ! Un petit billet apparaît dans le tiroir du boîtier.', 'ok');
        return;
      }

      store.recordError();
      ctx.audio.playSfx('erreur');
      await track(animate(box, { x: [0, -10, 10, -7, 7, 0], duration: motionDuration(460), ease: 'inOutSine' }));
      if (destroyed || session !== benchSession) return;

      ids.forEach((i, k) => {
        loc[i] = 'drawer';
        nudgeDrawerCoin(i, 0.34 + k * 0.16, 0.42, (k - 1) * 0.35, 0.25);
      });
      weighingsLeft = WEIGHINGS_PER_TRY;
      checking = false;
      placeTokens();
      levelBeam();
      refreshScale();
      hud.notify('Le mécanisme refuse ces pièces : au moins une est trop lourde. Trébuchet réarmé.', 'err');
    }

    // --- Gros plan du coffre verrouillé (vue de face + cadran RP) ---
    function openChestDial(): void {
      entered = [];
      const numerals = Array.from(
        { length: DIAL_NOTCHES },
        (_, d) => `<span class="s6-dial-num" style="--a:${d * NOTCH_DEG}deg"><b>${d}</b></span>`,
      ).join('');
      openFramelessZoom(`
        <div class="s6-chest-zoom" data-slot="chest-zoom">
          <div class="s6-chest-hero">
            <img class="s6-chest-hero-img" src="${asset('salle6/salle6_ui_coffre-face.webp')}" alt="Coffret du Chambellan" draggable="false">
            <div class="s6-dial-overlay">
              <div class="s6-dial-box">
                <span class="s6-dial-marker" aria-hidden="true"></span>
                <div class="s6-dial" data-slot="dial" role="slider" tabindex="0" aria-label="Cadran du coffret (glisser pour tourner, bouton central pour valider)" aria-valuemin="0" aria-valuemax="9">
                  <img class="s6-dial-img" src="${asset('salle6/salle6_ui_cadran.webp')}" alt="" draggable="false">
                  ${numerals}
                </div>
                <button type="button" class="s6-dial-knob" data-slot="dial-ok" aria-label="Valider le chiffre"></button>
              </div>
              <span class="s6-dial-entered" data-slot="dial-entered" aria-hidden="true">${'<i></i>'.repeat(COFFER_CODE.length)}</span>
            </div>
          </div>
          ${
            codeRevealed
              ? `<button type="button" class="s6-chest-note" data-slot="chest-note" aria-label="Consulter le billet du code">
                  <img src="${asset('salle6/salle6_obj_papier-code.webp')}" alt="" draggable="false">
                  <span class="s6-chest-note-code">${COFFER_PLATE}</span>
                </button>`
              : ''
          }
        </div>
      `);

      zq('chest-note')?.addEventListener('click', (e) => {
        e.stopPropagation();
        openNoteOverlay();
      });

      const dial = zq('dial')!;
      setDial(dialDeg);
      refreshEntered();
      let lastAngle = 0;
      const angleAt = (e: PointerEvent): number => {
        const r = dial.getBoundingClientRect();
        return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2));
      };
      dial.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        dial.setPointerCapture(e.pointerId);
        lastAngle = angleAt(e);
      });
      dial.addEventListener('pointermove', (e) => {
        if (!dial.hasPointerCapture(e.pointerId)) return;
        const a = angleAt(e);
        setDial(dialDeg + (normalizeAngleDelta(a - lastAngle) * 180) / Math.PI);
        lastAngle = a;
      });
      const release = (e: PointerEvent): void => {
        if (dial.hasPointerCapture(e.pointerId)) dial.releasePointerCapture(e.pointerId);
        settleDial();
      };
      dial.addEventListener('pointerup', release);
      dial.addEventListener('pointercancel', release);
      dial.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') setDial(snapDial(dialDeg) + NOTCH_DEG);
        else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') setDial(snapDial(dialDeg) - NOTCH_DEG);
        else if (e.key === 'Enter' || e.key === ' ') void validateDigit();
        else return;
        e.preventDefault();
      });
      zq('dial-ok')!.addEventListener('click', (e) => {
        e.stopPropagation();
        void validateDigit();
      });
    }

    function setDial(deg: number): void {
      dialDeg = deg;
      const dial = zq('dial');
      if (!dial) return;
      utils.set(dial, { rotate: deg });
      dial.setAttribute('aria-valuenow', String(dialDigit(deg)));
    }

    function settleDial(): void {
      const target = snapDial(dialDeg);
      const dial = zq('dial');
      dialDeg = target;
      if (dial) track(animate(dial, { rotate: target, duration: motionDuration(180), ease: 'outBack' }));
      dial?.setAttribute('aria-valuenow', String(dialDigit(target)));
    }

    function refreshEntered(): void {
      [...(zq('dial-entered')?.children ?? [])].forEach((d, k) => d.classList.toggle('is-on', k < entered.length));
    }

    async function validateDigit(): Promise<void> {
      if (boxOpen || entered.length >= COFFER_CODE.length) return;
      settleDial();
      entered.push(dialDigit(dialDeg));
      refreshEntered();
      ctx.audio.playSfx('cadenas', 0.5);
      const knob = zq('dial-ok');
      if (knob) track(animate(knob, { scale: [0.85, 1], duration: motionDuration(220), ease: 'outBack' }));
      if (entered.length < COFFER_CODE.length) return;

      if (checkDialCode(entered, COFFER_CODE)) {
        const dial = zq('dial');
        if (dial) await track(animate(dial, { rotate: dialDeg - 360, duration: motionDuration(650), ease: 'inOutQuad' }));
        if (destroyed) return;
        unlock();
        return;
      }

      entered = [];
      store.recordError();
      ctx.audio.playSfx('erreur');
      const hero = zq('chest-zoom');
      if (hero) await track(animate(hero, { x: [0, -10, 10, -7, 7, 0], duration: motionDuration(450), ease: 'inOutSine' }));
      if (destroyed) return;
      refreshEntered();
      hud.notify('Mauvaise combinaison : le cadran repart à zéro.', 'err');
    }

    listen(hot('registre'), 'click', () => {
      if (boxOpen) {
        hud.notify('Le trébuchet a déjà servi : le coffret est ouvert.');
        return;
      }
      openBench();
    });

    function renderOpenCofferInScene(animateReveal = false): void {
      const chest = hot('coffret');
      const evidence = store.get().evidence;
      const lootItems: Array<{ id: 'sceau-or' | 'flacon-belladone-2' | 'ordre-requisition'; cls: string; file: string; label: string }> = [
        { id: 'sceau-or', cls: 'is-seal', file: 'salle6_obj_sceau-or', label: 'Sceau du Chambellan maculé de poudre d’or' },
        { id: 'flacon-belladone-2', cls: 'is-vial', file: 'salle6_obj_flacon-2', label: 'Second flacon de belladone ☾ III' },
        { id: 'ordre-requisition', cls: 'is-order', file: 'salle6_obj_ordre-requisition', label: 'Ordre de réquisition' },
      ];

      const stageEl = document.createElement('div');
      stageEl.className = 's1-layer s6-coffret-open-stage is-open';
      stageEl.dataset.hot = 'coffret';
      stageEl.setAttribute('style', boxStyle(ROOM6_LAYOUT.coffretOuvert));
      stageEl.setAttribute('aria-label', 'Coffret ouvert');
      stageEl.innerHTML = `
        <img class="s6-chest-layer is-back" src="${asset('salle6/salle6_obj_coffret-ouvert-fond.webp')}" alt="" draggable="false">
        ${lootItems
          .filter((item) => !evidence.includes(item.id))
          .map(
            (item) => `
          <button type="button" class="s6-loot-btn ${item.cls}" data-loot="${item.id}" aria-label="Prendre : ${item.label}" title="${item.label}">
            <img src="${asset(`salle6/${item.file}.webp`)}" alt="" draggable="false">
          </button>`,
          )
          .join('')}
        <img class="s6-chest-layer is-front" src="${asset('salle6/salle6_obj_coffret-ouvert-devant.webp')}" alt="" draggable="false">
      `;
      chest.replaceWith(stageEl);

      if (animateReveal) {
        const loots = [...stageEl.querySelectorAll<HTMLElement>('.s6-loot-btn')];
        if (loots.length > 0) {
          track(animate(loots, { y: [26, 0], opacity: [0, 1], delay: stagger(motionDuration(120)), duration: motionDuration(420), ease: 'outBack' }));
        }
      }

      for (const btn of stageEl.querySelectorAll<HTMLButtonElement>('[data-loot]')) {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const lootId = btn.dataset.loot as 'sceau-or' | 'flacon-belladone-2' | 'ordre-requisition' | undefined;
          if (!lootId || store.get().evidence.includes(lootId)) return;
          const rect = btn.getBoundingClientRect();
          const imgSrc = btn.querySelector('img')?.src ?? '';
          btn.remove();
          store.addEvidence(lootId);
          ctx.audio.playSfx('ramasser');
          hud.pouch.flyToPouch({ fromEl: rect, src: imgSrc, addToStore: false });

          const s = store.get().evidence;
          if (s.includes('sceau-or') && s.includes('flacon-belladone-2') && s.includes('ordre-requisition')) {
            rewardsTaken = true;
            store.setFlag('room6.rewardsTaken', true);
            void playChamberlain();
          }
        });
      }
    }

    function unlock(): void {
      boxOpen = true;
      store.setFlag('room6.boxOpen', true);
      closeZoom();
      ctx.audio.playSfx('cadenas');
      renderOpenCofferInScene(true);
      track(animate(hot('coffret'), { scale: [1, 1.1, 1], duration: motionDuration(480), ease: 'outBack' }));
      hud.notify('Clac ! Le coffret s’ouvre ! Récupère les trois preuves à l’intérieur.', 'ok');
    }

    listen(hot('coffret'), 'click', () => {
      if (!boxOpen) openChestDial();
    });

    async function playChamberlain(): Promise<void> {
      hud.notify('Des pas derrière le mur… Le Chambellan surgit dans le passage, le bas de sa cape bleu roi déchiré.', 'ok', 6500);
      utils.set(chamberlain, { opacity: 0, x: 0, y: 0, scale: 1, rotate: 0 });
      utils.set(backView, { opacity: 1 });
      utils.set(sideView, { opacity: 0 });
      if (prefersReducedMotion()) {
        utils.set(chamberlain, { opacity: 1 });
      } else {
        const w = passage.clientWidth;
        const h = passage.clientHeight;
        const step = 330;
        const ch = chamberlain.clientHeight;
        const loopOpts = { duration: step, loop: true, alternate: true, ease: 'inOutSine' } as const;
        const bob = (el: HTMLElement) => animate(el, { ...loopOpts, y: [0, -ch * 0.012], duration: step / 2 });
        const cycle = { duration: step * 2, loop: true, ease: 'inOutSine' } as const;
        const hip = (a: number) => [{ from: a, to: -a }, { to: a }];
        const knee = (bend: readonly number[]) => bend.slice(1).map((to, i) => (i === 0 ? { from: bend[0], to } : { to }));
        const walkSideways = () =>
          [
            animate(sideFrontLeg, { ...cycle, rotate: hip(18) }),
            animate(sideFrontShin, { ...cycle, rotate: knee([0, 40, 4, 0, 0]) }),
            animate(sideBackLeg, { ...cycle, rotate: hip(-18) }),
            animate(sideBackShin, { ...cycle, rotate: knee([4, 0, 0, 40, 4]) }),
            bob(sideBody),
          ].map(track);

        utils.set(sideView, { opacity: 1 });
        utils.set(backView, { opacity: 0 });
        utils.set(chamberlain, { opacity: 1, x: -w * 1.15 });
        const enterWalk = walkSideways();
        await track(animate(chamberlain, { x: 0, duration: 1900, ease: 'linear' }));
        for (const a of enterWalk) a.pause();
        if (destroyed) return;

        utils.set([sideBackLeg, sideFrontLeg, sideBackShin, sideFrontShin, sideBody], { rotate: 0, y: 0 });
        const backWalk = [
          animate(legL, { ...loopOpts, y: [0, -ch * 0.035], scaleY: [1, 0.9] }),
          animate(legR, { ...loopOpts, y: [-ch * 0.035, 0], scaleY: [0.9, 1] }),
          bob(body),
        ].map(track);
        track(animate(sideView, { opacity: 0, duration: 160 }));
        track(animate(backView, { opacity: 1, duration: 160 }));
        await track(animate(chamberlain, { x: w * 0.21, y: -h * 0.14, scale: 0.5, duration: 3000, ease: 'outSine' }));
        for (const a of backWalk) a.pause();
        if (destroyed) return;

        const sideWalk = walkSideways();
        track(animate(backView, { opacity: 0, duration: 160 }));
        await track(animate(sideView, { opacity: 1, duration: 160 }));
        if (destroyed) return;

        await track(animate(chamberlain, { x: w * 0.62, duration: 1400, ease: 'linear' }));
        for (const a of sideWalk) a.pause();
        if (destroyed) return;
        utils.set(chamberlain, { opacity: 0 });
      }
      chamberlainLeft = true;
      store.setFlag('room6.chamberlainLeft', true);
      exitHit.hidden = false;
      exitHit.classList.add('s1-hot');
      hud.notify('Le Chambellan file vers la salle de banquet ! Suis-le par le passage voûté à gauche.', 'ok', 6000);
    }

    listen(exitHit, 'click', () => {
      if (leaving) return;
      leaving = true;
      void ctx
        .goTo('room7', {
          kind: 'narrative',
          title: 'La salle de banquet',
          subtitle: 'Tu emboîtes le pas du Chambellan… le premier toast est imminent !',
          holdMs: 1700,
        })
        .then(() => {
          if (!destroyed) leaving = false;
        });
    });

    if (boxOpen) {
      renderOpenCofferInScene(false);
      if (rewardsTaken && !chamberlainLeft) {
        void playChamberlain();
      }
    }

    if (chamberlainLeft) {
      hud.notify('Tu as toutes les preuves ! Emprunte le passage voûté à gauche vers la salle de banquet.');
    } else if (boxOpen && !rewardsTaken) {
      hud.notify('Le coffret est ouvert : récupère les trois preuves à l’intérieur.');
    }
  }

  function unmount(): void {
    destroyed = true;
    stopPhysics();
    for (const a of running) a.pause();
    running = [];
    for (const c of cleanups) c();
    cleanups = [];
    if (rootEl) {
      rootEl.innerHTML = '';
      rootEl = null;
    }
  }

  return { id: 'room6', mount, unmount };
}

export const room6 = createRoom6();
