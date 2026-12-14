import { ROOM_IDS, type Flag, type GameState, type RoomId, type Store } from './types';

type Loadout = Pick<GameState, 'inventory' | 'evidence' | 'notebook'>;

/** Copie de la matrice `?salle=N` de .agents/rules/04-salles-et-enigmes.md. */
const LOADOUTS: Record<RoomId, Loadout> = {
  room1: { inventory: [], evidence: [], notebook: [] },
  room2: { inventory: [], evidence: ['flacon-vide'], notebook: ['poincon-iii', 'bon-banquet'] },
  room3: {
    inventory: ['plan-table'],
    evidence: ['flacon-vide', 'registre-reserve'],
    notebook: ['poincon-iii', 'plan-table'],
  },
  room4: {
    inventory: ['manivelle'],
    evidence: ['flacon-vide', 'registre-reserve', 'registre-rondes'],
    notebook: ['poincon-iii'],
  },
  room5: {
    inventory: ['manivelle'],
    evidence: ['flacon-vide', 'registre-reserve', 'registre-rondes'],
    notebook: ['poincon-iii', 'message-decode'],
  },
  room6: {
    inventory: [],
    evidence: ['flacon-vide', 'registre-reserve', 'registre-rondes', 'lambeau-bleu', 'livre-comptes'],
    notebook: ['poincon-iii', 'message-decode'],
  },
  room7: {
    inventory: [],
    evidence: [
      'flacon-vide',
      'registre-reserve',
      'registre-rondes',
      'lambeau-bleu',
      'livre-comptes',
      'sceau-or',
      'ordre-requisition',
      'flacon-belladone-2',
    ],
    notebook: [
      'poincon-iii',
      'bon-banquet',
      'recette-hypocras',
      'plan-table',
      'registre-ecrou',
      'message-decode',
      'decret-royal',
    ],
  },
};

/** État attendu à l'entrée de la salle demandée, ou `null` si `?salle=` est absent ou invalide. */
export function debugState(search: string): Partial<GameState> | null {
  const room = ROOM_IDS.find((id) => id === `room${new URLSearchParams(search).get('salle')}`);
  if (!room) return null;
  const previous = ROOM_IDS.slice(0, ROOM_IDS.indexOf(room));
  return {
    ...LOADOUTS[room],
    currentRoom: room,
    visited: [...previous, room],
    flags: Object.fromEntries(previous.map((id): [Flag, boolean] => [`${id}.done`, true])),
  };
}

export function applyDebugParams(state: Store): void {
  const url = new URL(location.href);
  document.documentElement.classList.toggle('debug', url.searchParams.get('debug') === '1');

  const start = debugState(url.search);
  if (!start) return;
  state.reset();
  state.set(start);
  // Sans ça, recharger la page ramènerait toujours au début de la salle N.
  url.searchParams.delete('salle');
  history.replaceState(null, '', url);
}
