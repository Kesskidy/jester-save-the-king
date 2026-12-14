import type { Flag, Hotspot, RoomId, Store } from './types';

export function renderHotspots(root: HTMLElement, room: RoomId, hotspots: Hotspot[], state: Store): void {
  const message = document.createElement('p');
  message.className = 'hotspot-message';
  message.setAttribute('role', 'status');

  for (const hotspot of hotspots) {
    const usedFlag: Flag = `${room}.${hotspot.id}.used`;
    if (hotspot.once && state.get().flags[usedFlag]) continue;

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'hotspot';
    button.setAttribute('aria-label', hotspot.label);
    Object.assign(button.style, {
      left: `${hotspot.x}%`,
      top: `${hotspot.y}%`,
      width: `${hotspot.w}%`,
      height: `${hotspot.h}%`,
      cursor: hotspot.cursor ?? 'pointer',
    });
    button.addEventListener('click', () => {
      if (hotspot.requires && !state.get().inventory.includes(hotspot.requires)) {
        message.textContent = 'Il me manque quelque chose pour ça.';
        return;
      }
      message.textContent = '';
      hotspot.onActivate();
      if (hotspot.once) {
        state.setFlag(usedFlag);
        button.remove();
      }
    });
    root.append(button);
  }
  root.append(message);
}
