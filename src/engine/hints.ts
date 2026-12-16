import type { RoomId } from './types';

export type HintKey = RoomId | 'room7:pirouette' | 'room7:verdict';

/** Coût des 3 paliers d'indice (s) : gratuit, −20 s, −40 s (GDD §2). */
export const HINT_COSTS = [0, 20, 40] as const;

export const RAT_HINTS_BANK: Readonly<Record<HintKey, readonly [string, string, string]>> = {
  room1: [
    'Fouille un peu derrière le torchon, et jette un œil à la tige de fer près de l’âtre.',
    'Le bon du banquet est caché derrière le torchon. Ouvre le coffret pour le crochet, puis assemble-le avec la tige dans ta bourse.',
    'Associe chaque épice du bon (cannelle, girofle, gingembre) au symbole sous le couvercle de son bocal pour régler les 3 bagues.',
  ],
  room2: [
    'Surveille le dos du chef : cache-toi derrière le tonneau (ou Espace) dès que son alerte apparaît.',
    'Seule la recette de l’hypocras compte, avec l’annotation rageuse du chef dans la marge.',
    'Convertis les temps avec l’affiche murale (Ave = 30 s, Pater = 1 min, Miserere = 4 min) et classe les numéros dans l’ordre indiqué.',
  ],
  room3: [
    'Le plan de table rangé dans ta bourse est la clé : ouvre-la et relis-le attentivement.',
    'Commence par la Tour : elle n’a que deux places possibles. Et pense à bousculer le heaume pour trouver le levier.',
    'Le Cerf est forcément en position 3 : accroche Tour, Lion, Cerf, Corbeau dans cet ordre (laisse le Sanglier au sol) puis tire le levier.',
  ],
  room4: [
    'Ramasse le crâne et le chapeau pour assembler la marionnette dans ta bourse, puis regarde sous le flacon de la salle 1.',
    'Bouscule le tonneau pour trouver la roue en laiton, puis compare le poinçon ☽ III aux lunes gravées sur le mur du fond.',
    'Applique les trois passes dans l’ordre du cycle lunaire : croissant ↺ −3, demi-lune ↻ +5, pleine lune ↺ −9.',
  ],
  room5: [
    'Frappe le mur autour des portraits : quelque chose sonne creux derrière eux.',
    'Relis ton billet déchiffré dans ta bourse : chaque vers désigne un des cinq portraits.',
    'Clique dans cet ordre précis : Roi (coupe pleine) → Reine (bague d’argent) → Prince (épée nue), puis utilise ta manivelle.',
  ],
  room6: [
    'Le Chambellan rogne l’or du trésor avant l’audit de demain : trois de ces pièces sont fourrées au plomb, donc plus légères.',
    'Pèse les pièces deux par deux : dans une paire qui penche, la plus légère est fausse. Attention, le mécanisme se bloque après cinq pesées.',
    'Une paire à l’équilibre cache deux vraies ou deux fausses. Glisse les trois légères dans le coffret : la plaque VII · IV · IX donne le code 7 – 4 – 9.',
  ],
  room7: [
    'Chacun des trois serviteurs a un alibi écrit dans ta bourse.',
    'Cuisine → registre de la réserve ; remparts → registre des rondes ; carafe → ordre de réquisition.',
    'Disculpe Queux, Connétable et Échanson d’abord, puis présente le lambeau bleu, le livre de comptes et le sceau d’or contre le Chambellan.',
  ],
  'room7:pirouette': [
    'Clique (ou appuie sur Espace) quand l’aiguille est dans la bande verte. Elle s’arrête net là où tu as cliqué.',
    'Pas besoin de viser le centre : toute la bande verte compte.',
    'Attends que l’aiguille entre dans le vert par la gauche, puis clique aussitôt.',
  ],
  'room7:verdict': [
    'Chacun des trois serviteurs a un alibi écrit dans ta bourse.',
    'Cuisine → registre de la réserve ; remparts → registre des rondes ; carafe → ordre de réquisition.',
    'Disculpe Queux, Connétable et Échanson d’abord, puis présente le lambeau bleu, le livre de comptes et le sceau d’or contre le Chambellan.',
  ],
};

export interface HintResult {
  key: HintKey;
  /** Palier affiché (0, 1 ou 2 → 1/3, 2/3, 3/3) */
  tier: number;
  /** Pénalité en secondes (0 si gratuit ou déjà consulté) */
  costSec: number;
  /** True si cet appel consomme un nouveau palier payant */
  isNewPaid: boolean;
  /** Prochain palier à mémoriser dans state.hintTiers[key] (0..3) */
  nextStoredCount: number;
  text: string;
}

export function resolveHintKey(raw: string): HintKey {
  if (raw in RAT_HINTS_BANK) return raw as HintKey;
  return 'room1';
}

/**
 * Calcule l'indice à afficher pour une énigme donnée en fonction du nombre de paliers déjà révélés (0..3).
 * Si les 3 paliers ont déjà été révélés, réaffiche gratuitement le palier 3 sans repayer la pénalité.
 */
export function computeNextHint(rawKey: string, revealedCount: number): HintResult {
  const key = resolveHintKey(rawKey);
  const bank = RAT_HINTS_BANK[key];
  const safeCount = Math.max(0, Math.min(bank.length, Math.floor(revealedCount)));

  if (safeCount >= bank.length) {
    return {
      key,
      tier: bank.length - 1,
      costSec: 0,
      isNewPaid: false,
      nextStoredCount: bank.length,
      text: bank[bank.length - 1]!,
    };
  }

  const costSec = HINT_COSTS[safeCount] ?? 0;
  return {
    key,
    tier: safeCount,
    costSec,
    isNewPaid: costSec > 0,
    nextStoredCount: safeCount + 1,
    text: bank[safeCount]!,
  };
}
