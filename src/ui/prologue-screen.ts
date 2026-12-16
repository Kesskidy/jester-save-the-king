import { animate } from 'animejs';
import { asset } from '../engine/assets';
import { motionDuration, prefersReducedMotion } from '../engine/motion';
import type { ScreenHandle } from './welcome-screen';

export interface PrologueScreenOptions {
  onStart: () => void;
}

/**
 * Écran de mise en situation RP (voix de Maître du jeu) affiché juste après la cinématique d'intro
 * pour poser clairement les enjeux et l'objectif avant de lancer le chrono en Salle 1.
 */
export function mountPrologueScreen(host: HTMLElement, opts: PrologueScreenOptions): ScreenHandle {
  let finished = false;
  let activeAnim: { pause(): void } | null = null;

  const startOnce = (): void => {
    if (finished) return;
    finished = true;
    opts.onStart();
  };

  host.innerHTML = `
    <section class="prologue-screen" aria-label="Mise en situation">
      <img class="prologue-bg" src="${asset('salle1/salle1_fond.webp')}" alt="" draggable="false" />
      <div class="prologue-vignette" aria-hidden="true"></div>
      <div class="ui-card prologue-card" data-slot="card">
        <span class="ui-kicker">À quelques minutes du banquet royal</span>
        <h2 class="ui-card-title">L’heure tourne, Bouffon…</h2>
        <div class="prologue-body">
          <p>
            Alors que la cour s’apprête à passer à table, tu viens de surprendre une ombre quitter l’office.
            À tes pieds gît un rat sans vie, près d’un flacon de <strong>belladone</strong> vide.
          </p>
          <p>
            Quelqu’un compte empoisonner le Roi ce soir. Si tu donnes l’alerte les mains vides, personne ne croira
            un simple fou, et c’est toi qu’on accusera du crime.
          </p>
          <p class="prologue-goal">
            Traverse les salles du château, rassemble les preuves et démasque le véritable traître devant Sa Majesté avant le premier toast.
          </p>
        </div>
        <button type="button" class="ui-btn is-primary prologue-cta" data-action="start">Commencer l’enquête</button>
      </div>
    </section>
  `;

  const card = host.querySelector<HTMLElement>('[data-slot="card"]');
  const startBtn = host.querySelector<HTMLButtonElement>('[data-action="start"]');

  if (card && !prefersReducedMotion()) {
    activeAnim = animate(card, {
      opacity: [0, 1],
      y: [14, 0],
      duration: motionDuration(360),
      ease: 'outCubic',
    });
  }

  const onKeyDown = (e: KeyboardEvent): void => {
    if (e.repeat) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      startOnce();
    }
  };

  let rafKeyId = 0;
  let keyAttached = false;
  rafKeyId = window.requestAnimationFrame(() => {
    window.addEventListener('keydown', onKeyDown);
    keyAttached = true;
  });

  startBtn?.addEventListener('click', startOnce);

  return {
    unmount(): void {
      activeAnim?.pause();
      activeAnim = null;
      window.cancelAnimationFrame(rafKeyId);
      if (keyAttached) window.removeEventListener('keydown', onKeyDown);
      startBtn?.removeEventListener('click', startOnce);
      host.innerHTML = '';
    },
  };
}
