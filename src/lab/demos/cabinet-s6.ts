import { animate, stagger, utils } from 'animejs';
import { asset } from '../../engine/assets';
import { makeDraggable, type DraggableHandle } from '../../engine/drag';
import { motionDuration, prefersReducedMotion } from '../../engine/motion';
import { createGameStore } from '../../engine/state';
import type { LabDemo } from '../../engine/types';
import { checkCoffer, dealCoins, FAKE_WEIGHT, weigh, WEIGHINGS_PER_TRY } from '../../puzzles/coins';
import { checkDialCode, dialDigit, DIAL_NOTCHES, NOTCH_DEG, snapDial } from '../../puzzles/dial';
import { normalizeAngleDelta } from '../../engine/interactions';
import { mountPouchHud, type PouchHudHandle } from '../../ui/pouch-hud';
import { bindPlaceholders } from './cell-s4';
import type { LayerBox } from './room1-layout';
import { COFFER_CODE, COFFER_PLATE, COIN_NUMERALS, DECREE_HTML, LEDGER_BOOK_HTML, ORDER_HTML, RAT_HINTS, ROOM6_LAYOUT, START_EVIDENCE } from './room6-data';

type Zone = 'desk' | 'left' | 'right' | 'slot0' | 'slot1' | 'slot2';
const SLOTS = ['slot0', 'slot1', 'slot2'] as const;
/** Patine de chaque pièce (teinte), indépendante de son poids : elle sert seulement à la suivre. */
/** Bras de levier du fléau : distance pivot → crochet, en fraction de la largeur de l'image du fléau. */
const HOOK_ARM = 1053 / 2270;
const PATINA = [0, -6, -11, -3, -14, -8, -1, -16];

const box = (b: LayerBox): string => `left:${b.x}%;top:${b.y}%;width:${b.w}%;height:${b.h}%`;
const art = (name: string, cls: string): string =>
  `<img class="${cls}" data-art="${name}" src="${asset(`salle6/${name}.webp`)}" alt="">`;
const PARCHMENT =
  '<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="9" y="6" width="22" height="28" rx="2" fill="#e8d9b0" stroke="#7a5c2e" stroke-width="2"/><path d="M13 14h14M13 20h14M13 26h9" stroke="#7a5c2e" stroke-width="1.5"/></svg>';
export function createCabinetS6Demo(): LabDemo {
  const store = createGameStore('lab-cabinet-s6-v1');
  let rootEl: HTMLElement | null = null;
  let cleanups: (() => void)[] = [];
  let drags: DraggableHandle[] = [];
  let running: { pause(): unknown }[] = [];
  let pouchHud: PouchHudHandle | null = null;

  function listen<K extends keyof HTMLElementEventMap>(el: HTMLElement, type: K, fn: (e: HTMLElementEventMap[K]) => void): void {
    el.addEventListener(type, fn as EventListener);
    cleanups.push(() => el.removeEventListener(type, fn as EventListener));
  }
  function track<T extends { pause(): unknown }>(a: T): T {
    running.push(a);
    return a;
  }
  function dropDrags(): void {
    for (const d of drags) d.destroy();
    drags = [];
  }

  function mount(root: HTMLElement): void {
    rootEl = root;
    const weights = dealCoins(); // poids gardés en mémoire uniquement, jamais dans le DOM
    const loc: (Zone | 'gone')[] = weights.map(() => 'desk');
    const inventory: string[] = [...START_EVIDENCE, 'Carnet : poinçon (croissant de lune, III)', 'Carnet : message décodé'];
    let weighingsLeft = WEIGHINGS_PER_TRY;
    let selectedCoin: number | null = null;
    let tokens: HTMLElement[] = [];
    let dragMoved = false;
    let checking = false;
    let curtainOpen = false;
    let boxOpen = false;
    let rewardsTaken = false;
    let hintTier = 0;
    let codeRevealed = false; // les 3 fausses pièces ont libéré la plaque du code
    let dialDeg = 0;
    let entered: number[] = [];

    const layer = (key: 'decret' | 'coffret' | 'registre', file: string, label: string): string =>
      `<button type="button" class="s1-layer s1-hot" data-hot="${key}" aria-label="${label}" style="${box(ROOM6_LAYOUT[key])}"><img src="${asset(`salle6/${file}.webp`)}" alt=""></button>`;

    root.innerHTML = `
      <div class="lab-hud">
        <span><strong>Salle 6 — Cabinet du Chambellan</strong></span>
        <div class="lab-hud-actions">
          <button type="button" class="lab-btn" data-action="hint">Indice du rat</button>
          <button type="button" class="lab-btn" data-action="curtain">Écarter la tenture</button>
          <button type="button" class="lab-btn" data-action="fakes">Révéler les fausses</button>
          <button type="button" class="lab-btn" data-action="open">Ouvrir le coffret</button>
          <button type="button" class="lab-btn" data-action="reset">Reset</button>
        </div>
      </div>
      <div class="s1-wrap">
        <div class="s1-scene s6-scene" data-slot="scene">
          <img class="s1-bg" src="${asset('salle6/salle6_fond.webp')}" alt="Le cabinet privé du Chambellan">
          <div class="s6-passage" data-slot="passage" style="${box(ROOM6_LAYOUT.passage)}">
            <div class="s6-chamberlain" data-slot="chamberlain">
              <div class="s6-ch-view s6-ch-back" data-slot="ch-back">
                <img class="s6-ch-leg-l" data-slot="ch-leg-l" src="${asset('salle6/salle6_perso_chambellan-dos.svg')}" alt="">
                <img class="s6-ch-leg-r" data-slot="ch-leg-r" src="${asset('salle6/salle6_perso_chambellan-dos.svg')}" alt="">
                <img class="s6-ch-body" data-slot="ch-body" src="${asset('salle6/salle6_perso_chambellan-dos.svg')}" alt="">
              </div>
              <div class="s6-ch-view s6-ch-side" data-slot="ch-side">
                <img class="s6-ch-side-back" data-slot="ch-side-back" src="${asset('salle6/salle6_perso_chambellan-profil.svg')}" alt="">
                <img class="s6-ch-side-front" data-slot="ch-side-front" src="${asset('salle6/salle6_perso_chambellan-profil.svg')}" alt="">
                <img class="s6-ch-side-body" data-slot="ch-side-body" src="${asset('salle6/salle6_perso_chambellan-profil.svg')}" alt="">
              </div>
            </div>
          </div>
          <button type="button" class="s1-layer s6-exit-hit" data-slot="exit-hit" hidden aria-label="Suivre le Chambellan" style="${box(ROOM6_LAYOUT.passage)}"></button>
          ${layer('decret', 'salle6_obj_decret', 'Décret royal')}
          ${layer('registre', 'salle6_obj_registre-balance', 'Trébuchet et pièces d’or')}
          ${layer('coffret', 'salle6_obj_coffret', 'Coffret verrouillé')}
          <div class="s1-zoom" data-slot="zoom" hidden></div>
          <div class="s6-curtain" data-slot="curtain" role="button" tabindex="0" aria-label="Tenture : glisse-la de côté (ou Entrée)">
            ${art('salle6_obj_tenture', 's6-curtain-art')}
            <span class="s6-curtain-tip">⟷ Glisse pour écarter la tenture</span>
          </div>
          <div class="s1-exit" data-slot="exit" hidden>
            <p>Tu emboîtes le pas du Chambellan vers la salle de banquet…<br><small>Salle 7 : le verdict (à venir).</small></p>
          </div>
        </div>
        <div class="s1-inventory" data-slot="inventory" aria-label="Inventaire"></div>
      </div>
      <div class="lab-status" data-slot="status">Derrière la tenture, on entend tinter des pièces…</div>
    `;

    const q = <T extends HTMLElement>(sel: string): T => root.querySelector<T>(sel)!;
    const scene = q('[data-slot="scene"]');
    const zoom = q('[data-slot="zoom"]');

    store.reset({
      currentRoom: 'room6',
      inventory: [],
      evidence: ['flacon-vide', 'registre-reserve', 'registre-rondes', 'lambeau-bleu', 'livre-comptes'],
      notebook: ['poincon-iii', 'message-decode'],
    });
    pouchHud = mountPouchHud(scene, {
      store,
      closeLabel: 'Retour au cabinet ×',
      onBeforeOpen: () => closeZoom(),
    });
    const curtain = q('[data-slot="curtain"]');
    const inventoryEl = q('[data-slot="inventory"]');
    const statusEl = q('[data-slot="status"]');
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
    const exitHit = q('[data-slot="exit-hit"]');
    const exitEl = q('[data-slot="exit"]');
    const hot = (key: string): HTMLElement => q(`[data-hot="${key}"]`);
    const gated = [...scene.querySelectorAll<HTMLElement>('.s1-hot')];
    for (const el of gated) el.inert = true; // rien n'est accessible tant que la tenture est fermée
    bindPlaceholders(scene);

    function setStatus(msg: string, tone: 'neutral' | 'ok' | 'err' = 'neutral'): void {
      statusEl.textContent = msg;
      statusEl.className = `lab-status${tone === 'ok' ? ' is-ok' : tone === 'err' ? ' is-err' : ''}`;
    }
    function shake(el: Element): void {
      track(animate(el, { x: [0, -8, 8, -5, 5, 0], duration: motionDuration(380), ease: 'inOutSine' }));
    }
    function addItem(label: string): void {
      if (!inventory.includes(label)) inventory.push(label);
      renderInventory();
    }

    // ── Inventaire : preuves (jamais consommées) et notes ; les documents se relisent au clic.
    const DOCS: Record<string, string> = {
      'Livre de comptes falsifié (preuve)': LEDGER_BOOK_HTML,
      'Ordre de réquisition falsifié (preuve)': ORDER_HTML,
      'Carnet : décret royal (audit demain, 17 / 12)': DECREE_HTML,
    };
    function itemIcon(label: string): string {
      if (label.startsWith('Second flacon')) return `<img src="${asset('salle6/salle6_obj_flacon-2.webp')}" alt="">`;
      if (label.startsWith('Flacon')) return `<img src="${asset('salle1/salle1_obj_flacon.webp')}" alt="">`;
      if (label.startsWith('Sceau')) return `<img src="${asset('salle6/salle6_obj_sceau-or.webp')}" alt="">`;
      if (label.startsWith('Ordre')) return `<img src="${asset('salle6/salle6_obj_ordre-requisition.webp')}" alt="">`;
      return PARCHMENT;
    }
    function renderInventory(): void {
      inventoryEl.innerHTML = inventory
        .map((i) =>
          DOCS[i]
            ? `<button type="button" class="wire-card s1-item s6-doc-item" data-doc="${i}">${itemIcon(i)}<span>${i}</span></button>`
            : `<span class="wire-card s1-item">${itemIcon(i)}<span>${i}</span></span>`,
        )
        .join('');
    }
    listen(inventoryEl, 'click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-doc]');
      const html = btn?.dataset.doc ? DOCS[btn.dataset.doc] : undefined;
      if (html) openZoom(`<div class="s6-doc">${html}</div>`);
    });

    // ── Zoom générique
    function closeZoom(): void {
      dropDrags();
      selectedCoin = null;
      zoom.hidden = true;
      zoom.innerHTML = '';
    }
    function openZoom(html: string, wide = false, cls = ''): void {
      closeZoom();
      zoom.innerHTML = `<div class="s1-panel${wide ? ' is-wide' : ''}${cls ? ` ${cls}` : ''}">${html}<button type="button" class="lab-btn s1-close" aria-label="Fermer">${cls ? '×' : 'Fermer'}</button></div>`;
      zoom.hidden = false;
      bindPlaceholders(zoom);
      zoom.querySelector<HTMLElement>('.s1-close')!.addEventListener('click', closeZoom);
    }
    listen(root, 'keydown', (e) => {
      if (e.key === 'Escape' && !zoom.hidden) closeZoom();
    });

    // ── Tenture : on la glisse de côté (souris ou doigt), Entrée/Espace au clavier.
    let dragFrom: number | null = null;
    let dragDx = 0;
    function openCurtain(dir: number): void {
      if (curtainOpen) return;
      curtainOpen = true;
      for (const el of gated) el.inert = false;
      track(animate(curtain, { x: dir * scene.clientWidth * 1.05, duration: motionDuration(650), ease: 'outQuad' })).then(() => {
        curtain.hidden = true;
      });
      setStatus('Le cabinet privé du Chambellan. Un décret sur le bureau, des pièces d’or, un trébuchet… et un coffret verrouillé.');
    }
    listen(curtain, 'pointerdown', (e) => {
      if (curtainOpen) return;
      dragFrom = e.clientX;
      dragDx = 0;
      curtain.setPointerCapture(e.pointerId);
    });
    listen(curtain, 'pointermove', (e) => {
      if (dragFrom === null) return;
      dragDx = e.clientX - dragFrom;
      utils.set(curtain, { x: dragDx });
    });
    const endCurtainDrag = (): void => {
      if (dragFrom === null) return;
      dragFrom = null;
      if (Math.abs(dragDx) > scene.clientWidth * 0.3) openCurtain(Math.sign(dragDx));
      else {
        track(animate(curtain, { x: 0, duration: motionDuration(350), ease: 'outBack' }));
        if (Math.abs(dragDx) < 6) setStatus('La tenture est lourde : glisse-la de côté.');
      }
    };
    listen(curtain, 'pointerup', endCurtainDrag);
    listen(curtain, 'pointercancel', endCurtainDrag);
    listen(curtain, 'keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openCurtain(-1);
      }
    });
    // Arrivée par le boyau de la salle 5 : la tenture y a déjà été écartée
    if (sessionStorage.getItem('lab:s6-from-s5')) {
      sessionStorage.removeItem('lab:s6-from-s5');
      openCurtain(-1);
      curtain.hidden = true;
    }

    // ── Décret : l'audit de demain explique les fausses pièces ; lu, il rejoint le carnet.
    listen(hot('decret'), 'click', () => {
      openZoom(`<div class="s6-doc">${DECREE_HTML}</div>`);
      addItem('Carnet : décret royal (audit demain, 17 / 12)');
      setStatus('Un audit demain matin… voilà pourquoi le Chambellan devait faire taire le Roi ce soir.');
    });

    // ── Le bureau : 8 pièces, le trébuchet (WEIGHINGS_PER_TRY pesées par tentative) et le coffret à 3 fentes.
    const inSlots = (): number[] => SLOTS.map((s) => loc.indexOf(s)).filter((i) => i >= 0);
    const coinsIn = (z: Zone): number[] => loc.flatMap((l, i) => (l === z ? [i] : []));
    const zq = (s: string): HTMLElement | null => zoom.querySelector<HTMLElement>(`[data-slot="${s}"]`);

    function openBench(): void {
      openZoom(
        `<img class="s6-frieze" src="${asset('salle6/salle6_ui_frise.webp')}" alt="">
        <div class="s6-bench">
          <section class="s6-trebuchet" aria-label="Trébuchet" style="background-image:linear-gradient(#12060799, #120607d9), url('${asset('salle6/salle6_obj_tenture.webp')}')">
            <h3 class="s6-plaque">Le trébuchet du Trésor</h3>
            <div class="s6-scale">
              <img class="s6-socle" src="${asset('salle6/salle6_obj_balance-socle.webp')}" alt="">
              <span class="s6-tally" data-slot="tally" aria-hidden="true">${'<i></i>'.repeat(WEIGHINGS_PER_TRY)}</span>
              <img class="s6-beam" data-slot="beam" src="${asset('salle6/salle6_obj_balance-fleau.webp')}" alt="">
              <div class="s6-pan is-left" data-slot="pan-left" data-dropzone="left" data-zone="left" role="button" tabindex="0" aria-label="Plateau gauche"><img class="s6-pan-art" src="${asset('salle6/salle6_obj_balance-plateau-gauche.webp')}" alt=""><div class="s6-pan-coins" data-coins="left"></div></div>
              <div class="s6-pan is-right" data-slot="pan-right" data-dropzone="right" data-zone="right" role="button" tabindex="0" aria-label="Plateau droit"><img class="s6-pan-art" src="${asset('salle6/salle6_obj_balance-plateau-droit.webp')}" alt=""><div class="s6-pan-coins" data-coins="right"></div></div>
            </div>
            <p class="s6-scale-caption" data-slot="caption" aria-live="polite"></p>
            <div class="s6-scale-btns">
              <button type="button" class="lab-btn is-primary" data-slot="weigh">Peser</button>
              <button type="button" class="lab-btn" data-slot="empty">Vider les plateaux</button>
              <button type="button" class="lab-btn" data-slot="rearm">Réinitialiser</button>
            </div>
          </section>
          <section class="s6-coffer" data-slot="coffer" aria-label="Coffret à contrepoids">
            <h3 class="s6-plaque">Le coffret à contrepoids</h3>
            <img class="s6-coffer-art" data-slot="coffer-art" src="${asset('salle6/salle6_obj_coffret.webp')}" alt="Coffret du Chambellan">
            <div class="s6-slots">${SLOTS.map((s, i) => `<div class="s6-slot" data-dropzone="${s}" data-zone="${s}" data-coins="${s}" role="button" tabindex="0" aria-label="Fente ${i + 1} du coffret"></div>`).join('')}</div>
            <div class="s6-dial-zone" data-slot="dial-zone"></div>
          </section>
          <section class="s6-bench-desk" data-dropzone="desk" data-zone="desk" role="button" tabindex="0" aria-label="Bureau" style="background-image:linear-gradient(#0000, #0004), url('${asset('salle6/salle6_ui_bureau.webp')}')">
            ${COIN_NUMERALS.map((_, i) => `<div class="s6-home" data-coins="home${i}"></div>`).join('')}
          </section>
        </div>`,
        true,
        's6-bench-panel',
      );
      zoom.querySelector<HTMLElement>('.s6-bench-panel')!.style.backgroundImage = `linear-gradient(#140b06e8, #140b06f2), url('${asset('salle6/salle6_ui_bureau.webp')}')`;
      tokens = COIN_NUMERALS.map((n, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 's6-gold';
        b.dataset.coin = String(i);
        b.textContent = n;
        b.setAttribute('aria-label', `Pièce ${n}`);
        b.style.setProperty('--patina', `${PATINA[i]}deg`);
        drags.push(
          makeDraggable(b, {
            id: String(i),
            mode: 'ghost',
            onStart: () => {
              dragMoved = false;
            },
            onMove: () => {
              dragMoved = true;
            },
            onDrop: (p) => {
              if (p.dropzoneId) moveCoin(i, p.dropzoneId as Zone);
            },
          }),
        );
        return b;
      });
      zq('weigh')!.addEventListener('click', weighNow);
      zq('empty')!.addEventListener('click', emptyPans);
      zq('rearm')!.addEventListener('click', rearm);
      placeTokens();
      refreshScale();
      if (codeRevealed) showDial(false);
    }

    // ── Cadran du coffret : la plaque libérée par les fausses pièces donne le code, à composer chiffre par chiffre.
    function showDial(animated: boolean): void {
      const zone = zq('dial-zone');
      const coffer = zq('coffer');
      if (!zone || !coffer) return;
      coffer.classList.add('is-dial');
      const numerals = Array.from({ length: DIAL_NOTCHES }, (_, d) => `<span style="--a:${d * NOTCH_DEG}deg">${d}</span>`).join('');
      zone.innerHTML = `
        <p class="s6-code-plate" data-slot="code-plate">${COFFER_PLATE}</p>
        <div class="s6-dial-box">
          <span class="s6-dial-marker" aria-hidden="true"></span>
          <div class="s6-dial" data-slot="dial" role="slider" tabindex="0" aria-label="Cadran du coffret (flèches pour tourner, Entrée pour valider)" aria-valuemin="0" aria-valuemax="9">${numerals}</div>
          <button type="button" class="s6-dial-knob" data-slot="dial-ok" aria-label="Valider le chiffre"></button>
        </div>
        <span class="s6-dial-entered" data-slot="dial-entered" aria-hidden="true">${'<i></i>'.repeat(COFFER_CODE.length)}</span>`;
      const dial = zq('dial')!;
      setDial(dialDeg);
      refreshEntered();
      let lastAngle = 0;
      const angleAt = (e: PointerEvent): number => {
        const r = dial.getBoundingClientRect();
        return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2));
      };
      dial.addEventListener('pointerdown', (e) => {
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
      zq('dial-ok')!.addEventListener('click', () => void validateDigit());
      if (animated) {
        track(animate(zq('code-plate')!, { y: [-24, 0], opacity: [0, 1], duration: motionDuration(600), ease: 'outBack' }));
        track(animate(zone.querySelector<HTMLElement>('.s6-dial-box')!, { scale: [0.6, 1], opacity: [0, 1], delay: motionDuration(350), duration: motionDuration(500), ease: 'outBack' }));
      }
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
      track(animate(zq('dial-ok')!, { scale: [0.85, 1], duration: motionDuration(220), ease: 'outBack' }));
      if (entered.length < COFFER_CODE.length) return setStatus(`Clic ! Le cadran retient le ${entered.length === 1 ? 'premier' : 'deuxième'} chiffre.`);
      if (checkDialCode(entered, COFFER_CODE)) {
        setStatus('Le pêne glisse dans un long cliquetis…', 'ok');
        await track(animate(zq('dial')!, { rotate: dialDeg - 360, duration: motionDuration(700), ease: 'inOutQuad' }));
        unlock();
        return;
      }
      entered = [];
      await track(animate(zq('coffer')!, { x: [0, -10, 10, -7, 7, 0], duration: motionDuration(450), ease: 'inOutSine' }));
      refreshEntered();
      setStatus('Le pêne ne bouge pas : mauvaise combinaison. Le cadran se remet à zéro.', 'err');
    }

    function placeTokens(): void {
      tokens.forEach((t, i) => {
        const l = loc[i]!;
        if (l === 'gone') return t.remove();
        const host = zoom.querySelector<HTMLElement>(`[data-coins="${l === 'desk' ? `home${i}` : l}"]`);
        if (host && t.parentElement !== host) host.appendChild(t);
        t.classList.toggle('is-selected', selectedCoin === i);
      });
    }

    function refreshScale(): void {
      const tally = zq('tally');
      if (!tally) return;
      [...tally.children].forEach((d, k) => d.classList.toggle('is-on', k < weighingsLeft));
      (zq('weigh') as HTMLButtonElement).disabled = weighingsLeft === 0 || checking;
    }

    // Seul le fléau tourne ; les plateaux montent/descendent sans pivoter pour rester horizontaux.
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

    function moveCoin(i: number, z: Zone): void {
      if (checking || loc[i] === 'gone' || loc[i] === z) return;
      const occupant = z.startsWith('slot') ? loc.indexOf(z) : -1;
      if (occupant >= 0) loc[occupant] = 'desk';
      const touchedPan = [loc[i], z].some((x) => x === 'left' || x === 'right');
      loc[i] = z;
      selectedCoin = null;
      placeTokens();
      // la pièce tombe dans son empreinte et s'y loge avec un petit rebond métallique
      if (z.startsWith('slot')) track(animate(tokens[i]!, { y: [-14, 0], scale: [1.2, 1], duration: motionDuration(450), ease: 'outBounce' }));
      if (touchedPan) levelBeam();
      refreshScale();
      if (inSlots().length === SLOTS.length) void tryCoffer();
    }

    function weighNow(): void {
      if (weighingsLeft === 0 || checking) return;
      const left = coinsIn('left');
      const right = coinsIn('right');
      if (!left.length && !right.length) return setStatus('Pose des pièces sur les plateaux avant de peser.');
      weighingsLeft--;
      const r = weigh(left.map((i) => weights[i]!), right.map((i) => weights[i]!));
      tilt(r === 'left' ? -12 : r === 'right' ? 12 : 0, 1400, 'outElastic(1, .6)');
      zq('caption')!.textContent =
        r === 'equal' ? 'Le fléau reste à l’équilibre.' : `Le fléau penche à ${r === 'left' ? 'gauche' : 'droite'} : ce plateau est plus lourd.`;
      setStatus(
        weighingsLeft
          ? `Pesée ${WEIGHINGS_PER_TRY - weighingsLeft} sur ${WEIGHINGS_PER_TRY}.`
          : 'Dernière pesée : le mécanisme se bloque. Tente le coffret ou réinitialise le trébuchet.',
      );
      refreshScale();
    }
    function emptyPans(): void {
      for (const i of [...coinsIn('left'), ...coinsIn('right')]) loc[i] = 'desk';
      placeTokens();
      levelBeam();
      refreshScale();
    }
    function rearm(): void {
      if (checking) return;
      loc.forEach((l, i) => {
        if (l !== 'gone') loc[i] = 'desk';
      });
      weighingsLeft = WEIGHINGS_PER_TRY;
      selectedCoin = null;
      placeTokens();
      levelBeam();
      refreshScale();
      setStatus(`Toutes les pièces reviennent sur le bureau ; le trébuchet est réarmé (${WEIGHINGS_PER_TRY} pesées).`);
    }

    async function tryCoffer(): Promise<void> {
      const coffer = zq('coffer');
      if (!coffer) return;
      checking = true;
      refreshScale();
      const ids = inSlots();
      setStatus('Le contrepoids du coffret oscille…');
      await track(animate(coffer, { scale: [1, 1.03, 1], duration: motionDuration(450), ease: 'inOutSine' }));
      if (checkCoffer(ids.map((i) => weights[i]!))) {
        await track(animate(ids.map((i) => tokens[i]!), { y: [0, 18], opacity: [1, 0], duration: motionDuration(450), delay: stagger(motionDuration(120)), ease: 'inQuad' }));
        await track(animate(zq('coffer-art') ?? coffer, { rotate: [0, -4, 4, 0], scale: [1, 1.15, 1], duration: motionDuration(700), ease: 'outBack' }));
        checking = false;
        for (const i of ids) loc[i] = 'gone'; // pièces consommées par le mécanisme
        codeRevealed = true;
        placeTokens();
        showDial(true);
        setStatus('Le contrepoids bascule : une plaque gravée glisse hors du coffret. Il ne reste qu’à composer la combinaison sur le cadran.', 'ok');
        return;
      }
      await track(animate(coffer, { x: [0, -12, 12, -9, 9, -4, 4, 0], duration: motionDuration(520), ease: 'inOutSine' }));
      for (const i of ids) loc[i] = 'desk';
      weighingsLeft = WEIGHINGS_PER_TRY;
      checking = false;
      placeTokens();
      levelBeam();
      refreshScale();
      track(animate(ids.map((i) => tokens[i]!), { y: [-30, 0], duration: motionDuration(450), ease: 'outBounce' }));
      setStatus(`Le coffret tremble et recrache les pièces : au moins une est authentique. Le trébuchet est déverrouillé (${WEIGHINGS_PER_TRY} pesées).`, 'err');
    }

    listen(zoom, 'click', (e) => {
      const t = e.target as HTMLElement;
      const coin = t.closest<HTMLElement>('[data-coin]');
      if (coin) {
        if (dragMoved) {
          dragMoved = false; // le clic qui suit un glisser-déposer
          return;
        }
        const i = Number(coin.dataset.coin);
        selectedCoin = selectedCoin === i ? null : i;
        placeTokens();
        if (selectedCoin !== null) setStatus(`Pièce ${COIN_NUMERALS[i]} en main : clique un plateau, une fente du coffret ou le bureau.`);
        return;
      }
      const zone = t.closest<HTMLElement>('[data-zone]');
      if (zone && selectedCoin !== null) moveCoin(selectedCoin, zone.dataset.zone as Zone);
    });
    listen(zoom, 'keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const z = (e.target as HTMLElement).closest<HTMLElement>('[data-zone]');
      if (!z || e.target !== z) return;
      e.preventDefault();
      z.click();
    });

    listen(hot('registre'), 'click', () => {
      openBench();
      setStatus('Huit pièces d’or, un trébuchet, un coffret à trois fentes. Glisse les pièces (ou clique une pièce, puis un plateau, une fente ou le bureau).');
    });

    function unlock(): void {
      boxOpen = true;
      const chest = hot('coffret');
      chest.classList.add('is-open');
      chest.setAttribute('style', box(ROOM6_LAYOUT.coffretOuvert));
      chest.setAttribute('aria-label', 'Coffret ouvert');
      chest.innerHTML = `<img src="${asset('salle6/salle6_obj_coffret-ouvert-fond.webp')}" alt=""><img src="${asset('salle6/salle6_obj_coffret-ouvert-devant.webp')}" alt="">`;
      weights.forEach((w, i) => {
        if (w === FAKE_WEIGHT) loc[i] = 'gone';
      });
      closeZoom();
      track(animate(hot('coffret'), { scale: [1, 1.12, 1], duration: motionDuration(500), ease: 'outBack' }));
      setStatus('Les trois fausses pièces font basculer le contrepoids : clac ! Le coffret s’ouvre.', 'ok');
      openRewards();
    }

    function openRewards(): void {
      openZoom(
        `<div class="s6-chest-open" aria-hidden="true">
          <img class="s6-chest-layer" src="${asset('salle6/salle6_obj_coffret-ouvert-fond.webp')}" alt="">
          <img class="s6-loot is-seal" src="${asset('salle6/salle6_obj_sceau-or.webp')}" alt="">
          <img class="s6-loot is-vial" src="${asset('salle6/salle6_obj_flacon-2.webp')}" alt="">
          <img class="s6-loot is-order" src="${asset('salle6/salle6_obj_ordre-requisition.webp')}" alt="">
          <img class="s6-chest-layer" src="${asset('salle6/salle6_obj_coffret-ouvert-devant.webp')}" alt="">
        </div>
        <ul class="s6-loot-list">
          <li>Le sceau du Chambellan, maculé de <b>poudre d'or</b></li>
          <li>Un second flacon de belladone, <b>marqué ☾ III comme celui de l'office</b></li>
          <li>Un <b>ordre de réquisition</b> au nom du Grand Échanson</li>
        </ul>
        <button type="button" class="lab-btn is-primary" data-slot="take">Tout prendre</button>`,
      );
      track(animate([...zoom.querySelectorAll('.s6-loot')], { y: [50, 0], opacity: [0, 1], delay: stagger(motionDuration(160)), duration: motionDuration(500), ease: 'outBack' }));
      zoom.querySelector<HTMLElement>('[data-slot="take"]')!.addEventListener('click', takeRewards);
    }

    function takeRewards(): void {
      rewardsTaken = true;
      for (const i of ['Sceau taché d’or (preuve)', 'Second flacon de belladone (preuve)', 'Ordre de réquisition falsifié (preuve)']) addItem(i);
      const sealRect = zoom.querySelector('.is-seal')?.getBoundingClientRect() ?? hot('coffret').getBoundingClientRect();
      const vialRect = zoom.querySelector('.is-vial')?.getBoundingClientRect() ?? hot('coffret').getBoundingClientRect();
      const orderRect = zoom.querySelector('.is-order')?.getBoundingClientRect() ?? hot('coffret').getBoundingClientRect();
      closeZoom();
      pouchHud?.flyToPouch({ fromEl: sealRect, src: asset('salle6/salle6_obj_sceau-or.webp'), entryId: 'sceau-or' });
      const t1 = window.setTimeout(() => {
        pouchHud?.flyToPouch({ fromEl: vialRect, src: asset('salle6/salle6_obj_flacon-2.webp'), entryId: 'flacon-belladone-2' });
      }, 150);
      const t2 = window.setTimeout(() => {
        pouchHud?.flyToPouch({ fromEl: orderRect, src: asset('salle6/salle6_obj_ordre-requisition.webp'), entryId: 'ordre-requisition' });
      }, 300);
      cleanups.push(() => {
        window.clearTimeout(t1);
        window.clearTimeout(t2);
      });
      void playChamberlain();
    }

    listen(hot('coffret'), 'click', () => {
      if (!boxOpen) return openBench();
      if (!rewardsTaken) return openRewards();
      setStatus('Le coffret est vide.');
    });

    // ── Sortie du Chambellan : vu de dos par le passage, il s'éloigne, cape bleu roi déchirée.
    async function playChamberlain(): Promise<void> {
      setStatus('Des pas dans le couloir… Par le passage, tu aperçois le Chambellan s’éloigner, le bas de sa cape bleu roi déchiré.', 'ok');
      utils.set(chamberlain, { opacity: 0, x: 0, y: 0, scale: 1, rotate: 0 });
      utils.set(backView, { opacity: 1 });
      utils.set(sideView, { opacity: 0 });
      if (prefersReducedMotion()) {
        utils.set(chamberlain, { opacity: 1 });
      } else {
        const w = passage.clientWidth;
        const h = passage.clientHeight;
        const step = 330; // durée d'un pas, la même de dos et de profil
        const ch = chamberlain.clientHeight;
        const loopOpts = { duration: step, loop: true, alternate: true, ease: 'inOutSine' } as const;
        const bob = (el: HTMLElement) => animate(el, { ...loopOpts, y: [0, -ch * 0.012], duration: step / 2 });

        // 1. De dos : les bottes se lèvent en alternance sous la cape (talon levé = botte un peu écrasée).
        const backWalk = [
          animate(legL, { ...loopOpts, y: [0, -ch * 0.035], scaleY: [1, 0.9] }),
          animate(legR, { ...loopOpts, y: [-ch * 0.035, 0], scaleY: [0.9, 1] }),
          bob(body),
        ].map(track);
        track(animate(chamberlain, { opacity: [0, 1], duration: 400, ease: 'outQuad' }));
        // il remonte le couloir ; 'outSine' : il ralentit à l'écran en s'éloignant (perspective)
        await track(animate(chamberlain, { x: w * 0.21, y: -h * 0.14, scale: 0.5, duration: 3000, ease: 'outSine' }));

        // 2. Il se tourne vers la droite : fondu rapide de la vue de dos vers la vue de profil.
        for (const a of backWalk) a.pause();
        // de profil, les jambes ne se croisent jamais (le découpage se verrait) : elles passent de serrées à écartées à chaque pas
        const sideWalk = [
          animate(sideBackLeg, { ...loopOpts, rotate: [0, 11] }),
          animate(sideFrontLeg, { ...loopOpts, rotate: [0, -11] }),
          bob(sideBody),
        ].map(track);
        track(animate(backView, { opacity: 0, duration: 160 }));
        await track(animate(sideView, { opacity: 1, duration: 160 }));

        // 3. De profil, il sort à droite à vitesse constante : le bord droit du passage (overflow + clip-path)
        // est calé sur le montant de l'arche, il disparaît donc derrière la pierre.
        await track(animate(chamberlain, { x: w * 0.62, duration: 1400, ease: 'linear' }));
        for (const a of sideWalk) a.pause();
        utils.set(chamberlain, { opacity: 0 });
      }
      exitHit.hidden = false;
      exitHit.classList.add('s1-hot');
      setStatus('Le Chambellan file vers la salle de banquet. Le doute n’est plus permis : suis-le par le passage.', 'ok');
    }
    listen(exitHit, 'click', () => {
      exitEl.hidden = false;
      track(animate(exitEl, { opacity: [0, 1], duration: motionDuration(600) }));
    });

    // ── HUD : indice du rat (3 paliers) + raccourcis de test
    listen(q('[data-action="hint"]'), 'click', () => {
      const cost = ['gratuit', '−20 s', '−40 s'][hintTier];
      setStatus(`Indice du rat ${hintTier + 1}/3 (${cost}) : ${RAT_HINTS[hintTier]}`);
      hintTier = Math.min(hintTier + 1, RAT_HINTS.length - 1);
    });
    listen(q('[data-action="curtain"]'), 'click', () => openCurtain(-1));
    listen(q('[data-action="fakes"]'), 'click', () => {
      const fakes = weights.flatMap((w, i) => (w === FAKE_WEIGHT ? [COIN_NUMERALS[i]] : []));
      setStatus(`Raccourci : les fausses pièces sont ${fakes.join(', ')}.`);
    });
    listen(q('[data-action="open"]'), 'click', () => {
      openCurtain(-1);
      if (!boxOpen) unlock();
    });
    listen(q('[data-action="reset"]'), 'click', () => {
      unmount();
      mount(root);
    });

    renderInventory();
  }

  function unmount(): void {
    pouchHud?.destroy();
    pouchHud = null;
    for (const a of running) a.pause();
    running = [];
    dropDrags();
    for (const c of cleanups) c();
    cleanups = [];
    if (rootEl) {
      rootEl.innerHTML = '';
      rootEl = null;
    }
  }

  return {
    id: 'cabinet-s6',
    label: 'Cabinet : trébuchet (S6)',
    roomTag: 'Salle 6',
    mount,
    unmount,
  };
}
