import type { LabDemo } from '../../engine/types';
import {
  checkCookingCode,
  computeCookingCode,
  HYPOCRAS_STEPS,
  type CookingSortOrder,
} from '../../puzzles/cooking';

type ChefPhase = 'back' | 'alert' | 'looking';

export function createStealthReflexDemo(): LabDemo {
  let rootEl: HTMLElement | null = null;
  let timerId: number | null = null;
  let rafId = 0;
  let cleanups: Array<() => void> = [];

  function mount(root: HTMLElement): void {
    rootEl = root;

    // État Salle 2 (Furtivité + Code dynamique)
    let phase: ChefPhase = 'back';
    let hiding = false;
    let sortOrder: CookingSortOrder = 'asc';
    const digits = [0, 0, 0];

    // État Salle 7 (Pirouette)
    let cursorPos = 0;
    let cursorDir = 1;
    let pirouetteRunning = true;
    let attemptsLeft = 2;

    root.innerHTML = `
      <div class="lab-hud">
        <span><strong>Salles 2 & 7 — Furtivité Chef (4–9 s + alerte 1 s) & Jauge Pirouette (2 essais)</strong></span>
        <div class="lab-hud-actions">
          <button type="button" class="lab-btn" data-action="reset">Reset</button>
        </div>
      </div>
      <div class="lab-body" style="display:grid;grid-template-columns:1.2fr 1fr;gap:12px;padding:12px;">
        <!-- Salle 2 : Furtivité -->
        <div class="wire-box" style="display:flex;flex-direction:column;gap:10px;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <strong>Salle 2 — Maître Queux</strong>
            <span data-slot="chef-badge" style="padding:3px 8px;border-radius:4px;font-size:12px;background:#2d6a4f;">DOS TOURNÉ (sifflote)</span>
          </div>

          <div style="font-size:12px;color:var(--muted);">
            Ordre en marge : <strong data-slot="order-label" style="color:var(--accent);">Du plus court au plus long</strong>
            <span data-slot="code-hint" style="margin-left:6px;">(attendu : 3-8-5)</span>
          </div>

          <div style="display:flex;gap:8px;align-items:center;justify-content:center;padding:8px;background:#101318;border-radius:6px;">
            ${[0, 1, 2]
              .map(
                (i) => `
              <button type="button" class="lab-btn" data-dial="${i}" style="width:52px;height:52px;font-size:20px;font-weight:700;">0</button>`,
              )
              .join('')}
            <button type="button" class="lab-btn is-primary" data-action="submit-code">Ouvrir</button>
          </div>

          <button type="button" class="lab-btn" data-action="hide" style="padding:12px;font-weight:700;">
            Se cacher derrière le tonneau (ou maintenir Espace)
          </button>
        </div>

        <!-- Salle 7 : Pirouette -->
        <div class="wire-box" style="display:flex;flex-direction:column;justify-content:space-between;gap:10px;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <strong>Salle 7 — La pirouette</strong>
            <span data-slot="attempts" style="font-size:12px;color:var(--muted);">Essais : 2 / 2</span>
          </div>

          <div style="position:relative;height:40px;background:#101318;border:1px solid var(--border);border-radius:6px;overflow:hidden;">
            <!-- Zone verte : 42% à 58% -->
            <div style="position:absolute;left:42%;width:16%;top:0;bottom:0;background:rgba(56,176,0,0.45);border-left:2px solid #8ce99a;border-right:2px solid #8ce99a;"></div>
            <div data-slot="needle" style="position:absolute;left:0;top:0;bottom:0;width:8px;background:var(--accent);transform:translateX(0px);"></div>
          </div>

          <button type="button" class="lab-btn is-primary" data-action="pirouette" style="padding:12px;font-weight:700;">
            PIROUETTE ! (Cliquer dans la zone verte)
          </button>

          <small style="color:var(--muted);">
            2 essais accordés : un double échec mène à la fin où le Roi s'effondre.
          </small>
        </div>
      </div>
      <div class="lab-status" data-slot="status">
        Tourne les molettes uniquement quand le chef a le dos tourné. Quand sa toque oscille (ALERTE), cache-toi !
      </div>
    `;

    const chefBadge = root.querySelector<HTMLElement>('[data-slot="chef-badge"]');
    const orderLabel = root.querySelector<HTMLElement>('[data-slot="order-label"]');
    const codeHint = root.querySelector<HTMLElement>('[data-slot="code-hint"]');
    const hideBtn = root.querySelector<HTMLButtonElement>('[data-action="hide"]');
    const needleEl = root.querySelector<HTMLElement>('[data-slot="needle"]');
    const attemptsEl = root.querySelector<HTMLElement>('[data-slot="attempts"]');
    const statusEl = root.querySelector<HTMLElement>('[data-slot="status"]');

    function setStatus(msg: string, tone: 'neutral' | 'ok' | 'err' = 'neutral'): void {
      if (!statusEl) return;
      statusEl.textContent = msg;
      statusEl.className = `lab-status${tone === 'ok' ? ' is-ok' : tone === 'err' ? ' is-err' : ''}`;
    }

    function updateOrderUI(): void {
      if (orderLabel) {
        orderLabel.textContent =
          sortOrder === 'asc' ? 'Du plus court au plus long' : 'Du plus long au plus court';
      }
      if (codeHint) {
        codeHint.textContent = `(attendu : ${computeCookingCode(HYPOCRAS_STEPS, sortOrder).join('-')})`;
      }
    }

    function updateChefUI(): void {
      if (!chefBadge) return;
      if (phase === 'back') {
        chefBadge.textContent = 'DOS TOURNÉ (sifflote)';
        chefBadge.style.background = '#2d6a4f';
      } else if (phase === 'alert') {
        chefBadge.textContent = 'ALERTE ! TOQUE OSCILLE (1 s)';
        chefBadge.style.background = '#b07d16';
      } else {
        chefBadge.textContent = 'IL REGARDE LA SALLE !';
        chefBadge.style.background = '#c1121f';
      }
    }

    function triggerCaught(reason: string): void {
      sortOrder = sortOrder === 'asc' ? 'desc' : 'asc';
      updateOrderUI();
      setStatus(`${reason} Expulsé ! Le chef inverse l'ordre en marge.`, 'err');
    }

    function scheduleNextPhase(): void {
      if (timerId !== null) window.clearTimeout(timerId);
      if (phase === 'back') {
        const waitMs = 4000 + Math.floor(Math.random() * 5000);
        timerId = window.setTimeout(() => {
          phase = 'alert';
          updateChefUI();
          scheduleNextPhase();
        }, waitMs);
      } else if (phase === 'alert') {
        timerId = window.setTimeout(() => {
          phase = 'looking';
          updateChefUI();
          if (!hiding) {
            triggerCaught('Repéré hors du tonneau !');
          }
          scheduleNextPhase();
        }, 1000);
      } else {
        timerId = window.setTimeout(() => {
          phase = 'back';
          updateChefUI();
          scheduleNextPhase();
        }, 1800);
      }
    }

    function setHiding(next: boolean): void {
      hiding = next;
      if (hideBtn) {
        hideBtn.classList.toggle('is-primary', hiding);
        hideBtn.textContent = hiding
          ? 'Caché derrière le tonneau (relâcher pour sortir)'
          : 'Se cacher derrière le tonneau (ou maintenir Espace)';
      }
    }

    // Molettes de serrure (action bruyante)
    for (const dial of root.querySelectorAll<HTMLButtonElement>('[data-dial]')) {
      const idx = Number(dial.dataset.dial ?? 0);
      dial.addEventListener('click', () => {
        if (hiding) {
          setStatus('Sors de derrière le tonneau pour toucher le coffre.');
          return;
        }
        if (phase === 'looking') {
          triggerCaught('Action bruyante pendant que le chef regarde !');
          return;
        }
        digits[idx] = ((digits[idx] ?? 0) + 1) % 10;
        dial.textContent = String(digits[idx]);
      });
    }

    root.querySelector<HTMLButtonElement>('[data-action="submit-code"]')?.addEventListener('click', () => {
      if (phase === 'looking') {
        triggerCaught('Pris la main sur le coffre !');
        return;
      }
      if (checkCookingCode(digits, HYPOCRAS_STEPS, sortOrder)) {
        setStatus('Coffre à épices ouvert ! Registre de la réserve + Plan de table récupérés.', 'ok');
      } else {
        triggerCaught('Mauvais code !');
      }
    });

    if (hideBtn) {
      const onDown = (): void => setHiding(true);
      const onUp = (): void => setHiding(false);
      hideBtn.addEventListener('pointerdown', onDown);
      hideBtn.addEventListener('pointerup', onUp);
      hideBtn.addEventListener('pointerleave', onUp);
      cleanups.push(() => {
        hideBtn.removeEventListener('pointerdown', onDown);
        hideBtn.removeEventListener('pointerup', onUp);
        hideBtn.removeEventListener('pointerleave', onUp);
      });
    }

    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.code === 'Space') {
        e.preventDefault();
        setHiding(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent): void => {
      if (e.code === 'Space') {
        setHiding(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    cleanups.push(() => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    });

    // Jauge Pirouette (Salle 7)
    let lastTime = performance.now();
    function tickPirouette(now: number): void {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      if (pirouetteRunning && needleEl?.parentElement) {
        cursorPos += cursorDir * dt * 1.45;
        if (cursorPos >= 1) {
          cursorPos = 1;
          cursorDir = -1;
        } else if (cursorPos <= 0) {
          cursorPos = 0;
          cursorDir = 1;
        }
        const trackW = needleEl.parentElement.clientWidth - 8;
        needleEl.style.transform = `translateX(${(cursorPos * trackW).toFixed(1)}px)`;
      }
      rafId = window.requestAnimationFrame(tickPirouette);
    }

    root.querySelector<HTMLButtonElement>('[data-action="pirouette"]')?.addEventListener('click', () => {
      if (!pirouetteRunning) return;
      if (cursorPos >= 0.42 && cursorPos <= 0.58) {
        pirouetteRunning = false;
        setStatus('PIROUETTE RÉUSSIE ! La carafe d’hypocras est renversée, le Roi est sauvé !', 'ok');
      } else {
        attemptsLeft -= 1;
        if (attemptsEl) attemptsEl.textContent = `Essais : ${attemptsLeft} / 2`;
        if (attemptsLeft <= 0) {
          pirouetteRunning = false;
          setStatus('Double échec : le Roi boit et s’effondre (fin satirique).', 'err');
        } else {
          setStatus('Raté ! Plus qu’un seul essai avant que le Roi ne boive !', 'err');
        }
      }
    });

    root.querySelector<HTMLButtonElement>('[data-action="reset"]')?.addEventListener('click', () => {
      phase = 'back';
      hiding = false;
      sortOrder = 'asc';
      digits[0] = 0;
      digits[1] = 0;
      digits[2] = 0;
      for (const dial of root.querySelectorAll<HTMLButtonElement>('[data-dial]')) {
        dial.textContent = '0';
      }
      attemptsLeft = 2;
      pirouetteRunning = true;
      if (attemptsEl) attemptsEl.textContent = 'Essais : 2 / 2';
      setHiding(false);
      updateOrderUI();
      updateChefUI();
      scheduleNextPhase();
      setStatus('Réinitialisé.');
    });

    updateOrderUI();
    updateChefUI();
    scheduleNextPhase();
    rafId = window.requestAnimationFrame(tickPirouette);
  }

  function unmount(): void {
    if (timerId !== null) {
      window.clearTimeout(timerId);
      timerId = null;
    }
    window.cancelAnimationFrame(rafId);
    for (const fn of cleanups) fn();
    cleanups = [];
    if (rootEl) {
      rootEl.innerHTML = '';
      rootEl = null;
    }
  }

  return {
    id: 'stealth-reflex-s2-s7',
    label: 'Furtivité & Pirouette (S2/S7)',
    roomTag: 'Salles 2 & 7',
    mount,
    unmount,
  };
}
