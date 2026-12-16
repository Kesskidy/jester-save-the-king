import { animate } from 'animejs';
import { asset } from '../engine/assets';
import { motionDuration, prefersReducedMotion } from '../engine/motion';

export interface WelcomeScreenOptions {
  hasSavedGame: boolean;
  onNewGame: () => void;
  onResumeGame: () => void;
  onCredits: () => void;
}

export interface ScreenHandle {
  unmount(): void;
}

export function mountWelcomeScreen(host: HTMLElement, opts: WelcomeScreenOptions): ScreenHandle {
  let activeAnim: { pause(): void } | null = null;

  host.innerHTML = `
    <section class="welcome-screen" aria-label="Écran d'accueil">
      <img class="welcome-bg" src="${asset('common/common_accueil_fond.webp')}" alt="" draggable="false" />
      <div class="welcome-right" data-slot="panel">
        <img
          class="welcome-logo"
          src="${asset('common/common_accueil_logo.webp')}"
          alt="Belladone"
          draggable="false"
        />
        <nav class="welcome-actions" aria-label="Menu principal">
          ${
            opts.hasSavedGame
              ? `<button type="button" class="welcome-img-btn" data-action="resume" aria-label="Reprendre la partie">
                   <img src="${asset('common/common_accueil_btn-reprendre.webp')}" alt="Reprendre" draggable="false" />
                 </button>`
              : ''
          }
          <button type="button" class="welcome-img-btn is-main" data-action="new" aria-label="Jouer">
            <img src="${asset('common/common_accueil_btn-jouer.webp')}" alt="Jouer" draggable="false" />
          </button>
          <button type="button" class="welcome-img-btn" data-action="howto" aria-label="Comment jouer">
            <img src="${asset('common/common_accueil_btn-comment-jouer.webp')}" alt="Comment jouer" draggable="false" />
          </button>
          <button type="button" class="welcome-img-btn" data-action="credits" aria-label="Crédits">
            <img src="${asset('common/common_accueil_btn-credits.webp')}" alt="Crédits" draggable="false" />
          </button>
        </nav>
      </div>

      <div class="welcome-howto-modal" data-slot="howto-modal" hidden role="dialog" aria-modal="true" aria-label="Comment jouer">
        <div class="ui-card welcome-howto-card">
          <h2 class="ui-card-title">Comment jouer</h2>
          <ul class="welcome-howto-list">
            <li><strong>Explorer :</strong> clique sur les éléments du décor pour fouiller, déplacer et résoudre les énigmes.</li>
            <li><strong>Bourse (bas-gauche) :</strong> clique sur un objet pour l’inspecter, ou glisse deux objets dans la main pour les assembler.</li>
            <li><strong>Carnet libre :</strong> note tes indices et décalages à tout moment.</li>
            <li><strong>Rat fantôme (bas-droite) :</strong> s’il apparaît après un moment, il te souffle un coup de pouce ; reclique dessus pour plus d’aide.</li>
            <li><strong>Pause :</strong> touche <b>P</b> (ou le bouton <b>⏸</b> en haut à droite) pour mettre le jeu, le son et la bougie en pause.</li>
          </ul>
        </div>
      </div>
    </section>
  `;

  const panel = host.querySelector<HTMLElement>('[data-slot="panel"]');
  const howtoModal = host.querySelector<HTMLElement>('[data-slot="howto-modal"]')!;
  if (panel && !prefersReducedMotion()) {
    activeAnim = animate(panel, {
      opacity: [0, 1],
      y: [14, 0],
      duration: motionDuration(380),
      ease: 'outCubic',
    });
  }

  const newBtn = host.querySelector<HTMLButtonElement>('[data-action="new"]');
  const resumeBtn = host.querySelector<HTMLButtonElement>('[data-action="resume"]');
  const howtoBtn = host.querySelector<HTMLButtonElement>('[data-action="howto"]');
  const creditsBtn = host.querySelector<HTMLButtonElement>('[data-action="credits"]');

  const openHowto = (): void => {
    howtoModal.hidden = false;
  };
  const closeHowto = (): void => {
    if (howtoModal.hidden) return;
    howtoModal.hidden = true;
    howtoBtn?.focus({ preventScroll: true });
  };

  const onNewClick = (): void => opts.onNewGame();
  const onResumeClick = (): void => opts.onResumeGame();
  const onHowtoClick = (): void => openHowto();
  const onCreditsClick = (): void => opts.onCredits();
  const onHowtoModalClick = (e: MouseEvent): void => {
    if (e.target === howtoModal) closeHowto();
  };
  const onKeyDown = (e: KeyboardEvent): void => {
    if (e.key === 'Escape' && !howtoModal.hidden) {
      e.stopImmediatePropagation();
      closeHowto();
    }
  };

  newBtn?.addEventListener('click', onNewClick);
  resumeBtn?.addEventListener('click', onResumeClick);
  howtoBtn?.addEventListener('click', onHowtoClick);
  creditsBtn?.addEventListener('click', onCreditsClick);
  howtoModal.addEventListener('click', onHowtoModalClick);
  window.addEventListener('keydown', onKeyDown, true);

  return {
    unmount(): void {
      activeAnim?.pause();
      activeAnim = null;
      newBtn?.removeEventListener('click', onNewClick);
      resumeBtn?.removeEventListener('click', onResumeClick);
      howtoBtn?.removeEventListener('click', onHowtoClick);
      creditsBtn?.removeEventListener('click', onCreditsClick);
      howtoModal.removeEventListener('click', onHowtoModalClick);
      window.removeEventListener('keydown', onKeyDown, true);
      host.innerHTML = '';
    },
  };
}
