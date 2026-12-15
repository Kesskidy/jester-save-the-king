import { animate, type JSAnimation } from 'animejs';
import { asset } from '../../engine/assets';
import { makeDraggable, type DraggableHandle } from '../../engine/drag';
import { createOscillationTracker } from '../../engine/interactions';
import { motionDuration } from '../../engine/motion';
import type { ItemId, LabDemo } from '../../engine/types';
import { combineItems } from '../../puzzles/combine';
import type { LayerBox } from './room1-layout';
import {
  AFTER_LINE,
  APOTHECARY_DIALOGUE,
  RIDDLE,
  SPEAKER_NAMES,
  SULK_LINES,
  type ApoMood,
  type DialogueNodeId,
  type Speaker,
} from './room4-dialogue';

// Salle 4 : ramasser le crâne et le chapeau, les assembler en marionnette, faire rire l'Apothicaire, puis le faire parler.
type Phase = 'explore' | 'show' | 'talk' | 'done';

// positions en % de la scène (à recaler sur le fond de l'équipe Mul)
const LAYOUT = {
  apothicaire: { x: 30, y: 30, w: 15, h: 50 },
  barreaux: { x: 22, y: 8, w: 42, h: 80 },
  registre: { x: 66, y: 30, w: 7, h: 15 },
  chapeau: { x: 82, y: 20, w: 8, h: 11 },
  crane: { x: 75, y: 78, w: 7, h: 12 },
  marionnette: { x: 47, y: 50, w: 10, h: 30 },
} satisfies Record<string, LayerBox>;

const ITEM_LABELS: Partial<Record<ItemId, string>> = {
  'crane-bois': 'Crâne en bois',
  'chapeau-garde': 'Vieux chapeau de garde',
  marionnette: 'Marionnette',
};
const ITEM_ART: Partial<Record<ItemId, string>> = {
  'crane-bois': 'salle4_obj_crane',
  'chapeau-garde': 'salle4_obj_chapeau-garde',
  marionnette: 'salle4_obj_marionnette',
};
const LAUGH_AMUSED = 0.35; // seuil où il commence à se dérider

function boxStyle(b: LayerBox): string {
  return `left:${b.x}%;top:${b.y}%;width:${b.w}%;height:${b.h}%`;
}

/** Image de la salle 4 ; tant que l'équipe Mul ne l'a pas livrée, un placeholder affiche le nom de fichier attendu. */
function art(name: string, cls = 's4-art', style = ''): string {
  return `<img class="${cls}" data-art="${name}" src="${asset(`salle4/${name}.webp`)}" alt="" style="${style}">`;
}
export function bindPlaceholders(scope: HTMLElement): void {
  for (const img of scope.querySelectorAll<HTMLImageElement>('img[data-art]:not([data-ph])')) {
    img.dataset.ph = '1';
    const swap = (): void => {
      const ph = document.createElement('div');
      ph.className = `${img.className} s4-ph`;
      ph.setAttribute('style', img.getAttribute('style') ?? '');
      ph.textContent = `${img.dataset.art}.webp`;
      img.replaceWith(ph);
    };
    if (img.complete && img.naturalWidth === 0) swap();
    else img.addEventListener('error', swap, { once: true });
  }
}

const formatLine = (text: string): string => text.replace(/\*(.+?)\*/g, '<em>$1</em>').replace(/\n/g, '<br>');

export function createCellS4Demo(): LabDemo {
  let rootEl: HTMLElement | null = null;
  let rafId = 0;
  let cleanups: Array<() => void> = [];
  let anims: JSAnimation[] = [];
  let drags: DraggableHandle[] = [];

  function play(target: Element, params: Parameters<typeof animate>[1]): JSAnimation {
    const a = animate(target, { ...params, duration: motionDuration(Number(params.duration ?? 400)) });
    anims.push(a);
    return a;
  }

  function mount(root: HTMLElement): void {
    rootEl = root;
    let phase: Phase = 'explore';
    let mood: ApoMood = 'prostre';
    const inventory: ItemId[] = [];
    const notebook: string[] = [];
    let selected: ItemId | null = null;
    let ignoreClickUntil = 0; // le relâchement d'un glisser-déposer déclenche aussi un clic : on l'ignore
    let sulkIndex = 0;
    let node: DialogueNodeId = 'intro';
    let lineIndex = 0;
    const visited = new Set<DialogueNodeId>();
    const tracker = createOscillationTracker({ minSwingPx: 26, gainPerReversal: 0.05, decayPerSecond: 0.12 }) // ~20 allers-retours francs;
    let lastReversals = 0;

    root.innerHTML = `
      <div class="lab-hud">
        <span><strong>Salle 4 — Les cachots : la marionnette et l'Apothicaire</strong></span>
        <div class="lab-hud-actions">
          <button type="button" class="lab-btn" data-action="give">Donner crâne + chapeau</button>
          <button type="button" class="lab-btn" data-action="laugh">Rire complet</button>
          <button type="button" class="lab-btn" data-action="reset">Reset</button>
        </div>
      </div>
      <div class="s1-wrap">
        <div class="s1-scene s4-scene" data-slot="scene">
          ${art('salle4_fond', 's1-bg')}
          <button type="button" class="s1-layer s1-hot" data-hot="apo" data-dropzone="apo" aria-label="L’Apothicaire, prostré derrière les barreaux" style="${boxStyle(LAYOUT.apothicaire)}"><span class="s4-fill" data-slot="apo-art"></span></button>
          <div class="s4-bars" aria-hidden="true" style="${boxStyle(LAYOUT.barreaux)}"></div>
          <button type="button" class="s1-layer s1-hot" data-hot="registre" aria-label="Registre d’écrou cloué près de la grille" style="${boxStyle(LAYOUT.registre)}">${art('salle4_obj_registre-ecrou')}</button>
          <button type="button" class="s1-layer s1-hot" data-hot="chapeau-garde" aria-label="Vieux chapeau de garde, pendu à un clou" style="${boxStyle(LAYOUT.chapeau)}">${art('salle4_obj_chapeau-garde')}</button>
          <button type="button" class="s1-layer s1-hot" data-hot="crane-bois" aria-label="Crâne en bois, par terre" style="${boxStyle(LAYOUT.crane)}">${art('salle4_obj_crane')}</button>
          <div class="s4-puppet" data-slot="puppet" hidden tabindex="0" role="button" aria-label="Marionnette : secoue-la de gauche à droite (ou flèches ← →)" style="${boxStyle(LAYOUT.marionnette)}">${art('salle4_obj_marionnette')}</div>
          <div class="s4-gauge" data-slot="gauge" hidden aria-hidden="true"><span>Rire</span><div class="s4-gauge-track"><div class="s4-gauge-fill" data-slot="fill"></div></div></div>
          <div class="s4-dialog" data-slot="dialog" hidden aria-live="polite"></div>
          <div class="s1-zoom" data-slot="zoom" hidden></div>
        </div>
        <div class="s1-inventory" data-slot="inventory" aria-label="Inventaire"></div>
      </div>
      <div class="lab-status" data-slot="status">Les cachots. L’Apothicaire est prostré derrière les barreaux. Fouille le couloir.</div>
    `;
    bindPlaceholders(root);

    const $ = <T extends HTMLElement>(slot: string): T => root.querySelector<T>(`[data-slot="${slot}"]`)!;
    const scene = $('scene');
    const apoBtn = scene.querySelector<HTMLElement>('[data-hot="apo"]')!;
    const apoArt = $('apo-art');
    const puppet = $('puppet');
    const gauge = $('gauge');
    const fill = $('fill');
    const dialog = $('dialog');
    const zoom = $('zoom');
    const inventoryEl = $('inventory');
    const statusEl = $('status');

    function setStatus(msg: string, tone: 'neutral' | 'ok' | 'err' = 'neutral'): void {
      statusEl.textContent = msg;
      statusEl.className = `lab-status${tone === 'ok' ? ' is-ok' : tone === 'err' ? ' is-err' : ''}`;
    }

    function setMood(next: ApoMood): void {
      if (next === mood && apoArt.childElementCount) return;
      mood = next;
      apoArt.innerHTML = art(`salle4_perso_apothicaire-${next}`);
      bindPlaceholders(apoArt);
      const labels: Record<ApoMood, string> = { prostre: 'prostré', amuse: 'qui se déride', rieur: 'hilare' };
      apoBtn.setAttribute('aria-label', `L’Apothicaire, ${labels[next]}, derrière les barreaux`);
      play(apoArt, { scale: [0.94, 1], duration: 300, ease: 'outBack' });
    }

    // ---------- inventaire : sélection, glisser-déposer, assemblage ----------
    function renderInventory(): void {
      for (const d of drags) d.destroy();
      drags = [];
      inventoryEl.innerHTML = [
        '<span class="wire-card s4-evidence" title="Preuve : jamais consommée">Flacon vide (preuve)</span>',
        ...inventory.map(
          (id) => `<button type="button" class="wire-card s4-item${selected === id ? ' is-selected' : ''}" data-item="${id}" data-dropzone="${id}" aria-pressed="${selected === id}">
            ${art(ITEM_ART[id] ?? '', 's4-item-art')}<span>${ITEM_LABELS[id] ?? id}</span></button>`,
        ),
        ...notebook.map((n) => `<button type="button" class="wire-card s4-note" data-action="reread">Carnet : ${n}</button>`),
      ].join('');
      bindPlaceholders(inventoryEl);
      for (const el of inventoryEl.querySelectorAll<HTMLElement>('[data-item]')) {
        const id = el.dataset.item as ItemId;
        drags.push(
          makeDraggable(el, {
            id,
            mode: 'ghost',
            onDrop: ({ dropzoneId }) => {
              if (!dropzoneId || dropzoneId === id) return;
              ignoreClickUntil = performance.now() + 50;
              if (dropzoneId === 'apo') useOnApothecary(id);
              else combine(id, dropzoneId as ItemId);
            },
          }),
        );
      }
    }

    function pickUp(id: ItemId): void {
      const spot = scene.querySelector<HTMLElement>(`[data-hot="${id}"]`);
      if (!spot || spot.hidden) return;
      play(spot, { opacity: [1, 0], scale: [1, 1.2], duration: 250 }).then(() => (spot.hidden = true));
      inventory.push(id);
      renderInventory();
      setStatus(
        inventory.includes('crane-bois') && inventory.includes('chapeau-garde')
          ? 'Tu as le crâne et le chapeau. Glisse l’un sur l’autre dans l’inventaire (ou clique l’un puis l’autre).'
          : `Ramassé : ${ITEM_LABELS[id]}.`,
      );
    }

    function combine(a: ItemId, b: ItemId): void {
      const out = combineItems(a, b);
      selected = null;
      if (!out) {
        renderInventory();
        setStatus('Ça ne s’assemble pas.', 'err');
        return;
      }
      inventory.splice(0, inventory.length, ...inventory.filter((i) => i !== a && i !== b), out);
      renderInventory();
      const made = inventoryEl.querySelector(`[data-item="${out}"]`);
      if (made) play(made, { scale: [0.4, 1], rotate: [-12, 0], duration: 450, ease: 'outBack' });
      setStatus('Tu enfonces le chapeau sur le crâne : voilà une marionnette ! Montre-la à l’Apothicaire.', 'ok');
    }

    function useOnApothecary(id: ItemId): void {
      selected = null;
      renderInventory();
      if (id === 'marionnette' && phase === 'explore') startShow();
      else setStatus('L’Apothicaire ne lève même pas les yeux.');
    }

    // ---------- le numéro : secouer la marionnette ----------
    function startShow(): void {
      phase = 'show';
      inventory.splice(inventory.indexOf('marionnette'), 1); // consommée : elle passe de la main à la scène
      renderInventory();
      dialog.hidden = true;
      puppet.hidden = false;
      gauge.hidden = false;
      tracker.reset();
      lastReversals = 0;
      play(puppet, { y: ['40%', '0%'], opacity: [0, 1], duration: 350, ease: 'outBack' });
      puppet.focus();
      setStatus('Attrape la marionnette et secoue-la de gauche à droite (ou ← → au clavier) pour le faire rire !');
    }

    function onLaugh(snap: { progress: number; reversals: number; completed: boolean }): void {
      fill.style.transform = `scaleX(${snap.progress})`;
      if (snap.reversals > lastReversals) {
        lastReversals = snap.reversals;
        if (snap.progress >= LAUGH_AMUSED) burst(snap.progress > 0.7 ? 'Ha ha !' : 'Pff…');
      }
      if (snap.progress >= LAUGH_AMUSED && mood === 'prostre') {
        setMood('amuse');
        setStatus('Il se déride… Continue !');
      }
      if (snap.completed && phase === 'show') endShow();
    }

    function burst(text: string): void {
      const b = document.createElement('span');
      b.className = 's4-burst';
      b.textContent = text;
      b.style.left = `${LAYOUT.apothicaire.x + LAYOUT.apothicaire.w * (0.3 + Math.random() * 0.5)}%`;
      b.style.top = `${LAYOUT.apothicaire.y + 4}%`;
      scene.appendChild(b);
      play(b, { y: [0, -50], opacity: [1, 0], duration: 900, ease: 'outQuad' }).then(() => b.remove());
    }

    function endShow(): void {
      phase = 'talk';
      gauge.hidden = true;
      play(puppet, { opacity: [1, 0], scale: [1, 0.6], duration: 400 }).then(() => (puppet.hidden = true));
      startNode('intro');
    }

    let puppetX = 0;
    let downX: number | null = null;
    const movePuppet = (x: number, rot: number): void => {
      puppet.style.transform = `translateX(${x}px) rotate(${rot}deg)`;
    };
    const onDown = (e: PointerEvent): void => {
      if (phase !== 'show') return;
      downX = e.clientX - puppetX;
      puppet.setPointerCapture(e.pointerId);
      tracker.push(e.clientX, e.timeStamp);
    };
    const onMove = (e: PointerEvent): void => {
      if (downX === null) return;
      const x = Math.max(-90, Math.min(90, e.clientX - downX));
      const rot = Math.max(-25, Math.min(25, (x - puppetX) * 1.5));
      puppetX = x;
      movePuppet(x, rot);
      onLaugh(tracker.push(e.clientX, e.timeStamp));
    };
    const onUp = (): void => {
      downX = null;
      puppetX = 0;
      play(puppet, { x: 0, rotate: 0, duration: 300, ease: 'outBack' });
    };
    let keyX = 0;
    const onPuppetKey = (e: KeyboardEvent): void => {
      if (phase !== 'show' || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
      e.preventDefault();
      keyX = e.key === 'ArrowLeft' ? -45 : 45;
      movePuppet(keyX, keyX / 3);
      onLaugh(tracker.push(keyX, performance.now()));
    };
    puppet.addEventListener('pointerdown', onDown);
    puppet.addEventListener('pointermove', onMove);
    puppet.addEventListener('pointerup', onUp);
    puppet.addEventListener('pointercancel', onUp);
    puppet.addEventListener('keydown', onPuppetKey);
    puppet.style.touchAction = 'none';
    cleanups.push(() => {
      puppet.removeEventListener('pointerdown', onDown);
      puppet.removeEventListener('pointermove', onMove);
      puppet.removeEventListener('pointerup', onUp);
      puppet.removeEventListener('pointercancel', onUp);
      puppet.removeEventListener('keydown', onPuppetKey);
    });

    // ---------- dialogue ----------
    function say(who: Speaker, text: string, button: string): void {
      dialog.hidden = false;
      dialog.innerHTML = `<p class="s4-speaker">${SPEAKER_NAMES[who]}</p>
        <p class="s4-line${text === RIDDLE ? ' is-riddle' : ''}">${formatLine(text)}</p>${button}`;
      dialog.querySelector<HTMLElement>('button')?.focus();
      play(dialog, { opacity: [0, 1], y: [8, 0], duration: 220 });
    }

    function startNode(id: DialogueNodeId): void {
      node = id;
      lineIndex = 0;
      visited.add(id);
      const n = APOTHECARY_DIALOGUE[id];
      if (n.mood) setMood(n.mood);
      showLine();
    }

    function showLine(): void {
      const n = APOTHECARY_DIALOGUE[node];
      const line = n.lines[lineIndex];
      if (line) {
        say(line[0], line[1], '<button type="button" class="lab-btn is-primary" data-action="next">Suite ▸</button>');
        return;
      }
      const choices = (n.choices ?? []).filter((c) => !visited.has(c.next));
      dialog.hidden = false;
      dialog.innerHTML = `<p class="s4-speaker">${SPEAKER_NAMES.bouffon}</p>
        <div class="s4-choices">${choices.map((c) => `<button type="button" class="lab-btn" data-choice="${c.next}">${c.label}</button>`).join('')}</div>`;
      dialog.querySelector<HTMLElement>('button')?.focus();
    }

    function advance(): void {
      const n = APOTHECARY_DIALOGUE[node];
      lineIndex += 1;
      if (lineIndex < n.lines.length) showLine();
      else if (n.next) startNode(n.next);
      else if (n.choices) showLine();
      else finish();
    }

    function finish(): void {
      phase = 'done';
      dialog.hidden = true;
      notebook.push('énigme des portraits');
      renderInventory();
      setStatus(
        'L’Apothicaire est innocent (enfermé depuis deux jours). Le poison : belladone noire. Son énigme en rimes est notée dans le carnet.',
        'ok',
      );
    }

    function openRegister(): void {
      zoom.hidden = false;
      zoom.innerHTML = `<div class="s1-panel s4-doc">
          <button type="button" class="lab-btn s2-close" data-action="close-zoom" aria-label="Fermer">×</button>
          <h3>Registre d’écrou</h3>
          <p><b>Cellule III</b> : maître apothicaire de la Cour.<br>Écroué <b>il y a deux jours</b>, au soir, pour « complot d’empoisonnement contre Sa Majesté ».<br><em>Aucune visite autorisée.</em></p>
        </div>`;
      zoom.querySelector<HTMLElement>('button')?.focus();
    }

    // ---------- clics ----------
    const onClick = (e: MouseEvent): void => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-hot],[data-item],[data-action],[data-choice]');
      if (!el) return;
      const { hot, item, action, choice } = el.dataset;
      if (item) {
        if (performance.now() < ignoreClickUntil) return;
        const id = item as ItemId;
        if (selected && selected !== id) combine(selected, id);
        else {
          selected = selected === id ? null : id;
          renderInventory();
          if (selected) setStatus(`${ITEM_LABELS[id]} en main : clique sur un autre objet pour les assembler, ou sur l’Apothicaire.`);
        }
      } else if (hot === 'apo') {
        if (selected) useOnApothecary(selected);
        else if (phase === 'explore') say('apothicaire', SULK_LINES[sulkIndex++ % SULK_LINES.length]!, '<button type="button" class="lab-btn" data-action="close-dialog">Fermer</button>');
        else if (phase === 'done') say('apothicaire', AFTER_LINE, '<button type="button" class="lab-btn" data-action="close-dialog">Fermer</button>');
      } else if (hot === 'registre') openRegister();
      else if (hot === 'crane-bois' || hot === 'chapeau-garde') pickUp(hot);
      else if (choice) startNode(choice as DialogueNodeId);
      else if (action === 'next') advance();
      else if (action === 'close-dialog') dialog.hidden = true;
      else if (action === 'close-zoom') zoom.hidden = true;
      else if (action === 'reread') say('apothicaire', RIDDLE, '<button type="button" class="lab-btn" data-action="close-dialog">Fermer</button>');
      else if (action === 'give') { pickUp('crane-bois'); pickUp('chapeau-garde'); }
      else if (action === 'laugh') {
        if (phase === 'explore') {
          if (!inventory.includes('marionnette')) inventory.push('marionnette');
          startShow();
        }
        if (phase === 'show') endShow();
      } else if (action === 'reset') { unmount(); mount(root); }
    };
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') { zoom.hidden = true; if (phase !== 'talk') dialog.hidden = true; }
    };
    root.addEventListener('click', onClick);
    window.addEventListener('keydown', onKey);
    cleanups.push(() => root.removeEventListener('click', onClick), () => window.removeEventListener('keydown', onKey));

    // la jauge retombe si on arrête de secouer
    const frame = (now: number): void => {
      if (phase === 'show' && downX === null) onLaugh(tracker.tick(now));
      rafId = requestAnimationFrame(frame);
    };
    rafId = requestAnimationFrame(frame);

    setMood('prostre');
    renderInventory();
  }

  function unmount(): void {
    cancelAnimationFrame(rafId);
    for (const a of anims) a.pause();
    anims = [];
    for (const d of drags) d.destroy();
    drags = [];
    for (const fn of cleanups) fn();
    cleanups = [];
    if (rootEl) {
      rootEl.innerHTML = '';
      rootEl = null;
    }
  }

  return { id: 'cell-s4', label: 'Cachots : marionnette (S4)', roomTag: 'Salle 4', mount, unmount };
}
