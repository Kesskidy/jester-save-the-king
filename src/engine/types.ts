export const ROOM_IDS = ['room1', 'room2', 'room3', 'room4', 'room5', 'room6', 'room7'] as const;
export type RoomId = (typeof ROOM_IDS)[number];

/** Objets consommables : une seule utilisation. */
export type ItemId =
  | 'tige-fer'
  | 'crochet'
  | 'tige-crochet'
  | 'cle-couloir'
  | 'plan-table'
  | 'cle-cachots'
  | 'manivelle'
  | 'crane-bois'
  | 'chapeau-garde'
  | 'marionnette'
  | 'billet-chiffre';

/** Preuves : jamais consommées, présentées au verdict. */
export type EvidenceId =
  | 'flacon-vide'
  | 'registre-reserve'
  | 'registre-rondes'
  | 'lambeau-bleu'
  | 'livre-comptes'
  | 'sceau-or'
  | 'ordre-requisition'
  | 'flacon-belladone-2';

export type NotebookEntryId =
  | 'poincon-iii'
  | 'bon-banquet'
  | 'recette-hypocras'
  | 'plan-table'
  | 'registre-ecrou'
  | 'message-decode'
  | 'decret-royal';

/** Drapeau de progression. `roomX.done` = salle terminée. */
export type Flag = `${RoomId}.${string}`;

export interface GameState {
  currentRoom: RoomId;
  visited: RoomId[];
  inventory: ItemId[];
  evidence: EvidenceId[];
  notebook: NotebookEntryId[];
  hearts: number;
  bellRang: boolean;
  hintsUsed: number;
  errorsCount: number;
  flags: Partial<Record<Flag, boolean>>;
}

export interface Store {
  get(): Readonly<GameState>;
  set(patch: Partial<GameState>): void;
  setFlag(flag: Flag): void;
  /** Renvoie la fonction de désabonnement. */
  subscribe(fn: (state: Readonly<GameState>) => void): () => void;
  reset(): void;
}

export interface Hotspot {
  id: string;
  label: string;
  /** Position et taille en % de la scène. */
  x: number;
  y: number;
  w: number;
  h: number;
  cursor?: string;
  /** Objet à posséder. Le hotspot ne le consomme pas : c'est à `onActivate` de le faire. */
  requires?: ItemId;
  /** Disparaît après usage, y compris quand on revient dans la salle. */
  once?: boolean;
  onActivate(): void;
}

// À compléter avec inventory, notebook, hints, audio et timer quand ces modules existent.
export interface GameContext {
  state: Store;
  goTo(room: RoomId): Promise<void>;
}

export interface RoomModule {
  id: RoomId;
  mount(root: HTMLElement, ctx: GameContext): void | Promise<void>;
  /** Arrête les timers, animations, sons et écouteurs globaux. Le DOM de la salle est retiré par le moteur. */
  unmount(): void;
}
