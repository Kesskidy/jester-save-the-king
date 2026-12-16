import { asset } from '../../engine/assets';
import type { PortraitId } from '../../puzzles/portraits';

export interface PortraitSpec {
  id: PortraitId;
  label: string;
  src: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export const PORTRAITS: readonly PortraitSpec[] = [
  { id: 'duc', label: 'Portrait du Duc (coupe vide)', src: asset('salle5/salle5_obj_portrait-duc.webp'), x: 21.95, y: 24.98, w: 7.7, h: 25.98 },
  { id: 'reine', label: 'Portrait de la Reine (bague d’argent)', src: asset('salle5/salle5_obj_portrait-reine.webp'), x: 33.98, y: 24.98, w: 7.77, h: 25.89 },
  { id: 'roi', label: 'Portrait du Roi (coupe pleine)', src: asset('salle5/salle5_obj_portrait-roi.webp'), x: 46.09, y: 24.98, w: 7.73, h: 25.98 },
  { id: 'prince', label: 'Portrait du Prince (épée nue)', src: asset('salle5/salle5_obj_portrait-prince.webp'), x: 58.2, y: 25.07, w: 7.7, h: 25.8 },
  { id: 'comtesse', label: 'Portrait de la Comtesse (bague d’or)', src: asset('salle5/salle5_obj_portrait-comtesse.webp'), x: 70.35, y: 24.98, w: 7.7, h: 25.98 },
];

export const KING_BOX = PORTRAITS[2]!;
export const CRANK_TARGET_TURNS = 5.5;
export const ARCH_COUNT = 6;
export const ARCH_GAP = 0.19;
export const LAST_ARCH_DEPTH = 1 + ARCH_GAP * (ARCH_COUNT - 1);
export const CAM_STOP = LAST_ARCH_DEPTH - 0.94;
export const ENTER_SCALE = 2.1;
export const CAM_ENTER = LAST_ARCH_DEPTH - 1 / ENTER_SCALE;
export const FADE_FROM = 1.6;
export const FADE_TO = 1.75;
export const LOOK_RANGE = 0.075;
export const BEYOND_REST_SCALE = 1.6;
export const WALL_DEPTH = 0.08;
export const CLOTH_ARCH = 1;
export const LEDGER_ARCH = 3;

export const S6_PROPS = [
  ['decret', 'salle6_obj_decret'],
  ['registre', 'salle6_obj_registre-balance'],
  ['coffret', 'salle6_obj_coffret'],
] as const;
