import { renderHotspots } from '../engine/hotspots';
import { ROOM_IDS, type GameContext, type Hotspot, type RoomId } from '../engine/types';

export interface PlaceholderData {
  title: string;
  hotspots: Omit<Hotspot, 'onActivate'>[];
}

/** Salle vide provisoire : ce fichier disparaît quand les 7 salles sont codées. */
export function mountPlaceholder(root: HTMLElement, ctx: GameContext, id: RoomId, data: PlaceholderData): void {
  const title = document.createElement('h1');
  title.className = 'placeholder-title';
  title.textContent = data.title;

  const note = document.createElement('p');
  note.className = 'placeholder-note';
  note.setAttribute('role', 'status');

  const solve = document.createElement('button');
  solve.type = 'button';
  solve.className = 'placeholder-solve';
  solve.textContent = 'Énigme résolue (debug)';
  solve.addEventListener('click', () => {
    ctx.state.setFlag(`${id}.done`);
    const next = ROOM_IDS[ROOM_IDS.indexOf(id) + 1];
    if (next) void ctx.goTo(next);
    else note.textContent = 'Fin de la partie (écran de fin à venir).';
  });

  root.append(title, note);
  const hotspots = data.hotspots.map((hotspot) => ({
    ...hotspot,
    onActivate: () => {
      note.textContent = `${hotspot.label} : à venir.`;
    },
  }));
  renderHotspots(root, id, hotspots, ctx.state);
  root.append(solve);
}
