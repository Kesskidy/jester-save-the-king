import { asset } from './assets';
import { ROOM_ORDER, type RoomId, type RoomModule } from './types';

export type RoomLoader = () => Promise<RoomModule>;

export const ROOM_LOADERS: Readonly<Record<RoomId, RoomLoader>> = {
  room1: async () => (await import('../rooms/room1-office')).room1,
  room2: async () => (await import('../rooms/room2-kitchen')).room2,
  room3: async () => (await import('../rooms/room3-armory')).room3,
  room4: async () => (await import('../rooms/room4-dungeon')).room4,
  room5: async () => (await import('../rooms/room5-corridor')).room5,
  room6: async () => (await import('../rooms/room6-cabinet')).room6,
  room7: async () => (await import('../rooms/room7-finale')).room7,
};

const ROOM_PRELOAD_IMAGES: Readonly<Record<RoomId, readonly string[]>> = {
  room1: [
    'salle1/salle1_fond.webp',
    'salle1/salle1_obj_porte.webp',
    'salle1/salle1_obj_coffret.webp',
    'salle1/salle1_obj_flacon.webp',
    'salle1/salle1_obj_torchon.webp',
    'salle1/salle1_obj_bougeoir.webp',
  ],
  room2: [
    'salle2/salle2_fond.webp',
    'salle2/salle2_obj_meubles.webp',
    'salle2/salle2_obj_tonneau.webp',
    'salle2/salle2_obj_livre.webp',
    'salle2/salle2_obj_coffre.webp',
  ],
  room3: [
    'salle3/salle3_fond.webp',
    'salle3/salle3_obj_coffre-connetable.webp',
    'salle3/salle3_obj_bouclier-lion.webp',
    'salle3/salle3_obj_bouclier-cerf.webp',
    'salle3/salle3_obj_bouclier-tour.webp',
    'salle3/salle3_obj_bouclier-corbeau.webp',
    'salle3/salle3_obj_bouclier-sanglier.webp',
  ],
  room4: [
    'salle4/salle4_fond.webp',
    'salle4/salle4_obj_barreaux.webp',
    'salle4/salle4_perso_apothicaire-prostre.webp',
    'salle4/salle4_obj_tonneau.webp',
  ],
  room5: [
    'salle5/salle5_fond_galerie.webp',
    'salle5/salle5_fg_piliers.webp',
    'salle5/salle5_obj_portrait-roi.webp',
    'salle5/salle5_obj_portrait-reine.webp',
    'salle5/salle5_obj_portrait-prince.webp',
  ],
  room6: [
    'salle6/salle6_fond.webp',
    'salle6/salle6_obj_decret.webp',
    'salle6/salle6_obj_registre-balance.webp',
    'salle6/salle6_obj_coffret.webp',
  ],
  room7: [
    'salle7/salle7_fond.webp',
    'salle7/salle7_obj_tablee.webp',
    'salle7/salle7_perso_roi.webp',
    'salle7/salle7_perso_chambellan.webp',
    'salle7/salle7_perso_connetable.webp',
    'salle7/salle7_perso_echanson.webp',
    'salle7/salle7_perso_bouffon-pirouette.webp',
  ],
};

const preloadedRooms = new Set<RoomId>();

export function getNextRoomId(current: RoomId): RoomId | null {
  const idx = ROOM_ORDER.indexOf(current);
  if (idx < 0 || idx + 1 >= ROOM_ORDER.length) return null;
  return ROOM_ORDER[idx + 1] ?? null;
}

/**
 * Précharge en arrière-plan le chunk JS et les images principales d'une salle.
 */
export function preloadRoom(roomId: RoomId): void {
  if (preloadedRooms.has(roomId)) return;
  preloadedRooms.add(roomId);

  void ROOM_LOADERS[roomId]().catch(() => {
    preloadedRooms.delete(roomId);
  });

  if (typeof Image === 'undefined') return;
  for (const rel of ROOM_PRELOAD_IMAGES[roomId]) {
    const img = new Image();
    img.decoding = 'async';
    img.src = asset(rel);
    if (typeof img.decode === 'function') {
      void img.decode().catch(() => undefined);
    }
  }
}
