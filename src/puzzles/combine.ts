// Assemblage de deux objets d'inventaire (logique pure). Les deux objets sont consommés, le résultat les remplace.
import type { ItemId } from '../engine/types';

const RECIPES: ReadonlyArray<readonly [ItemId, ItemId, ItemId]> = [
  ['tige-fer', 'crochet', 'tige-crochet'], // salle 1 : la tige de fer + le crochet du coffret
  ['crane-bois', 'chapeau-garde', 'marionnette'], // salle 4 : le chapeau sur le crâne
];

/** Objet obtenu en assemblant a et b (dans n'importe quel ordre), ou null si ça ne s'assemble pas. */
export function combineItems(a: ItemId, b: ItemId): ItemId | null {
  for (const [x, y, out] of RECIPES) {
    if ((a === x && b === y) || (a === y && b === x)) return out;
  }
  return null;
}
