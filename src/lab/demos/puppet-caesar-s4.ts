import { animate } from 'animejs';
import { makeDraggable, type DraggableHandle } from '../../engine/drag';
import { createOscillationTracker, normalizeAngleDelta } from '../../engine/interactions';
import { motionDuration } from '../../engine/motion';
import type { LabDemo } from '../../engine/types';
import { caesarDecode, ROOM4_CIPHERTEXT, ROOM4_PLAINTEXT } from '../../puzzles/caesar';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export function createPuppetCaesarS4Demo(): LabDemo {
  let dragHandle: DraggableHandle | null = null;
  let rafId = 0;
  let rootEl: HTMLElement | null = null;
  let cleanups: Array<() => void> = [];

  function mount(root: HTMLElement): void {
    rootEl = root;
    const tracker = createOscillationTracker({
      minSwingPx: 26,
      gainPerReversal: 0.09,
      decayPerSecond: 0.12,
    });

    let assembled = false;
    let shift = 0;
    let wheelAngleRad = 0;
    let draggingWheel = false;
    let lastWheelAngle = 0;

    root.innerHTML = `
      <div class="lab-hud">
        <span><strong>Salle 4 — Marionnette (oscillation) & Roue de César</strong> (Poinçon III → décalage −3)</span>
        <div class="lab-hud-actions">
          <button type="button" class="lab-btn" data-action="reset">Reset</button>
        </div>
      </div>
      <div class="lab-body" style="display:grid;grid-template-columns:1fr 1fr;gap:12px;padding:12px;">
        <!-- Étape A : Marionnette -->
        <div class="wire-box" style="display:flex;flex-direction:column;gap:10px;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <strong>1. Marionnette (secouer au curseur)</strong>
            <span data-slot="mood" style="font-size:12px;color:var(--muted);">Apothicaire : Prostré</span>
          </div>
          <div class="gauge-track"><div class="gauge-fill" data-slot="laugh-fill"></div></div>
          <div style="flex:1;position:relative;border:1px solid var(--border);border-radius:6px;background:#101318;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;overflow:hidden;">
            <div data-slot="hat-wrap">
              <div class="wire-card" data-slot="hat" style="background:#3a4f41;">Chapeau de garde (glisser sur crâne)</div>
            </div>
            <div data-slot="puppet" data-dropzone="skull"
                 style="width:110px;height:110px;border-radius:50%;border:2px dashed var(--border);display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;font-size:12px;user-select:none;touch-action:none;cursor:grab;">
              <strong data-slot="puppet-label">Crâne en bois</strong>
              <small style="color:var(--muted);" data-slot="puppet-hint">Dépose le chapeau</small>
            </div>
          </div>
        </div>

        <!-- Étape C : Roue de César -->
        <div class="wire-box" style="display:flex;flex-direction:column;gap:10px;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <strong>2. Roue de César (tourner au pointeur)</strong>
            <div style="display:flex;gap:4px;align-items:center;">
              <button type="button" class="lab-btn" data-shift="-1">−1</button>
              <span data-slot="shift-val" style="min-width:56px;text-align:center;font-size:12px;">Décal. 0</span>
              <button type="button" class="lab-btn" data-shift="1">+1</button>
            </div>
          </div>
          <div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;">
            <div data-slot="wheel"
                 style="position:relative;width:190px;height:190px;border-radius:50%;border:2px solid var(--border);background:#101318;user-select:none;touch-action:none;cursor:grab;">
              <div data-slot="outer-ring" style="position:absolute;inset:0;"></div>
              <div data-slot="inner-ring"
                   style="position:absolute;inset:32px;border-radius:50%;border:2px solid var(--accent);background:#1c2028;"></div>
              <div style="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);font-size:11px;color:var(--accent);pointer-events:none;text-align:center;">
                A → <strong data-slot="map-letter">A</strong>
              </div>
            </div>
            <div style="width:100%;font-family:monospace;font-size:12px;background:#101318;padding:8px;border-radius:4px;border:1px solid var(--border);">
              <div style="color:var(--muted);">${ROOM4_CIPHERTEXT}</div>
              <div data-slot="decoded" style="color:var(--accent);margin-top:4px;font-weight:700;"></div>
            </div>
          </div>
        </div>
      </div>
      <div class="lab-status" data-slot="status">
        Glisse le chapeau sur le crâne puis secoue la marionnette de gauche à droite. Tourne la roue sur −3 (ou +3 selon le sens) pour décoder le billet.
      </div>
    `;

    const moodEl = root.querySelector<HTMLElement>('[data-slot="mood"]');
    const laughFill = root.querySelector<HTMLElement>('[data-slot="laugh-fill"]');
    const hatWrap = root.querySelector<HTMLElement>('[data-slot="hat-wrap"]');
    const hatEl = root.querySelector<HTMLElement>('[data-slot="hat"]');
    const puppetEl = root.querySelector<HTMLElement>('[data-slot="puppet"]');
    const puppetLabel = root.querySelector<HTMLElement>('[data-slot="puppet-label"]');
    const puppetHint = root.querySelector<HTMLElement>('[data-slot="puppet-hint"]');
    const statusEl = root.querySelector<HTMLElement>('[data-slot="status"]');
    const wheelEl = root.querySelector<HTMLElement>('[data-slot="wheel"]');
    const outerRing = root.querySelector<HTMLElement>('[data-slot="outer-ring"]');
    const innerRing = root.querySelector<HTMLElement>('[data-slot="inner-ring"]');
    const shiftValEl = root.querySelector<HTMLElement>('[data-slot="shift-val"]');
    const mapLetterEl = root.querySelector<HTMLElement>('[data-slot="map-letter"]');
    const decodedEl = root.querySelector<HTMLElement>('[data-slot="decoded"]');

    function setStatus(msg: string, tone: 'neutral' | 'ok' = 'neutral'): void {
      if (!statusEl) return;
      statusEl.textContent = msg;
      statusEl.className = `lab-status${tone === 'ok' ? ' is-ok' : ''}`;
    }

    // Place 26 lettres sur les deux anneaux de la roue
    if (outerRing && innerRing) {
      for (let i = 0; i < 26; i += 1) {
        const deg = (i / 26) * 360;
        const ch = ALPHABET[i] ?? '';
        const outChar = document.createElement('span');
        outChar.textContent = ch;
        outChar.style.cssText = `position:absolute;left:50%;top:50%;font-size:10px;color:#98a2b3;transform:translate(-50%,-50%) rotate(${deg}deg) translateY(-82px);pointer-events:none;`;
        outerRing.appendChild(outChar);

        const inChar = document.createElement('span');
        inChar.textContent = ch;
        inChar.style.cssText = `position:absolute;left:50%;top:50%;font-size:10px;color:#f4b942;transform:translate(-50%,-50%) rotate(${deg}deg) translateY(-50px);pointer-events:none;`;
        innerRing.appendChild(inChar);
      }
    }

    function updateWheel(): void {
      const normShift = ((shift % 26) + 26) % 26;
      const deg = (normShift / 26) * 360;
      if (innerRing) {
        innerRing.style.transform = `rotate(${-deg}deg)`;
      }
      if (shiftValEl) shiftValEl.textContent = `Décal. ${normShift}`;
      const mapped = caesarDecode('A', normShift);
      if (mapLetterEl) mapLetterEl.textContent = mapped;

      const decoded = caesarDecode(ROOM4_CIPHERTEXT, normShift);
      if (decodedEl) {
        decodedEl.textContent = decoded;
        decodedEl.style.color = decoded === ROOM4_PLAINTEXT ? '#8ce99a' : 'var(--accent)';
      }
      if (decoded === ROOM4_PLAINTEXT) {
        setStatus(`Billet décodé ! « ${ROOM4_PLAINTEXT} »`, 'ok');
      }
    }

    function updateLaughUI(progress: number): void {
      if (laughFill) {
        laughFill.style.transform = `scaleX(${progress.toFixed(3)})`;
      }
      if (moodEl) {
        if (progress >= 1) {
          moodEl.textContent = 'Apothicaire : Mort de rire !';
          moodEl.style.color = '#8ce99a';
        } else if (progress >= 0.4) {
          moodEl.textContent = 'Apothicaire : Amusé';
          moodEl.style.color = 'var(--accent)';
        } else {
          moodEl.textContent = 'Apothicaire : Prostré';
          moodEl.style.color = 'var(--muted)';
        }
      }
    }

    // Drag chapeau -> crâne
    function setupHatDrag(): void {
      dragHandle?.destroy();
      if (!hatEl) return;
      dragHandle = makeDraggable(hatEl, {
        id: 'chapeau-garde',
        mode: 'ghost',
        onDrop(payload) {
          if (payload.dropzoneId === 'skull') {
            assembled = true;
            if (hatWrap) hatWrap.style.display = 'none';
            if (puppetEl) {
              puppetEl.style.borderStyle = 'solid';
              puppetEl.style.borderColor = 'var(--accent)';
              puppetEl.style.background = '#2a2417';
              animate(puppetEl, { scale: [0.9, 1.1, 1], duration: motionDuration(250) });
            }
            if (puppetLabel) puppetLabel.textContent = 'Marionnette';
            if (puppetHint) puppetHint.textContent = 'Maintiens et secoue !';
            setStatus('Marionnette assemblée ! Maintiens le clic dessus et secoue-la vite de gauche à droite.');
          }
        },
      });
    }

    // Secouer la marionnette (oscillation)
    let shakingPointerId: number | null = null;
    let shakeOriginX = 0;

    if (puppetEl) {
      const onDown = (e: PointerEvent): void => {
        if (!assembled) return;
        shakingPointerId = e.pointerId;
        shakeOriginX = e.clientX;
        puppetEl.setPointerCapture(e.pointerId);
      };
      const onMove = (e: PointerEvent): void => {
        if (e.pointerId !== shakingPointerId) return;
        const dx = Math.max(-70, Math.min(70, e.clientX - shakeOriginX));
        const rot = dx * 0.25;
        puppetEl.style.transform = `translate3d(${dx}px, 0, 0) rotate(${rot}deg)`;
        const snap = tracker.push(e.clientX, performance.now());
        updateLaughUI(snap.progress);
        if (snap.completed) {
          setStatus("L'Apothicaire éclate de rire et glisse le billet chiffré !", 'ok');
        }
      };
      const onUp = (e: PointerEvent): void => {
        if (e.pointerId !== shakingPointerId) return;
        shakingPointerId = null;
        puppetEl.style.transform = '';
      };

      puppetEl.addEventListener('pointerdown', onDown);
      puppetEl.addEventListener('pointermove', onMove);
      puppetEl.addEventListener('pointerup', onUp);
      puppetEl.addEventListener('pointercancel', onUp);
      cleanups.push(() => {
        puppetEl.removeEventListener('pointerdown', onDown);
        puppetEl.removeEventListener('pointermove', onMove);
        puppetEl.removeEventListener('pointerup', onUp);
        puppetEl.removeEventListener('pointercancel', onUp);
      });
    }

    // Rotation roue de César au pointeur
    if (wheelEl) {
      const getAngle = (e: PointerEvent): number => {
        const r = wheelEl.getBoundingClientRect();
        return Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2));
      };
      const onWheelDown = (e: PointerEvent): void => {
        draggingWheel = true;
        lastWheelAngle = getAngle(e);
        wheelEl.setPointerCapture(e.pointerId);
      };
      const onWheelMove = (e: PointerEvent): void => {
        if (!draggingWheel) return;
        const angle = getAngle(e);
        const delta = normalizeAngleDelta(angle - lastWheelAngle);
        lastWheelAngle = angle;
        wheelAngleRad -= delta;
        shift = Math.round((wheelAngleRad / (Math.PI * 2)) * 26);
        updateWheel();
      };
      const onWheelUp = (): void => {
        draggingWheel = false;
      };
      wheelEl.addEventListener('pointerdown', onWheelDown);
      wheelEl.addEventListener('pointermove', onWheelMove);
      wheelEl.addEventListener('pointerup', onWheelUp);
      wheelEl.addEventListener('pointercancel', onWheelUp);
      cleanups.push(() => {
        wheelEl.removeEventListener('pointerdown', onWheelDown);
        wheelEl.removeEventListener('pointermove', onWheelMove);
        wheelEl.removeEventListener('pointerup', onWheelUp);
        wheelEl.removeEventListener('pointercancel', onWheelUp);
      });
    }

    for (const btn of root.querySelectorAll<HTMLButtonElement>('[data-shift]')) {
      const delta = Number(btn.dataset.shift ?? 0);
      btn.addEventListener('click', () => {
        shift += delta;
        wheelAngleRad = (shift / 26) * Math.PI * 2;
        updateWheel();
      });
    }

    root.querySelector<HTMLButtonElement>('[data-action="reset"]')?.addEventListener('click', () => {
      assembled = false;
      tracker.reset();
      shift = 0;
      wheelAngleRad = 0;
      if (hatWrap) hatWrap.style.display = '';
      if (puppetEl) {
        puppetEl.style.borderStyle = 'dashed';
        puppetEl.style.borderColor = 'var(--border)';
        puppetEl.style.background = '';
        puppetEl.style.transform = '';
      }
      if (puppetLabel) puppetLabel.textContent = 'Crâne en bois';
      if (puppetHint) puppetHint.textContent = 'Dépose le chapeau';
      updateLaughUI(0);
      updateWheel();
      setStatus('Réinitialisé.');
    });

    // Boucle de décroissance douce de la jauge de rire
    const tickLoop = (): void => {
      const snap = tracker.tick(performance.now());
      updateLaughUI(snap.progress);
      rafId = window.requestAnimationFrame(tickLoop);
    };
    rafId = window.requestAnimationFrame(tickLoop);

    setupHatDrag();
    updateWheel();
  }

  function unmount(): void {
    window.cancelAnimationFrame(rafId);
    dragHandle?.destroy();
    dragHandle = null;
    for (const fn of cleanups) fn();
    cleanups = [];
    if (rootEl) {
      rootEl.innerHTML = '';
      rootEl = null;
    }
  }

  return {
    id: 'puppet-caesar-s4',
    label: 'Marionnette & César (S4)',
    roomTag: 'Salle 4',
    mount,
    unmount,
  };
}
