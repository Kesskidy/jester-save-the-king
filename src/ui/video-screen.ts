import { asset } from '../engine/assets';
import { bindVideoToAudioSettings } from '../engine/media-audio';
import { audioSettings } from '../engine/audio-settings';
import type { ScreenHandle } from './welcome-screen';

export interface VideoScreenOptions {
  /** Chemin relatif à `public/assets/` (ex. `common/common_video_intro.webm`) */
  videoPath: string;
  ariaLabel: string;
  skipLabel?: string;
  fallbackTitle: string;
  fallbackText: string;
  onComplete: () => void;
}

export function mountVideoScreen(host: HTMLElement, opts: VideoScreenOptions): ScreenHandle {
  let finished = false;
  let unmounted = false;
  const cleanups: Array<() => void> = [];

  const finishOnce = (): void => {
    if (finished || unmounted) return;
    finished = true;
    opts.onComplete();
  };

  host.innerHTML = `
    <section class="video-screen" aria-label="${opts.ariaLabel}">
      <video
        class="video-screen-player"
        data-slot="video"
        src="${asset(opts.videoPath)}"
        playsinline
        preload="auto"
        disablepictureinpicture
        disableremoteplayback
      ></video>
      <div class="video-screen-fallback ui-card" data-slot="fallback" hidden>
        <h2 class="ui-card-title">${opts.fallbackTitle}</h2>
        <p class="ui-card-body">${opts.fallbackText}</p>
        <button type="button" class="ui-btn is-primary" data-action="continue">Continuer</button>
      </div>
      <div class="video-screen-controls" data-slot="controls">
        <button type="button" class="ui-btn is-primary" data-action="unmute" hidden>Activer le son</button>
        <button type="button" class="ui-btn is-ghost" data-action="skip">${opts.skipLabel ?? 'Passer ›'}</button>
      </div>
    </section>
  `;

  const video = host.querySelector<HTMLVideoElement>('[data-slot="video"]')!;
  const fallbackEl = host.querySelector<HTMLElement>('[data-slot="fallback"]')!;
  const controlsEl = host.querySelector<HTMLElement>('[data-slot="controls"]')!;
  const unmuteBtn = host.querySelector<HTMLButtonElement>('[data-action="unmute"]')!;
  const skipBtn = host.querySelector<HTMLButtonElement>('[data-action="skip"]')!;
  const continueBtn = host.querySelector<HTMLButtonElement>('[data-action="continue"]')!;

  const unbindAudio = bindVideoToAudioSettings(video, audioSettings);
  const unsubUnmuteHint = audioSettings.subscribe((s) => {
    if (!s.muted && s.volume > 0 && !unmuteBtn.hidden) {
      unmuteBtn.hidden = true;
      if (video.paused && !unmounted && !finished && !video.hidden) {
        void video.play().catch(() => undefined);
      }
    }
  });
  cleanups.push(unbindAudio, unsubUnmuteHint);

  const showFallback = (): void => {
    if (unmounted) return;
    video.pause();
    video.hidden = true;
    controlsEl.hidden = true;
    fallbackEl.hidden = false;
    continueBtn.focus({ preventScroll: true });
  };

  const onEnded = (): void => finishOnce();
  const onError = (): void => showFallback();
  const onSkip = (): void => finishOnce();
  const onUnmute = (): void => {
    unmuteBtn.hidden = true;
    if (audioSettings.get().muted) {
      audioSettings.setMuted(false);
    }
    video.muted = audioSettings.get().muted;
    void video.play().catch(() => undefined);
  };

  const onVisibility = (): void => {
    if (unmounted || finished || video.hidden) return;
    if (document.hidden) {
      video.pause();
    } else {
      void video.play().catch(() => undefined);
    }
  };

  const isInteractiveControl = (target: EventTarget | null): boolean => {
    if (!(target instanceof Element)) return false;
    return Boolean(target.closest('button, input, select, textarea, a, [role="button"], [role="slider"]'));
  };

  const onKeyDown = (e: KeyboardEvent): void => {
    if (e.repeat) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      finishOnce();
      return;
    }
    if ((e.key === ' ' || e.key === 'Enter') && !isInteractiveControl(e.target)) {
      e.preventDefault();
      finishOnce();
    }
  };

  video.addEventListener('ended', onEnded);
  video.addEventListener('error', onError);
  skipBtn.addEventListener('click', onSkip);
  continueBtn.addEventListener('click', onSkip);
  unmuteBtn.addEventListener('click', onUnmute);
  document.addEventListener('visibilitychange', onVisibility);

  // Diffère l'écoute clavier d'une frame pour éviter qu'un appui sur Entrée depuis l'écran d'accueil ne passe immédiatement la vidéo
  let keyListenerAttached = false;
  const keyRafId = window.requestAnimationFrame(() => {
    if (unmounted || finished) return;
    window.addEventListener('keydown', onKeyDown);
    keyListenerAttached = true;
  });

  cleanups.push(
    () => window.cancelAnimationFrame(keyRafId),
    () => {
      if (keyListenerAttached) window.removeEventListener('keydown', onKeyDown);
    },
    () => video.removeEventListener('ended', onEnded),
    () => video.removeEventListener('error', onError),
    () => skipBtn.removeEventListener('click', onSkip),
    () => continueBtn.removeEventListener('click', onSkip),
    () => unmuteBtn.removeEventListener('click', onUnmute),
    () => document.removeEventListener('visibilitychange', onVisibility),
  );

  // Lecture avec fallback muet si l'autoplay sonore est bloqué par le navigateur
  const playAttempt = video.play();
  if (playAttempt) {
    void playAttempt.catch(() => {
      if (unmounted || finished) return;
      video.muted = true;
      if (!audioSettings.get().muted) {
        unmuteBtn.hidden = false;
      }
      void video.play().catch(() => {
        showFallback();
      });
    });
  }

  return {
    unmount(): void {
      unmounted = true;
      for (const fn of cleanups) fn();
      cleanups.length = 0;
      video.pause();
      video.removeAttribute('src');
      video.load();
      host.innerHTML = '';
    },
  };
}
