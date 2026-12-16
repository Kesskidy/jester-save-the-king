import { animate, createTimeline } from 'animejs';
import { asset, ensureGameFonts } from '../engine/assets';
import { motionDuration } from '../engine/motion';
import {
  clampInsideCircle,
  findCraftRecipe,
  stepPouchPhysics,
  type PouchBody,
  type PouchEntryId,
} from '../engine/pouch';
import type { GameStore } from '../engine/state';
import type { EvidenceId, ItemId } from '../engine/types';
import { ROOM4_CIPHERTEXT, ROOM4_PLAINTEXT } from '../puzzles/caesar';

export interface ItemVisualMeta {
  label: string;
  shortLabel: string;
  color: string;
  /** True si c'est une preuve (conservée jusqu'en salle 7) plutôt qu'un outil consommable */
  isEvidence?: boolean;
  /** Asset réel détouré (sans bulle) si disponible */
  src?: string;
  /** Composition de plusieurs sprites superposés (ex. marionnette = crâne + chapeau) */
  composite?: ReadonlyArray<{ src: string; style: string }>;
  /** Ajustement fin optionnel par objet (défaut 1) */
  scaleBoost?: number;
}

export const ITEM_VISUALS: Record<PouchEntryId, ItemVisualMeta> = {
  // --- Objets d'inventaire (consommables / utilitaires) ---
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
    shortLabel: 'Clé couloir',
    color: '#c99738',
    src: asset('salle1/salle1_obj_cle.webp'),
  },
  'plan-table': {
    label: 'Plan de table officiel',
    shortLabel: 'Plan table',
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
    src: asset('salle4/salle4_obj_marionnette.webp'),
    scaleBoost: 1.08,
  },
  'billet-chiffre': {
    label: 'Billet chiffré',
    shortLabel: 'Billet',
    color: '#c2a878',
    src: asset('salle3/salle3_obj_boule-papier.webp'),
  },

  // --- Preuves (non consommées, présentées au verdict en Salle 7) ---
  'flacon-vide': {
    label: 'Flacon vide (preuve)',
    shortLabel: 'Flacon',
    color: '#4a6b5d',
    isEvidence: true,
    src: asset('salle1/salle1_obj_flacon.webp'),
  },
  'registre-reserve': {
    label: 'Registre de la réserve (preuve)',
    shortLabel: 'Reg. réserve',
    color: '#2d5a3f',
    isEvidence: true,
    src: asset('salle2/salle2_obj_registre-reserve.webp'),
  },
  'registre-rondes': {
    label: 'Registre des rondes (preuve)',
    shortLabel: 'Reg. rondes',
    color: '#6b4226',
    isEvidence: true,
    src: asset('salle3/salle3_obj_registre-rondes.webp'),
  },
  'lambeau-bleu': {
    label: 'Lambeau de tissu bleu roi (preuve)',
    shortLabel: 'Lambeau bleu',
    color: '#1d4ed8',
    isEvidence: true,
    src: asset('salle5/salle5_obj_lambeau-bleu.webp'),
  },
  'livre-comptes': {
    label: 'Livre de comptes falsifié (preuve)',
    shortLabel: 'Comptes',
    color: '#7c5321',
    isEvidence: true,
    src: asset('salle5/salle5_obj_livre-comptes.webp'),
  },
  'sceau-or': {
    label: 'Sceau taché de poudre d’or (preuve)',
    shortLabel: 'Sceau or',
    color: '#b48224',
    isEvidence: true,
    src: asset('salle6/salle6_obj_sceau-or.webp'),
  },
  'ordre-requisition': {
    label: 'Ordre de réquisition falsifié (preuve)',
    shortLabel: 'Réquisition',
    color: '#8f6b3e',
    isEvidence: true,
    src: asset('salle6/salle6_obj_ordre-requisition.webp'),
  },
  'flacon-belladone-2': {
    label: 'Second flacon de belladone (preuve)',
    shortLabel: 'Flacon 2',
    color: '#3f5e52',
    isEvidence: true,
    src: asset('salle6/salle6_obj_flacon-2.webp'),
  },
};

const EVIDENCE_IDS = new Set<string>([
  'flacon-vide',
  'registre-reserve',
  'registre-rondes',
  'lambeau-bleu',
  'livre-comptes',
  'sceau-or',
  'ordre-requisition',
  'flacon-belladone-2',
]);

export function isEvidenceId(id: PouchEntryId): id is EvidenceId {
  return EVIDENCE_IDS.has(id);
}

const SHEET_PARCHMENT_SRC = asset('salle2/salle2_ui_affiche-zoom.webp');
const CRUMPLED_NOTE_SRC = asset('salle3/salle3_ui_papier-froisse.webp');
const BOOK_OPEN_SRC = asset('salle2/salle2_ui_livre-ouvert.webp');

const SIMPLE_OBJECT_LORE: Partial<Record<PouchEntryId, { subtitle?: string; text: string }>> = {
  'tige-fer': {
    subtitle: 'Outil de l’office',
    text: 'Un vieux tisonnier ramassé près de l’âtre. Solide, un peu noirci de suie, et clairement trop lisse tout seul pour attraper quoi que ce soit… à moins de lui trouver un complice.',
  },
  crochet: {
    subtitle: 'Objet du coffret',
    text: 'Un crochet de fer planqué sous cadenas. Qui enferme un crochet à triple tour ? Un château manifestement très soucieux de ses charcuteries.',
  },
  'tige-crochet': {
    subtitle: 'Bricolage de bouffon',
    text: 'Chef-d’œuvre d’ingénierie improvisée : une tige et un crochet assemblés à la va-vite. Pas vraiment homologué par la guilde des serruriers, mais idéal pour pêcher une clé sous une porte.',
  },
  'cle-couloir': {
    subtitle: 'Clé en laiton',
    text: 'Une clé récupérée à la sueur de ton grelot. Elle sent encore la poussière du couloir et la liberté — ou au moins la salle d’après.',
  },
  'cle-cachots': {
    subtitle: 'Clé du Connétable',
    text: 'Une lourde clé en fer forgé, froide et patinée à souhait. À vue de nez, elle n’ouvre clairement pas la réserve à pâtisseries.',
  },
  manivelle: {
    subtitle: 'Mécanisme de maintenance',
    text: 'Une manivelle en bronze rangée dans le coffre du Connétable. Son axe cranté semble taillé sur mesure pour un engrenage dissimulé quelque part dans la pierre…',
  },
  'crane-bois': {
    subtitle: 'Accessoire des cachots',
    text: 'Un crâne sculpté dans du chêne, oublié près des grilles. Un peu macabre, un peu nu du sommet : il ne lui manque qu’un couvre-chef pour monter sur scène.',
  },
  'chapeau-garde': {
    subtitle: 'Couvre-chef de ronde',
    text: 'Un vieux chapeau de garde qui sent la pluie et l’autorité mal lavée. Parfait pour imiter la garnison… à condition de lui trouver une tête qui ne se plaint pas.',
  },
  marionnette: {
    subtitle: '« Sergent Tête-de-Bois »',
    text: 'Un crâne de chêne coiffé d’un chapeau de garde. L’imitation est si vexante qu’elle arracherait un fou rire même à un prisonnier au fond d’un cachot.',
  },
};

function renderSpriteVisual(meta: ItemVisualMeta): string {
  if (meta.composite) {
    return `<div class="pouch-inspect-composite">${meta.composite
      .map((l) => `<img src="${l.src}" alt="" draggable="false" style="${l.style}pointer-events:none;display:block;" />`)
      .join('')}</div>`;
  }
  if (meta.src) {
    return `<img class="pouch-inspect-sprite" src="${meta.src}" alt="" draggable="false" />`;
  }
  return '';
}

/** Contenu d'inspection RP de tous les objets, documents et preuves */
function renderInspectionContent(id: PouchEntryId, isBilletDecoded = false): string | null {
  switch (id) {
    case 'plan-table':
      return `
        <div class="pouch-inspect-sheet" data-inspect-card>
          <img class="pouch-inspect-bg" src="${SHEET_PARCHMENT_SRC}" alt="" draggable="false" />
          <div class="pouch-inspect-ink is-badscript">
            <h3>Plan de table officiel</h3>
            <p class="pouch-inspect-sub">Quatre places d’honneur, de gauche à droite depuis l’estrade du Roi :</p>
            <ul>
              <li>Le <b>Lion</b> siège strictement à gauche du <b>Cerf</b>, jamais en 1<sup>re</sup> place.</li>
              <li>La <b>Tour</b> siège à une extrémité (1 ou 4), et jamais à côté du <b>Corbeau</b>.</li>
              <li>Le <b>Corbeau</b> siège immédiatement à droite du <b>Cerf</b>.</li>
            </ul>
            <p class="pouch-inspect-strike"><s>Seigneur du Sanglier</s> — forfait pour maladie.</p>
            <p class="pouch-inspect-sign">Établi par le Chambellan</p>
          </div>
        </div>`;
    case 'registre-reserve':
      return `
        <div class="pouch-inspect-sheet" data-inspect-card>
          <img class="pouch-inspect-bg" src="${SHEET_PARCHMENT_SRC}" alt="" draggable="false" />
          <div class="pouch-inspect-ink is-badscript">
            <h3>Registre de la réserve</h3>
            <p class="pouch-inspect-sub">Entrées relevées la veille du banquet :</p>
            <ul>
              <li><b>Le Connétable</b> — inspection des fûts</li>
              <li><b>Le Grand Échanson</b> — choix de l’hypocras</li>
              <li><b>Le Chambellan</b> — inventaire tardif</li>
            </ul>
            <p class="pouch-inspect-note">Maître Queux n’a jamais mis les pieds dans la réserve ce soir-là.</p>
          </div>
        </div>`;
    case 'registre-rondes':
      return `
        <div class="pouch-inspect-sheet" data-inspect-card>
          <img class="pouch-inspect-bg" src="${SHEET_PARCHMENT_SRC}" alt="" draggable="false" />
          <div class="pouch-inspect-ink is-badscript">
            <h3>Registre des rondes</h3>
            <p class="pouch-inspect-sub">Nuit précédant le banquet royal :</p>
            <ul>
              <li><b>20 h – Minuit</b> : Chemin de ronde — Connétable présent</li>
              <li><b>Minuit – 4 h</b> : Donjon & herses — Connétable présent</li>
              <li><b>4 h – Aube</b> : Relève de la garde — contresigné par deux sentinelles</li>
            </ul>
            <p class="pouch-inspect-note">Le Connétable n’a pas quitté sa patrouille de toute la nuit.</p>
          </div>
        </div>`;
    case 'billet-chiffre': {
      const text = isBilletDecoded ? ROOM4_PLAINTEXT : ROOM4_CIPHERTEXT;
      return `
        <div class="pouch-inspect-sheet is-crumpled" data-inspect-card>
          <img class="pouch-inspect-bg" src="${CRUMPLED_NOTE_SRC}" alt="" draggable="false" />
          <div class="pouch-inspect-ink is-reenie">
            ${text
              .split('\n')
              .map((line) => `<p class="pouch-cipher-line">${line}</p>`)
              .join('')}
          </div>
        </div>`;
    }
    case 'flacon-vide':
    case 'flacon-belladone-2':
      return `
        <div class="pouch-inspect-object" data-inspect-card>
          <img class="pouch-inspect-sprite" src="${asset(
            id === 'flacon-belladone-2' ? 'salle6/salle6_obj_flacon-2.webp' : 'salle1/salle1_obj_flacon.webp',
          )}" alt="" draggable="false" />
          <div class="pouch-inspect-detail">
            <span class="pouch-inspect-kicker">Preuve · Pièce à conviction</span>
            <h3>${id === 'flacon-vide' ? 'Flacon de belladone vide' : 'Second flacon de belladone'}</h3>
            <div class="pouch-hallmark" aria-label="Poinçon croissant de lune et chiffre romain III">☽ III</div>
            <p>${
              id === 'flacon-vide'
                ? 'Sous le culot du flacon vide est gravé un <b>croissant de lune</b> suivi du chiffre <b>III</b>.'
                : 'Un second flacon identique à celui de l’office, encore parfumé de belladone noire — même poinçon <b>☽ III</b>.'
            }</p>
          </div>
        </div>`;
    case 'lambeau-bleu':
      return `
        <div class="pouch-inspect-object" data-inspect-card>
          <img class="pouch-inspect-sprite" src="${asset('salle5/salle5_obj_lambeau-bleu.webp')}" alt="" draggable="false" />
          <div class="pouch-inspect-detail">
            <span class="pouch-inspect-kicker">Preuve · Pièce à conviction</span>
            <h3>Lambeau de tissu bleu roi</h3>
            <p>Un <b>lambeau de velours bleu roi</b> arraché à un clou dans le boyau secret. L’ourlet porte une broderie dorée de haut dignitaire.</p>
          </div>
        </div>`;
    case 'livre-comptes':
      return `
        <div class="pouch-inspect-book" data-inspect-card>
          <img class="pouch-inspect-bg" src="${BOOK_OPEN_SRC}" alt="" draggable="false" />
          <div class="pouch-inspect-book-left is-badscript">
            <h3>Comptes du château</h3>
            <ul>
              <li><b>Vins</b> : 145 écus</li>
              <li><s>Solde gardes : 210 écus</s></li>
              <li><b>Chandelles</b> : 64 écus</li>
              <li><b>Orfèvrerie</b> : 320 écus</li>
            </ul>
          </div>
          <div class="pouch-inspect-book-right is-badscript">
            <div class="pouch-book-ribbon-guard"></div>
            <p>Les chiffres ont été grattés puis réécrits à la hâte.</p>
            <p class="pouch-gold-dust">Une fine <b>poudre d’or</b> scintille dans le pli de la reliure…</p>
          </div>
        </div>`;
    case 'ordre-requisition':
      return `
        <div class="pouch-inspect-sheet" data-inspect-card>
          <img class="pouch-inspect-bg" src="${SHEET_PARCHMENT_SRC}" alt="" draggable="false" />
          <div class="pouch-inspect-ink is-badscript">
            <h3>Ordre de réquisition</h3>
            <p>Il est ordonné de faire transiter la carafe d’hypocras royal par l’office de service avant le banquet, à l’insu du Grand Échanson.</p>
            <p class="pouch-inspect-note">Signature imitée à la hâte — le Grand Échanson a été piégé.</p>
          </div>
        </div>`;
    case 'sceau-or':
      return `
        <div class="pouch-inspect-object" data-inspect-card>
          <img class="pouch-inspect-sprite" src="${asset('salle6/salle6_obj_sceau-or.webp')}" alt="" draggable="false" />
          <div class="pouch-inspect-detail">
            <span class="pouch-inspect-kicker">Preuve · Pièce à conviction</span>
            <div class="pouch-hallmark">⚜</div>
            <h3>Sceau taché de poudre d’or</h3>
            <p>Le <b>sceau officiel du Chambellan</b>. Sa gravure est encore maculée de la même <b>poudre d’or</b> que le livre de comptes falsifié.</p>
          </div>
        </div>`;
    default: {
      const lore = SIMPLE_OBJECT_LORE[id];
      if (!lore) return null;
      const meta = ITEM_VISUALS[id];
      return `
        <div class="pouch-inspect-object" data-inspect-card>
          ${renderSpriteVisual(meta)}
          <div class="pouch-inspect-detail">
            ${lore.subtitle ? `<span class="pouch-inspect-kicker">${lore.subtitle}</span>` : ''}
            <h3>${meta.label}</h3>
            <p>${lore.text}</p>
          </div>
        </div>`;
    }
  }
}

export function isInspectableEntry(id: PouchEntryId): boolean {
  return renderInspectionContent(id) !== null;
}

/**
 * Coordonnées exactes (%) mesurées sur public/assets/common/common_ui_inventaire-fond.webp (1920×1080)
 * - Disque sombre intérieur de la bourse (avec marge intérieure contre les plis du cuir)
 * - Creux de la paume ouverte du Bouffon
 */
const SCENE_ZONES = {
  pouch: { cxPct: 31.6, cyPct: 48.0, radiusHeightPct: 24.8 },
  palm: { cxPct: 75.2, cyPct: 59.5, radiusHeightPct: 16.5 },
} as const;

/** Échelle dynamique entre le fond sombre du sac (plus loin) et la paume de la main (plus proche) */
const SCALE_IN_POUCH = 0.72;
const SCALE_IN_PALM = 1.26;
const SCALE_LIFT_BONUS = 0.08;
const CLICK_DRAG_THRESHOLD_PX = 6;

export interface PouchInventoryOptions {
  store: GameStore;
  pouchBackSrc?: string;
  pouchTopSrc?: string;
  onCraft?: (a: ItemId, b: ItemId, result: ItemId) => void;
  onInspect?: (id: PouchEntryId) => void;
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
 * - À gauche : bourse ouverte contenant outils + preuves physiques avec physique libre 2D.
 * - À droite : paume de la main ouverte :
 *   • 1 objet inspectable seul dans la paume + simple clic -> ouvre sa vue d'inspection RP.
 *   • 2 objets compatibles dans la paume -> fusion/craft automatique.
 */
export function mountPouchInventory(
  container: HTMLElement,
  options: PouchInventoryOptions,
): PouchInventoryHandle {
  ensureGameFonts();
  const { store } = options;
  const pouchBackSrc = options.pouchBackSrc ?? asset('common/common_ui_inventaire-fond-sac.webp');
  const pouchTopSrc = options.pouchTopSrc ?? asset('common/common_ui_inventaire-top.webp');

  const items = new Map<PouchEntryId, RenderedPouchItem>();
  let palmIds: PouchEntryId[] = [];
  let crafting = false;
  // Sandwich z-index : fond sac (1) < items dans le sac (20..450) < top sac+main+pierre (500) < items tenus/paume (600+)
  let pouchZCounter = 20;
  let frontZCounter = 600;
  let rafId = 0;
  let activeAnims: Array<{ pause(): void }> = [];
  let destroyed = false;

  function nextPouchZ(): number {
    pouchZCounter += 1;
    if (pouchZCounter >= 460) {
      pouchZCounter = 20;
      for (const entry of items.values()) {
        if (entry.body.zone === 'pouch' && !entry.body.dragging) {
          pouchZCounter += 1;
          entry.el.style.zIndex = String(pouchZCounter);
        }
      }
      pouchZCounter += 1;
    }
    return pouchZCounter;
  }

  function nextFrontZ(): number {
    frontZCounter += 1;
    return frontZCounter;
  }

  container.innerHTML = `
    <div class="pouch-rp-wrap">
      <div class="pouch-rp-stage" data-slot="arena">
        <img class="pouch-rp-bg is-pouch-back" src="${pouchBackSrc}" alt="" draggable="false" />
        <div class="pouch-items-layer" data-slot="items-layer"></div>
        <img class="pouch-rp-bg is-pouch-top" src="${pouchTopSrc}" alt="Bourse et main du Bouffon" draggable="false" />
        <div class="pouch-palm-flash" data-slot="palm-flash"
             style="left:${SCENE_ZONES.palm.cxPct}%;top:${SCENE_ZONES.palm.cyPct}%;"></div>
        <div class="pouch-rat-bubble-wrap" data-slot="rat-bubble" hidden role="status" aria-live="polite"></div>
        <button type="button" class="rat-actor pouch-rat-actor is-floating" data-slot="pouch-rat" aria-label="Astuce du rat fantôme">
          <span class="rat-sprite" style="background-image:url('${asset('common/rat_fantome_06_debout.webp')}')"></span>
        </button>
        <div class="pouch-inspect-modal" data-slot="inspect-modal" hidden role="dialog" aria-modal="true" aria-label="Inspection d'objet"></div>
      </div>
    </div>
  `;

  const arena = container.querySelector<HTMLElement>('[data-slot="arena"]');
  const palmFlashEl = container.querySelector<HTMLElement>('[data-slot="palm-flash"]');
  const itemsLayer = container.querySelector<HTMLElement>('[data-slot="items-layer"]');
  const inspectModalEl = container.querySelector<HTMLElement>('[data-slot="inspect-modal"]');
  const pouchRatBtn = container.querySelector<HTMLButtonElement>('[data-slot="pouch-rat"]');
  const pouchRatBubble = container.querySelector<HTMLElement>('[data-slot="rat-bubble"]');

  if (!arena || !itemsLayer || !inspectModalEl) {
    return { syncFromStore: () => {}, destroy: () => {} };
  }

  const POUCH_RAT_TIPS = [
    'Glisse deux objets dans ta main pour les assembler !',
    'Clique sur un objet pour l’inspecter.',
  ] as const;
  let pouchRatTipIdx = 0;

  function showPouchRatTip(index: number): void {
    if (!pouchRatBubble) return;
    pouchRatTipIdx = index % POUCH_RAT_TIPS.length;
    pouchRatBubble.innerHTML = `
      <div class="ui-bubble has-tail-br hint-bubble">
        <p class="ui-bubble-text">${POUCH_RAT_TIPS[pouchRatTipIdx]}</p>
      </div>
    `;
    pouchRatBubble.hidden = false;
  }

  function closePouchRatTip(): void {
    if (pouchRatBubble) {
      pouchRatBubble.hidden = true;
      pouchRatBubble.innerHTML = '';
    }
  }

  if (!store.getFlag('game.pouchRatSeen')) {
    store.setFlag('game.pouchRatSeen', true);
    showPouchRatTip(0);
  }

  const onPouchRatClick = (e: MouseEvent): void => {
    e.stopPropagation();
    if (pouchRatBubble?.hidden) {
      showPouchRatTip(pouchRatTipIdx);
    } else {
      showPouchRatTip(pouchRatTipIdx + 1);
    }
  };
  const onPouchBubbleClick = (e: MouseEvent): void => {
    e.stopPropagation();
    closePouchRatTip();
  };
  const onArenaPointerDown = (e: PointerEvent): void => {
    if (!pouchRatBubble || pouchRatBubble.hidden) return;
    const target = e.target as Node | null;
    if (target && (pouchRatBubble.contains(target) || pouchRatBtn?.contains(target))) return;
    closePouchRatTip();
  };
  pouchRatBtn?.addEventListener('click', onPouchRatClick);
  pouchRatBubble?.addEventListener('click', onPouchBubbleClick);
  arena.addEventListener('pointerdown', onArenaPointerDown);

  function closeInspect(): void {
    inspectModalEl!.hidden = true;
    inspectModalEl!.innerHTML = '';
  }

  function openInspect(id: PouchEntryId): void {
    const isBilletDecoded = store.get().notebook.includes('message-decode');
    const html = renderInspectionContent(id, isBilletDecoded);
    if (!html) return;
    inspectModalEl!.innerHTML = html;
    inspectModalEl!.hidden = false;
    const card = inspectModalEl!.querySelector<HTMLElement>('[data-inspect-card]');
    if (card) {
      const anim = animate(card, {
        scale: [0.84, 1],
        opacity: [0, 1],
        duration: motionDuration(210),
        ease: 'outBack',
      });
      activeAnims.push(anim);
    }
    options.onInspect?.(id);
  }

  const onModalClick = (e: MouseEvent): void => {
    if (e.target === inspectModalEl) closeInspect();
  };
  const onKeyDown = (e: KeyboardEvent): void => {
    if (e.key === 'Escape' && !inspectModalEl!.hidden) {
      e.stopImmediatePropagation();
      closeInspect();
    }
  };
  inspectModalEl.addEventListener('click', onModalClick);
  window.addEventListener('keydown', onKeyDown, true);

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

  function computeTargetScale(body: PouchBody): number {
    const m = getSceneMetrics();
    if (!body.dragging) {
      return body.zone === 'palm' ? SCALE_IN_PALM : SCALE_IN_POUCH;
    }

    const vx = m.palm.cx - m.pouch.cx;
    const vy = m.palm.cy - m.pouch.cy;
    const lenSq = Math.max(1, vx * vx + vy * vy);
    const projT = ((body.x - m.pouch.cx) * vx + (body.y - m.pouch.cy) * vy) / lenSq;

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
    entry.body.radius = baseItemSize * SCALE_IN_POUCH * 0.42 * Math.min(1.22, entry.visualScale);
  }

  function refreshInspectableCursors(): void {
    for (const [id, entry] of items) {
      entry.el.classList.toggle('is-inspectable', isInspectableEntry(id));
    }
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
    refreshInspectableCursors();
  }

  function sendBackToPouch(entry: RenderedPouchItem): void {
    const { pouch } = getSceneMetrics();
    entry.body.zone = 'pouch';
    palmIds = palmIds.filter((id) => id !== entry.body.id);

    const targetX = pouch.cx + (Math.random() - 0.5) * pouch.r * 0.65;
    const targetY = pouch.cy + (Math.random() - 0.5) * pouch.r * 0.65;
    entry.body.vx = 0;
    entry.body.vy = 0;
    // Reste au-dessus du bord du sac pendant le trajet aérien, puis se glisse sous le top une fois dedans
    entry.el.style.zIndex = String(nextFrontZ());
    const anim = animate(entry.body, {
      x: targetX,
      y: targetY,
      duration: motionDuration(230),
      ease: 'outCubic',
      onUpdate: () => applyTransform(entry),
      onComplete: () => {
        if (!entry.body.dragging && entry.body.zone === 'pouch') {
          entry.el.style.zIndex = String(nextPouchZ());
        }
      },
    });
    activeAnims.push(anim);
    refreshInspectableCursors();
  }

  function tryCraftInPalm(): void {
    if (crafting || palmIds.length !== 2) return;
    const idA = palmIds[0];
    const idB = palmIds[1];
    if (!idA || !idB || isEvidenceId(idA) || isEvidenceId(idB)) return;

    const recipe = findCraftRecipe(idA, idB);
    if (!recipe) return;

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
            created.el.style.zIndex = String(nextFrontZ());
            applyTransform(created);
          }

          refreshInspectableCursors();
          options.onCraft?.(recipe.a, recipe.b, recipe.result);
        },
      },
      motionDuration(220),
    );

    activeAnims.push(tl);
  }

  function createItemElement(id: PouchEntryId, initialZone: 'pouch' | 'palm'): RenderedPouchItem {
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
      el.style.setProperty('--fallback-bg', meta.color);
      const span = document.createElement('span');
      span.className = 'pouch-rp-fallback-label';
      span.textContent = meta.shortLabel;
      el.appendChild(span);
    }

    el.style.zIndex = String(initialZone === 'palm' ? nextFrontZ() : nextPouchZ());
    itemsLayer!.appendChild(el);
    updateItemPhysicsRadius(entry);
    applyTransform(entry);

    let activePointerId: number | null = null;
    let startedInPalm = false;
    let hasMoved = false;
    let downClientX = 0;
    let downClientY = 0;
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
      startedInPalm = body.zone === 'palm';
      hasMoved = false;
      downClientX = e.clientX;
      downClientY = e.clientY;

      body.vx = 0;
      body.vy = 0;
      body.vr = 0;
      // Dès qu'on saisit l'objet, il passe au-dessus du rebord du sac (top layer z=500)
      el.style.zIndex = String(nextFrontZ());

      const aRect = arena!.getBoundingClientRect();
      offsetX = e.clientX - aRect.left - body.x;
      offsetY = e.clientY - aRect.top - body.y;
      lastX = e.clientX;
      lastY = e.clientY;
      lastT = performance.now();
      throwVx = 0;
      throwVy = 0;
    };

    const onMove = (e: PointerEvent): void => {
      if (e.pointerId !== activePointerId) return;

      if (!hasMoved) {
        if (Math.hypot(e.clientX - downClientX, e.clientY - downClientY) < CLICK_DRAG_THRESHOLD_PX) {
          return;
        }
        hasMoved = true;
        body.dragging = true;
        el.classList.add('is-held');
        if (startedInPalm) {
          palmIds = palmIds.filter((pid) => pid !== id);
          body.zone = 'pouch';
          arrangePalmItems(true);
        }
      }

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

      // Simple clic sans drag sur n'importe quel objet inspectable (sac ou paume) -> inspection RP
      if (!hasMoved) {
        if (isInspectableEntry(id)) {
          openInspect(id);
        }
        if (!startedInPalm && body.zone === 'pouch') {
          el.style.zIndex = String(nextPouchZ());
        }
        return;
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
        el.style.zIndex = String(nextFrontZ());
        palmIds.push(id);
        arrangePalmItems(true);
        tryCraftInPalm();
      } else if (distToPouch <= m.pouch.r * 1.08) {
        body.zone = 'pouch';
        body.vx = throwVx * 0.55;
        body.vy = throwVy * 0.55;
        body.vr = Math.max(-110, Math.min(110, throwVx * 0.18));
        el.style.zIndex = String(nextPouchZ());
        refreshInspectableCursors();
      } else {
        sendBackToPouch(entry);
      }
    };

    const onItemKey = (e: KeyboardEvent): void => {
      if ((e.key === 'Enter' || e.key === ' ') && isInspectableEntry(id)) {
        e.preventDefault();
        openInspect(id);
      }
    };

    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', finishDrag);
    el.addEventListener('pointercancel', finishDrag);
    el.addEventListener('keydown', onItemKey);

    entry.cleanup = () => {
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', finishDrag);
      el.removeEventListener('pointercancel', finishDrag);
      el.removeEventListener('keydown', onItemKey);
      el.remove();
    };

    return entry;
  }

  function syncFromStore(): void {
    const s = store.get();
    const allIds: PouchEntryId[] = [...s.inventory, ...s.evidence];
    const allSet = new Set<PouchEntryId>(allIds);

    for (const [id, entry] of items) {
      if (!allSet.has(id)) {
        entry.cleanup();
        items.delete(id);
      }
    }
    palmIds = palmIds.filter((id) => allSet.has(id));

    for (const id of allIds) {
      if (!items.has(id)) {
        const zone: 'pouch' | 'palm' = palmIds.includes(id) ? 'palm' : 'pouch';
        items.set(id, createItemElement(id, zone));
      }
    }
    refreshInspectableCursors();
  }

  let lastTime = performance.now();
  function tick(now: number): void {
    if (destroyed) return;
    const dt = Math.min(0.033, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;

    const m = getSceneMetrics();
    const allBodies = Array.from(items.values(), (it) => it.body);
    stepPouchPhysics(allBodies, { x: m.pouch.cx, y: m.pouch.cy }, m.pouch.r, dt);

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
      window.removeEventListener('keydown', onKeyDown, true);
      inspectModalEl.removeEventListener('click', onModalClick);
      pouchRatBtn?.removeEventListener('click', onPouchRatClick);
      pouchRatBubble?.removeEventListener('click', onPouchBubbleClick);
      arena.removeEventListener('pointerdown', onArenaPointerDown);
      unsubscribe();
      for (const a of activeAnims) a.pause();
      activeAnims = [];
      for (const entry of items.values()) entry.cleanup();
      items.clear();
      container.innerHTML = '';
    },
  };
}
