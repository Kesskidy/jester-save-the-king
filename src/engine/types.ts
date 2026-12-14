export type RoomId =
  | 'room1'
  | 'room2'
  | 'room3'
  | 'room4'
  | 'room5'
  | 'room6'
  | 'room7';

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

export interface GameState {
  currentRoom: RoomId;
  inventory: ItemId[];
  evidence: EvidenceId[];
  notebook: NotebookEntryId[];
  hearts: number;
  bellRang: boolean;
  hintsUsed: number;
  errorsCount: number;
  flags: Record<string, boolean>;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface LabDemo {
  id: string;
  label: string;
  roomTag: string;
  mount(root: HTMLElement): void;
  unmount(): void;
}
