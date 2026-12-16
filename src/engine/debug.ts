import { DEFAULT_CANDLE_DURATION_SEC } from '../puzzles/candle-timer';
import { ROOM_ORDER, type GameState, type RoomId } from './types';

export interface BootParams {
  lab: boolean;
  demo: string | null;
  salle: RoomId | null;
  debug: boolean;
}

export function parseRoomParam(raw: string | null): RoomId | null {
  if (!raw) return null;
  const trimmed = raw.trim().toLowerCase();
  const num = Number(trimmed);
  if (Number.isInteger(num) && num >= 1 && num <= 7) {
    return `room${num}` as RoomId;
  }
  if (/^room[1-7]$/.test(trimmed)) {
    return trimmed as RoomId;
  }
  return null;
}

export function parseBootParams(search: string): BootParams {
  const params = new URLSearchParams(search);
  const labRaw = params.get('lab');
  const demoRaw = params.get('demo');
  const debugRaw = params.get('debug');
  const salle = parseRoomParam(params.get('salle'));

  const lab = labRaw === '1' || labRaw === 'true' || Boolean(demoRaw);
  const debug = debugRaw === '1' || debugRaw === 'true';

  return {
    lab,
    demo: demoRaw ? demoRaw.trim() : null,
    salle,
    debug,
  };
}

/**
 * Matrice de raccourci `?salle=N` (cf. `.agents/rules/04-salles-et-enigmes.md`) :
 * retourne l'état exact attendu à l'entrée de la salle N.
 */
export function getRoomDebugPreset(roomId: RoomId): Partial<GameState> {
  const idx = ROOM_ORDER.indexOf(roomId);
  const visited = ROOM_ORDER.slice(0, Math.max(1, idx + 1));

  switch (roomId) {
    case 'room1':
      return {
        currentRoom: 'room1',
        visited: ['room1'],
        inventory: [],
        evidence: [],
        notebook: [],
        remainingSec: DEFAULT_CANDLE_DURATION_SEC,
        flags: { 'game.started': true },
      };
    case 'room2':
      return {
        currentRoom: 'room2',
        visited,
        inventory: [],
        evidence: ['flacon-vide'],
        notebook: ['poincon-iii', 'bon-banquet'],
        remainingSec: DEFAULT_CANDLE_DURATION_SEC - 180,
        flags: { 'game.started': true, 'room1.doorOpen': true },
      };
    case 'room3':
      return {
        currentRoom: 'room3',
        visited,
        inventory: ['plan-table'],
        evidence: ['flacon-vide', 'registre-reserve'],
        notebook: ['poincon-iii', 'plan-table'],
        remainingSec: DEFAULT_CANDLE_DURATION_SEC - 420,
        flags: { 'game.started': true },
      };
    case 'room4':
      return {
        currentRoom: 'room4',
        visited,
        inventory: ['manivelle'],
        evidence: ['flacon-vide', 'registre-reserve', 'registre-rondes'],
        notebook: ['poincon-iii'],
        remainingSec: DEFAULT_CANDLE_DURATION_SEC - 660,
        flags: { 'game.started': true },
      };
    case 'room5':
      return {
        currentRoom: 'room5',
        visited,
        inventory: ['manivelle', 'billet-chiffre'],
        evidence: ['flacon-vide', 'registre-reserve', 'registre-rondes'],
        notebook: ['poincon-iii', 'message-decode'],
        remainingSec: DEFAULT_CANDLE_DURATION_SEC - 900,
        flags: { 'game.started': true },
      };
    case 'room6':
      return {
        currentRoom: 'room6',
        visited,
        inventory: [],
        evidence: ['flacon-vide', 'registre-reserve', 'registre-rondes', 'lambeau-bleu', 'livre-comptes'],
        notebook: ['poincon-iii', 'message-decode'],
        remainingSec: DEFAULT_CANDLE_DURATION_SEC - 1080,
        flags: { 'game.started': true },
      };
    case 'room7':
      return {
        currentRoom: 'room7',
        visited,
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
        notebook: ['poincon-iii', 'bon-banquet', 'recette-hypocras', 'plan-table', 'registre-ecrou', 'message-decode', 'decret-royal'],
        remainingSec: 8 * 60,
        flags: { 'game.started': true },
      };
  }
}
