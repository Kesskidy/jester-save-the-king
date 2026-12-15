import { animate } from 'animejs';
import { makeDraggable, type DraggableHandle } from '../../engine/drag';
import { motionDuration } from '../../engine/motion';
import { createGameStore } from '../../engine/state';
import type { EvidenceId, ItemId, LabDemo } from '../../engine/types';

const ITEM_LABELS: Record<ItemId, string> = {
  'tige-fer': 'Tige de fer',
  crochet: 'Crochet',
  'tige-crochet': 'Tige + Crochet',
  'cle-couloir': 'Clé du couloir',
  'plan-table': 'Plan de table',
  'cle-cachots': 'Clé des cachots',
  manivelle: 'Manivelle',
  'crane-bois': 'Crâne en bois',
  'chapeau-garde': 'Chapeau de garde',
  marionnette: 'Marionnette',
  'billet-chiffre': 'Billet chiffré',
};

const EVIDENCE_LABELS: Record<EvidenceId, string> = {
  'flacon-vide': 'Flacon vide (S1)',
  'registre-reserve': 'Registre réserve (S2)',
  'registre-rondes': 'Registre rondes (S3)',
  'lambeau-bleu': 'Lambeau bleu (S5)',
  'livre-comptes': 'Livre comptes (S5)',
  'sceau-or': 'Sceau or (S6)',
  'ordre-requisition': 'Ordre réquisition (S6)',
  'flacon-belladone-2': '2e flacon belladone (S6)',
};

const RECIPES: ReadonlyArray<{ a: ItemId; b: ItemId; result: ItemId }> = [
  { a: 'tige-fer', b: 'crochet', result: 'tige-crochet' },
  { a: 'crane-bois', b: 'chapeau-garde', result: 'marionnette' },
];

export function createInventoryDndDemo(): LabDemo {
  const store = createGameStore('lab-inventory-demo-v1');
  let dragHandles: DraggableHandle[] = [];
  let unsubscribe: (() => void) | null = null;
  let rootEl: HTMLElement | null = null;

  function clearDrags(): void {
    for (const h of dragHandles) h.destroy();
    dragHandles = [];
  }

  function resetDemo(): void {
    store.reset({
      inventory: ['tige-fer', 'crochet', 'crane-bois', 'chapeau-garde'],
      evidence: ['flacon-vide', 'livre-comptes'],
      notebook: ['poincon-iii'],
      flags: { keyFetched: false, doorUnlocked: false, vialInspected: false },
    });
  }

  function mount(root: HTMLElement): void {
    rootEl = root;
    if (store.get().inventory.length === 0 && store.get().evidence.length === 0) {
      resetDemo();
    }

    root.innerHTML = `
      <div class="lab-hud">
        <span><strong>Inventaire, Assemblage & Preuves</strong> — Pointer Events unifiés + persistance localStorage</span>
        <div class="lab-hud-actions">
          <button type="button" class="lab-btn" data-action="reset">Réinitialiser</button>
        </div>
      </div>
      <div class="lab-body" style="display:grid;grid-template-columns:1.3fr 1fr;gap:12px;padding:12px;">
        <div style="display:flex;flex-direction:column;gap:10px;">
          <div class="wire-box" style="flex:1;display:grid;grid-template-columns:1fr 1fr;gap:10px;align-content:start;">
            <div class="wire-box" data-dropzone="under-door" style="min-height:95px;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;">
              <strong>Seuil de porte (S1)</strong>
              <small style="color:var(--muted)">Déposer « Tige + Crochet » → donne Clé du couloir (consommé)</small>
            </div>
            <div class="wire-box" data-dropzone="door-lock" style="min-height:95px;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;">
              <strong>Serrure porte (S1)</strong>
              <small style="color:var(--muted)">Déposer « Clé du couloir » → ouvre la porte (consommé)</small>
            </div>
            <div class="wire-box" data-dropzone="apothecary-check" style="min-height:95px;grid-column:1 / -1;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;">
              <strong>Examen par l'Apothicaire (S4)</strong>
              <small style="color:var(--muted)">Déposer la preuve « Flacon vide » → inspecté mais JAMAIS consommé !</small>
            </div>
          </div>

          <div class="wire-box">
            <div style="font-size:12px;color:var(--muted);margin-bottom:8px;">
              <strong>Inventaire (consommables)</strong> — glisse un objet sur un autre pour assembler (ex: Tige + Crochet, Crâne + Chapeau)
            </div>
            <div data-slot="inventory" style="display:flex;flex-wrap:wrap;gap:8px;min-height:42px;"></div>
          </div>
        </div>

        <div class="wire-box" style="display:flex;flex-direction:column;gap:10px;">
          <div style="font-size:12px;color:var(--muted);">
            <strong>Preuves (non consommables — verdict S7)</strong>
          </div>
          <div data-slot="evidence" style="display:flex;flex-wrap:wrap;gap:8px;"></div>
          <div style="font-size:12px;color:var(--muted);margin-top:8px;">
            <strong>Journal d'état</strong>
          </div>
          <pre data-slot="debug" style="margin:0;flex:1;overflow:auto;font-size:11px;background:#101318;padding:8px;border-radius:4px;border:1px solid var(--border);"></pre>
        </div>
      </div>
      <div class="lab-status" data-slot="status">
        Glisse <strong>Tige de fer</strong> sur <strong>Crochet</strong> pour les assembler, puis sur le seuil de porte.
      </div>
    `;

    const statusEl = root.querySelector<HTMLElement>('[data-slot="status"]');
    const invEl = root.querySelector<HTMLElement>('[data-slot="inventory"]');
    const evEl = root.querySelector<HTMLElement>('[data-slot="evidence"]');
    const debugEl = root.querySelector<HTMLElement>('[data-slot="debug"]');

    function setStatus(msg: string, tone: 'neutral' | 'ok' | 'err' = 'neutral'): void {
      if (!statusEl) return;
      statusEl.textContent = msg;
      statusEl.className = `lab-status${tone === 'ok' ? ' is-ok' : tone === 'err' ? ' is-err' : ''}`;
    }

    function tryCombine(dragged: ItemId, target: ItemId): boolean {
      const recipe = RECIPES.find(
        (r) => (r.a === dragged && r.b === target) || (r.b === dragged && r.a === target),
      );
      if (!recipe) return false;
      store.combineItems(recipe.a, recipe.b, recipe.result);
      setStatus(
        `Assemblage réussi : ${ITEM_LABELS[recipe.a]} + ${ITEM_LABELS[recipe.b]} → ${ITEM_LABELS[recipe.result]} !`,
        'ok',
      );
      return true;
    }

    function render(): void {
      clearDrags();
      const s = store.get();

      if (invEl) {
        invEl.innerHTML = '';
        for (const itemId of s.inventory) {
          const el = document.createElement('div');
          el.className = 'wire-card';
          el.textContent = ITEM_LABELS[itemId];
          el.dataset.dropzone = `item:${itemId}`;
          invEl.appendChild(el);

          dragHandles.push(
            makeDraggable(el, {
              id: itemId,
              mode: 'ghost',
              onDrop(payload) {
                const dz = payload.dropzoneId;
                if (!dz) return;

                if (dz.startsWith('item:')) {
                  const otherId = dz.slice(5) as ItemId;
                  if (!tryCombine(itemId, otherId)) {
                    setStatus(`Impossible d'assembler ${ITEM_LABELS[itemId]} avec ${ITEM_LABELS[otherId]}.`, 'err');
                  }
                  return;
                }

                if (dz === 'under-door') {
                  if (itemId === 'tige-crochet') {
                    store.consumeItem('tige-crochet');
                    store.addItem('cle-couloir');
                    store.set({ flags: { keyFetched: true } });
                    if (payload.dropzone) {
                      animate(payload.dropzone, {
                        scale: [1, 1.05, 1],
                        duration: motionDuration(260),
                        ease: 'outQuad',
                      });
                    }
                    setStatus('Tige + Crochet consommé ! Clé du couloir récupérée.', 'ok');
                  } else {
                    setStatus('Il faut la Tige + Crochet assemblée pour attraper la clé.', 'err');
                  }
                } else if (dz === 'door-lock') {
                  if (itemId === 'cle-couloir') {
                    store.consumeItem('cle-couloir');
                    store.set({ flags: { doorUnlocked: true } });
                    setStatus('Clé du couloir consommée : porte déverrouillée !', 'ok');
                  } else {
                    setStatus('Cet objet ne déverrouille pas la porte.', 'err');
                  }
                } else if (dz === 'apothecary-check') {
                  setStatus("L'Apothicaire veut examiner la PREUVE « Flacon vide ».", 'err');
                }
              },
            }),
          );
        }
      }

      if (evEl) {
        evEl.innerHTML = '';
        for (const evId of s.evidence) {
          const el = document.createElement('div');
          el.className = 'wire-card';
          el.style.borderColor = '#5c7cfa';
          el.textContent = EVIDENCE_LABELS[evId];
          evEl.appendChild(el);

          dragHandles.push(
            makeDraggable(el, {
              id: evId,
              mode: 'ghost',
              onDrop(payload) {
                if (payload.dropzoneId === 'apothecary-check' && evId === 'flacon-vide') {
                  store.set({ flags: { vialInspected: true } });
                  setStatus(
                    'Preuve examinée (belladone noire identifiée) — le Flacon vide reste conservé pour le verdict S7 !',
                    'ok',
                  );
                } else if (payload.dropzoneId) {
                  setStatus('Une preuve ne se consomme pas sur une serrure : elle sert au verdict.', 'err');
                }
              },
            }),
          );
        }
      }

      if (debugEl) {
        debugEl.textContent = JSON.stringify(
          {
            inventory: s.inventory,
            evidence: s.evidence,
            flags: s.flags,
          },
          null,
          2,
        );
      }
    }

    const resetBtn = root.querySelector<HTMLButtonElement>('[data-action="reset"]');
    resetBtn?.addEventListener('click', () => {
      resetDemo();
      setStatus('État réinitialisé.');
    });

    unsubscribe = store.subscribe(render);
    render();
  }

  function unmount(): void {
    clearDrags();
    unsubscribe?.();
    unsubscribe = null;
    if (rootEl) {
      rootEl.innerHTML = '';
      rootEl = null;
    }
  }

  return {
    id: 'inventory-dnd',
    label: 'Inventaire & DnD',
    roomTag: 'Socle',
    mount,
    unmount,
  };
}
