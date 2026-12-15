import type { LabDemo } from '../../engine/types';
import { createCookAnimator, type CookAnimator, type CookParams } from '../cook-animator';

// Salle 2 : Maître Queux animé par déformation de maillage, avec un panneau de réglages en direct.
const SLIDERS: Array<{ key: keyof CookParams; label: string; min: number; max: number; step: number }> = [
  { key: 'speed', label: 'Vitesse (cycles/s)', min: 0.2, max: 4, step: 0.1 },
  { key: 'amplitude', label: 'Balancement', min: 0, max: 0.2, step: 0.005 },
  { key: 'squash', label: 'Squash & stretch', min: 0, max: 0.15, step: 0.005 },
  { key: 'stress', label: 'Stress', min: 0, max: 1, step: 0.05 },
];

export function createCookS2Demo(): LabDemo {
  let cook: CookAnimator | null = null;
  let cleanups: Array<() => void> = [];

  function mount(root: HTMLElement): void {
    root.innerHTML = `
      <div class="lab-hud">
        <span><strong>Salle 2 — Maître Queux (maillage déformé)</strong></span>
        <div class="lab-hud-actions">
          <label class="lab-file-label">Charger un PNG<input type="file" accept="image/png,image/webp" data-slot="file"></label>
        </div>
      </div>
      <div class="s2-cook">
        <canvas class="s2-cook-canvas" aria-label="Le Maître Queux en train de hacher"></canvas>
        <div class="s2-cook-debug" aria-label="Réglages de l'animation">
          <strong>Debug</strong>
          ${SLIDERS.map((s) => `
            <label>${s.label} <output data-out="${s.key}"></output>
              <input type="range" min="${s.min}" max="${s.max}" step="${s.step}" data-param="${s.key}">
            </label>`).join('')}
          <label class="s2-cook-check"><input type="checkbox" data-slot="mesh"> Afficher le maillage</label>
          <button type="button" class="lab-btn is-danger" data-slot="state">Alerte ! (espace)</button>
        </div>
      </div>
      <div class="lab-status" data-slot="status">État : cooking. Le chef hache, dos tourné, et jette des regards nerveux.</div>
    `;

    const canvas = root.querySelector<HTMLCanvasElement>('.s2-cook-canvas')!;
    const status = root.querySelector<HTMLElement>('[data-slot="status"]')!;
    const stateBtn = root.querySelector<HTMLButtonElement>('[data-slot="state"]')!;
    cook = createCookAnimator(canvas);
    const animator = cook;

    const on = <K extends keyof HTMLElementEventMap>(el: HTMLElement | Window, type: K, fn: (e: HTMLElementEventMap[K]) => void): void => {
      el.addEventListener(type, fn as EventListener);
      cleanups.push(() => el.removeEventListener(type, fn as EventListener));
    };

    for (const input of root.querySelectorAll<HTMLInputElement>('[data-param]')) {
      const key = input.dataset.param as keyof CookParams;
      const out = root.querySelector<HTMLOutputElement>(`[data-out="${key}"]`)!;
      input.value = String(animator.params[key]);
      out.value = input.value;
      on(input, 'input', () => {
        animator.params[key] = Number(input.value);
        out.value = input.value;
      });
    }

    const mesh = root.querySelector<HTMLInputElement>('[data-slot="mesh"]')!;
    on(mesh, 'change', () => animator.showMesh(mesh.checked));

    const toggle = (): void => {
      const next = animator.state === 'cooking' ? 'alert' : 'cooking';
      animator.setState(next);
      stateBtn.textContent = next === 'alert' ? 'Reprendre (espace)' : 'Alerte ! (espace)';
      stateBtn.classList.toggle('is-danger', next === 'cooking');
      stateBtn.classList.toggle('is-primary', next === 'alert');
      status.textContent = next === 'alert'
        ? 'État : alert. Le chef s’arrête net et sursaute : cache-toi !'
        : 'État : cooking. Le chef hache, dos tourné, et jette des regards nerveux.';
    };
    on(stateBtn, 'click', toggle);
    on(window, 'keydown', (e) => {
      if (e.code === 'Space' && !(e.target instanceof HTMLInputElement)) {
        e.preventDefault();
        toggle();
      }
    });

    // tester une image de l'équipe Mul sans toucher au code
    const file = root.querySelector<HTMLInputElement>('[data-slot="file"]')!;
    on(file, 'change', () => {
      const f = file.files?.[0];
      if (!f) return;
      const url = URL.createObjectURL(f);
      const img = new Image();
      img.onload = () => {
        animator.setImage(img);
        status.textContent = `Image chargée : ${f.name} (${img.width}×${img.height}).`;
      };
      img.src = url;
      cleanups.push(() => URL.revokeObjectURL(url));
    });
  }

  function unmount(): void {
    cook?.destroy();
    cook = null;
    for (const fn of cleanups) fn();
    cleanups = [];
  }

  return { id: 'cook-s2', label: 'Maître Queux (S2)', roomTag: 'Salle 2', mount, unmount };
}
