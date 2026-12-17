import type { LayerBox } from '../../engine/types';

export const ROOM6_LAYOUT = {
  decret: { x: 27.65, y: 54.77, w: 14.3, h: 15.75 },
  coffret: { x: 64.85, y: 52.48, w: 10.37, h: 15.95 },
  coffretOuvert: { x: 63.72, y: 45.56, w: 11.61, h: 23.07 },
  registre: { x: 42.72, y: 43.14, w: 22.1, h: 24.9 },
  passage: { x: 20.8, y: 12, w: 10.4, h: 46 },
} satisfies Record<string, LayerBox>;

export const COIN_ITEMS = [
  { id: 0, name: 'Couronne', file: 'salle6_obj_piece-1' },
  { id: 1, name: 'Fleur de lys', file: 'salle6_obj_piece-2' },
  { id: 2, name: 'Soleil', file: 'salle6_obj_piece-3' },
  { id: 3, name: 'Lune', file: 'salle6_obj_piece-4' },
  { id: 4, name: 'Épées', file: 'salle6_obj_piece-5' },
  { id: 5, name: 'Calice', file: 'salle6_obj_piece-6' },
  { id: 6, name: 'Clé', file: 'salle6_obj_piece-7' },
  { id: 7, name: 'Lion', file: 'salle6_obj_piece-8' },
] as const;

export const DECREE_HTML = `<strong>Décret royal</strong><br><br>
Par ordre de Sa Majesté, les comptes de l'intendance seront vérifiés dès demain matin,
à l'aube, par les commissaires du Trésor.<br>
<b>Le trésor sera pesé pièce à pièce : toute monnaie fourrée, plus légère que l'or pur, sera saisie.</b><br><br>
<em>Fait au château, le 17 / 12.</em>`;

export const COFFER_CODE = [7, 4, 9] as const;
export const COFFER_PLATE = 'VII · IV · IX';
