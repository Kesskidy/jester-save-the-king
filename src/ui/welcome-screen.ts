import { animate } from 'animejs';
import { asset } from '../engine/assets';
import { motionDuration, prefersReducedMotion } from '../engine/motion';

export interface WelcomeScreenOptions {
  hasSavedGame: boolean;
  onNewGame: () => void;
  onResumeGame: () => void;
}

export interface ScreenHandle {
  unmount(): void;
}

export function mountWelcomeScreen(host: HTMLElement, opts: WelcomeScreenOptions): ScreenHandle {
  let activeAnim: { pause(): void } | null = null;

  host.innerHTML = `
    <section class="welcome-screen" aria-label="Écran d'accueil">
      <img class="welcome-bg" src="${asset('salle7/salle7_fond.webp')}" alt="" draggable="false" />
      <div class="welcome-vignette" aria-hidden="true"></div>
      <div class="welcome-card" data-slot="card">
        <div class="welcome-portrait" aria-hidden="true">
          <img src="${asset('common/common_perso_bouffon-face.webp')}" alt="" draggable="false" />
        </div>
        <div class="welcome-content">
          <span class="ui-kicker">Escape Game Médiéval · 7 Salles</span>
          <h1 class="welcome-title">Le Bouffon et le banquet empoisonné</h1>
          <p class="welcome-pitch">
            À dix minutes du banquet royal, un rat gît au sol de l’office près d’un flacon de belladone vide.
            Traverse le château, rassemble les preuves et démasque le traître avant le premier toast…
            sinon, tu perds ta place — voire ta tête.
          </p>
          <div class="welcome-actions">
            ${
              opts.hasSavedGame
                ? `<button type="button" class="ui-btn is-primary welcome-cta" data-action="resume">Reprendre la partie</button>
                   <button type="button" class="ui-btn welcome-cta" data-action="new">Nouvelle partie</button>`
                : `<button type="button" class="ui-btn is-primary welcome-cta" data-action="new">Entrer dans le château</button>`
            }
          </div>
          <p class="welcome-note">Jouable à la souris, au clavier ou au tactile · Sous-titres visuels intégrés.</p>
        </div>
      </div>
    </section>
  `;

  const card = host.querySelector<HTMLElement>('[data-slot="card"]');
  if (card && !prefersReducedMotion()) {
    activeAnim = animate(card, {
      opacity: [0, 1],
      y: [16, 0],
      scale: [0.97, 1],
      duration: motionDuration(420),
      ease: 'outCubic',
    });
  }

  const newBtn = host.querySelector<HTMLButtonElement>('[data-action="new"]');
  const resumeBtn = host.querySelector<HTMLButtonElement>('[data-action="resume"]');

  const onNewClick = (): void => opts.onNewGame();
  const onResumeClick = (): void => opts.onResumeGame();

  newBtn?.addEventListener('click', onNewClick);
  resumeBtn?.addEventListener('click', onResumeClick);
  (resumeBtn ?? newBtn)?.focus({ preventScroll: true });

  return {
    unmount(): void {
      activeAnim?.pause();
      activeAnim = null;
      newBtn?.removeEventListener('click', onNewClick);
      resumeBtn?.removeEventListener('click', onResumeClick);
      host.innerHTML = '';
    },
  };
}
