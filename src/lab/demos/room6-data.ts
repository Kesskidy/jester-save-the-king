import type { AuditCategoryId } from '../../puzzles/audit';
import type { LayerBox } from './room1-layout';

// Calques plein cadre 2720×1530 rognés à leur boîte alpha ; positions en % de la scène 16:9.
export const ROOM6_LAYOUT = {
  decret: { x: 27.65, y: 54.77, w: 14.3, h: 15.75 },
  coffret: { x: 64.85, y: 52.48, w: 10.37, h: 15.95 },
  registre: { x: 42.72, y: 43.14, w: 22.1, h: 24.9 },
  /** ouverture du passage voûté (à gauche), d'où l'on voit le Chambellan s'éloigner */
  passage: { x: 20.8, y: 12, w: 10.4, h: 46 },
} satisfies Record<string, LayerBox>;

export type SealId = 'tonneau' | 'hallebarde' | 'flamme' | 'enclume' | 'faux-sceau';

/** Glyphes des sceaux de cire (SVG 24×24, dessinés en crème sur la cire rouge). */
export const SEAL_GLYPHS: Record<SealId, string> = {
  tonneau: '<ellipse cx="12" cy="12" rx="6" ry="8"/><path d="M6.5 8.5h11M6.5 15.5h11"/>',
  hallebarde: '<path d="M12 4v17"/><path d="M12 5c4 0 6 2.5 6 5.5c-3 0-6-1-6-1M12 5c-3 0-4.5 2-4.5 4.5"/>',
  // le cirier : une chandelle et sa petite flamme
  flamme: '<path d="M9.5 11.5h5V19h-5z"/><path d="M12 4.5c1.5 1.8 2 2.8 2 3.8a2 2 0 0 1-4 0c0-1 .5-2 2-3.8z"/>',
  enclume: '<path d="M5 9h11c0 2 2 2.5 3 2.5c-2 1-4 1-5 1l1 4H8l1-4c-2 0-4-1-4-3.5z"/>',
  // piège : une goutte de cire, pas la flamme du cirier
  'faux-sceau': '<path d="M12 4c3 5 5.5 8 5.5 11a5.5 5.5 0 0 1-11 0C6.5 12 9 9 12 4z"/>',
};

export const AUDIT_WEEK_LABEL = 'Semaine du 11 au 17 décembre';

/** Ce qui est écrit sur chaque quittance (le montant vient de ROOM6_RECEIPTS). */
export const RECEIPT_TEXT: Record<string, { supplier: string; date: string; seal: SealId; x: number; y: number; r: number }> = {
  q1: { supplier: 'Tonnellerie du Nord', date: '12 / 12', seal: 'tonneau', x: 79, y: 3, r: -4 },
  q2: { supplier: 'Vignoble Royal', date: '15 / 12', seal: 'tonneau', x: 79, y: 51, r: 3 },
  q3: { supplier: 'Garde de la tour Est', date: '11 / 12', seal: 'hallebarde', x: 40, y: 3, r: 5 },
  q4: { supplier: 'Garde de la tour Ouest', date: '11 / 12', seal: 'hallebarde', x: 1, y: 51, r: 2 },
  q5: { supplier: 'Cirier du Bourg', date: '13 / 12', seal: 'flamme', x: 20.5, y: 51, r: -2 },
  q6: { supplier: 'Ruchers de l’Abbaye', date: '16 / 12', seal: 'flamme', x: 59.5, y: 3, r: 4 },
  q7: { supplier: 'Maître Orfèvre Aubin', date: '14 / 12', seal: 'enclume', x: 1, y: 3, r: -3 },
  q8: { supplier: 'Dorures & Plats', date: '16 / 12', seal: 'enclume', x: 40, y: 51, r: -5 },
  // pièges : même fournisseur, mauvaise semaine / sceau imité
  'q9-trap': { supplier: 'Vignoble Royal', date: '3 / 12', seal: 'tonneau', x: 20.5, y: 3, r: 6 },
  'q10-trap': { supplier: 'Cirier du Bourg', date: '14 / 12', seal: 'faux-sceau', x: 59.5, y: 51, r: -6 },
};

/** Sceau attendu de chaque ligne du registre (rappelé dans la marge). */
export const LINE_SEAL: Record<AuditCategoryId, SealId> = {
  vins: 'tonneau',
  gardes: 'hallebarde',
  chandelles: 'flamme',
  orfevrerie: 'enclume',
};

export const DECREE_HTML = `<strong>Décret royal</strong><br><br>
Par ordre de Sa Majesté, les comptes de l'intendance seront <b>vérifiés dès demain matin</b>,
à l'aube, par les commissaires du Trésor.<br>
Registres, quittances et coffres devront être présentés sans délai.<br><br>
<em>Fait au château, le 17 / 12.</em>`;

export const LEDGER_BOOK_HTML = `<strong>Livre de comptes falsifié</strong> <small>(trouvé dans le boyau)</small><br><br>
Les sommes ont été grattées et réécrites ; de la <b>poudre d'or</b> colle encore aux pages.<br>
Sur la dernière page, d'une main pressée : <em>« Que le registre tombe juste avant l'audit. »</em>`;

export const ORDER_HTML = `<strong>Ordre de réquisition</strong><br><br>
La carafe d'hypocras de Sa Majesté transitera par <b>l'office de service</b> avant d'être portée à table.<br><br>
<em>Signé : le Grand Échanson</em><br>
<small>…mais le cachet est celui du Chambellan, encore poudré d'or. La signature est imitée.</small>`;

export const RAT_HINTS = [
  'Compare le registre aux quittances, ligne par ligne.',
  'Fais attention aux dates et aux sceaux des fournisseurs.',
  'Les trois écarts qui comptent forment le code ; la ligne rayée est un leurre.',
] as const;

/** Preuves et notes présentes en arrivant en salle 6 (matrice ?salle=6). */
export const START_EVIDENCE = [
  'Flacon vide (preuve)',
  'Registre de la réserve (preuve)',
  'Registre des rondes (preuve)',
  'Lambeau bleu roi (preuve)',
  'Livre de comptes falsifié (preuve)',
] as const;
