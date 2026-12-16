import './style.css';
import { animate, type JSAnimation } from 'animejs';
import { asset } from '../../engine/assets';
import { boxStyle, isEditableTarget } from '../../engine/dom';
import { motionDuration, prefersReducedMotion } from '../../engine/motion';
import type { GameContext, RoomModule } from '../../engine/types';
import {
  BANQUET_ORDER_SPICES,
  checkPadlock,
  KEY_PULL_MAX_SPEED,
  keySlips,
  PADLOCK_SYMBOLS,
  ROOM1_JARS,
  stepRing,
  SYMBOL_LABELS,
  type SpiceJar,
} from '../../puzzles/padlock';
import { LOCK_WINDOWS, PADLOCK_CELL_PX, ROMAN_RINGS, ROOM1_LAYOUT, ROOM1_ROD_BOX, TOWEL_SPOT } from './data';

type LayerName = keyof typeof ROOM1_LAYOUT;

function createRoom1(): RoomModule {
  let rootEl: HTMLElement | null = null;
  let rafId = 0;
  let cleanups: Array<() => void> = [];
  let anims: JSAnimation[] = [];
  let zoomCleanup: (() => void) | null = null;
  let destroyed = false;

  function play(target: Element, params: Parameters<typeof animate>[1]): JSAnimation {
    const a = animate(target, { ...params, duration: motionDuration(Number(params.duration ?? 400)) });
    anims.push(a);
    return a;
  }

  function listen<K extends keyof HTMLElementEventMap>(
    el: HTMLElement | Window,
    type: K,
    fn: (e: HTMLElementEventMap[K]) => void,
    opts?: AddEventListenerOptions,
  ): void {
    el.addEventListener(type, fn as EventListener, opts);
    cleanups.push(() => el.removeEventListener(type, fn as EventListener, opts));
  }

  function mount(root: HTMLElement, ctx: GameContext): void {
    rootEl = root;
    destroyed = false;
    const { store, hud } = ctx;

    const initialState = store.get();
    const rings = [4, 0, 2];
    let towelMoved = store.getFlag('room1.towelMoved');
    let doorOpen = store.getFlag('room1.doorOpen');
    let rodTaken =
      store.getFlag('room1.rodTaken') ||
      initialState.inventory.includes('tige-fer') ||
      initialState.inventory.includes('tige-crochet') ||
      store.getFlag('room1.keyTaken') ||
      doorOpen;
    let boxOpen =
      store.getFlag('room1.boxOpen') ||
      initialState.inventory.includes('crochet') ||
      initialState.inventory.includes('tige-crochet') ||
      store.getFlag('room1.keyTaken') ||
      doorOpen;
    let keyPushed = store.getFlag('room1.keyPushed');
    let vialTaken = store.getFlag('room1.vialTaken') || initialState.evidence.includes('flacon-vide');
    let leaving = false;

    const layer = (name: LayerName, label?: string): string =>
      label
        ? `<button type="button" class="s1-layer s1-hot" data-layer="${name}" aria-label="${label}" style="${boxStyle(ROOM1_LAYOUT[name])}"><img src="${asset(`salle1/${name}.webp`)}" alt=""></button>`
        : `<img class="s1-layer" data-layer="${name}" src="${asset(`salle1/${name}.webp`)}" alt="" style="${boxStyle(ROOM1_LAYOUT[name])}">`;
    const jarName = (j: SpiceJar): LayerName => `salle1_obj_bocal-${j.color}`;
    const torchon = ROOM1_LAYOUT.salle1_obj_torchon;
    const bottom = (j: SpiceJar): number => ROOM1_LAYOUT[jarName(j)].y + ROOM1_LAYOUT[jarName(j)].h;

    root.innerHTML = `
      <div class="s1-scene is-candlelit" data-slot="scene">
        <img class="s1-bg" src="${asset('salle1/salle1_fond.webp')}" alt="L'office de service">
        <button type="button" class="s1-bon" ${towelMoved ? '' : 'hidden'} aria-label="Bon de réception" style="left:${torchon.x - 0.5}%;top:${torchon.y + 6}%;width:${torchon.w + 1}%">
          Banquet du soir<br>${BANQUET_ORDER_SPICES.join('<br>')}
        </button>
        <button type="button" class="s1-doorway${doorOpen ? ' is-open' : ''}" data-slot="doorway" aria-label="Passer la porte" tabindex="${doorOpen ? '0' : '-1'}" style="${boxStyle(ROOM1_LAYOUT.salle1_obj_porte)};-webkit-mask-image:url('${asset('salle1/salle1_obj_porte.webp')}');mask-image:url('${asset('salle1/salle1_obj_porte.webp')}')"></button>
        <div class="s1-door-stage" style="${boxStyle(ROOM1_LAYOUT.salle1_obj_porte)}">
          <button type="button" class="s1-layer s1-hot s1-door-leaf" data-layer="salle1_obj_porte" aria-label="${doorOpen ? 'Porte ouverte' : 'Porte verrouillée'}"><img src="${asset('salle1/salle1_obj_porte.webp')}" alt=""></button>
        </div>
        ${layer('salle1_obj_coffret', 'Coffret à cadenas')}
        ${layer('salle1_obj_torchon', 'Torchon')}
        ${layer('salle1_obj_flacon', 'Petit flacon vide, renversé')}
        <button type="button" class="s1-rod-hit" data-slot="rod-hit" ${rodTaken ? 'hidden' : ''} aria-label="Tige de fer près de l’âtre" style="${boxStyle(ROOM1_ROD_BOX)}"></button>
        ${[...ROOM1_JARS]
          .sort((a, b) => bottom(a) - bottom(b))
          .map((j) => layer(jarName(j), `Bocal ${j.color}`))
          .join('')}
        <div class="s1-dark" data-slot="dark" aria-hidden="true"></div>
        <img class="s1-candle" data-slot="candle" src="${asset('salle1/salle1_obj_bougeoir.webp')}" alt="" aria-hidden="true">
        <div class="s1-zoom" data-slot="zoom" hidden></div>
      </div>
    `;

    const scene = root.querySelector<HTMLElement>('[data-slot="scene"]')!;
    const zoom = root.querySelector<HTMLElement>('[data-slot="zoom"]')!;
    const doorway = root.querySelector<HTMLElement>('[data-slot="doorway"]')!;
    const rodHit = root.querySelector<HTMLButtonElement>('[data-slot="rod-hit"]')!;
    const candle = root.querySelector<HTMLElement>('[data-slot="candle"]')!;
    const dark = root.querySelector<HTMLElement>('[data-slot="dark"]')!;
    const hot = (name: LayerName): HTMLElement => scene.querySelector<HTMLElement>(`[data-layer="${name}"]`)!;

    // Hydratation visuelle des états déjà accomplis
    if (vialTaken) {
      hot('salle1_obj_flacon').hidden = true;
    }
    if (towelMoved) {
      const t = ROOM1_LAYOUT.salle1_obj_torchon;
      const dx = ((TOWEL_SPOT.x - (t.x + t.w / 2)) / t.w) * 100;
      const dy = ((TOWEL_SPOT.y - (t.y + t.h / 2)) / t.h) * 100;
      hot('salle1_obj_torchon').style.transform = `translate(${dx}%, ${dy}%) rotate(-8deg) scale(0.72)`;
    }
    if (doorOpen) {
      const door = hot('salle1_obj_porte');
      door.style.opacity = '0';
      door.style.pointerEvents = 'none';
      door.tabIndex = -1;
    }

    function syncPouchCue(): void {
      const inv = store.get().inventory;
      const canCraft = inv.includes('tige-fer') && inv.includes('crochet');
      hud.pouch.setHighlight(
        canCraft,
        canCraft
          ? 'Ouvrir le sac — tu peux assembler la tige de fer et le crochet !'
          : 'Ouvrir le sac du Bouffon',
      );
    }

    const unsubStore = store.subscribe(syncPouchCue);
    cleanups.push(unsubStore);
    syncPouchCue();

    hud.setRoomHooks({
      onBeforeOpenOverlay: () => closeZoom(),
      onCraft: (_a, _b, result) => {
        if (result === 'tige-crochet') {
          ctx.audio.playSfx('ramasser');
          hud.notify('Tige à crochet assemblée ! Va pêcher la clé sous la porte.', 'ok');
        }
      },
    });

    // Lueur de bougie
    const light = (x: number, y: number): void => {
      const r = scene.getBoundingClientRect();
      dark.style.transform = `translate(${x - r.left}px, ${y - r.top}px)`;
      candle.style.transform = `translate(${x - r.left}px, ${y - r.top}px)`;
      candle.classList.add('is-lit');
    };
    listen(scene, 'pointermove', (e) => light(e.clientX, e.clientY));
    listen(scene, 'pointerdown', (e) => light(e.clientX, e.clientY));
    listen(scene, 'focusin', (e) => {
      const b = (e.target as HTMLElement).getBoundingClientRect();
      light(b.left + b.width / 2, b.top + b.height / 2);
    });

    function shake(el: Element): void {
      play(el, { x: [0, -6, 6, -4, 0], duration: 260 });
    }

    function closeZoom(): void {
      cancelAnimationFrame(rafId);
      zoomCleanup?.();
      zoomCleanup = null;
      zoom.hidden = true;
      zoom.innerHTML = '';
    }

    function openZoom(html: string): HTMLElement {
      closeZoom();
      zoom.hidden = false;
      zoom.innerHTML = `<div class="s1-panel">${html}<button type="button" class="lab-btn s1-close">Fermer</button></div>`;
      zoom.querySelector('.s1-close')?.addEventListener('click', closeZoom);
      const panel = zoom.querySelector<HTMLElement>('.s1-panel')!;
      play(panel, { opacity: [0, 1], scale: [0.92, 1], duration: 220 });
      return panel;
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

    // 1. Tige de fer près de l'âtre (à assembler avec le crochet du coffret dans la bourse)
    listen(rodHit, 'click', () => {
      if (rodTaken) return;
      rodTaken = true;
      store.setFlag('room1.rodTaken', true);
      const fromRect = rodHit.getBoundingClientRect();
      rodHit.hidden = true;
      ctx.audio.playSfx('ramasser');
      hud.pouch.flyToPouch({
        fromEl: fromRect,
        src: asset('salle1/salle1_obj_tige.webp'),
        entryId: 'tige-fer',
      });
      const hasHook = store.get().inventory.includes('crochet');
      hud.notify(
        hasHook
          ? 'Tige de fer récupérée ! Ouvre ta bourse pour l’assembler avec le crochet.'
          : 'Tige de fer récupérée dans ta bourse. Un peu trop lisse toute seule…',
        'ok',
      );
    });

    // 2. Flacon vide (preuve obligatoire + poinçon ☾ III)
    listen(hot('salle1_obj_flacon'), 'click', () => {
      if (vialTaken) return;
      const panel = openZoom(`
        <div class="s1-vial">
          <img src="${asset('salle1/salle1_obj_flacon.webp')}" alt="Le flacon vide, retourné">
          <p>Le flacon est vide, mais une odeur âcre traîne encore au fond.<br>Gravé sur le verre, un poinçon : <b class="s1-hallmark">☾ III</b><br><small>un croissant de lune et le chiffre trois.</small></p>
        </div>
        <button type="button" class="lab-btn is-primary" data-slot="take-vial">Prendre le flacon</button>`);
      hud.notify('Un poinçon sous le flacon : un croissant de lune et le chiffre III.');
      panel.querySelector<HTMLElement>('[data-slot="take-vial"]')!.addEventListener('click', () => {
        if (vialTaken) return;
        vialTaken = true;
        const vialRect = panel.querySelector('img')?.getBoundingClientRect() ?? hot('salle1_obj_flacon').getBoundingClientRect();
        store.setFlag('room1.vialTaken', true);
        store.addNotebookEntry('poincon-iii');
        hot('salle1_obj_flacon').hidden = true;
        closeZoom();
        ctx.audio.playSfx('ramasser');
        hud.pouch.flyToPouch({ fromEl: vialRect, entryId: 'flacon-vide' });
        hud.notify('Flacon vide rangé dans ta bourse (preuve). Tu pourras y réexaminer le poinçon ☾ III à tout moment.', 'ok');
      });
    });

    // 3. Torchon & bon de réception
    listen(hot('salle1_obj_torchon'), 'click', () => {
      if (towelMoved) {
        hud.notify('Un simple torchon, un peu douteux.');
        return;
      }
      towelMoved = true;
      store.setFlag('room1.towelMoved', true);
      store.addNotebookEntry('bon-banquet');
      const t = ROOM1_LAYOUT.salle1_obj_torchon;
      const dx = ((TOWEL_SPOT.x - (t.x + t.w / 2)) / t.w) * 100;
      const dy = ((TOWEL_SPOT.y - (t.y + t.h / 2)) / t.h) * 100;
      play(hot('salle1_obj_torchon'), {
        x: [0, `${dx * 0.4}%`, `${dx}%`],
        y: [0, '-25%', `${dy}%`],
        rotate: [0, -20, -8],
        scale: [1, 1, 0.72],
        duration: 900,
        ease: 'inOutQuad',
      });
      const bon = scene.querySelector<HTMLElement>('.s1-bon')!;
      bon.hidden = false;
      play(bon, { opacity: [0, 1], duration: 400, delay: 350 });
      hud.notify('Derrière le torchon, un bon de réception était cloué ! Clique dessus pour le lire.', 'ok');
    });

    listen(scene.querySelector<HTMLElement>('.s1-bon')!, 'click', () => {
      openZoom(
        `<div class="s1-bon-zoom"><strong>Bon de réception</strong><br>Pour le banquet du soir<br><br>${BANQUET_ORDER_SPICES.join('<br>')}</div>`,
      );
      hud.notify('Trois épices pour le banquet : cannelle, girofle, gingembre.');
    });

    // 4. Bocaux d'épices (vidéo WebM + fallback image si codec indisponible)
    const LID_OPEN_AT = 0.52;
    for (const jar of ROOM1_JARS) {
      listen(hot(jarName(jar)), 'click', () => {
        const panel = openZoom(`
          <div class="s1-jar-video" data-slot="jar-media">
            <canvas width="1080" height="1080" role="img" aria-label="Bocal ${jar.color} : ${jar.spice}, symbole ${SYMBOL_LABELS[jar.symbol]}"></canvas>
            <video src="${asset(`salle1/salle1_fx_bocal-${jar.color}.webm`)}" muted playsinline preload="auto" aria-hidden="true"></video>
          </div>
        `);
        panel.classList.add('is-bare');
        const close = panel.querySelector<HTMLElement>('.s1-close')!;
        close.textContent = '×';
        close.setAttribute('aria-label', 'Fermer');
        const mediaWrap = panel.querySelector<HTMLElement>('[data-slot="jar-media"]')!;
        const video = panel.querySelector('video')!;
        const canvas = panel.querySelector('canvas')!;
        const ctx2d = canvas.getContext('2d')!;
        let fallbackShown = false;

        const showJarFallback = (): void => {
          if (fallbackShown || destroyed) return;
          fallbackShown = true;
          cancelAnimationFrame(rafId);
          panel.classList.remove('is-bare');
          close.textContent = 'Fermer';
          mediaWrap.outerHTML = `
            <div class="s1-jar-fallback">
              <h3>Bocal ${jar.color} — ${jar.spice}</h3>
              <div class="s1-jar-fallback-row">
                <img class="s1-jar-fallback-img" src="${asset(`salle1/salle1_obj_bocal-${jar.color}.webp`)}" alt="Bocal ${jar.color}">
                <div class="s1-jar-fallback-lid">
                  <img src="${asset(`salle1/salle1_ui_symbole-${jar.symbol}.webp`)}" alt="${SYMBOL_LABELS[jar.symbol]}">
                </div>
              </div>
              <p>Sous le couvercle : <strong>${SYMBOL_LABELS[jar.symbol]}</strong>.</p>
            </div>
          `;
          hud.notify(`Bocal ${jar.color} (${jar.spice}) : ${SYMBOL_LABELS[jar.symbol]}.`);
        };

        const paint = (): void => {
          if (video.readyState >= 2) {
            ctx2d.clearRect(0, 0, 1080, 1080);
            ctx2d.drawImage(video, 0, 0, 1080, 1080);
          }
        };
        const tick = (): void => {
          paint();
          if (!video.paused && !video.ended && !destroyed) rafId = requestAnimationFrame(tick);
        };
        const zoomOnLid = (): void => {
          if (destroyed || fallbackShown) return;
          play(canvas, { scale: [1, 1.8], duration: 700, ease: 'inOutQuad' });
          hud.notify(`Sous le couvercle du bocal ${jar.color} (${jar.spice}) : ${SYMBOL_LABELS[jar.symbol]}.`);
        };
        const freeze = (): void => {
          if (video.duration && video.currentTime >= video.duration * LID_OPEN_AT) {
            video.pause();
            video.removeEventListener('timeupdate', freeze);
            zoomOnLid();
          }
        };

        video.addEventListener('error', showJarFallback, { once: true });
        video.addEventListener('play', () => {
          rafId = requestAnimationFrame(tick);
        });
        video.addEventListener('pause', paint);
        video.addEventListener('seeked', paint);
        video.addEventListener('loadeddata', paint);

        zoomCleanup = () => {
          video.pause();
          video.removeAttribute('src');
          video.load();
        };

        if (prefersReducedMotion()) {
          const seekToLid = (): void => {
            if (video.duration) video.currentTime = video.duration * LID_OPEN_AT;
            paint();
            zoomOnLid();
          };
          if (video.readyState >= 1) {
            seekToLid();
          } else {
            video.addEventListener('loadedmetadata', seekToLid, { once: true });
          }
        } else {
          video.addEventListener('timeupdate', freeze);
          void video.play().catch(showJarFallback);
          hud.notify(`Tu dévisses le couvercle du bocal ${jar.color}…`);
        }
      });
    }

    // 5. Coffret à cadenas (donne le CROCHET à assembler avec la tige de fer dans la bourse)
    listen(hot('salle1_obj_coffret'), 'click', () => {
      if (boxOpen) {
        hud.notify('Le coffret est vide maintenant.');
        return;
      }
      const strip = [...PADLOCK_SYMBOLS, ...PADLOCK_SYMBOLS, ...PADLOCK_SYMBOLS]
        .map((s) => `<span><img src="${asset(`salle1/salle1_ui_symbole-${s}.webp`)}" alt="${SYMBOL_LABELS[s]}"></span>`)
        .join('');
      const panel = openZoom(`
        <div class="s1-lock">
          <img class="s1-lock-shackle" src="${asset('salle1/salle1_obj_cadenas.webp')}" alt="">
          ${rings
            .map(
              (_, i) => `
            <div class="s1-ring" tabindex="0" role="spinbutton" aria-label="Bague ${ROMAN_RINGS[i]}" data-ring="${i}" style="left:${LOCK_WINDOWS[i]}%"><div class="s1-strip">${strip}</div></div>
            <button type="button" class="s1-lock-btn" data-step="-1" data-ring="${i}" aria-label="Bague ${ROMAN_RINGS[i]} vers le haut" style="left:${LOCK_WINDOWS[i]! + 8.2}%;top:45%">▲</button>
            <button type="button" class="s1-lock-btn" data-step="1" data-ring="${i}" aria-label="Bague ${ROMAN_RINGS[i]} vers le bas" style="left:${LOCK_WINDOWS[i]! + 8.2}%;top:90.5%">▼</button>`,
            )
            .join('')}
          <img class="s1-lock-body" src="${asset('salle1/salle1_obj_cadenas.webp')}" alt="Cadenas à trois bagues">
        </div>
        <p>Molette, glisser ou flèches pour tourner chaque bague.</p>`);
      const strips = [...panel.querySelectorAll<HTMLElement>('.s1-strip')];
      const place = (i: number, offset = 0): void => {
        strips[i]!.style.transform = `translateY(${-(PADLOCK_SYMBOLS.length + rings[i]! - 1 + offset) * PADLOCK_CELL_PX}px)`;
      };
      rings.forEach((_, i) => place(i));

      let unlocking = false;
      const step = (i: number, delta: number): void => {
        if (unlocking || boxOpen) return;
        const from = rings[i]!;
        rings[i] = stepRing(from, delta);
        const s = strips[i]!;
        const y0 = -(PADLOCK_SYMBOLS.length + from - 1) * PADLOCK_CELL_PX;
        ctx.audio.playSfx('cadenas', 0.45);
        play(s, { translateY: [y0, y0 - delta * PADLOCK_CELL_PX], duration: 160, ease: 'outQuad' }).then(() => {
          if (destroyed) return;
          s.style.transform = '';
          place(i);
        });
        if (checkPadlock(rings)) {
          unlocking = true;
          solvedPadlock(panel);
        }
      };

      for (const btn of panel.querySelectorAll<HTMLButtonElement>('[data-step]')) {
        btn.addEventListener('click', () => step(Number(btn.dataset.ring), Number(btn.dataset.step)));
      }
      for (const ring of panel.querySelectorAll<HTMLElement>('.s1-ring')) {
        const i = Number(ring.dataset.ring);
        ring.addEventListener(
          'wheel',
          (e) => {
            e.preventDefault();
            step(i, Math.sign(e.deltaY));
          },
          { passive: false },
        );
        ring.addEventListener('keydown', (e) => {
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            step(i, e.key === 'ArrowUp' ? -1 : 1);
          }
        });
        let lastY: number | null = null;
        ring.addEventListener('pointerdown', (e) => {
          lastY = e.clientY;
          ring.setPointerCapture(e.pointerId);
        });
        ring.addEventListener('pointermove', (e) => {
          if (lastY === null) return;
          const d = e.clientY - lastY;
          if (Math.abs(d) >= PADLOCK_CELL_PX * 0.6) {
            step(i, d > 0 ? -1 : 1);
            lastY = e.clientY;
          }
        });
        ring.addEventListener('pointerup', () => {
          lastY = null;
        });
      }
    });

    function solvedPadlock(panel: HTMLElement): void {
      boxOpen = true;
      store.setFlag('room1.boxOpen', true);
      store.addItem('crochet');
      ctx.audio.playSfx('cadenas');
      play(panel.querySelector('.s1-lock-shackle')!, { y: '-9%', duration: 500, ease: 'outBack' }).then(() => {
        if (destroyed) return;
        closeZoom();
        play(hot('salle1_obj_coffret'), { scale: [1, 1.06, 1], duration: 400 });
        hud.pouch.flyToPouch({
          fromEl: hot('salle1_obj_coffret'),
          src: asset('salle1/salle1_obj_crochet.webp'),
          entryId: 'crochet',
          addToStore: false,
        });
        const hasRod = store.get().inventory.includes('tige-fer');
        hud.notify(
          hasRod
            ? 'Clac ! Tu récupères un crochet. Ouvre ta bourse pour l’assembler avec la tige de fer !'
            : 'Clac ! Le cadenas cède. Tu récupères un crochet — cherche une longue tige pour l’assembler.',
          'ok',
        );
      });
    }

    // 6. Porte & mini-jeu de la clé sous la porte
    listen(hot('salle1_obj_porte'), 'click', () => {
      if (doorOpen) return;
      const inv = store.get().inventory;
      if (inv.includes('cle-couloir')) {
        openDoor();
        return;
      }
      if (!inv.includes('tige-crochet')) {
        shake(hot('salle1_obj_porte'));
        if (inv.includes('tige-fer') && inv.includes('crochet')) {
          hud.notify('Tu as la tige et le crochet ! Ouvre ta bourse et glisse-les dans ta main pour les assembler.', 'err');
        } else if (inv.includes('tige-fer') || inv.includes('crochet')) {
          hud.notify('Fermée. Il te manque encore une pièce pour bricoler un crochet assez long…', 'err');
        } else {
          hud.notify('Fermée. Par la serrure, on voit la clé côté couloir. Il faudrait quelque chose de long avec un crochet.', 'err');
        }
        return;
      }
      if (!keyPushed) {
        keyPushed = true;
        store.setFlag('room1.keyPushed', true);
        shake(hot('salle1_obj_porte'));
        hud.notify('Tu pousses la clé avec la tige… cling ! Elle tombe de l’autre côté. Ramène-la sous la porte.');
      }
      startKeyGame();
    });

    function openDoor(): void {
      doorOpen = true;
      store.setFlag('room1.doorOpen', true);
      store.consumeItem('cle-couloir');
      hud.pouch.jigglePouch('out');
      const door = hot('salle1_obj_porte');
      door.setAttribute('aria-label', 'Porte ouverte');
      door.tabIndex = -1;
      doorway.classList.add('is-open');
      hud.notify('Clac ! La serrure cède. La porte s’ouvre sur un couloir obscur…', 'ok');
      play(door, { rotateY: [0, 7], duration: 260, ease: 'outQuad' })
        .then(() => {
          if (destroyed) return;
          return play(door, {
            rotateY: 90,
            opacity: { to: 0, delay: motionDuration(1000), duration: motionDuration(500) },
            duration: 1500,
            delay: 180,
            ease: 'inOutCubic',
          });
        })
        .then(() => {
          if (destroyed) return;
          door.style.pointerEvents = 'none';
          doorway.tabIndex = 0;
          doorway.focus({ preventScroll: true });
          hud.notify('La porte est ouverte. Clique dans l’obscurité pour passer dans le couloir.', 'ok');
        });
    }

    function goToRoom2(): void {
      if (leaving) return;
      // Anti-softlock : le flacon vide (preuve) est requis en S4 et S7
      if (!store.get().evidence.includes('flacon-vide')) {
        hud.notify('N’oublie pas d’examiner et ramasser le flacon vide au sol avant de sortir !', 'err', 5200);
        play(hot('salle1_obj_flacon'), { scale: [1, 1.16, 1], duration: 480 });
        return;
      }
      leaving = true;
      doorway.classList.add('is-leaving');
      play(doorway, { scale: [1, 9], duration: 900, ease: 'inQuad' }).then(() => {
        if (destroyed) return;
        void ctx
          .goTo('room2', {
            kind: 'narrative',
            title: 'Couloir de service',
            subtitle: 'Une odeur de ragoût… la cuisine n’est pas loin.',
            holdMs: 1600,
          })
          .then(() => {
            if (destroyed) return;
            leaving = false;
            doorway.classList.remove('is-leaving');
            doorway.style.transform = '';
          });
      });
    }

    listen(doorway, 'click', () => {
      if (doorOpen && !leaving) goToRoom2();
    });

    // Mini-jeu canvas : clé sous la porte
    const FAR = 0.615;
    const THRESHOLD = 0.735;
    const GAP_X = [0.17, 0.81] as const;
    const keyPos = { x: 0.22 + Math.random() * 0.5, y: FAR + Math.random() * 0.02 };

    function startKeyGame(): void {
      const panel = openZoom(`
        <canvas class="s1-canvas" aria-label="Mini-jeu : ramener la clé sous la porte"></canvas>
        <p data-slot="hint">Regarde sous la porte : la clé est au fond, dans l’ombre. Clique sur son anneau avec le crochet, puis tire doucement vers toi.</p>`);
      panel.classList.add('is-wide');
      const canvas = panel.querySelector<HTMLCanvasElement>('canvas')!;
      const hint = panel.querySelector<HTMLElement>('[data-slot="hint"]')!;
      const ctx2d = canvas.getContext('2d')!;
      let w = 0;
      let h = 0;
      let ox = 0;
      let oy = 0;
      let iw = 0;
      let ih = 0;
      const X = (u: number): number => ox + u * iw;
      const Y = (v: number): number => oy + v * ih;
      const key = keyPos;
      const tip = { x: 0.5, y: 0.85 };
      let phase: 'aim' | 'pull' | 'won' = 'aim';
      let tension = 0;
      let flash = 0;
      let last = { y: key.y, t: 0 };
      let grab = 0;
      const keyScale = (y: number): number => 0.22 + ((y - FAR) / (1 - FAR)) * 1.1;

      const resize = (): void => {
        const dpr = window.devicePixelRatio || 1;
        w = canvas.clientWidth;
        h = canvas.clientHeight;
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
        const s = Math.min(w / 16, h / 9);
        iw = s * 16;
        ih = s * 9;
        ox = (w - iw) / 2;
        oy = (h - ih) / 2;
      };
      const ro = new ResizeObserver(resize);
      ro.observe(canvas);
      zoomCleanup = () => ro.disconnect();

      const pos = (e: PointerEvent): { x: number; y: number } => {
        const r = canvas.getBoundingClientRect();
        const k = w / Math.max(1, r.width);
        const y = Math.min(0.97, Math.max(FAR - 0.01, ((e.clientY - r.top) * k - oy) / Math.max(1, ih)));
        const [x0, x1] = y < THRESHOLD ? GAP_X : [0.03, 0.97];
        return { x: Math.min(x1, Math.max(x0, ((e.clientX - r.left) * k - ox) / Math.max(1, iw))), y };
      };
      const reach = (): number => Math.hypot((tip.x - key.x) * iw, (tip.y - key.y) * ih);

      function drop(msg: string): void {
        phase = 'aim';
        hint.textContent = msg;
      }

      canvas.addEventListener('pointermove', (e) => {
        const p = pos(e);
        if (phase === 'pull') p.y -= grab;
        if (phase === 'aim') {
          tip.x = p.x;
          tip.y = p.y;
          return;
        }
        if (phase !== 'pull') return;
        const dy = p.y - last.y;
        const dt = e.timeStamp - last.t;
        const sampled = dt >= 30;
        if (sampled) tension = Math.max(0, dy) / (dt / 1000);
        if (sampled && dy > 0 && keySlips(dy, dt)) {
          flash = 1;
          if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
          ctx.audio.playSfx('fracas');
          drop('Trop vite ! La clé s’est décrochée. Elle n’a pas bougé : réaccroche-la et tire plus doucement.');
          hud.notify('La clé a décroché, mais elle est restée à sa place.', 'err');
          return;
        }
        if (p.y > key.y) {
          key.y = p.y;
          tip.y = p.y;
        }
        if (sampled) last = { y: key.y, t: e.timeStamp };
        if (key.y > 0.9) win();
      });

      canvas.addEventListener('pointerdown', (e) => {
        if (phase !== 'aim') return;
        const p = pos(e);
        tip.x = p.x;
        tip.y = p.y;
        if (reach() < Math.max(10, 26 * keyScale(key.y))) {
          phase = 'pull';
          grab = p.y - key.y;
          tip.x = key.x;
          tip.y = key.y;
          last = { y: key.y, t: e.timeStamp };
          canvas.setPointerCapture(e.pointerId);
          hint.textContent = 'Accroché ! Tire vers toi, doucement : surveille la jauge de tension.';
        } else {
          flash = 0.5;
          hint.textContent =
            key.y < THRESHOLD
              ? 'Le crochet racle la pierre… rien. Guette l’éclat de la clé au fond de l’ombre.'
              : 'Raté, vise l’anneau de la clé.';
        }
      });

      canvas.addEventListener('pointerup', () => {
        if (phase === 'pull') drop('Tu as lâché la clé. Elle est restée là : réaccroche-la.');
      });

      function win(): void {
        phase = 'won';
        store.consumeItem('tige-crochet');
        store.addItem('cle-couloir');
        store.setFlag('room1.keyTaken', true);
        ctx.audio.playSfx('ramasser');
        hint.textContent = 'La clé est à toi !';
        hud.notify('Clé du couloir récupérée ! Clique sur la porte pour l’ouvrir.', 'ok');
        play(hot('salle1_obj_porte'), { scale: [1, 1.03, 1], duration: 500, delay: 650 }).then(() => {
          if (destroyed) return;
          closeZoom();
          hud.pouch.flyToPouch({ fromEl: hot('salle1_obj_porte'), entryId: 'cle-couloir', addToStore: false });
        });
      }

      const loadImg = (name: string): HTMLImageElement => {
        const img = new Image();
        img.src = asset(`salle1/${name}.webp`);
        return img;
      };
      const bgImg = loadImg('salle1_fond_dessous-porte');
      const frontImg = loadImg('salle1_fond_dessous-porte_avant');
      const rodImg = loadImg('salle1_obj_tige-crochet');
      const keyImg = loadImg('salle1_obj_cle');
      const KEY_W = 0.1;

      const drawKey = (x: number, y: number, scale: number, alpha: number): void => {
        ctx2d.save();
        ctx2d.globalAlpha = alpha;
        ctx2d.translate(X(x), Y(y));
        ctx2d.scale(scale, scale);
        const kw = KEY_W * iw;
        const kh = keyImg.naturalWidth ? (kw * keyImg.naturalHeight) / keyImg.naturalWidth : kw / 1.9;
        ctx2d.fillStyle = 'rgba(0,0,0,.45)';
        ctx2d.beginPath();
        ctx2d.ellipse(-0.3 * kw, 0.42 * kh, 0.5 * kw, 0.09 * kw, -0.35, 0, Math.PI * 2);
        ctx2d.fill();
        if (keyImg.complete && keyImg.naturalWidth) ctx2d.drawImage(keyImg, -0.79 * kw, -0.28 * kh, kw, kh);
        ctx2d.restore();
      };

      const draw = (t: number): void => {
        if (destroyed || zoom.hidden) return;
        ctx2d.fillStyle = '#120d0a';
        ctx2d.fillRect(0, 0, w, h);
        if (bgImg.complete && bgImg.naturalWidth) ctx2d.drawImage(bgImg, ox, oy, iw, ih);

        const far = key.y < THRESHOLD;
        const glint = 0.08 + 0.4 * Math.max(0, Math.sin(t / 650)) ** 12;
        const near = Math.max(0, 1 - reach() / 70) * 0.5;
        const depth = far ? (key.y - FAR) / (THRESHOLD - FAR) : 1;
        drawKey(key.x, key.y, keyScale(key.y), phase === 'pull' || !far ? 1 : Math.min(1, glint + near + depth * 0.5));

        if (frontImg.complete && frontImg.naturalWidth) ctx2d.drawImage(frontImg, ox, oy, iw, ih);

        if (rodImg.complete && rodImg.naturalWidth) {
          const rh = 0.1 * ih;
          const rl = (rh * rodImg.naturalWidth) / rodImg.naturalHeight;
          ctx2d.save();
          ctx2d.translate(X(tip.x), Y(tip.y));
          ctx2d.rotate(Math.atan2(Y(tip.y) - Y(1.05), X(tip.x) - X(0.5)));
          ctx2d.scale(1, -1);
          ctx2d.drawImage(rodImg, -0.982 * rl, -0.385 * rh, rl, rh);
          ctx2d.restore();
        }

        if (phase === 'pull') {
          const ratio = Math.min(1, tension / KEY_PULL_MAX_SPEED);
          ctx2d.fillStyle = 'rgba(0,0,0,.55)';
          ctx2d.fillRect(12, 12, 150, 14);
          ctx2d.fillStyle = ratio > 0.8 ? '#e63946' : ratio > 0.5 ? '#f4b942' : '#38b000';
          ctx2d.fillRect(12, 12, 150 * ratio, 14);
          tension *= 0.9;
        }
        if (flash > 0) {
          ctx2d.fillStyle = `rgba(230,57,70,${flash * 0.35})`;
          ctx2d.fillRect(0, 0, w, h);
          flash = Math.max(0, flash - 0.05);
        }
        rafId = requestAnimationFrame(draw);
      };
      rafId = requestAnimationFrame(draw);
    }

    hud.notify('Explore l’office à la lueur de la bougie : flacon, bocaux, torchon, coffret, tige et porte.');
  }

  function unmount(): void {
    destroyed = true;
    cancelAnimationFrame(rafId);
    zoomCleanup?.();
    zoomCleanup = null;
    for (const a of anims) a.pause();
    anims = [];
    for (const fn of cleanups) fn();
    cleanups = [];
    if (rootEl) {
      rootEl.innerHTML = '';
      rootEl = null;
    }
  }

  return { id: 'room1', mount, unmount };
}

export const room1 = createRoom1();
