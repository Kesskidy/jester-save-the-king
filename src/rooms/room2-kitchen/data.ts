import { asset } from '../../engine/assets';
import type { LayerBox } from '../../engine/types';
import { HYPOCRAS_STEPS, type CookingSortOrder, type MedievalTimeUnit } from '../../puzzles/cooking';

export const ROOM2_LAYOUT = {
  salle2_obj_tonneau: { x: 0.55, y: 69.41, w: 16.69, h: 30.59 },
  // Accroupi au sol DEVANT le tonneau (côté joueur) : le tonneau le sépare du chef, au fond.
  salle2_perso_bouffon_cache: { x: 9, y: 64, w: 11.8, h: 34 },
  salle2_perso_bouffon_fuite: { x: 40, y: 52, w: 19.2, h: 46 },
  salle2_obj_livre: { x: 71.03, y: 44.25, w: 13.49, h: 13.33 },
  salle2_obj_coffre: { x: 84.82, y: 57.25, w: 10.85, h: 17.71 },
  salle2_obj_porte: { x: 26.62, y: 33.07, w: 5.18, h: 24.18 },
  salle2_obj_meubles: { x: 14.3, y: 49.15, w: 85.11, h: 50.85 },
  salle2_obj_mortier: { x: 91.43, y: 67.06, w: 6.29, h: 8.5 },
  salle2_obj_affiche: { x: 86.84, y: 25.1, w: 7.32, h: 22.42 },
  salle2_perso_chef: { x: 9.38, y: 27.45, w: 19.93, h: 45.49 },
} satisfies Record<string, LayerBox>;

export const BOOK_TABS = [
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
    lines: HYPOCRAS_STEPS.map(
      (s) => `<b>N° ${s.recipeNumber}</b> : ${s.spice}, ${s.label.charAt(0).toLowerCase()}${s.label.slice(1)}`,
    ),
  },
] as const;

export const MARGIN_NOTES: Record<CookingSortOrder, string> = {
  asc: 'Les épices, du plus COURT au plus long. Pas l’inverse, bougre d’âne !',
  desc: 'Changement ! Du plus LONG au plus court. Et qu’on ne fouille plus mon livre !',
};

export const UNIT_LABELS: Record<MedievalTimeUnit, string> = {
  ave: 'Un Ave',
  pater: 'Un Pater',
  miserere: 'Un Miserere',
};

export const CHEST_LOOT_ITEMS: ReadonlyArray<{
  id: 'registre-reserve' | 'plan-table';
  label: string;
  invLabel: string;
  src: string;
}> = [
  {
    id: 'registre-reserve',
    label: 'Prendre le registre de la réserve (preuve)',
    invLabel: 'Registre de la réserve (preuve)',
    src: asset('salle2/salle2_obj_registre-reserve.webp'),
  },
  {
    id: 'plan-table',
    label: 'Prendre le plan de table officiel',
    invLabel: 'Plan de table officiel',
    src: asset('salle2/salle2_obj_plan-table.webp'),
  },
];

export const PADLOCK_SLOTS_PCT: ReadonlyArray<{ left: number; top: number; width: number; height: number }> = [
  { left: 41.67, top: 69.14, width: 4.17, height: 8.48 },
  { left: 48.06, top: 69.14, width: 3.7, height: 8.48 },
  { left: 54.07, top: 69.14, width: 4.17, height: 8.48 },
];
