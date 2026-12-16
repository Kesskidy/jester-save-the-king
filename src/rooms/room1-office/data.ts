import type { LayerBox } from '../../engine/types';

// Positions en % de la scène 16:9 (calées sur salle1_fond.webp)
export const ROOM1_LAYOUT = {
  salle1_obj_coffret: { x: 42.76, y: 26.11, w: 11.93, h: 22.5 },
  salle1_obj_flacon: { x: 37.55, y: 80.19, w: 10.83, h: 13.98 },
  salle1_obj_porte: { x: 61.09, y: 17.04, w: 19.48, h: 63.7 },
  salle1_obj_torchon: { x: 34.27, y: 30.28, w: 6.82, h: 26.11 },
  'salle1_obj_bocal-bleu': { x: 15.31, y: 56.94, w: 3.12, h: 8.98 },
  'salle1_obj_bocal-bleu-azur': { x: 11.04, y: 53.98, w: 4.11, h: 11.76 },
  'salle1_obj_bocal-rose': { x: 24.06, y: 49.26, w: 3.85, h: 11.02 },
  'salle1_obj_bocal-rouge': { x: 22.86, y: 53.15, w: 3.7, h: 10.65 },
  'salle1_obj_bocal-vert': { x: 28.02, y: 51.02, w: 3.7, h: 10.37 },
  'salle1_obj_bocal-violet': { x: 19.27, y: 53.7, w: 3.44, h: 9.81 },
} as const satisfies Record<string, LayerBox>;

/** Zone cliquable de la tige de fer appuyée dans l'âtre (prête pour le fond mis à jour) */
export const ROOM1_ROD_BOX: LayerBox = {
  x: 89.2,
  y: 48.8,
  w: 7.8,
  h: 35.2,
};

export const TOWEL_SPOT = { x: 34.5, y: 64 } as const;
export const LOCK_WINDOWS = [16.35, 42.17, 67.13] as const;
export const ROMAN_RINGS = ['I', 'II', 'III'] as const;
export const PADLOCK_CELL_PX = 48;
