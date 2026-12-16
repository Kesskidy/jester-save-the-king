import type { PouchEntryId } from '../../engine/pouch';
import { createGameStore } from '../../engine/state';
import type { EvidenceId, ItemId, LabDemo } from '../../engine/types';
import {
  isEvidenceId,
  ITEM_VISUALS,
  mountPouchInventory,
  type PouchInventoryHandle,
} from '../../ui/pouch-inventory';

const ALL_TOOL_IDS: readonly ItemId[] = [
  'tige-fer',
  'crochet',
  'tige-crochet',
  'cle-couloir',
  'plan-table',
  'cle-cachots',
  'manivelle',
  'crane-bois',
  'chapeau-garde',
  'marionnette',
  'billet-chiffre',
];

const ALL_EVIDENCE_IDS: readonly EvidenceId[] = [
  'flacon-vide',
  'registre-reserve',
  'registre-rondes',
  'lambeau-bleu',
  'livre-comptes',
  'sceau-or',
  'ordre-requisition',
  'flacon-belladone-2',
];

export function createPouchCraftDemo(): LabDemo {
  const store = createGameStore('lab-pouch-craft-v1');
  let handle: PouchInventoryHandle | null = null;
  let rootEl: HTMLElement | null = null;
  let unsub: (() => void) | null = null;

  function seedItems(): void {
    store.reset({
      inventory: ['tige-fer', 'crochet', 'plan-table', 'crane-bois', 'chapeau-garde', 'manivelle'],
      evidence: ['flacon-vide', 'registre-reserve'],
    });
  }

  function toggleEntry(id: PouchEntryId): void {
    const s = store.get();
    if (isEvidenceId(id)) {
      if (s.evidence.includes(id)) {
        store.set({ evidence: s.evidence.filter((e) => e !== id) });
      } else {
        store.addEvidence(id);
      }
    } else if (s.inventory.includes(id)) {
      store.consumeItem(id);
    } else {
      store.addItem(id);
    }
  }

  function mount(root: HTMLElement): void {
    rootEl = root;
    const initial = store.get();
    if (initial.inventory.length === 0 && initial.evidence.length === 0) {
      seedItems();
    }

    const renderChip = (id: PouchEntryId): string => {
      const meta = ITEM_VISUALS[id];
      return `<button type="button" class="lab-btn pouch-chip${meta.isEvidence ? ' is-evidence' : ''}" data-toggle-entry="${id}" title="${meta.label}">${meta.shortLabel}</button>`;
    };

    root.innerHTML = `
      <div class="lab-hud">
        <span><strong>Bourse & Main (Inventaire RP)</strong> <small>Glisse dans la main : 1 clic = inspecter · 2 objets = assembler</small></span>
        <div class="lab-hud-actions">
          <button type="button" class="lab-btn" data-action="clear">Vider</button>
          <button type="button" class="lab-btn" data-action="reset">Reset</button>
        </div>
      </div>
      <div class="pouch-lab-picker" data-slot="picker">
        <span class="pouch-picker-group">Outils :</span>
        ${ALL_TOOL_IDS.map(renderChip).join('')}
        <span class="pouch-picker-group">Preuves :</span>
        ${ALL_EVIDENCE_IDS.map(renderChip).join('')}
      </div>
      <div class="lab-body" data-slot="mount-host" style="position:relative;background:#0b0d11;"></div>
    `;

    const host = root.querySelector<HTMLElement>('[data-slot="mount-host"]');
    const picker = root.querySelector<HTMLElement>('[data-slot="picker"]');
    if (!host) return;

    function syncPicker(): void {
      if (!picker) return;
      const s = store.get();
      const present = new Set<PouchEntryId>([...s.inventory, ...s.evidence]);
      picker.querySelectorAll<HTMLButtonElement>('[data-toggle-entry]').forEach((btn) => {
        const id = btn.dataset.toggleEntry as PouchEntryId | undefined;
        if (!id) return;
        btn.classList.toggle('is-primary', present.has(id));
      });
    }

    handle = mountPouchInventory(host, { store });
    unsub = store.subscribe(syncPicker);
    syncPicker();

    picker?.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-toggle-entry]');
      const id = btn?.dataset.toggleEntry as PouchEntryId | undefined;
      if (id) toggleEntry(id);
    });

    root.querySelector<HTMLButtonElement>('[data-action="clear"]')?.addEventListener('click', () => {
      store.reset({ inventory: [], evidence: [] });
    });

    root.querySelector<HTMLButtonElement>('[data-action="reset"]')?.addEventListener('click', () => {
      seedItems();
    });
  }

  function unmount(): void {
    unsub?.();
    unsub = null;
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
