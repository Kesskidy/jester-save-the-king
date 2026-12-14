import { ROOM_IDS, type GameState, type Store } from './types';

const STORAGE_KEY = 'escape-chateau-v1';

const initialState = (): GameState => ({
  currentRoom: 'room1',
  visited: [],
  inventory: [],
  evidence: [],
  notebook: [],
  hearts: 3,
  bellRang: false,
  hintsUsed: 0,
  errorsCount: 0,
  flags: {},
});

/** Les champs absents ou du mauvais type reprennent leur valeur par défaut. */
function load(): GameState {
  const base = initialState();
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    const valid = Object.entries(saved ?? {}).filter(([key, value]) => {
      const expected: unknown = base[key as keyof GameState];
      return value !== null && typeof value === typeof expected && Array.isArray(value) === Array.isArray(expected);
    });
    const state: GameState = { ...base, ...Object.fromEntries(valid) };
    return ROOM_IDS.includes(state.currentRoom) ? state : base;
  } catch {
    return base;
  }
}

export function createStore(): Store {
  let current = load();
  const listeners = new Set<(state: Readonly<GameState>) => void>();

  const update = (next: GameState) => {
    current = next;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
    } catch {
      // Stockage bloqué ou plein : la partie continue, sans sauvegarde.
    }
    listeners.forEach((fn) => fn(current));
  };

  return {
    get: () => current,
    set: (patch) => update({ ...current, ...patch }),
    setFlag: (flag) => update({ ...current, flags: { ...current.flags, [flag]: true } }),
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    reset: () => update(initialState()),
  };
}
