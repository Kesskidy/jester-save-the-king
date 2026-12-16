import './style.css';
import { animate, createTimeline, createTimer, utils } from 'animejs';
import { asset } from '../../engine/assets';
import { boxStyle, isEditableTarget } from '../../engine/dom';
import { motionDuration, prefersReducedMotion } from '../../engine/motion';
import type { EvidenceId, GameContext, RoomModule } from '../../engine/types';
import { formatTimerDigital } from '../../puzzles/candle-timer';
import {
  canPresentTwins,
  computeRank,
  INNOCENTS,
  initialVerdict,
  isCleared,
  presentEvidence,
  presentTwins,
  type SuspectId,
  type VerdictState,
} from '../../puzzles/verdict';
import { ITEM_VISUALS } from '../../ui/pouch-inventory';
import {
  ACCUSATION_LINES,
  CAPE_TEAR,
  CLEARED_LINES,
  ENDINGS,
  KING_LINES,
  PIROUETTE_FREEZE_MS,
  PIROUETTE_SWEEP_S,
  PIROUETTE_ZONE,
  RANK_LABELS,
  ROOM7_LAYOUT,
  SUSPECTS,
  type EndingId,
} from './data';

type Phase = 'pirouette' | 'verdict' | 'end';
const SUSPECT_IDS: readonly SuspectId[] = ['queux', 'echanson', 'connetable', 'chambellan'];
const SUSPECT_ART: Readonly<Record<SuspectId, string>> = {
  queux: 'salle2/salle2_perso_chef-surpris.webp',
  echanson: 'salle7/salle7_perso_echanson.webp',
  connetable: 'salle7/salle7_perso_connetable.webp',
  chambellan: 'salle7/salle7_perso_chambellan.webp',
};
const KING_FACE = {
  joie: 'salle7/salle7_perso_roi-visage-joie.webp',
  colere: 'salle7/salle7_perso_roi-visage-colere.webp',
  etourdi: 'salle7/salle7_perso_roi-visage-etourdi.webp',
} as const;
const HEART =
  '<svg viewBox="0 0 24 22" aria-hidden="true"><path d="M12 21 2.6 11.6A5.6 5.6 0 0 1 12 4.2a5.6 5.6 0 0 1 9.4 7.4Z"/></svg>';

const JESTER_POSE = {
  idle: 'common/common_perso_bouffon-dos.webp',
  pirouette: 'salle7/salle7_perso_bouffon-pirouette.webp',
  objection: 'salle7/salle7_perso_bouffon-objection.webp',
  salut: 'salle7/salle7_perso_bouffon-salut.webp',
} as const;
type JesterPose = keyof typeof JESTER_POSE;

const evidenceName = (id: EvidenceId): string => ITEM_VISUALS[id].label.replace(' (preuve)', '');

function createRoom7(): RoomModule {
  let rootEl: HTMLElement | null = null;
  let cleanups: Array<() => void> = [];
  let running: Array<{ pause(): unknown }> = [];
  let destroyed = false;

  function listen<K extends keyof HTMLElementEventMap>(
    el: HTMLElement | Window,
    type: K,
    fn: (e: HTMLElementEventMap[K]) => void,
  ): void {
    el.addEventListener(type, fn as EventListener);
    cleanups.push(() => el.removeEventListener(type, fn as EventListener));
  }

  function track<T extends { pause(): unknown }>(a: T): T {
    running.push(a);
    return a;
  }

  function mount(root: HTMLElement, ctx: GameContext): void {
    rootEl = root;
    destroyed = false;
    const { store, hud } = ctx;

    const initialState = store.get();
    const owned: EvidenceId[] = [...initialState.evidence];
    let verdict: VerdictState = initialVerdict(initialState.bellRang);
    const maxHearts = verdict.hearts;
    let phase: Phase = 'pirouette';
    let gaugeOn = false;
    let attempts = 2;
    let needle = 0;
    let needleDir = 1;
    let busy = false;

    hud.setRoomHooks({
      canOpenOverlays: () => phase !== 'end' && !gaugeOn,
      onBeforeOpenOverlay: () => closeZoom(),
      getHintKey: () => (phase === 'pirouette' ? 'room7:pirouette' : 'room7:verdict'),
    });

    root.innerHTML = `
      <div class="s1-scene s7-scene" data-slot="scene">
        <img class="s1-bg" src="${asset('salle7/salle7_fond.webp')}" alt="La salle de banquet">
        ${SUSPECT_IDS.map(
          (id) => `
          <button type="button" class="s1-layer s7-suspect" data-suspect="${id}" disabled
                  aria-label="${SUSPECTS[id].name} : écouter sa déposition" style="${boxStyle(ROOM7_LAYOUT[id])}">
            <img class="s7-art" src="${asset(SUSPECT_ART[id])}" alt="${SUSPECTS[id].name}" draggable="false">
            <span class="s7-badge" hidden>Disculpé</span>
          </button>`,
        ).join('')}
        <div class="s1-layer s7-king" data-slot="king" style="${boxStyle(ROOM7_LAYOUT.roi)}">
          <img class="s7-art" src="${asset('salle7/salle7_perso_roi.webp')}" alt="Le Roi" draggable="false">
        </div>
        <img class="s1-layer" src="${asset('salle7/salle7_obj_tablee.webp')}" alt="" style="${boxStyle(ROOM7_LAYOUT.tablee)}">
        <div class="s1-layer s7-carafe" data-slot="carafe" style="${boxStyle(ROOM7_LAYOUT.carafe)}">
          <img class="s7-art" src="${asset('salle7/salle7_obj_carafe.webp')}" alt="Carafe d’hypocras fumant" draggable="false">
        </div>
        <div class="s1-layer s7-cup" data-slot="cup" style="${boxStyle(ROOM7_LAYOUT.coupe)}">
          <img class="s7-art" src="${asset('salle7/salle7_obj_coupe.webp')}" alt="Coupe du Roi" draggable="false">
        </div>
        <div class="s1-layer s7-puddle" data-slot="puddle" hidden style="${boxStyle(ROOM7_LAYOUT.flaque)}">
          <img class="s7-art" data-slot="puddle-img" src="${asset('salle7/salle7_fx_flaque-hypocras.webp')}" alt="" draggable="false">
        </div>
        <div class="s1-layer s7-jester" data-slot="jester" hidden style="${boxStyle(ROOM7_LAYOUT.bouffon)}">
          <div class="s7-jester-body" data-slot="jester-body">
            <img class="s7-art" data-slot="jester-img" src="${asset(JESTER_POSE.pirouette)}" alt="Le Bouffon" draggable="false">
          </div>
        </div>
        <div class="s7-fly" data-slot="fly" hidden></div>

        <div class="s7-top">
          <div class="s7-hearts" data-slot="hearts" aria-live="polite"></div>
          <div class="s7-counter" data-slot="counter" hidden></div>
        </div>
        <button type="button" class="lab-btn is-primary s7-twins" data-slot="twins" hidden>Présenter les flacons jumeaux à la cour</button>

        <div class="s7-gauge" data-slot="gauge" hidden>
          <div class="s7-gauge-frame" style="background-image:url('${asset('salle7/salle7_ui_jauge-cadre.webp')}')">
            <div class="s7-gauge-track" data-slot="track">
              <span class="s7-gauge-zone" style="left:${PIROUETTE_ZONE.from * 100}%;width:${(PIROUETTE_ZONE.to - PIROUETTE_ZONE.from) * 100}%"></span>
              <img class="s7-gauge-needle" data-slot="needle" src="${asset('salle7/salle7_ui_jauge-curseur.webp')}" alt="" draggable="false">
            </div>
          </div>
          <button type="button" class="lab-btn is-primary s7-gauge-btn" data-slot="pirouette">PIROUETTE ! <small>(clic ou Espace dans le vert)</small></button>
          <small data-slot="attempts">Essais : 2 / 2</small>
        </div>

        <div class="s7-speech" data-slot="speech">
          <img class="s7-speech-face" data-slot="speech-face" alt="">
          <p data-slot="speech-text"></p>
        </div>
        <div class="s1-zoom" data-slot="zoom" hidden></div>
        <div class="s7-end" data-slot="end" hidden></div>
      </div>
    `;

    const q = <T extends HTMLElement>(sel: string): T => root.querySelector<T>(sel)!;
    const slot = <T extends HTMLElement>(name: string): T => q<T>(`[data-slot="${name}"]`);
    const scene = slot('scene');
    const zoom = slot('zoom');
    const speechFace = slot<HTMLImageElement>('speech-face');
    const speechText = slot('speech-text');
    const puddleImg = slot<HTMLImageElement>('puddle-img');
    const suspectEl = (id: SuspectId): HTMLButtonElement => q<HTMLButtonElement>(`[data-suspect="${id}"]`);

    // Fallback visuel propre pour la flaque d'hypocras (tant que le WebP final n'est pas livré)
    const replacePuddleWithFallback = (): void => {
      const div = document.createElement('div');
      div.className = 's7-puddle-fallback';
      div.setAttribute('aria-hidden', 'true');
      puddleImg.replaceWith(div);
    };
    if (puddleImg.complete && puddleImg.naturalWidth === 0) replacePuddleWithFallback();
    else puddleImg.addEventListener('error', replacePuddleWithFallback, { once: true });

    // Fallback visage propre : si un portrait visage n'est pas encore livré, repli sur le buste du Chambellan ou masquage
    listen(speechFace, 'error', () => {
      const fallback = speechFace.dataset.fallback;
      if (fallback && speechFace.dataset.triedFallback !== '1') {
        speechFace.dataset.triedFallback = '1';
        speechFace.classList.add('is-cropped');
        speechFace.src = asset(fallback);
      } else {
        speechFace.hidden = true;
      }
    });

    function say(text: string, face: string | null = null, fallbackFace?: string): void {
      speechFace.dataset.triedFallback = '0';
      speechFace.classList.remove('is-cropped');
      speechFace.dataset.fallback = fallbackFace ?? '';
      speechFace.hidden = !face;
      if (face) speechFace.src = asset(face);
      speechText.textContent = text;
      track(animate(slot('speech'), { opacity: [0.4, 1], y: [8, 0], duration: motionDuration(260), ease: 'outQuad' }));
    }

    function shake(el: Element, amp = 8): void {
      track(
        animate(el, {
          x: [0, -amp, amp, -amp * 0.6, amp * 0.6, 0],
          duration: motionDuration(380),
          ease: 'inOutSine',
          onComplete: () => {
            if (el === scene) (el as HTMLElement).style.transform = '';
          },
        }),
      );
    }

    const jesterImg = slot<HTMLImageElement>('jester-img');
    const jesterBody = slot('jester-body');
    let jesterPose: JesterPose = 'pirouette';
    for (const p of Object.values(JESTER_POSE)) new Image().src = asset(p);
    if (!prefersReducedMotion()) {
      track(animate(jesterImg, { scaleY: [1, 1.018], scaleX: [1, 0.992], duration: 1700, ease: 'inOutSine', loop: true, alternate: true }));
    }

    function setPose(pose: JesterPose, flip = false): void {
      jesterBody.classList.toggle('is-flip', flip);
      if (pose === jesterPose) return;
      jesterPose = pose;
      jesterImg.src = asset(JESTER_POSE[pose]);
      track(animate(jesterBody, { scaleY: [0.94, 1.03, 1], y: [0, -6, 0], duration: motionDuration(320), ease: 'outQuad' }));
    }

    function facesLeft(target: SuspectId): boolean {
      const b = ROOM7_LAYOUT[target];
      const j = ROOM7_LAYOUT.bouffon;
      return b.x + b.w / 2 < j.x + j.w / 2;
    }

    function renderHearts(): void {
      slot('hearts').innerHTML = Array.from(
        { length: maxHearts },
        (_, i) => `<span class="s7-heart${i < verdict.hearts ? '' : ' is-lost'}">${HEART}</span>`,
      ).join('');
      slot('hearts').setAttribute('aria-label', `Patience royale : ${verdict.hearts} cœur(s)`);
    }

    function renderCounter(): void {
      const el = slot('counter');
      el.hidden = phase !== 'verdict';
      el.textContent = `Disculpés ${verdict.cleared.length}/3 · Preuves contre le Chambellan ${verdict.accusations.length}/3`;
    }

    // Boucle jauge de pirouette
    let rafId = 0;
    let last = performance.now();
    function loop(now: number): void {
      if (destroyed) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (gaugeOn && !hud.isAnyOverlayOpen()) {
        needle += (needleDir * dt) / PIROUETTE_SWEEP_S;
        if (needle >= 1) [needle, needleDir] = [1, -1];
        if (needle <= 0) [needle, needleDir] = [0, 1];
        const trackEl = slot('track');
        slot('needle').style.transform = `translateX(${(needle * trackEl.clientWidth).toFixed(1)}px)`;
      }
      rafId = requestAnimationFrame(loop);
    }
    rafId = requestAnimationFrame(loop);
    cleanups.push(() => cancelAnimationFrame(rafId));

    async function startPirouette(): Promise<void> {
      busy = true;
      say(KING_LINES.pour, KING_FACE.joie);
      const tl = track(createTimeline())
        .add(slot('carafe'), { rotate: [0, 28, 0], duration: motionDuration(1400), ease: 'inOutSine' })
        .add(slot('cup'), { y: ['0%', '-60%'], duration: motionDuration(900), ease: 'outQuad' }, '-=300');
      await tl;
      if (destroyed || phase !== 'pirouette') return;
      busy = false;
      gaugeOn = true;
      slot('gauge').hidden = false;
      track(animate(slot('gauge'), { opacity: [0, 1], scale: [0.9, 1], duration: motionDuration(250), ease: 'outBack' }));
      slot<HTMLButtonElement>('pirouette').focus();
    }

    async function firePirouette(): Promise<void> {
      if (!gaugeOn || busy || phase !== 'pirouette') return;
      gaugeOn = false;
      busy = true;
      const hit = needle >= PIROUETTE_ZONE.from && needle <= PIROUETTE_ZONE.to;
      const gauge = slot('gauge');
      gauge.classList.add(hit ? 'is-hit' : 'is-miss');
      if (!hit) {
        store.recordError();
        ctx.audio.playSfx('erreur');
        shake(gauge);
      }
      await track(createTimer({ duration: PIROUETTE_FREEZE_MS }));
      if (destroyed) return;
      gauge.classList.remove('is-hit', 'is-miss');
      if (phase !== 'pirouette') return;
      if (hit) {
        gauge.hidden = true;
        await playPirouette();
        return;
      }
      attempts -= 1;
      slot('attempts').textContent = `Essais : ${attempts} / 2`;
      if (attempts > 0) {
        say(KING_LINES.firstMiss, KING_FACE.joie);
        track(animate(slot('cup'), { y: '-110%', duration: motionDuration(600), ease: 'outQuad' }));
        busy = false;
        gaugeOn = true;
        return;
      }
      gauge.hidden = true;
      say('Le Roi boit une longue gorgée…', KING_FACE.etourdi);
      await track(
        createTimeline()
          .add(slot('cup'), { y: '-150%', duration: motionDuration(500) })
          .add(slot('king'), { rotate: [0, -6, 8, -4], duration: motionDuration(1200), ease: 'inOutSine' })
          .add([slot('king'), slot('cup')], { rotate: 85, y: '40%', opacity: 0, duration: motionDuration(700), ease: 'inQuad' }),
      );
      if (destroyed) return;
      await finish('roi-effondre');
    }

    async function playPirouette(): Promise<void> {
      busy = true;
      const jester = slot('jester');
      jester.hidden = false;
      setPose('pirouette');
      ctx.audio.playSfx('carafe');
      ctx.audio.playMusic('room7-confrontation');
      await track(
        createTimeline()
          .add(jester, { x: ['-120%', '0%'], duration: motionDuration(700), ease: 'outQuad' })
          .add(jester, { y: ['35%', '-10%', '0%'], rotate: [-12, 6, 0], duration: motionDuration(700), ease: 'outSine' }, '<<')
          .add(jesterBody, { scaleX: [1, -1, 1], duration: motionDuration(700), ease: 'inOutSine' }, '<<')
          .add(slot('cup'), { x: '420%', y: '-260%', rotate: 540, opacity: 0, duration: motionDuration(700), ease: 'outQuad' }, '-=150')
          .add(slot('carafe'), { rotate: 110, x: '-60%', y: '160%', duration: motionDuration(550), ease: 'inQuad' }, '<<')
          .add(slot('carafe'), { opacity: 0, duration: motionDuration(120) })
          .add(slot('king'), { x: [0, -10, 10, -6, 0], duration: motionDuration(400) }, '<<'),
      );
      if (destroyed) return;
      slot('puddle').hidden = false;
      track(animate(slot('puddle'), { scale: [0.2, 1], opacity: [0, 1], duration: motionDuration(500), ease: 'outQuad' }));
      setPose('idle');
      say(KING_LINES.saved, KING_FACE.colere);
      await track(animate(slot('king'), { scale: [1, 1.04, 1], duration: motionDuration(2400) }));
      if (destroyed || phase !== 'pirouette') return;
      startVerdict();
    }

    function startVerdict(): void {
      phase = 'verdict';
      busy = false;
      gaugeOn = false;
      slot('gauge').hidden = true;
      for (const id of SUSPECT_IDS) suspectEl(id).disabled = false;
      say(KING_LINES.objection, KING_FACE.colere);
      refreshVerdict();
    }

    function refreshVerdict(): void {
      renderHearts();
      renderCounter();
      slot('twins').hidden = phase !== 'verdict' || !canPresentTwins(verdict, owned);
      for (const id of INNOCENTS) {
        const done = isCleared(verdict, id);
        suspectEl(id).classList.toggle('is-cleared', done);
        suspectEl(id).querySelector<HTMLElement>('.s7-badge')!.hidden = !done;
      }
      suspectEl('chambellan').classList.toggle('is-target', verdict.cleared.length === INNOCENTS.length);
    }

    function openSuspect(id: SuspectId): void {
      if (phase !== 'verdict' || busy) return;
      const s = SUSPECTS[id];
      const cleared = isCleared(verdict, id);
      const face = cleared ? s.faceAfter : s.face;
      zoom.innerHTML = `
        <div class="s1-panel s7-panel">
          <div class="s7-panel-head">
            <img class="s7-panel-face" data-slot="panel-face" src="${asset(face)}" alt="${s.name}" draggable="false">
            <div>
              <h3>${s.name}</h3>
              <p class="s7-deposition">${cleared ? 'Disculpé : il te remercie d’un regard.' : s.deposition}</p>
              <p class="s7-detail">${s.detail}</p>
            </div>
          </div>
          ${
            cleared
              ? ''
              : `<p>Présenter une preuve :</p>
          <div class="s7-evidence">
            ${owned
              .map(
                (e) => `<button type="button" class="wire-card s7-ev" data-present="${e}">
              <img src="${ITEM_VISUALS[e].src ?? ''}" alt=""><span>${evidenceName(e)}</span></button>`,
              )
              .join('')}
          </div>`
          }
          <button type="button" class="lab-btn s1-close">Fermer</button>
        </div>`;
      zoom.hidden = false;
      const panelFace = zoom.querySelector<HTMLImageElement>('[data-slot="panel-face"]');
      if (panelFace) {
        const applyFaceFallback = (): void => {
          if (s.fallbackArt && panelFace.dataset.tried !== '1') {
            panelFace.dataset.tried = '1';
            panelFace.classList.add('is-cropped');
            panelFace.src = asset(s.fallbackArt);
          } else {
            panelFace.hidden = true;
          }
        };
        if (panelFace.complete && panelFace.naturalWidth === 0) applyFaceFallback();
        else panelFace.addEventListener('error', applyFaceFallback, { once: true });
      }
      zoom.querySelector<HTMLElement>('.s1-close')!.addEventListener('click', closeZoom);
      zoom.querySelectorAll<HTMLButtonElement>('[data-present]').forEach((b) =>
        b.addEventListener('click', () => void present(id, b.dataset.present as EvidenceId)),
      );
      zoom.querySelector<HTMLElement>('[data-present], .s1-close')!.focus();
    }

    function closeZoom(): void {
      zoom.hidden = true;
      zoom.innerHTML = '';
    }

    async function flyEvidence(e: EvidenceId, target: SuspectId, stick: boolean): Promise<void> {
      const fly = slot('fly');
      const b = ROOM7_LAYOUT[target];
      const tx = stick ? b.x + (b.w * CAPE_TEAR.x) / 100 : b.x + b.w / 2;
      const ty = stick ? b.y + (b.h * CAPE_TEAR.y) / 100 : b.y + b.h * 0.45;
      fly.innerHTML = `<img src="${ITEM_VISUALS[e].src ?? ''}" alt="">`;
      fly.hidden = false;
      utils.set(fly, { left: `${tx}%`, top: `${ty}%`, x: 0, y: 0, opacity: 1, rotate: 0, scale: 1 });
      const sr = scene.getBoundingClientRect();
      await track(
        animate(fly, {
          x: [sr.width * (0.5 - tx / 100), 0],
          y: [sr.height * (1.05 - ty / 100), 0],
          rotate: [-20, stick ? 8 : 0],
          scale: [1.6, stick ? 0.7 : 1],
          duration: motionDuration(700),
          ease: 'outQuad',
        }),
      );
      if (destroyed) return;
      if (stick) {
        const patch = fly.cloneNode(true) as HTMLElement;
        patch.className = 's7-fly is-stuck';
        patch.removeAttribute('data-slot');
        scene.appendChild(patch);
        track(animate(patch, { scale: [0.7, 0.62], duration: motionDuration(300), ease: 'outBack' }));
      } else {
        await track(animate(fly, { scale: [1, 1.3], opacity: [1, 0], duration: motionDuration(350), delay: motionDuration(200) }));
      }
      fly.hidden = true;
    }

    async function present(suspect: SuspectId, e: EvidenceId): Promise<void> {
      if (busy) return;
      closeZoom();
      const { state, outcome } = presentEvidence(verdict, suspect, e);
      verdict = state;
      const s = SUSPECTS[suspect];
      busy = true;
      const accusing = outcome === 'accusation' || outcome === 'guilty';
      setPose('objection', facesLeft(accusing ? 'chambellan' : suspect));
      switch (outcome) {
        case 'cleared': {
          ctx.audio.playSfx('objection');
          await flyEvidence(e, suspect, false);
          if (destroyed) return;
          const innocent = suspect as Exclude<SuspectId, 'chambellan'>;
          say(`Le Bouffon : « ${CLEARED_LINES[innocent]} »`, s.faceAfter, s.fallbackArt);
          track(animate(suspectEl(suspect), { y: [0, -18, 0], duration: motionDuration(500), ease: 'outQuad' }));
          if (verdict.cleared.length === INNOCENTS.length) {
            hud.notify(KING_LINES.allCleared, 'ok', 5000);
            track(animate(suspectEl('chambellan'), { x: [0, 14], duration: motionDuration(500), ease: 'outQuad' }));
          }
          break;
        }
        case 'accusation':
        case 'guilty': {
          ctx.audio.playSfx('objection');
          await flyEvidence(e, 'chambellan', e === 'lambeau-bleu');
          if (destroyed) return;
          const line = ACCUSATION_LINES[e]!;
          say(
            `Le Bouffon : « ${line.bouffon} » — Le Chambellan : ${line.reply}`,
            outcome === 'guilty' ? s.faceAfter : s.face,
            s.fallbackArt,
          );
          shake(suspectEl('chambellan'), 5);
          break;
        }
        case 'locked':
          say(KING_LINES.locked, KING_FACE.colere);
          break;
        case 'already':
          say(KING_LINES.already, KING_FACE.colere);
          break;
        case 'wrong':
        case 'defeat': {
          store.recordError();
          ctx.audio.playSfx('erreur');
          const lost = slot('hearts').children[verdict.hearts];
          if (lost) track(animate(lost, { scale: [1.4, 1], rotate: [0, -20, 0], duration: motionDuration(500), ease: 'outBack' }));
          say(KING_LINES.wrong[verdict.errors % KING_LINES.wrong.length]!, KING_FACE.colere);
          shake(scene, 6);
          break;
        }
      }
      refreshVerdict();
      if (outcome === 'wrong' || outcome === 'defeat') {
        setPose('idle');
        await track(animate(jesterBody, { scaleY: [1, 0.93, 1], y: [0, 8, 0], duration: motionDuration(600), ease: 'outQuad' }));
      } else if (outcome !== 'guilty') {
        await track(createTimer({ duration: motionDuration(500) }));
        setPose('idle');
      }
      if (destroyed) return;
      busy = false;
      if (outcome === 'guilty') await arrest();
      if (outcome === 'defeat') {
        busy = true;
        await track(animate(scene, { opacity: [1, 0.85, 1], duration: motionDuration(1200) }));
        if (!destroyed) await finish('cachot');
      }
    }

    async function arrest(): Promise<void> {
      busy = true;
      suspectEl('chambellan').classList.add('is-guilty');
      const gap = ROOM7_LAYOUT.chambellan.x - ROOM7_LAYOUT.connetable.x - ROOM7_LAYOUT.connetable.w * 0.45;
      await track(
        animate(suspectEl('connetable'), {
          x: `${(gap / ROOM7_LAYOUT.connetable.w) * 100}%`,
          duration: motionDuration(1600),
          ease: 'inOutSine',
        }),
      );
      if (destroyed) return;
      await track(animate(suspectEl('chambellan'), { rotate: [0, -6, 4, 0], duration: motionDuration(700) }));
      if (destroyed) return;
      setPose('salut');
      await track(createTimer({ duration: motionDuration(1300) }));
      if (!destroyed) await finish('victoire');
    }

    listen(slot('twins'), 'click', () => {
      if (!canPresentTwins(verdict, owned) || busy) return;
      verdict = presentTwins(verdict);
      ctx.audio.playSfx('objection');
      say(KING_LINES.twins, KING_FACE.colere);
      void flyEvidence('flacon-belladone-2', 'chambellan', false);
      refreshVerdict();
    });

    async function finish(id: EndingId): Promise<void> {
      if (phase === 'end' || destroyed) return;
      phase = 'end';
      gaugeOn = false;
      busy = true;
      closeZoom();
      hud.pauseTimer();
      hud.setMode('ending');
      ctx.audio.stopAmbiances();
      ctx.audio.playMusic(id === 'victoire' ? 'victory' : 'defeat');
      if (id === 'roi-effondre') ctx.audio.playSfx('r07-king-fall');
      else if (id === 'cachot') ctx.audio.playSfx('r07-guards');

      const secondsLeft = hud.getRemainingSeconds();
      const paidHints = store.get().paidHintsUsed;
      const totalErrors = verdict.errors;
      const end = ENDINGS[id];
      const won = id === 'victoire';
      const rank = won
        ? RANK_LABELS[computeRank({ secondsLeft, errors: totalErrors, paidHints, twinBonus: verdict.twinBonus })]
        : null;

      const el = slot('end');
      el.className = `s7-end${won ? ' is-win' : ''}`;
      el.innerHTML = `
        <div class="s7-end-card">
          <img class="s7-end-art" data-slot="end-art" src="${asset(`salle7/${end.art}.webp`)}" alt="" draggable="false">
          <h2>${end.title}</h2>
          <p>${end.text}</p>
          ${
            rank
              ? `<p class="s7-rank">Rang : <strong>${rank.title}</strong><br><small>${rank.text}</small></p>
          <p class="s7-stats">Bougie : ${formatTimerDigital(secondsLeft)} · Erreurs : ${totalErrors} · Indices payants : ${paidHints}${verdict.twinBonus ? ' · Bonus des flacons jumeaux' : ''}</p>`
              : ''
          }
          <div class="s7-end-actions">
            ${
              won
                ? `<button type="button" class="ui-btn is-primary" data-action="credits">Voir le générique</button>
                   <button type="button" class="ui-btn" data-action="restart">Nouvelle partie</button>`
                : `<button type="button" class="ui-btn is-primary" data-action="retry-s7">Réessayer la salle 7</button>
                   <button type="button" class="ui-btn" data-action="restart">Nouvelle partie</button>`
            }
          </div>
        </div>`;
      el.hidden = false;

      // Fallback propre si l'illustration de fin n'est pas encore livrée
      const endArt = el.querySelector<HTMLImageElement>('[data-slot="end-art"]');
      if (endArt) {
        const swapEmblem = (): void => {
          const emblem = document.createElement('div');
          emblem.className = 's7-end-emblem';
          emblem.setAttribute('aria-hidden', 'true');
          emblem.textContent = end.emblem;
          endArt.replaceWith(emblem);
        };
        if (endArt.complete && endArt.naturalWidth === 0) swapEmblem();
        else endArt.addEventListener('error', swapEmblem, { once: true });
      }

      el.querySelector<HTMLButtonElement>('[data-action="credits"]')?.addEventListener('click', () => ctx.openCredits());
      el.querySelector<HTMLButtonElement>('[data-action="retry-s7"]')?.addEventListener('click', () => void ctx.retryRoom7());
      el.querySelector<HTMLButtonElement>('[data-action="restart"]')?.addEventListener('click', () => ctx.restartGame());

      await track(animate(el, { opacity: [0, 1], duration: motionDuration(700) }));
      if (!destroyed) {
        el.querySelector<HTMLButtonElement>('button')?.focus();
      }
    }

    for (const id of SUSPECT_IDS) listen(suspectEl(id), 'click', () => openSuspect(id));
    listen(zoom, 'click', (e) => {
      if (e.target === zoom) closeZoom();
    });
    listen(slot('gauge'), 'pointerdown', (e) => {
      e.preventDefault();
      void firePirouette();
    });
    listen(window, 'keydown', (e) => {
      if (isEditableTarget(e.target) || hud.isAnyOverlayOpen()) return;
      if (e.key === 'Escape' && !zoom.hidden) {
        e.preventDefault();
        closeZoom();
      } else if ((e.key === ' ' || e.key === 'Enter') && gaugeOn && !e.repeat) {
        e.preventDefault();
        void firePirouette();
      }
    });

    renderHearts();
    renderCounter();
    void startPirouette();
  }

  function unmount(): void {
    destroyed = true;
    for (const a of running) a.pause();
    running = [];
    for (const c of cleanups) c();
    cleanups = [];
    if (rootEl) {
      rootEl.innerHTML = '';
      rootEl = null;
    }
  }

  return { id: 'room7', mount, unmount };
}

export const room7 = createRoom7();
