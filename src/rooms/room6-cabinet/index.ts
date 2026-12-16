import './style.css';
import { animate, stagger, utils } from 'animejs';
import { asset } from '../../engine/assets';
import { boxStyle, isEditableTarget } from '../../engine/dom';
import { makeDraggable, type DraggableHandle } from '../../engine/drag';
import { normalizeAngleDelta } from '../../engine/interactions';
import { motionDuration, prefersReducedMotion } from '../../engine/motion';
import type { GameContext, RoomModule } from '../../engine/types';
import { checkCoffer, dealCoins, FAKE_WEIGHT, weigh, WEIGHINGS_PER_TRY } from '../../puzzles/coins';
import { checkDialCode, DIAL_NOTCHES, dialDigit, NOTCH_DEG, snapDial } from '../../puzzles/dial';
import { COFFER_CODE, COFFER_PLATE, COIN_NUMERALS, DECREE_HTML, ROOM6_LAYOUT } from './data';

type Zone = 'desk' | 'left' | 'right' | 'slot0' | 'slot1' | 'slot2';
const SLOTS = ['slot0', 'slot1', 'slot2'] as const;
const HOOK_ARM = 1053 / 2270;
const PATINA = [0, -6, -11, -3, -14, -8, -1, -16];

function createRoom6(): RoomModule {
  let rootEl: HTMLElement | null = null;
  let cleanups: Array<() => void> = [];
  let drags: DraggableHandle[] = [];
  let running: Array<{ pause(): unknown }> = [];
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

  function dropDrags(): void {
    for (const d of drags) d.destroy();
    drags = [];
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

    const loc: Array<Zone | 'gone'> = weights.map((w) => ((codeRevealed || boxOpen) && w === FAKE_WEIGHT ? 'gone' : 'desk'));
    let weighingsLeft = WEIGHINGS_PER_TRY;
    let selectedCoin: number | null = null;
    let tokens: HTMLElement[] = [];
    let dragMoved = false;
    let checking = false;
    let benchSession = 0;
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

    if (boxOpen) {
      const chest = hot('coffret');
      chest.classList.add('is-open');
      chest.setAttribute('style', boxStyle(ROOM6_LAYOUT.coffretOuvert));
      chest.setAttribute('aria-label', 'Coffret ouvert');
      chest.innerHTML = `<img src="${asset('salle6/salle6_obj_coffret-ouvert-fond.webp')}" alt=""><img src="${asset('salle6/salle6_obj_coffret-ouvert-devant.webp')}" alt="">`;
    }

    hud.setRoomHooks({
      onBeforeOpenOverlay: () => closeZoom(),
    });

    function closeZoom(): void {
      benchSession += 1;
      checking = false;
      dropDrags();
      selectedCoin = null;
      zoom.hidden = true;
      zoom.innerHTML = '';
    }

    function openZoom(html: string, wide = false, cls = '', showClose = true): void {
      closeZoom();
      const closeHtml = showClose
        ? `<button type="button" class="lab-btn s1-close" aria-label="Fermer">${cls ? '×' : 'Fermer'}</button>`
        : '';
      zoom.innerHTML = `<div class="s1-panel${wide ? ' is-wide' : ''}${cls ? ` ${cls}` : ''}">${html}${closeHtml}</div>`;
      zoom.hidden = false;
      zoom.querySelector<HTMLElement>('.s1-close')?.addEventListener('click', closeZoom);
    }

    listen(zoom, 'click', (e) => {
      if (e.target === zoom) closeZoom();
    });

    listen(window, 'keydown', (e) => {
      if (isEditableTarget(e.target) || hud.isAnyOverlayOpen()) return;
      if (e.key === 'Escape' && !zoom.hidden) {
        e.preventDefault();
        closeZoom();
      }
    });

    listen(hot('decret'), 'click', () => {
      openZoom(
        `<div class="s6-decree-zoom">
          <img class="s6-decree-sheet" src="${asset('salle6/salle6_ui_decret-grand.webp')}" alt="" draggable="false">
          <div class="s6-decree-copy">${DECREE_HTML}</div>
        </div>`,
        false,
        '',
        false,
      );
      ctx.audio.playSfx('r06-parchment');
      store.addNotebookEntry('decret-royal');
      hud.notify('Un audit demain matin… voilà pourquoi le Chambellan devait faire taire le Roi ce soir.');
    });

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
            onStart: () => { dragMoved = false; },
            onMove: () => { dragMoved = true; },
            onDrop: (p) => { if (p.dropzoneId) moveCoin(i, p.dropzoneId as Zone); },
          }),
        );
        return b;
      });
      zq('weigh')!.addEventListener('click', weighNow);
      zq('empty')!.addEventListener('click', emptyPans);
      zq('rearm')!.addEventListener('click', rearm);
      placeTokens();
      refreshScale();
      if (codeRevealed && !boxOpen) showDial(false);
    }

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
      ctx.audio.playSfx('cadenas', 0.5);
      const knob = zq('dial-ok');
      if (knob) track(animate(knob, { scale: [0.85, 1], duration: motionDuration(220), ease: 'outBack' }));
      if (entered.length < COFFER_CODE.length) {
        hud.notify(`Clic ! Le cadran retient le ${entered.length === 1 ? 'premier' : 'deuxième'} chiffre.`);
        return;
      }
      if (checkDialCode(entered, COFFER_CODE)) {
        hud.notify('Le pêne glisse dans un long cliquetis…', 'ok');
        const dial = zq('dial');
        if (dial) await track(animate(dial, { rotate: dialDeg - 360, duration: motionDuration(700), ease: 'inOutQuad' }));
        if (destroyed) return;
        unlock();
        return;
      }
      entered = [];
      store.recordError();
      ctx.audio.playSfx('erreur');
      const coffer = zq('coffer');
      if (coffer) await track(animate(coffer, { x: [0, -10, 10, -7, 7, 0], duration: motionDuration(450), ease: 'inOutSine' }));
      if (destroyed) return;
      refreshEntered();
      hud.notify('Le pêne ne bouge pas : mauvaise combinaison. Le cadran repart à zéro.', 'err');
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
      ctx.audio.playSfx('pieces', 0.32);
      placeTokens();
      if (z.startsWith('slot')) track(animate(tokens[i]!, { y: [-14, 0], scale: [1.2, 1], duration: motionDuration(450), ease: 'outBounce' }));
      if (touchedPan) levelBeam();
      refreshScale();
      if (inSlots().length === SLOTS.length) void tryCoffer();
    }

    function weighNow(): void {
      if (weighingsLeft === 0 || checking) return;
      const left = coinsIn('left');
      const right = coinsIn('right');
      if (!left.length && !right.length) {
        hud.notify('Pose d’abord quelques pièces sur les plateaux pour voir de quel côté ça penche.');
        return;
      }
      weighingsLeft -= 1;
      const r = weigh(left.map((i) => weights[i]!), right.map((i) => weights[i]!));
      tilt(r === 'left' ? -12 : r === 'right' ? 12 : 0, 1400, 'outElastic(1, .6)');
      zq('caption')!.textContent =
        r === 'equal' ? 'Le fléau reste à l’équilibre.' : `Le fléau penche à ${r === 'left' ? 'gauche' : 'droite'} : ce plateau est plus lourd.`;
      hud.notify(
        weighingsLeft
          ? `Pesée ${WEIGHINGS_PER_TRY - weighingsLeft} sur ${WEIGHINGS_PER_TRY}.`
          : 'Dernière pesée : tente le coffret ou réinitialise le trébuchet.',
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
      hud.notify(`Trébuchet réarmé (${WEIGHINGS_PER_TRY} pesées).`);
    }

    async function tryCoffer(): Promise<void> {
      const coffer = zq('coffer');
      if (!coffer) return;
      const session = benchSession;
      checking = true;
      refreshScale();
      const ids = inSlots();
      hud.notify('Le contrepoids du coffret oscille…');
      await track(animate(coffer, { scale: [1, 1.03, 1], duration: motionDuration(450), ease: 'inOutSine' }));
      if (destroyed || session !== benchSession) return;
      if (checkCoffer(ids.map((i) => weights[i]!))) {
        // Commit immédiat dès la réussite pour ne jamais perdre la plaque si la modale est fermée en cours d'animation
        for (const i of ids) loc[i] = 'gone';
        codeRevealed = true;
        store.setFlag('room6.codeRevealed', true);
        await track(animate(ids.map((i) => tokens[i]!), { y: [0, 18], opacity: [1, 0], duration: motionDuration(450), delay: stagger(motionDuration(120)), ease: 'inQuad' }));
        if (destroyed || session !== benchSession) return;
        await track(animate(zq('coffer-art') ?? coffer, { rotate: [0, -4, 4, 0], scale: [1, 1.15, 1], duration: motionDuration(700), ease: 'outBack' }));
        if (destroyed || session !== benchSession) return;
        checking = false;
        placeTokens();
        showDial(true);
        hud.notify('Le contrepoids bascule : une plaque gravée glisse hors du coffret. Compose le code sur le cadran !', 'ok');
        return;
      }
      store.recordError();
      ctx.audio.playSfx('erreur');
      await track(animate(coffer, { x: [0, -12, 12, -9, 9, -4, 4, 0], duration: motionDuration(520), ease: 'inOutSine' }));
      if (destroyed || session !== benchSession) return;
      for (const i of ids) loc[i] = 'desk';
      weighingsLeft = WEIGHINGS_PER_TRY;
      checking = false;
      placeTokens();
      levelBeam();
      refreshScale();
      track(animate(ids.map((i) => tokens[i]!), { y: [-30, 0], duration: motionDuration(450), ease: 'outBounce' }));
      hud.notify(`Le coffret recrache les pièces : au moins une est authentique. Trébuchet réarmé (${WEIGHINGS_PER_TRY} pesées).`, 'err');
    }

    listen(zoom, 'click', (e) => {
      const t = e.target as HTMLElement;
      const coin = t.closest<HTMLElement>('[data-coin]');
      if (coin) {
        if (dragMoved) {
          dragMoved = false;
          return;
        }
        const i = Number(coin.dataset.coin);
        selectedCoin = selectedCoin === i ? null : i;
        placeTokens();
        if (selectedCoin !== null) hud.notify(`Pièce ${COIN_NUMERALS[i]} en main : clique un plateau, une fente ou le bureau.`);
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
      if (boxOpen) {
        hud.notify('Le trébuchet a déjà servi : le coffret est ouvert.');
        return;
      }
      openBench();
      hud.notify('Huit pièces d’or, un trébuchet, un coffret à 3 fentes. Trouve les 3 fausses pièces plus légères.');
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
      weights.forEach((w, i) => {
        if (w === FAKE_WEIGHT) loc[i] = 'gone';
      });
      closeZoom();
      ctx.audio.playSfx('cadenas');
      renderOpenCofferInScene(true);
      track(animate(hot('coffret'), { scale: [1, 1.1, 1], duration: motionDuration(480), ease: 'outBack' }));
      hud.notify('Clac ! Le coffret s’ouvre ! Récupère les trois preuves à l’intérieur.', 'ok');
    }

    listen(hot('coffret'), 'click', () => {
      if (!boxOpen) return openBench();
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
    } else {
      hud.notify('Le cabinet du Chambellan. Un décret sur le bureau, un trébuchet, des pièces d’or… et un coffret verrouillé.');
    }
  }

  function unmount(): void {
    destroyed = true;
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

  return { id: 'room6', mount, unmount };
}

export const room6 = createRoom6();
