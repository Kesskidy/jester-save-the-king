import type { LayerBox } from './room1-layout';

// Calques plein cadre 2720×1530 rognés à leur boîte alpha ; positions en % de la scène 16:9.
export const ROOM6_LAYOUT = {
  decret: { x: 27.65, y: 54.77, w: 14.3, h: 15.75 },
  coffret: { x: 64.85, y: 52.48, w: 10.37, h: 15.95 },
  /** coffre ouvert : façade calée sur la largeur et le bas du coffret fermé, couvercle au-dessus */
  coffretOuvert: { x: 63.72, y: 45.56, w: 11.61, h: 23.07 },
  registre: { x: 42.72, y: 43.14, w: 22.1, h: 24.9 },
  /** ouverture du passage voûté (à gauche), d'où l'on voit le Chambellan s'éloigner */
  passage: { x: 20.8, y: 12, w: 10.4, h: 46 },
} satisfies Record<string, LayerBox>;

/** Repères gravés sur les 8 pièces, pour les suivre d'un plateau à l'autre. */
export const COIN_NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'] as const;

export const DECREE_HTML = `<strong>Décret royal</strong><br><br>
Par ordre de Sa Majesté, les comptes de l'intendance seront <b>vérifiés dès demain matin</b>,
à l'aube, par les commissaires du Trésor.<br>
Le trésor sera pesé pièce à pièce : toute monnaie rognée ou fourrée sera saisie.<br><br>
<em>Fait au château, le 17 / 12.</em>`;

export const LEDGER_BOOK_HTML = `<strong>Livre de comptes falsifié</strong> <small>(trouvé dans le boyau)</small><br><br>
Les sommes ont été grattées et réécrites ; de la <b>poudre d'or</b> colle encore aux pages.<br>
Sur la dernière page, d'une main pressée : <em>« Que le registre tombe juste avant l'audit. »</em>`;

export const ORDER_HTML = `<strong>Ordre de réquisition</strong><br><br>
La carafe d'hypocras de Sa Majesté transitera par <b>l'office de service</b> avant d'être portée à table.<br><br>
<em>Signé : le Grand Échanson</em><br>
<small>…mais le cachet est celui du Chambellan, encore poudré d'or. La signature est imitée.</small>`;

export const RAT_HINTS = [
  'Le Chambellan rogne l’or du trésor avant l’audit de demain : trois de ces pièces sont fourrées au plomb, donc plus légères.',
  'Pèse les pièces deux par deux : dans une paire qui penche, la plus légère est fausse. Mais attention, le mécanisme se bloque après cinq pesées.',
  'Une paire à l’équilibre cache deux vraies… ou deux fausses. Compare une pièce de chaque paire suspecte, puis glisse les trois légères dans les fentes du coffret : la plaque qui en sort donne le code du cadran, en chiffres romains.',
] as const;

/** Code du cadran du coffret, gravé en chiffres romains sur la plaque libérée par les 3 fausses pièces. */
export const COFFER_CODE = [7, 4, 9] as const;
export const COFFER_PLATE = 'VII · IV · IX';

/** Preuves et notes présentes en arrivant en salle 6 (matrice ?salle=6). */
export const START_EVIDENCE = [
  'Flacon vide (preuve)',
  'Registre de la réserve (preuve)',
  'Registre des rondes (preuve)',
  'Lambeau bleu roi (preuve)',
  'Livre de comptes falsifié (preuve)',
] as const;
