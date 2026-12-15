import { animate, type JSAnimation } from 'animejs';
import { asset } from '../../engine/assets';
import { motionDuration, prefersReducedMotion } from '../../engine/motion';
import type { LabDemo } from '../../engine/types';
import {
  BANQUET_ORDER_SPICES,
  checkPadlock,
  KEY_PULL_MAX_SPEED,
  keySlips,
  PADLOCK_SYMBOLS,
  SYMBOL_LABELS,
  ROOM1_JARS,
  stepRing,
  type SpiceJar,
} from '../../puzzles/padlock';
import { ROOM1_LAYOUT, type LayerBox } from './room1-layout';

type LayerName = keyof typeof ROOM1_LAYOUT;
const ROMAN = ['I', 'II', 'III'] as const;
const CELL = 48; // hauteur d'un cran du cadenas, en px (une fenêtre du cadenas montre 3 crans)

// Fenêtres de salle1_obj_cadenas.webp (581×800) : bord gauche en % de la largeur (les tailles sont dans lab.css).
const LOCK_WINDOWS = [16.35, 42.17, 67.13] as const;

function boxStyle(b: LayerBox): string {
  return `left:${b.x}%;top:${b.y}%;width:${b.w}%;height:${b.h}%`;
}

export function createOfficeS1Demo(): LabDemo {
  let rootEl: HTMLElement | null = null;
  let rafId = 0;
  let cleanups: Array<() => void> = [];
  let anims: JSAnimation[] = [];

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

  function mount(root: HTMLElement): void {
    rootEl = root;
    const inventory = new Set<string>();
    const rings = [4, 0, 2]; // position de départ des bagues (aucune sur la solution)
    let boxOpen = false;
    let keyPushed = false;
    let doorOpen = false;

    const layer = (name: LayerName, label?: string): string =>
      label
        ? `<button type="button" class="s1-layer s1-hot" data-layer="${name}" aria-label="${label}" style="${boxStyle(ROOM1_LAYOUT[name])}"><img src="${asset(`salle1/${name}.webp`)}" alt=""></button>`
        : `<img class="s1-layer" data-layer="${name}" src="${asset(`salle1/${name}.webp`)}" alt="" style="${boxStyle(ROOM1_LAYOUT[name])}">`;
    const jarName = (j: SpiceJar): LayerName => `salle1_obj_bocal-${j.color}`;
    const torchon = ROOM1_LAYOUT.salle1_obj_torchon;
    const bottom = (j: SpiceJar): number => ROOM1_LAYOUT[jarName(j)].y + ROOM1_LAYOUT[jarName(j)].h;

    root.innerHTML = `
      <div class="lab-hud">
        <span><strong>Salle 1 — Cadenas des bocaux & clé sous la porte</strong></span>
        <div class="lab-hud-actions">
          <button type="button" class="lab-btn" data-action="give-rod">Donner la tige</button>
          <button type="button" class="lab-btn" data-action="give-key">Donner la clé</button>
          <button type="button" class="lab-btn" data-action="reset">Reset</button>
        </div>
      </div>
      <div class="s1-wrap">
        <div class="s1-scene" data-slot="scene">
          <img class="s1-bg" src="${asset('salle1/salle1_fond.webp')}" alt="L'office de service">
          <button type="button" class="s1-bon" hidden aria-label="Bon de réception" style="left:${torchon.x - 0.5}%;top:${torchon.y + 6}%;width:${torchon.w + 1}%">
            Banquet du soir<br>${BANQUET_ORDER_SPICES.join('<br>')}
          </button>
          <button type="button" class="s1-doorway" data-slot="doorway" aria-label="Passer la porte" tabindex="-1" style="${boxStyle(ROOM1_LAYOUT.salle1_obj_porte)};-webkit-mask-image:url('${asset('salle1/salle1_obj_porte.webp')}');mask-image:url('${asset('salle1/salle1_obj_porte.webp')}')"></button>
          ${layer('salle1_obj_porte', 'Porte verrouillée')}
          ${layer('salle1_obj_coffret', 'Coffret à cadenas')}
          ${layer('salle1_obj_torchon', 'Torchon')}
          ${layer('salle1_obj_flacon')}
          ${[...ROOM1_JARS]
            .sort((a, b) => bottom(a) - bottom(b)) // le bocal le plus en avant passe au-dessus
            .map((j) => layer(jarName(j), `Bocal ${j.color}`))
            .join('')}
          <div class="s1-zoom" data-slot="zoom" hidden></div>
          <div class="s1-exit" data-slot="exit" hidden>
            <p>Le couloir de service, plongé dans le noir…<br><small>Salle 2 (cuisine) : à brancher ici</small></p>
          </div>
        </div>
        <div class="s1-inventory" data-slot="inventory" aria-label="Inventaire"></div>
      </div>
      <div class="lab-status" data-slot="status">Explore l'office : bocaux, torchon, coffret, porte.</div>
    `;

    const scene = root.querySelector<HTMLElement>('[data-slot="scene"]')!;
    const zoom = root.querySelector<HTMLElement>('[data-slot="zoom"]')!;
    const inventoryEl = root.querySelector<HTMLElement>('[data-slot="inventory"]')!;
    const statusEl = root.querySelector<HTMLElement>('[data-slot="status"]')!;
    const doorway = root.querySelector<HTMLElement>('[data-slot="doorway"]')!;
    const exitEl = root.querySelector<HTMLElement>('[data-slot="exit"]')!;
    const hot = (name: LayerName): HTMLElement => scene.querySelector<HTMLElement>(`[data-layer="${name}"]`)!;

    function setStatus(msg: string, tone: 'neutral' | 'ok' | 'err' = 'neutral'): void {
      statusEl.textContent = msg;
      statusEl.className = `lab-status${tone === 'ok' ? ' is-ok' : tone === 'err' ? ' is-err' : ''}`;
    }

    function renderInventory(): void {
      inventoryEl.innerHTML = inventory.size
        ? [...inventory].map((i) => `<span class="wire-card">${i}</span>`).join('')
        : '<small>Inventaire vide</small>';
    }

    function shake(el: Element): void {
      play(el, { x: [0, -6, 6, -4, 0], duration: 260 });
    }

    function closeZoom(): void {
      cancelAnimationFrame(rafId);
      zoom.hidden = true;
      zoom.innerHTML = '';
    }

    function openZoom(html: string): HTMLElement {
      cancelAnimationFrame(rafId);
      zoom.hidden = false;
      zoom.innerHTML = `<div class="s1-panel">${html}<button type="button" class="lab-btn s1-close">Fermer</button></div>`;
      zoom.querySelector('.s1-close')?.addEventListener('click', closeZoom);
      const panel = zoom.querySelector<HTMLElement>('.s1-panel')!;
      play(panel, { opacity: [0, 1], scale: [0.92, 1], duration: 220 });
      return panel;
    }

    // Torchon : le Bouffon le décroche et le pose sur le bord de la table, le bon apparaît en entier.
    let towelMoved = false;
    const TOWEL_SPOT = { x: 34.5, y: 64 }; // centre visé sur le bord de la table, en % de la scène
    listen(hot('salle1_obj_torchon'), 'click', () => {
      if (towelMoved) {
        setStatus('Un simple torchon, un peu douteux.');
        return;
      }
      towelMoved = true;
      const t = ROOM1_LAYOUT.salle1_obj_torchon;
      const dx = ((TOWEL_SPOT.x - (t.x + t.w / 2)) / t.w) * 100;
      const dy = ((TOWEL_SPOT.y - (t.y + t.h / 2)) / t.h) * 100;
      play(hot('salle1_obj_torchon'), { x: [0, `${dx * 0.4}%`, `${dx}%`], y: [0, '-25%', `${dy}%`], rotate: [0, -20, -8], scale: [1, 1, 0.72], duration: 900, ease: 'inOutQuad' });
      const bon = scene.querySelector<HTMLElement>('.s1-bon')!;
      bon.hidden = false;
      play(bon, { opacity: [0, 1], duration: 400, delay: 350 });
      setStatus('Derrière le torchon, un bon de réception était cloué ! Clique dessus pour le lire.', 'ok');
    });
    listen(scene.querySelector<HTMLElement>('.s1-bon')!, 'click', () => {
      openZoom(`<div class="s1-bon-zoom"><strong>Bon de réception</strong><br>Pour le banquet du soir<br><br>${BANQUET_ORDER_SPICES.join('<br>')}</div>`);
      setStatus('Trois épices pour le banquet : cannelle, girofle, gingembre.');
    });

    // Bocaux : la vidéo du bocal s'approche, le couvercle s'ouvre et montre son symbole ; on fige sur le couvercle ouvert.
    const LID_OPEN_AT = 0.52; // fraction de la vidéo où le couvercle fait face
    for (const jar of ROOM1_JARS) {
      listen(hot(jarName(jar)), 'click', () => {
        const panel = openZoom(`
          <div class="s1-jar-video">
            <canvas width="1080" height="1080" role="img" aria-label="Bocal ${jar.color} : sous le couvercle, ${SYMBOL_LABELS[jar.symbol]}"></canvas>
            <video src="${asset(`salle1/salle1_fx_bocal-${jar.color}.webm`)}" muted playsinline preload="auto" aria-hidden="true"></video>
          </div>
`);
        // juste l'animation, en grand, avec une croix pour fermer
        panel.classList.add('is-bare');
        const close = panel.querySelector<HTMLElement>('.s1-close')!;
        close.textContent = '×';
        close.setAttribute('aria-label', 'Fermer');
        const video = panel.querySelector('video')!;
        // la vidéo est recopiée dans un canvas : le navigateur n'y ajoute plus ses boutons (image dans l'image, piste suivante…)
        const screen = panel.querySelector('canvas')!.getContext('2d')!;
        const paint = (): void => {
          screen.clearRect(0, 0, 1080, 1080);
          screen.drawImage(video, 0, 0, 1080, 1080);
        };
        const tick = (): void => {
          paint();
          if (!video.paused && !video.ended) rafId = requestAnimationFrame(tick);
        };
        video.addEventListener('play', () => { rafId = requestAnimationFrame(tick); });
        video.addEventListener('pause', paint);
        video.addEventListener('seeked', paint);
        const freeze = (): void => {
          if (video.currentTime >= video.duration * LID_OPEN_AT) {
            video.pause();
            video.removeEventListener('timeupdate', freeze);
            zoomOnLid();
          }
        };
        // couvercle ouvert : on s'approche pour bien lire le symbole et le nom de l'épice
        const zoomOnLid = (): void => {
          play(panel.querySelector('canvas')!, { scale: [1, 1.8], duration: 700, ease: 'inOutQuad' });
          setStatus(`Sous le couvercle du bocal ${jar.color} : ${SYMBOL_LABELS[jar.symbol]}.`);
        };
        if (prefersReducedMotion()) {
          video.addEventListener('loadedmetadata', () => { video.currentTime = video.duration * LID_OPEN_AT; }, { once: true });
          zoomOnLid();
        } else {
          video.addEventListener('timeupdate', freeze);
          void video.play().catch(() => undefined);
          setStatus(`Tu dévisses le couvercle du bocal ${jar.color}…`);
        }
      });
    }

    // Cadenas : trois bagues qu'on fait défiler à la molette, au glisser, au clavier ou aux flèches.
    listen(hot('salle1_obj_coffret'), 'click', () => {
      if (boxOpen) {
        setStatus('Le coffret est vide maintenant.');
        return;
      }
      const strip = [...PADLOCK_SYMBOLS, ...PADLOCK_SYMBOLS, ...PADLOCK_SYMBOLS]
        .map((s) => `<span><img src="${asset(`salle1/salle1_ui_symbole-${s}.webp`)}" alt="${SYMBOL_LABELS[s]}"></span>`)
        .join('');
      const panel = openZoom(`
        <div class="s1-lock">
          <img class="s1-lock-shackle" src="${asset('salle1/salle1_obj_cadenas.webp')}" alt="">
          ${rings.map((_, i) => `
            <div class="s1-ring" tabindex="0" role="spinbutton" aria-label="Bague ${ROMAN[i]}" data-ring="${i}" style="left:${LOCK_WINDOWS[i]}%"><div class="s1-strip">${strip}</div></div>
            <button type="button" class="s1-lock-btn" data-step="-1" data-ring="${i}" aria-label="Bague ${ROMAN[i]} vers le haut" style="left:${LOCK_WINDOWS[i]! + 8.2}%;top:45%">▲</button>
            <button type="button" class="s1-lock-btn" data-step="1" data-ring="${i}" aria-label="Bague ${ROMAN[i]} vers le bas" style="left:${LOCK_WINDOWS[i]! + 8.2}%;top:90.5%">▼</button>`).join('')}
          <img class="s1-lock-body" src="${asset('salle1/salle1_obj_cadenas.webp')}" alt="Cadenas à trois bagues">
        </div>
        <p>Molette, glisser ou flèches pour tourner chaque bague.</p>`);
      const strips = [...panel.querySelectorAll<HTMLElement>('.s1-strip')];
      const place = (i: number, offset = 0): void => {
        strips[i]!.style.transform = `translateY(${-(PADLOCK_SYMBOLS.length + rings[i]! - 1 + offset) * CELL}px)`;
      };
      rings.forEach((_, i) => place(i));

      const step = (i: number, delta: number): void => {
        const from = rings[i]!;
        rings[i] = stepRing(from, delta);
        // on anime d'un cran vers la copie voisine du ruban, puis on recale sans animation
        const s = strips[i]!;
        const y0 = -(PADLOCK_SYMBOLS.length + from - 1) * CELL;
        play(s, { translateY: [y0, y0 - delta * CELL], duration: 160, ease: 'outQuad' }).then(() => {
          s.style.transform = '';
          place(i);
        });
        if (checkPadlock(rings)) solved(panel);
      };

      for (const btn of panel.querySelectorAll<HTMLButtonElement>('[data-step]')) {
        btn.addEventListener('click', () => step(Number(btn.dataset.ring), Number(btn.dataset.step)));
      }
      for (const ring of panel.querySelectorAll<HTMLElement>('.s1-ring')) {
        const i = Number(ring.dataset.ring);
        ring.addEventListener('wheel', (e) => { e.preventDefault(); step(i, Math.sign(e.deltaY)); }, { passive: false });
        ring.addEventListener('keydown', (e) => {
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); step(i, e.key === 'ArrowUp' ? -1 : 1); }
        });
        let lastY: number | null = null;
        ring.addEventListener('pointerdown', (e) => { lastY = e.clientY; ring.setPointerCapture(e.pointerId); });
        ring.addEventListener('pointermove', (e) => {
          if (lastY === null) return;
          const d = e.clientY - lastY;
          if (Math.abs(d) >= CELL * 0.6) { step(i, d > 0 ? -1 : 1); lastY = e.clientY; }
        });
        ring.addEventListener('pointerup', () => { lastY = null; });
      }
    });

    function solved(panel: HTMLElement): void {
      boxOpen = true;
      play(panel.querySelector('.s1-lock-shackle')!, { y: '-9%', duration: 500, ease: 'outBack' }).then(() => {
        closeZoom();
        inventory.add('Tige à crochet');
        renderInventory();
        play(hot('salle1_obj_coffret'), { scale: [1, 1.06, 1], duration: 400 });
        setStatus('Clac ! Le cadenas cède. Tu récupères une tige terminée par un crochet.', 'ok');
      });
    }

    // Porte : la tige pousse la clé hors de la serrure, puis le mini-jeu permet de la ramener.
    listen(hot('salle1_obj_porte'), 'click', () => {
      if (doorOpen) return;
      if (inventory.has('Clé du couloir')) {
        openDoor();
        return;
      }
      if (!inventory.has('Tige à crochet')) {
        shake(hot('salle1_obj_porte'));
        setStatus('Fermée. Par le trou de la serrure, on voit la clé, côté couloir. Il faudrait quelque chose de long et fin.', 'err');
        return;
      }
      if (!keyPushed) {
        keyPushed = true;
        shake(hot('salle1_obj_porte'));
        setStatus('Tu pousses la clé avec la tige… cling ! Elle tombe de l’autre côté. Reste à la ramener sous la porte.');
      }
      startKeyGame();
    });

    // Ouverture : la clé est consommée, la porte pivote sur ses gonds (à gauche) et laisse voir le noir du couloir.
    function openDoor(): void {
      doorOpen = true;
      inventory.delete('Clé du couloir'); // objet consommé
      renderInventory();
      const door = hot('salle1_obj_porte');
      door.setAttribute('aria-label', 'Porte ouverte');
      door.tabIndex = -1;
      doorway.classList.add('is-open');
      setStatus('Clac ! La serrure cède. La porte s’ouvre sur un couloir obscur…', 'ok');
      // petit à-coup du pêne, puis la porte bascule vers le couloir
      play(door, { rotateY: [0, 7], duration: 260, ease: 'outQuad' })
        .then(() => play(door, {
          rotateY: 90,
          opacity: { to: 0, delay: motionDuration(1000), duration: motionDuration(500) }, // la tranche de la porte disparaît en fin de course
          duration: 1500,
          delay: 180,
          ease: 'inOutCubic',
        }))
        .then(() => {
          door.style.pointerEvents = 'none';
          doorway.tabIndex = 0;
          doorway.focus({ preventScroll: true });
          setStatus('La porte est ouverte. Clique dans l’obscurité pour passer dans le couloir.', 'ok');
        });
    }

    // Sortie : on s'avance dans le noir. Dans le jeu, c'est ici qu'on appellera ctx.goTo('room2').
    function goToRoom2(): void {
      doorway.classList.add('is-leaving');
      play(doorway, { scale: [1, 9], duration: 900, ease: 'inQuad' }).then(() => {
        exitEl.hidden = false;
        play(exitEl, { opacity: [0, 1], duration: 400 });
        setStatus('Fin de la salle 1 (lab) : la transition vers la salle 2 se branchera ici. « Reset » pour rejouer.', 'ok');
      });
    }
    listen(doorway, 'click', () => {
      if (doorOpen && !doorway.classList.contains('is-leaving')) goToRoom2();
    });

    // Position de la clé gardée entre deux essais (et si on ferme le mini-jeu) : on la réaccroche là où elle est.
    const FAR = 0.575; // fond de l'ombre, sous la porte
    const THRESHOLD = 0.7; // seuil de la porte : au-delà, la clé est de notre côté
    const keyPos = { x: 0.2 + Math.random() * 0.6, y: FAR + Math.random() * 0.03 };

    function startKeyGame(): void {
      const panel = openZoom(`
        <canvas class="s1-canvas" aria-label="Mini-jeu : ramener la clé sous la porte"></canvas>
        <p data-slot="hint">Regarde sous la porte : la clé est quelque part au fond, dans l'ombre. Clique sur son anneau avec le crochet, puis tire doucement vers toi.</p>`);
      panel.classList.add('is-wide');
      const canvas = panel.querySelector<HTMLCanvasElement>('canvas')!;
      const hint = panel.querySelector<HTMLElement>('[data-slot="hint"]')!;
      const ctx = canvas.getContext('2d')!;
      let w = 0;
      let h = 0;
      const key = keyPos;
      const tip = { x: 0.5, y: 0.85 };
      let phase: 'aim' | 'pull' | 'won' = 'aim';
      let tension = 0;
      let flash = 0;
      let last = { y: key.y, t: 0 };
      let grab = 0; // décalage pointeur ↔ anneau au moment d'accrocher (sinon la clé saute vers le pointeur)
      // la clé grossit en se rapprochant (perspective) : minuscule au fond, normale sur notre sol
      const keyScale = (y: number): number => 0.22 + ((y - FAR) / (1 - FAR)) * 1.1;

      const resize = (): void => {
        const r = canvas.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;
        w = r.width;
        h = r.height;
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        buildLayers();
      };
      const ro = new ResizeObserver(resize);
      ro.observe(canvas);
      cleanups.push(() => ro.disconnect());

      const pos = (e: PointerEvent): { x: number; y: number } => {
        const r = canvas.getBoundingClientRect();
        return {
          x: Math.min(0.97, Math.max(0.03, (e.clientX - r.left) / r.width)),
          y: Math.min(0.97, Math.max(FAR - 0.01, (e.clientY - r.top) / r.height)), // le crochet ne traverse pas le bois
        };
      };
      // distance en pixels entre le bout du crochet et l'anneau de la clé
      const reach = (): number => Math.hypot((tip.x - key.x) * w, (tip.y - key.y) * h);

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
        tension = dt > 0 ? Math.max(0, dy) / (dt / 1000) : tension;
        if (dy > 0 && keySlips(dy, dt)) {
          // trop brusque : la clé se décroche et reste là où elle est
          flash = 1;
          canvas.releasePointerCapture(e.pointerId);
          drop('Trop vite ! La clé s’est décrochée. Elle n’a pas bougé : réaccroche-la et tire plus doucement.');
          setStatus('La clé a décroché, mais elle est restée à sa place.', 'err');
          return;
        }
        if (p.y > key.y) {
          key.y = p.y;
          tip.y = p.y;
        }
        last = { y: key.y, t: e.timeStamp };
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
          hint.textContent = key.y < THRESHOLD
            ? 'Le crochet racle la pierre… rien. Guette l’éclat de la clé au fond de l’ombre.'
            : 'Raté, vise l’anneau de la clé.';
        }
      });

      canvas.addEventListener('pointerup', () => {
        if (phase === 'pull') drop('Tu as lâché la clé. Elle est restée là : réaccroche-la.');
      });

      function win(): void {
        phase = 'won';
        inventory.delete('Tige à crochet'); // objet consommé
        inventory.add('Clé du couloir');
        renderInventory();
        hint.textContent = 'La clé est à toi !';
        setStatus('Clé du couloir récupérée ! Clique sur la porte pour l’ouvrir.', 'ok');
        play(hot('salle1_obj_porte'), { scale: [1, 1.03, 1], duration: 500, delay: 700 }).then(closeZoom);
      }

      // --- Décor du mini-jeu, dans la DA du fond (aplats + contour d'encre noire). Dessiné une fois par taille. ---
      const INK = '#16110d';
      const back = document.createElement('canvas'); // sol des deux côtés
      const door = document.createElement('canvas'); // la porte, posée par-dessus la clé
      const keyImg = new Image(); // clé dessinée par l'équipe Mul
      keyImg.src = asset('salle1/salle1_obj_cle.webp');

      function seeded(seed: number): () => number {
        let s = seed;
        return () => {
          s = (s + 0x6d2b79f5) | 0;
          let r = Math.imul(s ^ (s >>> 15), 1 | s);
          r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
          return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
        };
      }

      function layer(c: HTMLCanvasElement): CanvasRenderingContext2D {
        const dpr = window.devicePixelRatio || 1;
        c.width = Math.round(w * dpr);
        c.height = Math.round(h * dpr);
        const g = c.getContext('2d')!;
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        g.lineJoin = 'round';
        g.lineCap = 'round';
        return g;
      }

      function poly(g: CanvasRenderingContext2D, pts: Array<[number, number]>): void {
        g.beginPath();
        pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
        g.closePath();
      }

      // une rangée de dalles irrégulières entre y0 et y1, joints d'encre, reflets et fissures
      function slabRow(g: CanvasRenderingContext2D, rnd: () => number, y0: number, y1: number, dark: number): void {
        const rh = y1 - y0;
        // joints partagés entre dalles voisines, chacun avec sa propre inclinaison (dalles de pierre, pas des briques)
        const joints: Array<[number, number]> = [];
        for (let x = -rnd() * w * 0.25; ; x += w * (0.24 + rnd() * 0.22) * Math.max(0.5, rh / (h * 0.15))) {
          joints.push([x, x + (rnd() - 0.35) * rh * 0.9]);
          if (x > w * 1.1) break; // la dernière dalle déborde toujours à droite
        }
        for (let i = 0; i + 1 < joints.length; i++) {
          const [t0, b0] = joints[i]!;
          const [t1, b1] = joints[i + 1]!;
          const j = (): number => (rnd() - 0.5) * rh * 0.08;
          const pts: Array<[number, number]> = [
            [t0 + 3, y0 + 3 + j()], [t1 - 3, y0 + 3 + j()], [b1 - 3, y1 - 3 + j()], [b0 + 3, y1 - 3 + j()],
          ];
          const l = Math.round((96 + rnd() * 14) * dark);
          g.fillStyle = `rgb(${l},${l - 1},${l - 6})`;
          poly(g, pts);
          g.fill();
          g.strokeStyle = INK;
          g.lineWidth = Math.max(1.2, 3.5 * dark);
          g.stroke();
          const sw = t1 - t0;
          // aplat plus clair en biais, comme les reflets du fond
          g.fillStyle = `rgba(205,200,185,${0.08 * dark})`;
          poly(g, [[t0 + sw * 0.15, y0 + rh * 0.25], [t0 + sw * 0.6, y0 + rh * 0.2], [t0 + sw * 0.45, y1 - rh * 0.3], [t0 + sw * 0.05, y1 - rh * 0.25]]);
          g.fill();
          g.strokeStyle = `rgba(200,195,180,${0.22 * dark})`;
          g.lineWidth = 2;
          g.beginPath(); g.moveTo(t0 + 12, y0 + 7); g.lineTo(t0 + sw * 0.45, y0 + 7); g.stroke();
          // fissures : petits traits d'encre brisés
          for (let c = 0; c < 2; c++) {
            if (rnd() < 0.45) continue;
            g.strokeStyle = INK;
            g.lineWidth = Math.max(1, 2 * dark);
            let cx = t0 + sw * (0.2 + rnd() * 0.5);
            let cy = y0 + rh * (0.25 + rnd() * 0.5);
            g.beginPath(); g.moveTo(cx, cy);
            for (let k = 0; k < 3; k++) { cx += sw * (0.04 + rnd() * 0.06); cy += (rnd() - 0.5) * rh * 0.12; g.lineTo(cx, cy); }
            g.stroke();
          }
        }
      }

      function buildLayers(): void {
        if (!w || !h) return;
        const rnd = seeded(7);
        const doorBottom = h * (FAR - 0.03);

        // --- sol : l'autre côté (sous la porte), puis le nôtre
        let g = layer(back);
        g.fillStyle = '#26221d';
        g.fillRect(0, 0, w, h);
        slabRow(g, rnd, doorBottom - h * 0.02, h * (FAR + 0.04), 0.35);
        slabRow(g, rnd, h * (FAR + 0.04), h * (THRESHOLD - 0.01), 0.5);
        // obscurité sous la porte : noir au fond, s'éclaircit vers nous
        const under = g.createLinearGradient(0, doorBottom, 0, h * THRESHOLD);
        under.addColorStop(0, 'rgba(0,0,0,.97)');
        under.addColorStop(0.6, 'rgba(0,0,0,.85)');
        under.addColorStop(1, 'rgba(0,0,0,.55)');
        g.fillStyle = under;
        g.fillRect(0, doorBottom - 4, w, h * THRESHOLD - doorBottom + 4);
        // notre sol : rangées de plus en plus hautes (perspective)
        let y = h * THRESHOLD;
        for (const k of [0.12, 0.19]) { slabRow(g, rnd, y, y + h * k, 1); y += h * k; }
        // ombre portée de la porte sur notre sol
        const shade = g.createLinearGradient(0, h * THRESHOLD, 0, h * (THRESHOLD + 0.1));
        shade.addColorStop(0, 'rgba(0,0,0,.6)');
        shade.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = shade;
        g.fillRect(0, h * THRESHOLD, w, h * 0.1);

        // --- porte : planches brunes, bas irrégulier, veinures claires et sombres
        g = layer(door);
        g.clearRect(0, 0, w, h);
        let x = -w * 0.03;
        while (x < w) {
          const pw = w * (0.13 + rnd() * 0.06);
          const bottom = doorBottom + (rnd() - 0.5) * h * 0.025;
          const r = Math.min(10, pw * 0.15);
          g.beginPath();
          g.moveTo(x + 2, -10);
          g.lineTo(x + 2, bottom - r);
          g.quadraticCurveTo(x + 2, bottom, x + 2 + r, bottom + (rnd() - 0.5) * 4);
          g.lineTo(x + pw - 2 - r, bottom + (rnd() - 0.5) * 4);
          g.quadraticCurveTo(x + pw - 2, bottom, x + pw - 2, bottom - r);
          g.lineTo(x + pw - 2, -10);
          g.closePath();
          const hue = rnd();
          g.fillStyle = `rgb(${Math.round(150 + hue * 25)},${Math.round(92 + hue * 15)},${Math.round(50 + hue * 8)})`;
          g.fill();
          g.strokeStyle = INK;
          g.lineWidth = 4;
          g.stroke();
          // veinures : longues lignes claires et sombres qui ondulent, comme sur le fond
          for (let v = 0; v < 3; v++) {
            const vx = x + pw * (0.2 + rnd() * 0.6);
            const len = bottom * (0.5 + rnd() * 0.45);
            g.strokeStyle = v === 0 ? 'rgba(232,170,110,.55)' : 'rgba(70,38,18,.6)';
            g.lineWidth = v === 0 ? 3 : 2;
            g.beginPath();
            g.moveTo(vx, bottom - len);
            g.bezierCurveTo(vx + pw * 0.08, bottom - len * 0.6, vx - pw * 0.08, bottom - len * 0.3, vx + (rnd() - 0.5) * pw * 0.1, bottom - 12);
            g.stroke();
          }
          // ombre en bas de planche
          g.fillStyle = 'rgba(40,20,8,.35)';
          g.fillRect(x + 4, bottom - h * 0.03, pw - 8, h * 0.02);
          x += pw;
        }

      }

      const drawKey = (x: number, y: number, scale: number, alpha: number): void => {
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(x * w, y * h);
        ctx.scale(scale, scale);
        // ombre de contact : la clé repose sur la dalle
        ctx.fillStyle = 'rgba(0,0,0,.45)';
        ctx.beginPath(); ctx.ellipse(28, 9, 38, 6, -0.12, 0, Math.PI * 2); ctx.fill();
        ctx.rotate(-0.12); // posée un peu de travers
        // origine = centre de l'anneau (point d'accroche) ; l'anneau occupe ~17,5 % de la largeur de l'image
        if (keyImg.complete) ctx.drawImage(keyImg, -14, -13.5, 80, 27);
        ctx.restore();
      };

      const draw = (t: number): void => {
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(back, 0, 0, w, h);

        // la clé : presque invisible au fond, un faible éclat de temps en temps, nette quand le crochet la frôle
        const far = key.y < THRESHOLD;
        const glint = 0.08 + 0.4 * Math.max(0, Math.sin(t / 650)) ** 12;
        const near = Math.max(0, 1 - reach() / 70) * 0.5;
        const depth = far ? (key.y - FAR) / (THRESHOLD - FAR) : 1; // plus clair en approchant du seuil
        drawKey(key.x, key.y, keyScale(key.y), phase === 'pull' || !far ? 1 : Math.min(1, glint + near + depth * 0.5));

        // la porte, posée par-dessus : seule une fente laisse voir dessous
        ctx.drawImage(door, 0, 0, w, h);

        // la tige en fer, contour d'encre, crochet au bout
        const rod = (lw: number, color: string): void => {
          ctx.strokeStyle = color;
          ctx.lineWidth = lw;
          ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(w * 0.5, h * 1.05); ctx.lineTo(tip.x * w, tip.y * h); ctx.stroke();
          ctx.beginPath(); ctx.arc(tip.x * w + 6, tip.y * h, 6, Math.PI, Math.PI * 2.4); ctx.stroke();
        };
        rod(8, INK);
        rod(4, '#6f6b66');
        ctx.globalAlpha = 0.6;
        rod(1.2, '#c9c4ba');
        ctx.globalAlpha = 1;

        // jauge de tension pendant la traction
        if (phase === 'pull') {
          const ratio = Math.min(1, tension / KEY_PULL_MAX_SPEED);
          ctx.fillStyle = 'rgba(0,0,0,.55)';
          ctx.fillRect(12, 12, 150, 14);
          ctx.fillStyle = ratio > 0.8 ? '#e63946' : ratio > 0.5 ? '#f4b942' : '#38b000';
          ctx.fillRect(12, 12, 150 * ratio, 14);
          tension *= 0.9;
        }
        if (flash > 0) {
          ctx.fillStyle = `rgba(230,57,70,${flash * 0.35})`;
          ctx.fillRect(0, 0, w, h);
          flash = Math.max(0, flash - 0.05);
        }
        rafId = requestAnimationFrame(draw);
      };
      rafId = requestAnimationFrame(draw);
    }

    listen(root.querySelector<HTMLElement>('[data-action="give-rod"]')!, 'click', () => {
      boxOpen = true;
      inventory.add('Tige à crochet');
      renderInventory();
      setStatus('Raccourci : tu as la tige à crochet. Clique sur la porte.');
    });
    listen(root.querySelector<HTMLElement>('[data-action="give-key"]')!, 'click', () => {
      if (doorOpen) return;
      inventory.add('Clé du couloir');
      renderInventory();
      setStatus('Raccourci : tu as la clé du couloir. Clique sur la porte pour l’ouvrir.');
    });
    listen(root.querySelector<HTMLElement>('[data-action="reset"]')!, 'click', () => {
      unmount();
      mount(root);
    });

    renderInventory();
  }

  function unmount(): void {
    cancelAnimationFrame(rafId);
    for (const a of anims) a.pause();
    anims = [];
    for (const fn of cleanups) fn();
    cleanups = [];
    if (rootEl) {
      rootEl.innerHTML = '';
      rootEl = null;
    }
  }

  return { id: 'office-s1', label: 'Office : cadenas & clé (S1)', roomTag: 'Salle 1', mount, unmount };
}
