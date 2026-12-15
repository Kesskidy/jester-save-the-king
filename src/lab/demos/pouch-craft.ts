import { createGameStore } from '../../engine/state';
import type { LabDemo } from '../../engine/types';
import { mountPouchInventory, type PouchInventoryHandle } from '../../ui/pouch-inventory';

export function createPouchCraftDemo(): LabDemo {
  const store = createGameStore('lab-pouch-craft-v1');
  let handle: PouchInventoryHandle | null = null;
  let rootEl: HTMLElement | null = null;

  function seedItems(): void {
    store.reset({
      inventory: ['tige-fer', 'crochet', 'crane-bois', 'chapeau-garde', 'cle-couloir', 'manivelle'],
      evidence: ['flacon-vide'],
    });
  }

  function mount(root: HTMLElement): void {
    rootEl = root;
    if (store.get().inventory.length === 0) {
      seedItems();
    }

    root.innerHTML = `
      <div class="lab-hud">
        <span><strong>Bourse & Main (Inventaire RP)</strong></span>
        <div class="lab-hud-actions">
          <button type="button" class="lab-btn" data-action="reset">Reset</button>
        </div>
      </div>
      <div class="lab-body" data-slot="mount-host" style="position:relative;background:#0b0d11;"></div>
    `;

    const host = root.querySelector<HTMLElement>('[data-slot="mount-host"]');
    if (!host) return;

    handle = mountPouchInventory(host, { store });

    root.querySelector<HTMLButtonElement>('[data-action="reset"]')?.addEventListener('click', () => {
      seedItems();
    });
  }

  function unmount(): void {
    handle?.destroy();
    handle = null;
    if (rootEl) {
      rootEl.innerHTML = '';
      rootEl = null;
    }
  }

  return {
    id: 'pouch-craft',
    label: 'Bourse & Craft (HUD)',
    roomTag: 'HUD',
    mount,
    unmount,
  };
}
