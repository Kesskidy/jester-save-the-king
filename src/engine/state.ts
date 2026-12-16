import { DEFAULT_CANDLE_DURATION_SEC, clampRemainingSeconds } from '../puzzles/candle-timer';
import type { EvidenceId, Flag, GameState, ItemId, NotebookEntryId, RoomId } from './types';

export const STORAGE_KEY = 'escape-chateau-v1';

type Listener = (state: Readonly<GameState>) => void;

const VALID_ROOMS = new Set<RoomId>(['room1', 'room2', 'room3', 'room4', 'room5', 'room6', 'room7']);

function isValidRoom(val: unknown): val is RoomId {
  return typeof val === 'string' && VALID_ROOMS.has(val as RoomId);
}

export function createInitialState(): GameState {
  return {
    currentRoom: 'room1',
    visited: ['room1'],
    inventory: [],
    evidence: [],
    notebook: [],
    hearts: 3,
    bellRang: false,
    remainingSec: DEFAULT_CANDLE_DURATION_SEC,
    hintsUsed: 0,
    paidHintsUsed: 0,
    hintTiers: {},
    errorsCount: 0,
    flags: {},
  };
}

function loadFromStorage(storageKey: string): { state: GameState; fromStorage: boolean } {
  const initial = createInitialState();
  if (typeof window === 'undefined' || !window.localStorage) {
    return { state: initial, fromStorage: false };
  }
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return { state: initial, fromStorage: false };
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return { state: initial, fromStorage: false };
    const data = parsed as Partial<GameState>;
    const currentRoom = isValidRoom(data.currentRoom) ? data.currentRoom : initial.currentRoom;
    const rawVisited = Array.isArray(data.visited) ? data.visited.filter(isValidRoom) : [];
    const visited: RoomId[] = rawVisited.includes(currentRoom)
      ? [...rawVisited]
      : [...rawVisited, currentRoom];
    if (visited.length === 0) visited.push('room1');

    const hintTiers: Partial<Record<string, number>> = {};
    if (typeof data.hintTiers === 'object' && data.hintTiers !== null) {
      for (const [k, v] of Object.entries(data.hintTiers)) {
        if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
          hintTiers[k] = Math.floor(v);
        }
      }
    }

    const flags: Record<string, boolean> = {};
    if (typeof data.flags === 'object' && data.flags !== null) {
      for (const [k, v] of Object.entries(data.flags)) {
        if (typeof v === 'boolean') flags[k] = v;
      }
    }

    return {
      fromStorage: true,
      state: {
        currentRoom,
        visited,
        inventory: Array.isArray(data.inventory) ? [...data.inventory] : initial.inventory,
        evidence: Array.isArray(data.evidence) ? [...data.evidence] : initial.evidence,
        notebook: Array.isArray(data.notebook) ? [...data.notebook] : initial.notebook,
        hearts: typeof data.hearts === 'number' && Number.isFinite(data.hearts) ? data.hearts : initial.hearts,
        bellRang: typeof data.bellRang === 'boolean' ? data.bellRang : initial.bellRang,
        remainingSec:
          typeof data.remainingSec === 'number' && Number.isFinite(data.remainingSec)
            ? clampRemainingSeconds(data.remainingSec, DEFAULT_CANDLE_DURATION_SEC)
            : initial.remainingSec,
        hintsUsed: typeof data.hintsUsed === 'number' && Number.isFinite(data.hintsUsed) ? data.hintsUsed : initial.hintsUsed,
        paidHintsUsed:
          typeof data.paidHintsUsed === 'number' && Number.isFinite(data.paidHintsUsed)
            ? data.paidHintsUsed
            : initial.paidHintsUsed,
        hintTiers,
        errorsCount:
          typeof data.errorsCount === 'number' && Number.isFinite(data.errorsCount)
            ? data.errorsCount
            : initial.errorsCount,
        flags,
      },
    };
  } catch {
    return { state: initial, fromStorage: false };
  }
}

export interface GameStore {
  get(): Readonly<GameState>;
  set(patch: Partial<GameState>): void;
  reset(initialPatch?: Partial<GameState>): void;
  clearSavedGame(): void;
  hasSavedGame(): boolean;
  subscribe(fn: Listener): () => void;
  addItem(id: ItemId): void;
  consumeItem(id: ItemId): boolean;
  combineItems(a: ItemId, b: ItemId, result: ItemId): boolean;
  addEvidence(id: EvidenceId): void;
  addNotebookEntry(id: NotebookEntryId): void;
  setFlag(flag: Flag, value?: boolean): void;
  getFlag(flag: Flag): boolean;
  markVisited(room: RoomId): void;
  recordError(): void;
  recordHint(key: string, nextTier: number, paid: boolean): void;
}

export function createGameStore(storageKey: string = STORAGE_KEY): GameStore {
  const loaded = loadFromStorage(storageKey);
  let state: GameState = loaded.state;
  let persistedOnce = loaded.fromStorage;
  const listeners = new Set<Listener>();

  function persist(): void {
    persistedOnce = true;
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(state));
    } catch {
      // Ignore quota or private-mode errors
    }
  }

  function notify(): void {
    persist();
    for (const fn of listeners) {
      fn(state);
    }
  }

  function hasMeaningfulProgress(): boolean {
    if (!persistedOnce) return false;
    return Boolean(
      state.flags['game.started'] ||
        state.currentRoom !== 'room1' ||
        state.visited.length > 1 ||
        state.inventory.length > 0 ||
        state.evidence.length > 0 ||
        state.notebook.length > 0 ||
        state.hintsUsed > 0 ||
        state.errorsCount > 0 ||
        state.remainingSec < DEFAULT_CANDLE_DURATION_SEC - 1 ||
        Object.keys(state.flags).length > 0,
    );
  }

  return {
    get(): Readonly<GameState> {
      return state;
    },

    set(patch: Partial<GameState>): void {
      state = {
        ...state,
        ...patch,
        flags: patch.flags ? { ...state.flags, ...patch.flags } : state.flags,
        hintTiers: patch.hintTiers ? { ...state.hintTiers, ...patch.hintTiers } : state.hintTiers,
      };
      notify();
    },

    reset(initialPatch?: Partial<GameState>): void {
      const base = createInitialState();
      const nextRoom = initialPatch?.currentRoom ?? base.currentRoom;
      const nextVisited: RoomId[] = initialPatch?.visited
        ? [...initialPatch.visited]
        : nextRoom === 'room1'
          ? ['room1']
          : ['room1', nextRoom];
      state = {
        ...base,
        ...initialPatch,
        visited: nextVisited,
        flags: initialPatch?.flags ? { ...initialPatch.flags } : {},
        hintTiers: initialPatch?.hintTiers ? { ...initialPatch.hintTiers } : {},
      };
      notify();
    },

    clearSavedGame(): void {
      state = createInitialState();
      persistedOnce = false;
      if (typeof window !== 'undefined' && window.localStorage) {
        try {
          window.localStorage.removeItem(storageKey);
        } catch {
          // Ignore storage errors
        }
      }
      for (const fn of listeners) {
        fn(state);
      }
    },

    hasSavedGame(): boolean {
      return hasMeaningfulProgress();
    },

    subscribe(fn: Listener): () => void {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },

    addItem(id: ItemId): void {
      if (state.inventory.includes(id)) return;
      state = { ...state, inventory: [...state.inventory, id] };
      notify();
    },

    consumeItem(id: ItemId): boolean {
      if (!state.inventory.includes(id)) return false;
      state = { ...state, inventory: state.inventory.filter((item) => item !== id) };
      notify();
      return true;
    },

    combineItems(a: ItemId, b: ItemId, result: ItemId): boolean {
      if (!state.inventory.includes(a) || !state.inventory.includes(b)) return false;
      const next = state.inventory.filter((item) => item !== a && item !== b);
      if (!next.includes(result)) next.push(result);
      state = { ...state, inventory: next };
      notify();
      return true;
    },

    addEvidence(id: EvidenceId): void {
      if (state.evidence.includes(id)) return;
      state = { ...state, evidence: [...state.evidence, id] };
      notify();
    },

    addNotebookEntry(id: NotebookEntryId): void {
      if (state.notebook.includes(id)) return;
      state = { ...state, notebook: [...state.notebook, id] };
      notify();
    },

    setFlag(flag: Flag, value = true): void {
      if (state.flags[flag] === value) return;
      state = { ...state, flags: { ...state.flags, [flag]: value } };
      notify();
    },

    getFlag(flag: Flag): boolean {
      return state.flags[flag] === true;
    },

    markVisited(room: RoomId): void {
      if (state.visited.includes(room)) return;
      state = { ...state, visited: [...state.visited, room] };
      notify();
    },

    recordError(): void {
      state = { ...state, errorsCount: state.errorsCount + 1 };
      notify();
    },

    recordHint(key: string, nextTier: number, paid: boolean): void {
      state = {
        ...state,
        hintsUsed: state.hintsUsed + 1,
        paidHintsUsed: state.paidHintsUsed + (paid ? 1 : 0),
        hintTiers: { ...state.hintTiers, [key]: nextTier },
      };
      notify();
    },
  };
}

export const gameStore = createGameStore();
