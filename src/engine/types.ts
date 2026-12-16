import type { PouchEntryId } from './pouch';
import type { GameStore } from './state';
import type { AudioManager } from './audio';
import type { GameHudHandle } from '../ui/game-hud';

export type RoomId =
  | 'room1'
  | 'room2'
  | 'room3'
  | 'room4'
  | 'room5'
  | 'room6'
  | 'room7';

export const ROOM_ORDER: readonly RoomId[] = [
  'room1',
  'room2',
  'room3',
  'room4',
  'room5',
  'room6',
  'room7',
];

/** Objets consommables de l'inventaire (retirés après une seule utilisation) */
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

/** Preuves non consommables, présentées au verdict final (salle 7) */
export type EvidenceId =
  | 'flacon-vide'
  | 'registre-reserve'
  | 'registre-rondes'
  | 'lambeau-bleu'
  | 'livre-comptes'
  | 'sceau-or'
  | 'ordre-requisition'
  | 'flacon-belladone-2';

/** Notes et documents enregistrés dans le carnet du Bouffon */
export type NotebookEntryId =
  | 'poincon-iii'
  | 'bon-banquet'
  | 'recette-hypocras'
  | 'plan-table'
  | 'registre-ecrou'
  | 'message-decode'
  | 'decret-royal';

export type ShieldId = 'lion' | 'cerf' | 'tour' | 'corbeau' | 'sanglier';

export type Flag = `${RoomId}.${string}` | `game.${string}`;

export interface LayerBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface GameState {
  currentRoom: RoomId;
  visited: RoomId[];
  inventory: ItemId[];
  evidence: EvidenceId[];
  notebook: NotebookEntryId[];
  hearts: number;
  bellRang: boolean;
  remainingSec: number;
  hintsUsed: number;
  paidHintsUsed: number;
  hintTiers: Partial<Record<string, number>>;
  errorsCount: number;
  flags: Record<string, boolean>;
}

export interface Point2D {
  x: number;
  y: number;
}

export type TransitionOptions =
  | { kind: 'fade'; durationMs?: number }
  | { kind: 'instant' }
  | { kind: 'from-black'; durationMs?: number }
  | { kind: 'narrative'; title: string; subtitle?: string; holdMs?: number };

export type HudMode = 'hidden' | 'welcome' | 'video' | 'playing' | 'ending';

export type ToastTone = 'neutral' | 'ok' | 'err';

export interface RoomHudHooks {
  canOpenOverlays?: () => boolean;
  onBeforeOpenOverlay?: () => void;
  onOverlayChange?: (open: boolean) => void;
  onCraft?: (a: ItemId, b: ItemId, result: ItemId) => void;
  onInspect?: (id: PouchEntryId) => void;
  /** Clé d'énigme courante pour l'indice du rat (défaut : currentRoom) */
  getHintKey?: () => string;
}

export interface GameContext {
  readonly stage: HTMLElement;
  readonly store: GameStore;
  readonly hud: GameHudHandle;
  readonly audio: AudioManager;
  readonly debug: boolean;
  goTo(roomId: RoomId, options?: TransitionOptions): Promise<void>;
  /** Ouvre le générique de fin (depuis l'écran de victoire en salle 7) */
  openCredits(): void;
  /** Relance uniquement la salle 7 (depuis un écran de défaite en salle 7) */
  retryRoom7(): Promise<void>;
  /** Réinitialise la sauvegarde et revient à l'écran d'accueil */
  restartGame(): void;
}

export interface RoomModule {
  id: RoomId;
  mount(root: HTMLElement, ctx: GameContext): void | Promise<void>;
  unmount(): void;
}

export interface LabDemo {
  id: string;
  label: string;
  roomTag: string;
  mount(root: HTMLElement): void;
  unmount(): void;
}
