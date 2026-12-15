import { animate } from 'animejs';
import { makeDraggable, type DraggableHandle } from '../../engine/drag';
import { motionDuration } from '../../engine/motion';
import type { LabDemo } from '../../engine/types';
import {
  auditGaps,
  isReceiptValidForEntry,
  ROOM6_LEDGER,
  ROOM6_RECEIPTS,
  type AuditCategoryId,
  type SupplierReceipt,
} from '../../puzzles/audit';

export function createBalanceS6Demo(): LabDemo {
  let rootEl: HTMLElement | null = null;
  let dragHandles: DraggableHandle[] = [];

  function cleanupDrags(): void {
    for (const h of dragHandles) h.destroy();
    dragHandles = [];
  }

  function mount(root: HTMLElement): void {
    rootEl = root;
    const assigned = new Map<string, AuditCategoryId>();
    let selectedRow: AuditCategoryId = 'vins';

    root.innerHTML = `
      <div class="lab-hud">
        <span><strong>Salle 6 — Audit à la balance</strong> (10 quittances dont 2 pièges → code 7-4-9)</span>
        <div class="lab-hud-actions">
          <button type="button" class="lab-btn" data-action="auto">Tout placer (valides)</button>
          <button type="button" class="lab-btn" data-action="reset">Reset</button>
        </div>
      </div>
      <div class="lab-body" style="display:grid;grid-template-columns:1.25fr 1fr;gap:12px;padding:12px;">
        <!-- Registre 4 lignes -->
        <div style="display:flex;flex-direction:column;gap:8px;">
          <div style="font-size:12px;color:var(--muted);">Glisse chaque quittance sur sa ligne du registre (attention à la semaine et au sceau !) :</div>
          <div data-slot="rows" style="display:flex;flex-direction:column;gap:8px;flex:1;"></div>
        </div>

        <!-- Balance + Quittances -->
        <div style="display:flex;flex-direction:column;gap:10px;">
          <div class="wire-box" style="display:flex;flex-direction:column;align-items:center;gap:8px;">
            <strong style="font-size:12px;" data-slot="balance-title">Balance — Vins</strong>
            <div style="position:relative;width:210px;height:66px;display:flex;align-items:center;justify-content:center;">
              <div data-slot="beam"
                   style="width:180px;height:6px;background:var(--accent);border-radius:3px;position:relative;transition:transform 260ms ease;">
                <span style="position:absolute;left:-4px;top:8px;font-size:11px;color:var(--muted);" data-slot="left-pan">Reg.</span>
                <span style="position:absolute;right:-4px;top:8px;font-size:11px;color:var(--muted);" data-slot="right-pan">Quitt.</span>
              </div>
              <div style="position:absolute;bottom:4px;width:12px;height:28px;background:#4a5568;"></div>
            </div>
            <div data-slot="code-preview" style="font-family:monospace;font-size:14px;color:var(--accent);">Code : ? - ? - ?</div>
          </div>

          <div class="wire-box" data-dropzone="desk" style="flex:1;overflow:auto;">
            <div style="font-size:11px;color:var(--muted);margin-bottom:6px;">Quittances sur le bureau :</div>
            <div data-slot="receipts" style="display:flex;flex-wrap:wrap;gap:6px;"></div>
          </div>
        </div>
      </div>
      <div class="lab-status" data-slot="status">
        Glisse les quittances valides sur les 4 lignes. Les 2 pièges (mauvaise semaine / faux sceau) sont rejetés.
      </div>
    `;

    const rowsEl = root.querySelector<HTMLElement>('[data-slot="rows"]');
    const receiptsEl = root.querySelector<HTMLElement>('[data-slot="receipts"]');
    const beamEl = root.querySelector<HTMLElement>('[data-slot="beam"]');
    const balanceTitle = root.querySelector<HTMLElement>('[data-slot="balance-title"]');
    const leftPan = root.querySelector<HTMLElement>('[data-slot="left-pan"]');
    const rightPan = root.querySelector<HTMLElement>('[data-slot="right-pan"]');
    const codePreview = root.querySelector<HTMLElement>('[data-slot="code-preview"]');
    const statusEl = root.querySelector<HTMLElement>('[data-slot="status"]');

    function setStatus(msg: string, tone: 'neutral' | 'ok' | 'err' = 'neutral'): void {
      if (!statusEl) return;
      statusEl.textContent = msg;
      statusEl.className = `lab-status${tone === 'ok' ? ' is-ok' : tone === 'err' ? ' is-err' : ''}`;
    }

    function placedReceipts(): SupplierReceipt[] {
      return ROOM6_RECEIPTS.filter((r) => assigned.has(r.id));
    }

    function updateBalance(category: AuditCategoryId): void {
      selectedRow = category;
      const result = auditGaps(ROOM6_LEDGER, placedReceipts());
      const row = result.rows.find((r) => r.id === category);
      const entry = ROOM6_LEDGER.find((e) => e.id === category);
      if (!row || !entry) return;

      if (balanceTitle) balanceTitle.textContent = `Balance — ${entry.label} (écart : ${row.gap})`;
      if (leftPan) leftPan.textContent = `Reg: ${row.declaredAmount}`;
      if (rightPan) rightPan.textContent = `Quitt: ${row.receiptsSum}`;

      const angle = Math.max(-22, Math.min(22, -row.gap * 1.6));
      if (beamEl) {
        animate(beamEl, {
          rotate: angle,
          duration: motionDuration(260),
          ease: 'outBack',
        });
      }

      // Afficher le code dès que toutes les quittances valides (8) sont placées
      if (assigned.size === 8 && result.code === '749') {
        if (codePreview) codePreview.textContent = `Code débloqué : ${result.nonZeroGaps.join(' - ')}`;
        setStatus('Audit complet ! Les 3 écarts non nuls donnent le code 7 - 4 - 9 (Solde des gardes = 0 ignoré).', 'ok');
      } else if (codePreview) {
        const gaps = result.rows
          .filter((r) => !ROOM6_LEDGER.find((e) => e.id === r.id)?.barred)
          .map((r) => (r.receiptsSum > 0 ? String(r.gap) : '?'));
        codePreview.textContent = `Écarts : ${gaps.join(' - ')}`;
      }
    }

    function render(): void {
      cleanupDrags();
      const result = auditGaps(ROOM6_LEDGER, placedReceipts());

      if (rowsEl) {
        rowsEl.innerHTML = '';
        for (const entry of ROOM6_LEDGER) {
          const row = result.rows.find((r) => r.id === entry.id);
          const div = document.createElement('div');
          div.className = 'wire-box';
          div.dataset.dropzone = `row:${entry.id}`;
          div.style.cssText = `display:flex;justify-content:space-between;align-items:center;cursor:pointer;${
            entry.barred ? 'opacity:0.65;text-decoration:line-through;' : ''
          }${selectedRow === entry.id ? 'border-color:var(--accent);' : ''}`;
          div.innerHTML = `
            <div>
              <strong>${entry.label}</strong>
              <small style="color:var(--muted);margin-left:6px;">[sceau: ${entry.expectedSeal}]</small>
            </div>
            <div style="font-family:monospace;font-size:12px;">
              Reg ${entry.declaredAmount} | Quitt ${row?.receiptsSum ?? 0} → <strong>Δ ${row?.gap ?? entry.declaredAmount}</strong>
            </div>
          `;
          div.addEventListener('click', () => {
            selectedRow = entry.id;
            render();
          });
          rowsEl.appendChild(div);
        }
      }

      if (receiptsEl) {
        receiptsEl.innerHTML = '';
        for (const r of ROOM6_RECEIPTS) {
          if (assigned.has(r.id)) continue;
          const card = document.createElement('div');
          card.className = 'wire-card';
          card.style.cssText = 'font-size:11px;padding:5px 8px;flex-direction:column;align-items:flex-start;';
          card.innerHTML = `
            <strong>${r.label}</strong>
            <span style="color:var(--muted);font-size:10px;">${r.seal} · ${r.week}</span>
          `;
          receiptsEl.appendChild(card);

          dragHandles.push(
            makeDraggable(card, {
              id: r.id,
              mode: 'ghost',
              onDrop(payload) {
                const dz = payload.dropzoneId;
                if (!dz || !dz.startsWith('row:')) return;
                const cat = dz.slice(4) as AuditCategoryId;
                const entry = ROOM6_LEDGER.find((e) => e.id === cat);
                if (!entry) return;

                if (isReceiptValidForEntry(entry, r)) {
                  assigned.set(r.id, cat);
                  setStatus(`Quittance valide ajoutée à ${entry.label} (+${r.amount} écus).`, 'ok');
                  selectedRow = cat;
                  render();
                } else {
                  setStatus(
                    `Quittance rejetée sur ${entry.label} : vérifie la catégorie, la semaine (${r.week}) ou le sceau (${r.seal}) !`,
                    'err',
                  );
                }
              },
            }),
          );
        }
      }

      updateBalance(selectedRow);
    }

    root.querySelector<HTMLButtonElement>('[data-action="auto"]')?.addEventListener('click', () => {
      assigned.clear();
      for (const r of ROOM6_RECEIPTS) {
        const entry = ROOM6_LEDGER.find((e) => e.id === r.category);
        if (entry && isReceiptValidForEntry(entry, r)) {
          assigned.set(r.id, r.category);
        }
      }
      render();
    });

    root.querySelector<HTMLButtonElement>('[data-action="reset"]')?.addEventListener('click', () => {
      assigned.clear();
      selectedRow = 'vins';
      setStatus('Réinitialisé.');
      render();
    });

    render();
  }

  function unmount(): void {
    cleanupDrags();
    if (rootEl) {
      rootEl.innerHTML = '';
      rootEl = null;
    }
  }

  return {
    id: 'balance-s6',
    label: 'Audit & Balance (S6)',
    roomTag: 'Salle 6',
    mount,
    unmount,
  };
}
