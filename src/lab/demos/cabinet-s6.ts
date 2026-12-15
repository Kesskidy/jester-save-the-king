import { animate, stagger, utils } from 'animejs';
import { asset } from '../../engine/assets';
import { makeDraggable, type DraggableHandle } from '../../engine/drag';
import { motionDuration, prefersReducedMotion } from '../../engine/motion';
import type { LabDemo } from '../../engine/types';
import {
  auditGaps,
  checkAuditCode,
  isDecreeDateLure,
  isReceiptValidForEntry,
  placedTotals,
  ROOM6_LEDGER,
  ROOM6_RECEIPTS,
  type AuditCategoryId,
} from '../../puzzles/audit';
import { bindPlaceholders } from './cell-s4';
import type { LayerBox } from './room1-layout';
import {
  AUDIT_WEEK_LABEL,
  DECREE_HTML,
  LEDGER_BOOK_HTML,
  LINE_SEAL,
  ORDER_HTML,
  RAT_HINTS,
  RECEIPT_TEXT,
  ROOM6_LAYOUT,
  SEAL_GLYPHS,
  START_EVIDENCE,
  type SealId,
} from './room6-data';

const SEAL_NAMES: Record<SealId, string> = {
  tonneau: 'tonneau',
  hallebarde: 'hallebarde',
  flamme: 'flamme',
  enclume: 'enclume',
  'faux-sceau': 'goutte',
};
const MAX_COINS = 12;

const box = (b: LayerBox): string => `left:${b.x}%;top:${b.y}%;width:${b.w}%;height:${b.h}%`;
const art = (name: string, cls: string): string =>
  `<img class="${cls}" data-art="${name}" src="${asset(`salle6/${name}.webp`)}" alt="">`;
const seal = (id: SealId): string =>
  `<svg class="s6-seal" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11.5"/><g>${SEAL_GLYPHS[id]}</g></svg>`;
const PARCHMENT =
  '<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="9" y="6" width="22" height="28" rx="2" fill="#e8d9b0" stroke="#7a5c2e" stroke-width="2"/><path d="M13 14h14M13 20h14M13 26h9" stroke="#7a5c2e" stroke-width="1.5"/></svg>';

export function createCabinetS6Demo(): LabDemo {
  let rootEl: HTMLElement | null = null;
  let cleanups: (() => void)[] = [];
  let drags: DraggableHandle[] = [];
  let running: { pause(): unknown }[] = [];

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
    const placements = new Map<string, AuditCategoryId>();
    const digits = [0, 0, 0];
    const inventory: string[] = [...START_EVIDENCE, 'Carnet : poinçon (croissant de lune, III)', 'Carnet : message décodé'];
    let activeLine: AuditCategoryId = 'vins';
    let selected: string | null = null;
    let curtainOpen = false;
    let boxOpen = false;
    let rewardsTaken = false;
    let hintTier = 0;
    let balToken = 0;

    const layer = (key: 'decret' | 'coffret' | 'registre', file: string, label: string): string =>
      `<button type="button" class="s1-layer s1-hot" data-hot="${key}" aria-label="${label}" style="${box(ROOM6_LAYOUT[key])}"><img src="${asset(`salle6/${file}.webp`)}" alt=""></button>`;

    root.innerHTML = `
      <div class="lab-hud">
        <span><strong>Salle 6 — Cabinet du Chambellan</strong></span>
        <div class="lab-hud-actions">
          <button type="button" class="lab-btn" data-action="hint">Indice du rat</button>
          <button type="button" class="lab-btn" data-action="curtain">Écarter la tenture</button>
          <button type="button" class="lab-btn" data-action="place">Placer les bonnes quittances</button>
          <button type="button" class="lab-btn" data-action="code">Révéler le code</button>
          <button type="button" class="lab-btn" data-action="open">Ouvrir le coffret</button>
          <button type="button" class="lab-btn" data-action="reset">Reset</button>
        </div>
      </div>
      <div class="s1-wrap">
        <div class="s1-scene s6-scene" data-slot="scene">
          <img class="s1-bg" src="${asset('salle6/salle6_fond.webp')}" alt="Le cabinet privé du Chambellan">
          <div class="s6-passage" data-slot="passage" style="${box(ROOM6_LAYOUT.passage)}">
            <img class="s6-chamberlain" data-slot="chamberlain" src="${asset('salle6/salle6_perso_chambellan-sortie.webp')}" alt="">
          </div>
          <button type="button" class="s1-layer s6-exit-hit" data-slot="exit-hit" hidden aria-label="Suivre le Chambellan" style="${box(ROOM6_LAYOUT.passage)}"></button>
          ${layer('decret', 'salle6_obj_decret', 'Décret royal')}
          ${layer('registre', 'salle6_obj_registre-balance', 'Registre, quittances et balance')}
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
    const curtain = q('[data-slot="curtain"]');
    const inventoryEl = q('[data-slot="inventory"]');
    const statusEl = q('[data-slot="status"]');
    const chamberlain = q('[data-slot="chamberlain"]');
    const passage = q('[data-slot="passage"]');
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
      if (label.includes('flacon') || label.startsWith('Flacon')) return `<img src="${asset('salle1/salle1_obj_flacon.webp')}" alt="">`;
      if (label.startsWith('Sceau')) return seal('enclume').replace('s6-seal', 's6-seal is-gold');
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
      balToken++;
      zoom.hidden = true;
      zoom.innerHTML = '';
    }
    function openZoom(html: string, wide = false): void {
      closeZoom();
      zoom.innerHTML = `<div class="s1-panel${wide ? ' is-wide' : ''}">${html}<button type="button" class="lab-btn s1-close">Fermer</button></div>`;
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
      setStatus('Le cabinet privé du Chambellan. Un décret sur le bureau, un registre, une balance… et un coffret verrouillé.');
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

    // ── Décret (leurre de date) : lu, il rejoint le carnet.
    listen(hot('decret'), 'click', () => {
      openZoom(`<div class="s6-doc">${DECREE_HTML}</div>`);
      addItem('Carnet : décret royal (audit demain, 17 / 12)');
      setStatus('Un audit demain matin… voilà pourquoi le Chambellan devait faire taire le Roi ce soir.');
    });

    // ── L'audit : glisser chaque quittance sur sa ligne ; la balance montre l'écart de la ligne active.
    function openAudit(): void {
      openZoom(
        `<div class="s6-audit">
          <div class="s6-ledger">
            <div class="s6-ledger-head">Registre de l'intendance<small>${AUDIT_WEEK_LABEL}</small></div>
            <div data-slot="lines"></div>
          </div>
          <div class="s6-side">
            <div class="s6-balance">
              <div class="s6-balance-title" data-slot="bal-title"></div>
              <div class="s6-scale" aria-hidden="true">
                <div class="s6-post"></div>
                <div class="s6-beam" data-slot="beam"></div>
                <div class="s6-pan is-left" data-slot="pan-l"><span class="s6-pan-label">Registre</span><b data-slot="pan-l-txt"></b></div>
                <div class="s6-pan is-right" data-slot="pan-r"><div class="s6-coins" data-slot="coins"></div><span class="s6-pan-label">Quittances</span><b data-slot="pan-r-txt"></b></div>
              </div>
              <div class="s6-balance-caption" data-slot="bal-caption" aria-live="polite"></div>
            </div>
            <div class="s6-desk" data-dropzone="desk" data-slot="desk" aria-label="Quittances éparpillées sur le bureau"></div>
          </div>
        </div>
        <p class="s6-audit-tip">Glisse chaque quittance sur sa ligne (ou clique la quittance puis la ligne). Clique une quittance posée pour la reprendre.</p>`,
        true,
      );
      renderAudit();
    }

    function renderAudit(): void {
      const lines = zoom.querySelector<HTMLElement>('[data-slot="lines"]');
      const desk = zoom.querySelector<HTMLElement>('[data-slot="desk"]');
      if (!lines || !desk) return;
      dropDrags();
      const totals = placedTotals(ROOM6_LEDGER, ROOM6_RECEIPTS, placements);
      lines.innerHTML = ROOM6_LEDGER.map((e) => {
        const chips = ROOM6_RECEIPTS.filter((r) => placements.get(r.id) === e.id)
          .map((r) => `<button type="button" class="s6-chip" data-chip="${r.id}" aria-label="Reprendre la quittance de ${r.amount} écus">${seal(RECEIPT_TEXT[r.id]!.seal)}${r.amount}</button>`)
          .join('');
        const sum = totals.find((t) => t.id === e.id)?.receiptsSum ?? 0;
        return `<div class="s6-line${e.barred ? ' is-barred' : ''}${e.id === activeLine ? ' is-active' : ''}" data-dropzone="line:${e.id}" data-line="${e.id}" role="button" tabindex="0" aria-label="Ligne ${e.label} : ${e.declaredAmount} écus déclarés, ${sum} en quittances">
          <span class="s6-line-label">${seal(LINE_SEAL[e.id])}<span>${e.label}</span></span>
          <span class="s6-line-amount">${e.declaredAmount} écus</span>
          <span class="s6-line-chips">${chips}</span>
          ${e.barred ? '<span class="s6-blot" aria-hidden="true"></span>' : ''}
        </div>`;
      }).join('');
      desk.innerHTML = ROOM6_RECEIPTS.filter((r) => !placements.has(r.id))
        .map((r) => {
          const t = RECEIPT_TEXT[r.id]!;
          return `<div class="s6-receipt${selected === r.id ? ' is-selected' : ''}" data-receipt="${r.id}" role="button" tabindex="0"
              aria-label="Quittance ${t.supplier}, ${r.amount} écus, datée du ${t.date}, sceau ${SEAL_NAMES[t.seal]}"
              style="left:${t.x}%;top:${t.y}%;transform:rotate(${t.r}deg)">
            <b>${r.amount} écus</b><span>${t.supplier}</span><span class="s6-date">le ${t.date}</span>${seal(t.seal)}
          </div>`;
        })
        .join('');
      for (const el of desk.querySelectorAll<HTMLElement>('[data-receipt]')) {
        const id = el.dataset.receipt!;
        drags.push(
          makeDraggable(el, {
            id,
            mode: 'ghost',
            onDrop: (p) => {
              if (p.dropzoneId?.startsWith('line:')) place(id, p.dropzoneId.slice(5) as AuditCategoryId);
            },
          }),
        );
      }
      updateBalance();
    }

    function place(receiptId: string, line: AuditCategoryId): void {
      placements.set(receiptId, line);
      activeLine = line;
      selected = null;
      const entry = ROOM6_LEDGER.find((e) => e.id === line)!;
      setStatus(`Quittance posée sur la ligne « ${entry.label} ».`);
      renderAudit();
    }

    listen(zoom, 'click', (e) => {
      const t = e.target as HTMLElement;
      const chip = t.closest<HTMLElement>('[data-chip]');
      if (chip) {
        placements.delete(chip.dataset.chip!);
        setStatus('Quittance reprise et reposée sur le bureau.');
        renderAudit();
        return;
      }
      const receipt = t.closest<HTMLElement>('[data-receipt]');
      if (receipt) {
        selected = selected === receipt.dataset.receipt ? null : receipt.dataset.receipt!;
        renderAudit();
        if (selected) setStatus('Quittance en main : clique la ligne du registre où la poser.');
        return;
      }
      const line = t.closest<HTMLElement>('[data-line]');
      if (line) {
        const id = line.dataset.line as AuditCategoryId;
        if (selected) place(selected, id);
        else {
          activeLine = id;
          renderAudit();
        }
      }
    });
    listen(zoom, 'keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const t = (e.target as HTMLElement).closest<HTMLElement>('[data-receipt], [data-line]');
      if (!t) return;
      e.preventDefault();
      t.click();
    });

    async function updateBalance(): Promise<void> {
      const token = ++balToken;
      const get = (s: string): HTMLElement | null => zoom.querySelector<HTMLElement>(`[data-slot="${s}"]`);
      const beam = get('beam');
      const panL = get('pan-l');
      const panR = get('pan-r');
      const coins = get('coins');
      const caption = get('bal-caption');
      if (!beam || !panL || !panR || !coins || !caption) return;
      const row = placedTotals(ROOM6_LEDGER, ROOM6_RECEIPTS, placements).find((r) => r.id === activeLine)!;
      const entry = ROOM6_LEDGER.find((e) => e.id === activeLine)!;
      get('bal-title')!.textContent = `Balance — ${entry.label}`;
      get('pan-l-txt')!.textContent = `${row.declaredAmount}`;
      get('pan-r-txt')!.textContent = `${row.receiptsSum}`;
      coins.innerHTML = '';
      caption.textContent = '';

      // rotate > 0 : le plateau droit (quittances) descend
      const tilt = (deg: number, ms: number) => {
        const dy = Math.sin((deg * Math.PI) / 180) * (beam.offsetWidth / 2);
        track(animate(panL, { y: -dy, duration: motionDuration(ms), ease: 'outQuad' }));
        track(animate(panR, { y: dy, duration: motionDuration(ms), ease: 'outQuad' }));
        return track(animate(beam, { rotate: deg, duration: motionDuration(ms), ease: 'outQuad' }));
      };
      const gap = row.gap;
      if (gap === 0) {
        await tilt(0, 400);
        caption.textContent = 'Le compte tombe juste.';
        return;
      }
      if (gap < 0) {
        await tilt(Math.min(12, 4 + -gap * 1.5), 400);
        caption.textContent = 'Les quittances pèsent plus lourd que le registre !';
        return;
      }
      await tilt(-Math.min(12, 4 + gap * 1.5), 400);
      if (token !== balToken) return;
      if (gap > MAX_COINS) {
        caption.textContent = 'Il manque bien trop d’écus : d’autres quittances doivent aller ici.';
        return;
      }
      // les pièces manquantes tombent dans le plateau des quittances et s'empilent
      coins.innerHTML = '<i class="s6-coin"></i>'.repeat(gap);
      await track(animate([...coins.children], { y: [-140, 0], opacity: [0, 1], delay: stagger(motionDuration(110)), duration: motionDuration(380), ease: 'outBounce' }));
      if (token !== balToken) return;
      await tilt(0, 500);
      caption.textContent = `${gap} écu${gap > 1 ? 's' : ''} manque${gap > 1 ? 'nt' : ''} pour que la balance s'équilibre.`;
    }

    listen(hot('registre'), 'click', () => {
      openAudit();
      setStatus('Le registre déclare quatre dépenses. Les quittances doivent les justifier…');
    });

    // ── Coffret : cadenas à trois chiffres
    function openLock(): void {
      openZoom(
        `<div class="s6-lock">
          <img class="s6-lock-art" src="${asset('salle6/salle6_obj_coffret.webp')}" alt="Coffret du Chambellan">
          <div class="s6-wheels">${digits
            .map(
              (d, i) => `<div class="s6-wheel">
                <button type="button" class="s6-wheel-btn" data-step="1" data-w="${i}" aria-label="Chiffre ${i + 1} : plus">▲</button>
                <span class="s6-digit" data-w="${i}" role="spinbutton" tabindex="0" aria-valuemin="0" aria-valuemax="9" aria-valuenow="${d}" aria-label="Chiffre ${i + 1}">${d}</span>
                <button type="button" class="s6-wheel-btn" data-step="-1" data-w="${i}" aria-label="Chiffre ${i + 1} : moins">▼</button>
              </div>`,
            )
            .join('')}</div>
          <button type="button" class="lab-btn is-primary" data-slot="try">Ouvrir</button>
        </div>`,
      );
      const spin = (w: number, step: number): void => {
        digits[w] = (digits[w]! + step + 10) % 10;
        const el = zoom.querySelector<HTMLElement>(`.s6-digit[data-w="${w}"]`)!;
        el.textContent = String(digits[w]);
        el.setAttribute('aria-valuenow', String(digits[w]));
        track(animate(el, { y: [step > 0 ? 10 : -10, 0], opacity: [0.3, 1], duration: motionDuration(160) }));
      };
      for (const b of zoom.querySelectorAll<HTMLElement>('.s6-wheel-btn')) {
        b.addEventListener('click', () => spin(Number(b.dataset.w), Number(b.dataset.step)));
      }
      for (const d of zoom.querySelectorAll<HTMLElement>('.s6-digit')) {
        const w = Number(d.dataset.w);
        d.addEventListener('wheel', (e) => {
          e.preventDefault();
          spin(w, e.deltaY < 0 ? 1 : -1);
        }, { passive: false });
        d.addEventListener('keydown', (e) => {
          if (e.key === 'ArrowUp') spin(w, 1);
          else if (e.key === 'ArrowDown') spin(w, -1);
          else return;
          e.preventDefault();
        });
      }
      zoom.querySelector<HTMLElement>('[data-slot="try"]')!.addEventListener('click', () => {
        if (checkAuditCode(digits)) return unlock();
        shake(zoom.querySelector('.s6-wheels')!);
        if (isDecreeDateLure(digits)) setStatus('La date du décret ? Le Chambellan n’est pas si sot. Le code vient des comptes.', 'err');
        else setStatus('Le cadenas ne cède pas.', 'err');
      });
    }

    function unlock(): void {
      boxOpen = true;
      closeZoom();
      track(animate(hot('coffret'), { scale: [1, 1.12, 1], duration: motionDuration(500), ease: 'outBack' }));
      setStatus('Clac ! Le coffret s’ouvre.', 'ok');
      openRewards();
    }

    function openRewards(): void {
      openZoom(
        `<div class="s6-rewards">
          <figure>${art('salle6_obj_sceau-or', 's6-reward-art')}<figcaption>Le sceau du Chambellan, maculé de <b>poudre d'or</b></figcaption></figure>
          <figure><img class="s6-reward-art" src="${asset('salle1/salle1_obj_flacon.webp')}" alt=""><figcaption>Un second flacon de belladone, <b>identique à celui de l'office</b></figcaption></figure>
          <figure>${art('salle6_obj_ordre-requisition', 's6-reward-art')}<figcaption>Un <b>ordre de réquisition</b> au nom du Grand Échanson</figcaption></figure>
        </div>
        <button type="button" class="lab-btn is-primary" data-slot="take">Tout prendre</button>`,
      );
      zoom.querySelector<HTMLElement>('[data-slot="take"]')!.addEventListener('click', takeRewards);
    }

    function takeRewards(): void {
      rewardsTaken = true;
      for (const i of ['Sceau taché d’or (preuve)', 'Second flacon de belladone (preuve)', 'Ordre de réquisition falsifié (preuve)']) addItem(i);
      closeZoom();
      void playChamberlain();
    }

    listen(hot('coffret'), 'click', () => {
      if (!boxOpen) return openLock();
      if (!rewardsTaken) return openRewards();
      setStatus('Le coffret est vide.');
    });

    // ── Sortie du Chambellan : vu de dos par le passage, il s'éloigne, cape bleu roi déchirée.
    async function playChamberlain(): Promise<void> {
      setStatus('Des pas dans le couloir… Par le passage, tu aperçois le Chambellan s’éloigner, le bas de sa cape bleu roi déchiré.', 'ok');
      utils.set(chamberlain, { opacity: 0, x: 0, y: 0, scale: 1, rotate: 0 });
      if (prefersReducedMotion()) {
        utils.set(chamberlain, { opacity: 1 });
      } else {
        const w = passage.clientWidth;
        const h = passage.clientHeight;
        await track(animate(chamberlain, { opacity: [0, 1], duration: 350 }));
        const bob = track(animate(chamberlain, { rotate: [-2, 2], duration: 330, loop: true, alternate: true, ease: 'inOutSine' }));
        await track(animate(chamberlain, { x: w * 0.22, y: -h * 0.2, scale: 0.55, duration: 2600, ease: 'inOutQuad' }));
        bob.pause();
        await track(animate(chamberlain, { opacity: 0, x: w * 0.3, duration: 500, ease: 'inQuad' }));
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
    listen(q('[data-action="place"]'), 'click', () => {
      openCurtain(-1);
      placements.clear();
      for (const r of ROOM6_RECEIPTS) {
        const entry = ROOM6_LEDGER.find((e) => e.id === r.category);
        if (entry && isReceiptValidForEntry(entry, r)) placements.set(r.id, r.category);
      }
      if (zoom.querySelector('[data-slot="lines"]')) renderAudit();
      else openAudit();
      setStatus('Raccourci : les 8 bonnes quittances sont posées, les 2 pièges restent sur le bureau.');
    });
    listen(q('[data-action="code"]'), 'click', () => {
      setStatus(`Raccourci : le code est ${auditGaps(ROOM6_LEDGER, ROOM6_RECEIPTS).nonZeroGaps.join(' – ')}.`);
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
    label: 'Cabinet : audit (S6)',
    roomTag: 'Salle 6',
    mount,
    unmount,
  };
}
