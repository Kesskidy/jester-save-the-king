import { asset } from '../../engine/assets';
import type { LayerBox, ShieldId } from '../../engine/types';

export const SHIELD_META: Record<ShieldId, { label: string; src: string }> = {
  sanglier: { label: 'Sanglier', src: asset('salle3/salle3_obj_bouclier-sanglier.webp') },
  corbeau: { label: 'Corbeau', src: asset('salle3/salle3_obj_bouclier-corbeau.webp') },
  lion: { label: 'Lion', src: asset('salle3/salle3_obj_bouclier-lion.webp') },
  tour: { label: 'Tour', src: asset('salle3/salle3_obj_bouclier-tour.webp') },
  cerf: { label: 'Cerf', src: asset('salle3/salle3_obj_bouclier-cerf.webp') },
};

export const INITIAL_ORDER: readonly ShieldId[] = ['sanglier', 'corbeau', 'lion', 'tour', 'cerf'];
export const SOLVED_SLOTS: readonly ShieldId[] = ['tour', 'lion', 'cerf', 'corbeau'];

export const WALL_SLOTS_PCT: ReadonlyArray<{ cx: number; cy: number; w: number; h: number }> = [
  { cx: 31.6, cy: 44.2, w: 10.1, h: 24.4 },
  { cx: 44.1, cy: 44.3, w: 10.1, h: 24.4 },
  { cx: 55.9, cy: 44.3, w: 10.1, h: 24.4 },
  { cx: 68.5, cy: 44.4, w: 10.1, h: 24.4 },
];

export const CHEST_BOX_PCT: LayerBox = { x: 42.35, y: 59.87, w: 15.26, h: 18.1 };
export const EXIT_ARCH_PCT: LayerBox = { x: 85.2, y: 33.5, w: 12.2, h: 52.5 };

export const SEAL_CHAINS_PCT: ReadonlyArray<{ xTop: number; yTop: number; xBot: number; yBot: number }> = [
  { xTop: 43.4, yTop: 60.4, xBot: 43.2, yBot: 77.6 },
  { xTop: 46.8, yTop: 60.1, xBot: 46.6, yBot: 77.7 },
  { xTop: 53.2, yTop: 60.1, xBot: 53.4, yBot: 77.7 },
  { xTop: 56.6, yTop: 60.4, xBot: 56.8, yBot: 77.6 },
];

export const ROOM3_BOUNDS = {
  leftPct: 16,
  rightPct: 84,
  floorPct: 80,
  pedestalWidthPct: 14.5,
  pedestalFloorPct: 76.5,
} as const;

export const LEVER_POS_PCT = { x: 22.5, y: 55, height: 11.5 } as const;
export const SNAP_MARGIN_X_RATIO = 0.14;
export const SNAP_MARGIN_Y_RATIO = 0.12;

export const DUMMY_CLUE_LINES: readonly string[] = [
  'Si tu tombes sur ce mot, tu cherches sûrement comme moi à ouvrir le coffre du Connétable.',
  "J'ai trouvé un levier caché derrière le heaume, mais il n'actionne rien...",
  'Bonne chance !',
];

export const LOOT_LABELS: Record<string, string> = {
  manivelle: 'Manivelle en bronze (inventaire — servira dans les couloirs)',
  'cle-cachots': 'Clé des cachots (ouvre l’arche en pierre à droite)',
  'registre-rondes': 'Registre des rondes (preuve — disculpe le Connétable)',
};
