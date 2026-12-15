import { animate, type JSAnimation } from 'animejs';
import { asset } from '../../engine/assets';
import { motionDuration } from '../../engine/motion';
import type { LabDemo } from '../../engine/types';
import {
  checkCookingCode,
  computeCookingCode,
  HYPOCRAS_STEPS,
  MEDIEVAL_UNIT_SECONDS,
  type CookingSortOrder,
  type MedievalTimeUnit,
} from '../../puzzles/cooking';
import { CHEF_TIMING, chefPhaseAt, isSpotted, pickBackTurnedSeconds, type ChefPhase } from '../../puzzles/stealth';
import type { CookAnimator } from '../cook-animator';
import { createChefRig } from '../chef-rig';
import type { LayerBox } from './room1-layout';
import { ROOM2_LAYOUT } from './room2-layout';

// Salle 2 : entrer en douce dans la cuisine et lire le livre de recettes pendant que le Maître Queux a le dos tourné.
type Panel = 'livre' | 'affiche' | 'coffre';
type LayerName = keyof typeof ROOM2_LAYOUT;

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

const BOOK_TABS = [
  {
    id: 'potage',
    title: "Potage de l'Écuyer",
    lines: ['<b>N° 2</b> : poireaux, trois Ave', '<b>N° 7</b> : navets, un Pater', '<b>N° 4</b> : lard, deux Miserere'],
  },
  {
    id: 'tourte',
    title: 'Tourte au héron',
    lines: ['<b>N° 6</b> : pâte, un Miserere', '<b>N° 1</b> : héron, six Pater', '<b>N° 9</b> : dorure, quatre Ave'],
  },
  {
    id: 'hypocras',
    title: 'Hypocras royal',
    lines: HYPOCRAS_STEPS.map((s) => `<b>N° ${s.recipeNumber}</b> : ${s.spice}, ${s.label.charAt(0).toLowerCase()}${s.label.slice(1)}`),
  },
] as const;
type TabId = (typeof BOOK_TABS)[number]['id'];

// annotation rageuse du chef dans la marge de l'hypocras ; elle s'inverse à chaque expulsion
const MARGIN: Record<CookingSortOrder, string> = {
  asc: 'Les épices, du plus COURT au plus long. Pas l’inverse, bougre d’âne !',
  desc: 'Changement ! Du plus LONG au plus court. Et qu’on ne fouille plus mon livre !',
};

const UNIT_LABELS: Record<MedievalTimeUnit, string> = { ave: 'Un Ave', pater: 'Un Pater', miserere: 'Un Miserere' };
const duration = (s: number): string => (s < 60 ? `${s} secondes` : `${s / 60} minute${s >= 120 ? 's' : ''}`);

function boxStyle(b: LayerBox): string {
  return `left:${b.x}%;top:${b.y}%;width:${b.w}%;height:${b.h}%`;
}

// Canvas du chef : reprend le cadrage de createCookAnimator (image = 80 % de la largeur, 85 % de la hauteur, 3 % de marge en bas).
function chefCanvasStyle(b: LayerBox): string {
  const w = b.w / 0.8;
  const h = b.h / 0.85;
  return boxStyle({ x: b.x - (w - b.w) / 2, y: b.y - 0.12 * h, w, h });
}

export function createKitchenS2Demo(): LabDemo {
  let rootEl: HTMLElement | null = null;
  let rafId = 0;
  let cook: CookAnimator | null = null;
  let cleanups: Array<() => void> = [];
  let anims: JSAnimation[] = [];

  function play(target: Element, params: Parameters<typeof animate>[1]): JSAnimation {
    const a = animate(target, { ...params, duration: motionDuration(Number(params.duration ?? 400)) });
    anims.push(a);
    return a;
  }

  function mount(root: HTMLElement): void {
    rootEl = root;
    let order: CookingSortOrder = 'asc';
    let hidden = true; // le Bouffon entre par l'entrée de service, déjà accroupi derrière le tonneau
    let panel: Panel | null = null;
    let tab: TabId = 'potage';
    let running = true; // false : expulsé, ou coffre ouvert
    let won = false;
    let frozen = false; // triche : le chef ne se retourne plus
    let backS = pickBackTurnedSeconds();
    let t = 0;
    let phase: ChefPhase | 'over' = 'back';
    let last = 0;
    const dials = [0, 0, 0];
    const inventory: string[] = [];

    const hot = (name: LayerName, label: string, open: Panel | 'hide'): string =>
      `<button type="button" class="s1-layer s1-hot" data-open="${open}" aria-label="${label}" style="${boxStyle(ROOM2_LAYOUT[name])}"><img src="${asset(`salle2/${name}.webp`)}" alt=""></button>`;
    const deco = (name: LayerName): string =>
      `<img class="s1-layer" src="${asset(`salle2/${name}.webp`)}" alt="" style="${boxStyle(ROOM2_LAYOUT[name])}">`;
    const chef = ROOM2_LAYOUT.salle2_perso_chef;

    root.innerHTML = `
      <div class="lab-hud">
        <span><strong>Salle 2 — La cuisine : lire le livre sans être vu</strong> <small data-slot="timer"></small></span>
        <div class="lab-hud-actions">
          <label class="s2-check"><input type="checkbox" data-slot="bones"> Squelette</label>
          <button type="button" class="lab-btn" data-action="turn">Retourner le chef</button>
          <button type="button" class="lab-btn" data-action="freeze">Figer le chef</button>
          <button type="button" class="lab-btn" data-action="reveal">Révéler le code</button>
          <button type="button" class="lab-btn" data-action="open-chest">Ouvrir le coffre</button>
          <button type="button" class="lab-btn" data-action="reset">Reset</button>
        </div>
      </div>
      <div class="s1-wrap">
        <div class="s1-scene s2-scene is-hidden" data-slot="scene">
          <img class="s1-bg" src="${asset('salle2/salle2_fond.webp')}" alt="La cuisine du château">
          <button type="button" class="s1-layer s2-door" data-slot="door" data-action="leave" aria-label="Sortir par la porte de service" aria-hidden="true" tabindex="-1" style="${boxStyle(ROOM2_LAYOUT.salle2_obj_porte)}"><img src="${asset('salle2/salle2_obj_porte.webp')}" alt=""></button>
          ${deco('salle2_obj_meubles')}
          ${hot('salle2_obj_affiche', 'Table des temps de cuisson, épinglée au mur', 'affiche')}
          ${hot('salle2_obj_livre', 'Livre de recettes du Maître Queux', 'livre')}
          ${hot('salle2_obj_coffre', 'Coffre à épices verrouillé', 'coffre')}
          ${deco('salle2_obj_mortier')}
          <button type="button" class="s1-layer s2-chef-hit" data-slot="chef-hit" aria-label="Le Maître Queux" aria-hidden="true" tabindex="-1" style="${boxStyle(chef)}"></button>
          <canvas class="s2-chef" data-slot="chef" style="${chefCanvasStyle(chef)}" aria-label="Le Maître Queux"></canvas>
          <div class="s2-bubble" data-slot="bubble" style="left:${chef.x + chef.w * 0.72}%;top:${chef.y - 3}%" aria-hidden="true">♪ ♫</div>
          ${hot('salle2_obj_tonneau', 'Se cacher derrière le tonneau (Espace)', 'hide')}
          <div class="s2-hidden-tag">Caché derrière le tonneau</div>
          <div class="s2-alert" data-slot="alert" role="alert" hidden></div>
          <div class="s2-panel" data-slot="panel" hidden></div>
          <div class="s1-exit s2-out" data-slot="out" hidden></div>
        </div>
        <div class="s1-inventory" data-slot="inventory" aria-label="Inventaire"></div>
      </div>
      <div class="lab-status" data-slot="status">Tu es entré par l'entrée de service, caché derrière le tonneau. Attends que le chef siffle dos tourné, puis va lire son livre.</div>
    `;

    const $ = <T extends HTMLElement>(slot: string): T => root.querySelector<T>(`[data-slot="${slot}"]`)!;
    const scene = $('scene');
    const canvas = $<HTMLCanvasElement>('chef');
    const bubble = $('bubble');
    const alertEl = $('alert');
    const panelEl = $('panel');
    const outEl = $('out');
    const timerEl = $('timer');
    const statusEl = $('status');
    const bonesBox = $<HTMLInputElement>('bones');

    function setStatus(msg: string, tone: 'neutral' | 'ok' | 'err' = 'neutral'): void {
      statusEl.textContent = msg;
      statusEl.className = `lab-status${tone === 'ok' ? ' is-ok' : tone === 'err' ? ' is-err' : ''}`;
    }

    // les deux poses du chef doivent être chargées avant d'être déformées par le maillage
    const imgDos = new Image();
    const imgSurpris = new Image();
    imgDos.src = asset('salle2/salle2_perso_chef-dos.webp');
    imgSurpris.src = asset('salle2/salle2_perso_chef-surpris.webp');
    void Promise.all([imgDos.decode(), imgSurpris.decode()]).then(() => {
      if (rootEl !== root) return; // démontée entre-temps
      cook = createChefRig(canvas, { image: imgDos });
      if (phase === 'looking') cook.setImage(imgSurpris);
      cook.showMesh(bonesBox.checked);
    });

    function showChef(p: ChefPhase): void {
      alertEl.hidden = p === 'back';
      if (p === 'back') {
        cook?.setImage(imgDos);
        cook?.setState('cooking');
        bubble.textContent = '♪ ♫';
      } else if (p === 'warning') {
        cook?.setState('alert'); // arrêt net + sursaut : la toque oscille
        bubble.textContent = '…';
        alertEl.textContent = 'Le sifflement s’arrête… Cache-toi !';
      } else {
        cook?.setImage(imgSurpris);
        bubble.textContent = '?!';
        alertEl.textContent = 'Il se retourne !';
        play(canvas, { scale: [1.06, 1], duration: 250 });
      }
      bubble.classList.toggle('is-quiet', p !== 'back');
    }

    function newCycle(): void {
      t = 0;
      backS = pickBackTurnedSeconds();
      phase = 'back';
      showChef('back');
    }

    function renderPanel(): void {
      panelEl.hidden = panel === null;
      scene.classList.toggle('is-hidden', hidden);
      if (!panel) return;
      const close = '<button type="button" class="lab-btn s2-close" data-action="close" aria-label="Fermer">×</button>';
      if (panel === 'livre') {
        const current = BOOK_TABS.find((b) => b.id === tab)!;
        panelEl.innerHTML = `${close}
          <div class="s2-tabs" role="tablist">${BOOK_TABS.map((b) => `<button type="button" role="tab" class="s2-tab" data-tab="${b.id}" aria-selected="${b.id === tab}">${b.title}</button>`).join('')}</div>
          <div class="s2-page" role="tabpanel">
            <h3>${current.title}</h3>
            <ol>${current.lines.map((l) => `<li>${l}</li>`).join('')}</ol>
            ${tab === 'hypocras' ? `<p class="s2-margin">${MARGIN[order]}</p>` : ''}
          </div>`;
      } else if (panel === 'affiche') {
        panelEl.innerHTML = `${close}
          <div class="s2-page"><h3>Temps de cuisson</h3>
            <ul>${(Object.keys(MEDIEVAL_UNIT_SECONDS) as MedievalTimeUnit[]).map((u) => `<li><b>${UNIT_LABELS[u]}</b> = ${duration(MEDIEVAL_UNIT_SECONDS[u])}</li>`).join('')}</ul>
          </div>`;
      } else if (won) {
        panelEl.innerHTML = `${close}
          <div class="s2-page"><h3>Le coffre à épices est ouvert</h3>
            <p>Sous les sachets de safran : le <b>registre de la réserve</b> et le <b>plan de table officiel</b>, « Établi par le Chambellan », scellé de cire rouge.</p>
          </div>`;
      } else {
        panelEl.innerHTML = `${close}
          <div class="s2-page"><h3>Coffre à épices</h3>
            <div class="s2-dials">${dials.map((d, i) => `
              <div class="s2-dial">
                <button type="button" class="lab-btn" data-dial="${i}" data-step="1" aria-label="Molette ${i + 1} : plus">▲</button>
                <span aria-live="polite">${d}</span>
                <button type="button" class="lab-btn" data-dial="${i}" data-step="-1" aria-label="Molette ${i + 1} : moins">▼</button>
              </div>`).join('')}
            </div>
            <button type="button" class="lab-btn is-primary" data-action="submit">Ouvrir</button>
          </div>`;
      }
    }

    function renderInventory(): void {
      $('inventory').innerHTML = inventory.length
        ? inventory.map((i) => `<span class="wire-card">${i}</span>`).join('')
        : '<small>Inventaire vide</small>';
    }

    // tout ce qui n'est pas le tonneau met le Bouffon à découvert
    function openPanel(p: Panel): void {
      if (!running && !won) return;
      hidden = false;
      panel = p;
      renderPanel();
      setStatus('À découvert ! Lis vite, et file au tonneau (Espace) dès qu’il cesse de siffler.');
      if (isSpotted(phase, hidden)) caught('Tu sors de ta cachette sous son nez !');
    }

    function hide(): void {
      if (!running) return;
      hidden = true;
      panel = null;
      renderPanel();
      setStatus('Accroupi derrière le tonneau. Le chef ne peut pas te voir.');
    }

    function caught(reason: string): void {
      running = false;
      hidden = false;
      panel = null;
      renderPanel();
      order = order === 'asc' ? 'desc' : 'asc';
      play(scene, { x: [0, -8, 8, -5, 0], duration: 350 });
      outEl.innerHTML = `<p>« HORS DE MA CUISINE, saltimbanque ! »<br><small>${reason} Le Maître Queux te jette dehors… et griffonne rageusement dans la marge de son livre.</small></p>
        <button type="button" class="lab-btn is-primary" data-action="return">Revenir discrètement par l'entrée de service</button>`;
      outEl.hidden = false;
      setStatus(`Repéré ! ${reason}`, 'err');
    }

    function comeBack(): void {
      outEl.hidden = true;
      hidden = true;
      running = true;
      newCycle();
      renderPanel();
      setStatus('De retour derrière le tonneau. Le chef a modifié quelque chose dans son livre…');
    }

    function submit(): void {
      if (checkCookingCode(dials, HYPOCRAS_STEPS, order)) {
        won = true;
        running = false;
        showChef('back');
        inventory.push('Registre de la réserve (preuve)', 'Plan de table officiel');
        renderInventory();
        renderPanel();
        // la porte de service devient la sortie, avec la même surbrillance que les autres objets
        const door = $('door');
        // le chef devient survolable lui aussi, mais cliquer dessus ne fait rien
        for (const el of [door, $('chef-hit')]) {
          el.classList.add('s1-hot');
          el.removeAttribute('aria-hidden');
          el.tabIndex = 0;
        }
        setStatus('Coffre ouvert ! Registre de la réserve et plan de table récupérés. File par la porte de service.', 'ok');
      } else {
        caught('Le coffre claque bruyamment : mauvais code.');
      }
    }

    function frame(now: number): void {
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0; // onglet en arrière-plan = temps figé
      last = now;
      if (running && !frozen) {
        t += dt;
        const p = chefPhaseAt(t, backS);
        if (p === 'over') {
          newCycle();
          if (hidden) setStatus('Il se remet dos tourné et siffle : c’est le moment !');
        } else if (p !== phase) {
          phase = p;
          showChef(p);
          if (p === 'looking' && hidden) setStatus('Il scrute la cuisine… Ne bouge pas.');
        }
        if (isSpotted(phase, hidden)) caught('Il t’a vu fouiller sa cuisine.');
      }
      timerEl.textContent = running ? `(debug : retournement dans ${Math.max(0, backS - t).toFixed(0)} s)` : '';
      rafId = requestAnimationFrame(frame);
    }

    const onClick = (e: MouseEvent): void => {
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-open],[data-action],[data-tab],[data-dial]');
      if (!el) return;
      const { open, action, tab: tabId, dial, step } = el.dataset;
      if (open === 'hide') hide();
      else if (open) openPanel(open as Panel);
      else if (tabId) { tab = tabId as TabId; renderPanel(); }
      else if (dial !== undefined) {
        const i = Number(dial);
        dials[i] = ((dials[i] ?? 0) + Number(step) + 10) % 10;
        renderPanel();
        panelEl.querySelector<HTMLElement>(`[data-dial="${i}"][data-step="${step}"]`)?.focus();
      } else if (action === 'close') { panel = null; renderPanel(); setStatus('Tu es à découvert. Retourne vite derrière le tonneau.'); }
      else if (action === 'submit') submit();
      else if (action === 'return') comeBack();
      else if (action === 'leave' && won) {
        // dans le jeu : ctx.goTo('room3')
        outEl.innerHTML = '<p>Tu te faufiles hors de la cuisine, les preuves sous le bras…<br><small>Salle 3 (salle des armes) : à brancher ici</small></p>';
        outEl.hidden = false;
      }
      else if (action === 'turn' && running) { frozen = false; el.parentElement?.querySelector('[data-action="freeze"]')?.classList.remove('is-primary'); t = Math.max(t, backS - CHEF_TIMING.warningS); }
      else if (action === 'freeze') {
        frozen = !frozen;
        el.classList.toggle('is-primary', frozen);
        if (frozen && running) newCycle(); // figé dos tourné
        setStatus(frozen ? 'Triche : le chef reste dos tourné.' : 'Le chef reprend sa surveillance.');
      } else if (action === 'reveal') {
        // triche de test : calculé au clic, jamais écrit dans le DOM à l'avance
        setStatus(`Triche : code actuel ${computeCookingCode(HYPOCRAS_STEPS, order).join(' – ')} (${order === 'asc' ? 'du plus court au plus long' : 'du plus long au plus court'}).`);
      } else if (action === 'open-chest' && !won) {
        computeCookingCode(HYPOCRAS_STEPS, order).forEach((d, i) => (dials[i] = d));
        outEl.hidden = true;
        submit();
      }
      else if (action === 'reset') { unmount(); mount(root); }
    };
    const onKey = (e: KeyboardEvent): void => {
      if (e.code === 'Space' && running) { e.preventDefault(); hide(); }
      else if (e.key === 'Escape' && panel) { panel = null; renderPanel(); }
    };
    const onBones = (): void => cook?.showMesh(bonesBox.checked);
    bonesBox.addEventListener('change', onBones);
    cleanups.push(() => bonesBox.removeEventListener('change', onBones));
    root.addEventListener('click', onClick);
    window.addEventListener('keydown', onKey);
    cleanups.push(() => root.removeEventListener('click', onClick), () => window.removeEventListener('keydown', onKey));

    renderInventory();
    showChef('back');
    rafId = requestAnimationFrame(frame);
  }

  function unmount(): void {
    cancelAnimationFrame(rafId);
    cook?.destroy();
    cook = null;
    for (const a of anims) a.pause();
    anims = [];
    for (const fn of cleanups) fn();
    cleanups = [];
    if (rootEl) {
      rootEl.innerHTML = '';
      rootEl = null;
    }
  }

  return { id: 'kitchen-s2', label: 'Cuisine : furtivité (S2)', roomTag: 'Salle 2', mount, unmount };
}
