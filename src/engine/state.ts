import type { EvidenceId, GameState, ItemId, NotebookEntryId } from './types';

const STORAGE_KEY = 'escape-chateau-v1';

type Listener = (state: Readonly<GameState>) => void;

export function createInitialState(): GameState {
  return {
    currentRoom: 'room1',
    inventory: [],
    evidence: [],
    notebook: [],
    hearts: 3,
    bellRang: false,
    hintsUsed: 0,
    errorsCount: 0,
    flags: {},
  };
}

function loadFromStorage(storageKey: string): GameState {
  const initial = createInitialState();
  if (typeof window === 'undefined' || !window.localStorage) {
    return initial;
  }
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return initial;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return initial;
    const data = parsed as Partial<GameState>;
    return {
      currentRoom: data.currentRoom ?? initial.currentRoom,
      inventory: Array.isArray(data.inventory) ? [...data.inventory] : initial.inventory,
      evidence: Array.isArray(data.evidence) ? [...data.evidence] : initial.evidence,
      notebook: Array.isArray(data.notebook) ? [...data.notebook] : initial.notebook,
      hearts: typeof data.hearts === 'number' ? data.hearts : initial.hearts,
      bellRang: typeof data.bellRang === 'boolean' ? data.bellRang : initial.bellRang,
      hintsUsed: typeof data.hintsUsed === 'number' ? data.hintsUsed : initial.hintsUsed,
      errorsCount: typeof data.errorsCount === 'number' ? data.errorsCount : initial.errorsCount,
      flags:
        typeof data.flags === 'object' && data.flags !== null
          ? { ...data.flags }
          : initial.flags,
    };
  } catch {
    return initial;
  }
}

export interface GameStore {
  get(): Readonly<GameState>;
  set(patch: Partial<GameState>): void;
  reset(initialPatch?: Partial<GameState>): void;
  subscribe(fn: Listener): () => void;
  addItem(id: ItemId): void;
  consumeItem(id: ItemId): boolean;
  combineItems(a: ItemId, b: ItemId, result: ItemId): boolean;
  addEvidence(id: EvidenceId): void;
  addNotebookEntry(id: NotebookEntryId): void;
}

export function createGameStore(storageKey: string = STORAGE_KEY): GameStore {
  let state: GameState = loadFromStorage(storageKey);
  const listeners = new Set<Listener>();

  function persist(): void {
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

  return {
    get(): Readonly<GameState> {
      return state;
    },

    set(patch: Partial<GameState>): void {
      state = {
        ...state,
        ...patch,
        flags: patch.flags ? { ...state.flags, ...patch.flags } : state.flags,
      };
      notify();
    },

    reset(initialPatch?: Partial<GameState>): void {
      state = {
        ...createInitialState(),
        ...initialPatch,
      };
      notify();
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
  };
}

export const gameStore = createGameStore();
