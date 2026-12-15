import { createCrankTracker } from '../../engine/interactions';
import type { LabDemo } from '../../engine/types';

export function createCrankTunnelS5Demo(): LabDemo {
  let rootEl: HTMLElement | null = null;
  let cleanups: Array<() => void> = [];

  function mount(root: HTMLElement): void {
    rootEl = root;
    const crank = createCrankTracker({ targetTurns: 3, minRadiusPx: 18, direction: 1 });
    let tunnelProgress = 0;

    root.innerHTML = `
      <div class="lab-hud">
        <span><strong>Salle 5 — Manivelle (angle cumulé), Yeux suiveurs & Boyau perspective CSS</strong></span>
        <div class="lab-hud-actions">
          <button type="button" class="lab-btn" data-action="reset">Reset</button>
        </div>
      </div>
      <div class="lab-body" style="display:grid;grid-template-columns:1fr 1fr;gap:12px;padding:12px;">
        <!-- Manivelle + Yeux -->
        <div style="display:flex;flex-direction:column;gap:10px;">
          <div class="wire-box" style="display:flex;align-items:center;justify-content:space-around;">
            <strong style="font-size:12px;">Yeux des portraits</strong>
            <div style="display:flex;gap:16px;">
              ${[0, 1]
                .map(
                  () => `
                <div data-eye style="width:36px;height:24px;border-radius:50%;background:#e6ebf2;border:2px solid #333;display:flex;align-items:center;justify-content:center;">
                  <div data-pupil style="width:11px;height:11px;border-radius:50%;background:#111;"></div>
                </div>`,
                )
                .join('')}
            </div>
          </div>

          <div class="wire-box" style="flex:1;display:flex;flex-direction:column;gap:8px;align-items:center;justify-content:center;">
            <div style="width:100%;display:flex;justify-content:space-between;font-size:12px;">
              <strong>Manivelle (3 tours horaires)</strong>
              <span data-slot="turns">0.00 / 3 tours</span>
            </div>
            <div class="gauge-track"><div class="gauge-fill" data-slot="crank-fill"></div></div>
            <div data-slot="crank-zone"
                 style="position:relative;width:165px;height:165px;border-radius:50%;border:2px dashed var(--border);display:flex;align-items:center;justify-content:center;touch-action:none;user-select:none;cursor:grab;">
              <div data-slot="crank-arm"
                   style="position:absolute;left:50%;top:50%;width:72px;height:10px;background:#b08968;border-radius:5px;transform-origin:0 50%;transform:translateY(-50%) rotate(0rad);">
                <div style="position:absolute;right:-6px;top:-6px;width:22px;height:22px;border-radius:50%;background:var(--accent);border:2px solid #222;"></div>
              </div>
              <div style="width:18px;height:18px;border-radius:50%;background:#4a5568;z-index:2;"></div>
            </div>
          </div>
        </div>

        <!-- Boyau en perspective CSS -->
        <div class="wire-box" style="display:flex;flex-direction:column;gap:8px;">
          <div style="display:flex;justify-content:space-between;font-size:12px;">
            <strong>Boyau en perspective CSS (molette ou curseur)</strong>
            <span data-slot="depth-val">0 %</span>
          </div>
          <div data-slot="tunnel"
               style="position:relative;flex:1;overflow:hidden;border-radius:6px;background:radial-gradient(circle at center, #090b0f 0%, #232933 100%);perspective:420px;touch-action:none;">
            ${[0, 1, 2, 3, 4]
              .map(
                (i) => `
              <div data-arch="${i}"
                   style="position:absolute;inset:12%;border:8px solid #3a4252;border-radius:40% 40% 0 0;pointer-events:none;"></div>`,
              )
              .join('')}
            <button type="button" data-slot="cloth" class="wire-card"
                    style="position:absolute;left:28%;top:55%;background:#1d4ed8;border-color:#93c5fd;font-size:11px;padding:4px 8px;">
              Lambeau bleu (preuve)
            </button>
            <button type="button" data-slot="ledger" class="wire-card"
                    style="position:absolute;left:58%;top:62%;background:#7c5d19;border-color:#ffd166;font-size:11px;padding:4px 8px;">
              Livre de comptes (preuve)
            </button>
          </div>
          <input type="range" min="0" max="100" value="0" data-slot="depth-slider" />
        </div>
      </div>
      <div class="lab-status" data-slot="status">
        Tourne la poignée jaune en cercle (sens horaire) et utilise la molette dans le boyau à droite pour avancer.
      </div>
    `;

    const crankZone = root.querySelector<HTMLElement>('[data-slot="crank-zone"]');
    const crankArm = root.querySelector<HTMLElement>('[data-slot="crank-arm"]');
    const crankFill = root.querySelector<HTMLElement>('[data-slot="crank-fill"]');
    const turnsEl = root.querySelector<HTMLElement>('[data-slot="turns"]');
    const tunnelEl = root.querySelector<HTMLElement>('[data-slot="tunnel"]');
    const depthSlider = root.querySelector<HTMLInputElement>('[data-slot="depth-slider"]');
    const depthVal = root.querySelector<HTMLElement>('[data-slot="depth-val"]');
    const clothEl = root.querySelector<HTMLElement>('[data-slot="cloth"]');
    const ledgerEl = root.querySelector<HTMLElement>('[data-slot="ledger"]');
    const statusEl = root.querySelector<HTMLElement>('[data-slot="status"]');

    function setStatus(msg: string, tone: 'neutral' | 'ok' = 'neutral'): void {
      if (!statusEl) return;
      statusEl.textContent = msg;
      statusEl.className = `lab-status${tone === 'ok' ? ' is-ok' : ''}`;
    }

    // Yeux qui suivent le pointeur
    const onGlobalMove = (e: PointerEvent): void => {
      for (const eye of root.querySelectorAll<HTMLElement>('[data-eye]')) {
        const pupil = eye.querySelector<HTMLElement>('[data-pupil]');
        if (!pupil) continue;
        const r = eye.getBoundingClientRect();
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        const angle = Math.atan2(e.clientY - cy, e.clientX - cx);
        const dist = Math.min(8, Math.hypot(e.clientX - cx, e.clientY - cy) * 0.04);
        pupil.style.transform = `translate3d(${(Math.cos(angle) * dist).toFixed(1)}px, ${(Math.sin(angle) * dist * 0.65).toFixed(1)}px, 0)`;
      }
    };
    window.addEventListener('pointermove', onGlobalMove);
    cleanups.push(() => window.removeEventListener('pointermove', onGlobalMove));

    // Manivelle
    let turningId: number | null = null;
    function updateCrankUI(): void {
      const snap = crank.getSnapshot();
      if (crankArm) {
        crankArm.style.transform = `translateY(-50%) rotate(${snap.angleRad}rad)`;
      }
      if (crankFill) {
        crankFill.style.transform = `scaleX(${snap.progress.toFixed(3)})`;
      }
      if (turnsEl) {
        turnsEl.textContent = `${snap.turns.toFixed(2)} / 3 tours`;
      }
      if (snap.completed) {
        setStatus('Mécanisme ouvert ! Le passage vers le boyau est débloqué.', 'ok');
      }
    }

    if (crankZone) {
      const getCenter = (): { x: number; y: number } => {
        const r = crankZone.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      };
      const onDown = (e: PointerEvent): void => {
        turningId = e.pointerId;
        crankZone.setPointerCapture(e.pointerId);
        crank.start({ x: e.clientX, y: e.clientY }, getCenter());
        updateCrankUI();
      };
      const onMove = (e: PointerEvent): void => {
        if (e.pointerId !== turningId) return;
        crank.move({ x: e.clientX, y: e.clientY }, getCenter());
        updateCrankUI();
      };
      const onUp = (e: PointerEvent): void => {
        if (e.pointerId !== turningId) return;
        turningId = null;
        crank.end();
      };
      crankZone.addEventListener('pointerdown', onDown);
      crankZone.addEventListener('pointermove', onMove);
      crankZone.addEventListener('pointerup', onUp);
      crankZone.addEventListener('pointercancel', onUp);
      cleanups.push(() => {
        crankZone.removeEventListener('pointerdown', onDown);
        crankZone.removeEventListener('pointermove', onMove);
        crankZone.removeEventListener('pointerup', onUp);
        crankZone.removeEventListener('pointercancel', onUp);
      });
    }

    // Boyau en perspective CSS
    function updateTunnel(p: number): void {
      tunnelProgress = Math.max(0, Math.min(1, p));
      if (depthSlider) depthSlider.value = String(Math.round(tunnelProgress * 100));
      if (depthVal) depthVal.textContent = `${Math.round(tunnelProgress * 100)} %`;

      const arches = root.querySelectorAll<HTMLElement>('[data-arch]');
      arches.forEach((arch, idx) => {
        const depth = ((idx * 0.25 + tunnelProgress * 1.4) % 1.25);
        const scale = 0.28 + depth * 1.35;
        const opacity = depth > 1.05 ? Math.max(0, 1 - (depth - 1.05) * 5) : Math.min(1, depth * 2);
        arch.style.transform = `scale(${scale.toFixed(3)})`;
        arch.style.opacity = opacity.toFixed(2);
      });

      if (clothEl) {
        const s = 0.35 + tunnelProgress * 0.9;
        clothEl.style.transform = `scale(${s.toFixed(2)})`;
        clothEl.style.opacity = tunnelProgress > 0.2 ? '1' : '0.35';
      }
      if (ledgerEl) {
        const s = 0.25 + tunnelProgress * 1.05;
        ledgerEl.style.transform = `scale(${s.toFixed(2)})`;
        ledgerEl.style.opacity = tunnelProgress > 0.55 ? '1' : '0.2';
      }
    }

    if (tunnelEl) {
      const onWheel = (e: WheelEvent): void => {
        e.preventDefault();
        updateTunnel(tunnelProgress + (e.deltaY > 0 ? 0.06 : -0.06));
      };
      tunnelEl.addEventListener('wheel', onWheel, { passive: false });
      cleanups.push(() => tunnelEl.removeEventListener('wheel', onWheel));
    }

    depthSlider?.addEventListener('input', () => {
      updateTunnel(Number(depthSlider.value) / 100);
    });

    clothEl?.addEventListener('click', () => {
      clothEl.style.display = 'none';
      setStatus('Lambeau de tissu bleu roi ramassé (preuve conservée).', 'ok');
    });
    ledgerEl?.addEventListener('click', () => {
      ledgerEl.style.display = 'none';
      setStatus('Livre de comptes couvert de poudre d’or ramassé (preuve conservée).', 'ok');
    });

    root.querySelector<HTMLButtonElement>('[data-action="reset"]')?.addEventListener('click', () => {
      crank.reset();
      updateCrankUI();
      updateTunnel(0);
      if (clothEl) clothEl.style.display = '';
      if (ledgerEl) ledgerEl.style.display = '';
      setStatus('Réinitialisé.');
    });

    updateCrankUI();
    updateTunnel(0);
  }

  function unmount(): void {
    for (const fn of cleanups) fn();
    cleanups = [];
    if (rootEl) {
      rootEl.innerHTML = '';
      rootEl = null;
    }
  }

  return {
    id: 'crank-tunnel-s5',
    label: 'Manivelle & Boyau (S5)',
    roomTag: 'Salle 5',
    mount,
    unmount,
  };
}
