import type { LayerBox } from '../../engine/types';

export const ROOM6_LAYOUT = {
  decret: { x: 27.65, y: 54.77, w: 14.3, h: 15.75 },
  coffret: { x: 64.85, y: 52.48, w: 10.37, h: 15.95 },
  coffretOuvert: { x: 63.72, y: 45.56, w: 11.61, h: 23.07 },
  registre: { x: 42.72, y: 43.14, w: 22.1, h: 24.9 },
  passage: { x: 20.8, y: 12, w: 10.4, h: 46 },
} satisfies Record<string, LayerBox>;

export const COIN_NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'] as const;

export const DECREE_HTML = `<strong>Décret royal</strong><br><br>
Par ordre de Sa Majesté, les comptes de l'intendance seront <b>vérifiés dès demain matin</b>,
à l'aube, par les commissaires du Trésor.<br>
Le trésor sera pesé pièce à pièce : toute monnaie rognée ou fourrée sera saisie.<br><br>
<em>Fait au château, le 17 / 12.</em>`;

export const COFFER_CODE = [7, 4, 9] as const;
export const COFFER_PLATE = 'VII · IV · IX';
