import { animate } from 'animejs';
import { duration } from './motion';
import { ROOM_IDS, type GameContext, type RoomId, type RoomModule, type Store } from './types';

const LOADERS: Record<RoomId, () => Promise<{ room: RoomModule }>> = {
  room1: () => import('../rooms/room1-office'),
  room2: () => import('../rooms/room2-kitchen'),
  room3: () => import('../rooms/room3-armory'),
  room4: () => import('../rooms/room4-dungeon'),
  room5: () => import('../rooms/room5-corridors'),
  room6: () => import('../rooms/room6-cabinet'),
  room7: () => import('../rooms/room7-finale'),
};

const FADE_MS = 400;

const neighbour = (room: RoomId, offset: 1 | -1): RoomId | undefined => ROOM_IDS[ROOM_IDS.indexOf(room) + offset];

/** Construit la scène 16:9 dans `app` et renvoie le contexte donné aux salles. */
export function createScenes(app: HTMLElement, state: Store): GameContext {
  const stage = document.createElement('main');
  stage.className = 'stage';
  const error = document.createElement('p');
  error.className = 'stage-error';
  error.setAttribute('role', 'alert');
  const nav = document.createElement('nav');
  nav.className = 'room-nav';
  nav.setAttribute('aria-label', 'Salles déjà visitées');
  stage.append(nav, error);
  app.replaceChildren(stage);

  let active: { room: RoomModule; root: HTMLElement } | null = null;
  let busy = false;

  const renderNav = (current: RoomId) => {
    const links = [
      { target: neighbour(current, -1), label: '← Salle précédente' },
      { target: neighbour(current, 1), label: 'Salle suivante →' },
    ];
    nav.replaceChildren();
    for (const { target, label } of links) {
      if (!target || !state.get().visited.includes(target)) continue;
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.addEventListener('click', () => void goTo(target));
      nav.append(button);
    }
  };

  async function goTo(id: RoomId): Promise<void> {
    if (busy) return;
    busy = true;
    stage.inert = true;
    error.textContent = '';
    try {
      // Chargée avant de quitter la salle : en cas d'échec réseau, le joueur reste où il est.
      const { room } = await LOADERS[id]();

      if (active) {
        await animate(active.root, { opacity: 0, duration: duration(FADE_MS), ease: 'outQuad' });
        active.room.unmount();
        active.root.remove();
        active = null;
      }

      const root = document.createElement('section');
      root.className = `room ${id}`;
      root.tabIndex = -1;
      root.style.opacity = '0';
      stage.prepend(root);
      active = { room, root };

      const { visited } = state.get();
      state.set({ currentRoom: id, visited: visited.includes(id) ? visited : [...visited, id] });
      await room.mount(root, ctx);
      renderNav(id);
      await animate(root, { opacity: 1, duration: duration(FADE_MS), ease: 'outQuad' });

      const next = neighbour(id, 1);
      // Simple préchargement : un échec ici sera signalé au vrai changement de salle.
      if (next) LOADERS[next]().catch(() => {});
    } catch (cause) {
      console.error(cause);
      error.textContent = 'La salle n’a pas pu s’ouvrir. Réessaie, ou recharge la page.';
    } finally {
      busy = false;
      stage.inert = false;
      active?.root.focus({ preventScroll: true });
    }
  }

  const ctx: GameContext = { state, goTo };
  return ctx;
}
