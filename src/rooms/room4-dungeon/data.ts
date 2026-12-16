import type { ItemId, LayerBox } from '../../engine/types';
export {
  AFTER_LINE,
  APOTHECARY_DIALOGUE,
  RIDDLE,
  SPEAKER_NAMES,
  SULK_LINES,
  type ApoMood,
  type DialogueNode,
  type DialogueNodeId,
  type Speaker,
} from './dialogue';

export const ROOM4_LAYOUT = {
  apothicaire: { x: 39.49, y: 32.68, w: 14.37, h: 42.16 },
  barreaux: { x: 33.01, y: 15.62, w: 34.15, h: 65.23 },
  registre: { x: 23.57, y: 35.23, w: 7.9, h: 19.35 },
  tonneau: { x: 73.38, y: 66.54, w: 11.51, h: 21.9 },
  crane: { x: 19.8, y: 65, w: 6.5, h: 10 },
  roueSol: { x: 66.2, y: 78.5, w: 6.6, h: 11.7 },
  lunes: { x: 50.2, y: 36.5, w: 12.2, h: 16.5 },
  graffiti: { x: 90.8, y: 54.5, w: 7.2, h: 11.5 },
  billet: { x: 48.2, y: 77.2, w: 5.8, h: 8.2 },
  exitStairs: { x: 1.2, y: 8.5, w: 16.5, h: 68.5 },
} satisfies Record<string, LayerBox>;

export const ITEM_LABELS: Partial<Record<ItemId, string>> = {
  'crane-bois': 'Crâne en bois',
  'chapeau-garde': 'Vieux chapeau de garde',
  marionnette: 'Marionnette',
  'billet-chiffre': 'Billet chiffré',
};

export const LAUGH_MILESTONES: ReadonlyArray<{ at: number; text: string }> = [
  { at: 0.24, text: 'Pff…' },
  { at: 0.52, text: 'Hé… hé !' },
  { at: 0.78, text: 'Ha ha !' },
];
