import { animate, createTimeline, createTimer, utils } from 'animejs';
import { asset } from '../../engine/assets';
import { motionDuration, prefersReducedMotion } from '../../engine/motion';
import type { EvidenceId, LabDemo } from '../../engine/types';
import { ITEM_VISUALS } from '../../ui/pouch-inventory';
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
import { bindPlaceholders } from './cell-s4';
import type { LayerBox } from './room1-layout';
import {
  ACCUSATION_LINES,
  CAPE_TEAR,
  CLEARED_LINES,
  ENDINGS,
  HINT_COSTS,
  KING_LINES,
  PIROUETTE_FREEZE_MS,
  PIROUETTE_SWEEP_S,
  PIROUETTE_ZONE,
  RANK_LABELS,
  RAT_HINTS,
  ROOM7_LAYOUT,
  START_EVIDENCE,
  START_SECONDS,
  SUSPECTS,
  type EndingId,
} from './room7-data';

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

/** Poses du Bouffon (vu de dos, face à la cour). */
const JESTER_POSE = {
  idle: 'common/common_perso_bouffon-dos.webp',
  pirouette: 'salle7/salle7_perso_bouffon-pirouette.webp',
  objection: 'salle7/salle7_perso_bouffon-objection.webp',
  salut: 'salle7/salle7_perso_bouffon-salut.webp',
} as const;
type JesterPose = keyof typeof JESTER_POSE;

const box = (b: LayerBox): string => `left:${b.x}%;top:${b.y}%;width:${b.w}%;height:${b.h}%`;
/** Image avec placeholder au nom final si l'asset n'existe pas encore (bindPlaceholders). */
const art = (path: string, cls: string, alt = ''): string =>
  `<img class="${cls}" data-art="${path.split('/').pop()!.replace('.webp', '')}" src="${asset(path)}" alt="${alt}" draggable="false">`;
const evidenceName = (id: EvidenceId): string => ITEM_VISUALS[id].label.replace(' (preuve)', '');
const clock = (s: number): string => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export function createBanquetS7Demo(): LabDemo {
  let rootEl: HTMLElement | null = null;
  let cleanups: (() => void)[] = [];
  let running: { pause(): unknown }[] = [];
  let bellRang = false; // gardé d'un reset à l'autre : bouton de test « Cloche sonnée »

  function listen<K extends keyof HTMLElementEventMap>(el: HTMLElement, type: K, fn: (e: HTMLElementEventMap[K]) => void): void {
    el.addEventListener(type, fn as EventListener);
    cleanups.push(() => el.removeEventListener(type, fn as EventListener));
  }
  function track<T extends { pause(): unknown }>(a: T): T {
    running.push(a);
    return a;
  }

  function mount(root: HTMLElement): void {
    rootEl = root;
    const owned = [...START_EVIDENCE];
    let verdict: VerdictState = initialVerdict(bellRang);
    const maxHearts = verdict.hearts;
    let phase: Phase = 'pirouette';
    let gaugeOn = false;
    let attempts = 2;
    let needle = 0;
    let needleDir = 1;
    const sweep = PIROUETTE_SWEEP_S;
    let secondsLeft = START_SECONDS;
    let paidHints = 0;
    const hintTier = { pirouette: 0, verdict: 0 };
    let busy = false;

    root.innerHTML = `
      <div class="lab-hud">
        <span><strong>Salle 7 — La salle de banquet</strong> <small>(pirouette puis verdict)</small></span>
        <div class="lab-hud-actions">
          <button type="button" class="lab-btn" data-action="hint">Indice du rat</button>
          <button type="button" class="lab-btn${bellRang ? ' is-primary' : ''}" data-action="bell">Cloche sonnée : ${bellRang ? 'oui (2 ♥)' : 'non (3 ♥)'}</button>
          <button type="button" class="lab-btn" data-action="skip">Passer la pirouette</button>
          <button type="button" class="lab-btn" data-action="late">Bougie à 0:15</button>
          <button type="button" class="lab-btn" data-action="reset">Reset</button>
        </div>
      </div>
      <div class="s1-wrap">
        <div class="s1-scene s7-scene" data-slot="scene">
          <img class="s1-bg" src="${asset('salle7/salle7_fond.webp')}" alt="La salle de banquet">
          ${SUSPECT_IDS.map((id) => `
          <button type="button" class="s1-layer s7-suspect" data-suspect="${id}" disabled
                  aria-label="${SUSPECTS[id].name} : écouter sa déposition" style="${box(ROOM7_LAYOUT[id])}">
            ${art(SUSPECT_ART[id], 's7-art', SUSPECTS[id].name)}
            <span class="s7-badge" hidden>Disculpé</span>
          </button>`).join('')}
          <div class="s1-layer s7-king" data-slot="king" style="${box(ROOM7_LAYOUT.roi)}">
            ${art('salle7/salle7_perso_roi.webp', 's7-art', 'Le Roi')}
          </div>
          <img class="s1-layer" src="${asset('salle7/salle7_obj_tablee.webp')}" alt="" style="${box(ROOM7_LAYOUT.tablee)}">
          <div class="s1-layer s7-carafe" data-slot="carafe" style="${box(ROOM7_LAYOUT.carafe)}">
            <img class="s7-art" src="${asset('salle7/salle7_obj_carafe.webp')}" alt="Carafe d’hypocras fumant">
          </div>
          <div class="s1-layer s7-cup" data-slot="cup" style="${box(ROOM7_LAYOUT.coupe)}">${art('salle7/salle7_obj_coupe.webp', 's7-art', 'Coupe du Roi')}</div>
          <div class="s1-layer s7-puddle" data-slot="puddle" hidden style="${box(ROOM7_LAYOUT.flaque)}">${art('salle7/salle7_fx_flaque-hypocras.webp', 's7-art')}</div>
          <div class="s1-layer s7-jester" data-slot="jester" hidden style="${box(ROOM7_LAYOUT.bouffon)}">
            <div class="s7-jester-body" data-slot="jester-body"><img class="s7-art" data-slot="jester-img" src="${asset(JESTER_POSE.pirouette)}" alt="Le Bouffon" draggable="false"></div>
          </div>
          <div class="s7-fly" data-slot="fly" hidden></div>

          <div class="s7-top">
            <div class="s7-hearts" data-slot="hearts" aria-live="polite"></div>
            <div class="s7-candle" data-slot="candle" role="timer" aria-label="Temps restant"><span data-slot="candle-fill"></span><b data-slot="candle-time"></b></div>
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
        <div class="s1-inventory" aria-label="Preuves">
          ${owned.map((id) => `<span class="wire-card s1-item"><img src="${ITEM_VISUALS[id].src ?? ''}" alt=""><span>${evidenceName(id)}</span></span>`).join('')}
        </div>
      </div>
      <div class="lab-status" data-slot="status"></div>
    `;

    const q = <T extends HTMLElement>(sel: string): T => root.querySelector<T>(sel)!;
    const slot = <T extends HTMLElement>(name: string): T => q<T>(`[data-slot="${name}"]`);
    const scene = slot('scene');
    const zoom = slot('zoom');
    const speechFace = slot<HTMLImageElement>('speech-face');
    const speechText = slot('speech-text');
    const suspectEl = (id: SuspectId): HTMLButtonElement => q<HTMLButtonElement>(`[data-suspect="${id}"]`);
    bindPlaceholders(scene);
    // visage pas encore livré (Chambellan) : on masque la vignette plutôt qu'une image cassée
    listen(speechFace, 'error', () => {
      speechFace.hidden = true;
    });

    function setStatus(msg: string, tone: 'neutral' | 'ok' | 'err' = 'neutral'): void {
      const el = slot('status');
      el.textContent = msg;
      el.className = `lab-status${tone === 'ok' ? ' is-ok' : tone === 'err' ? ' is-err' : ''}`;
    }
    /** Bulle de dialogue en bas de la scène (le texte double tout le son : jouable sans audio). */
    function say(text: string, face: string | null = null, tone: 'neutral' | 'ok' | 'err' = 'neutral'): void {
      speechFace.hidden = !face;
      if (face) speechFace.src = asset(face);
      speechText.textContent = text;
      setStatus(text, tone);
      track(animate(slot('speech'), { opacity: [0.4, 1], y: [8, 0], duration: motionDuration(260), ease: 'outQuad' }));
    }
    function shake(el: Element, amp = 8): void {
      track(animate(el, { x: [0, -amp, amp, -amp * 0.6, amp * 0.6, 0], duration: motionDuration(380), ease: 'inOutSine' }));
    }

    // ── Le Bouffon au premier plan : respiration au repos, changement de pose avec un petit rebond
    const jesterImg = slot<HTMLImageElement>('jester-img');
    const jesterBody = slot('jester-body');
    let jesterPose: JesterPose = 'pirouette';
    for (const p of Object.values(JESTER_POSE)) new Image().src = asset(p); // préchargées : pas de clignotement
    if (!prefersReducedMotion()) {
      track(animate(jesterImg, { scaleY: [1, 1.018], scaleX: [1, 0.992], duration: 1700, ease: 'inOutSine', loop: true, alternate: true }));
    }
    /** Change de pose ; flip = tourné vers la gauche (les poses pointent vers la droite). */
    function setPose(pose: JesterPose, flip = false): void {
      jesterBody.classList.toggle('is-flip', flip);
      if (pose === jesterPose) return;
      jesterPose = pose;
      jesterImg.src = asset(JESTER_POSE[pose]);
      track(animate(jesterBody, { scaleY: [0.94, 1.03, 1], y: [0, -6, 0], duration: motionDuration(320), ease: 'outQuad' }));
    }
    /** Le Bouffon fait face au suspect : s'il est à sa gauche, il se retourne. */
    function facesLeft(target: SuspectId): boolean {
      const b = ROOM7_LAYOUT[target];
      const j = ROOM7_LAYOUT.bouffon;
      return b.x + b.w / 2 < j.x + j.w / 2;
    }

    // ── Cœurs de patience et bougie
    function renderHearts(): void {
      slot('hearts').innerHTML = Array.from({ length: maxHearts }, (_, i) =>
        `<span class="s7-heart${i < verdict.hearts ? '' : ' is-lost'}">${HEART}</span>`).join('');
      slot('hearts').setAttribute('aria-label', `Patience royale : ${verdict.hearts} cœur(s)`);
    }
    function renderCandle(): void {
      slot('candle-fill').style.transform = `scaleX(${Math.max(0, secondsLeft / START_SECONDS).toFixed(3)})`;
      slot('candle-time').textContent = clock(Math.max(0, secondsLeft));
      slot('candle').classList.toggle('is-low', secondsLeft <= 60);
    }
    function renderCounter(): void {
      const el = slot('counter');
      el.hidden = phase !== 'verdict';
      el.textContent = `Disculpés ${verdict.cleared.length}/3 · Preuves contre le Chambellan ${verdict.accusations.length}/3`;
    }
    const tick = window.setInterval(() => {
      if (phase === 'end') return;
      secondsLeft -= 1;
      renderCandle();
      if (secondsLeft <= 0) void finish('temps-ecoule');
    }, 1000);
    cleanups.push(() => window.clearInterval(tick));

    // ── Phase A : la pirouette
    let rafId = 0;
    let last = performance.now();
    function loop(now: number): void {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (gaugeOn) {
        needle += (needleDir * dt) / sweep;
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
      // l'Échanson verse : la carafe s'incline vers la coupe, puis le Roi la lève
      const tl = track(createTimeline())
        .add(slot('carafe'), { rotate: [0, 28, 0], duration: motionDuration(1400), ease: 'inOutSine' })
        .add(slot('cup'), { y: ['0%', '-60%'], duration: motionDuration(900), ease: 'outQuad' }, '-=300');
      await tl;
      if (phase !== 'pirouette') return;
      busy = false;
      gaugeOn = true;
      slot('gauge').hidden = false;
      track(animate(slot('gauge'), { opacity: [0, 1], scale: [0.9, 1], duration: motionDuration(250), ease: 'outBack' }));
      slot<HTMLButtonElement>('pirouette').focus();
    }

    async function firePirouette(): Promise<void> {
      if (!gaugeOn || busy || phase !== 'pirouette') return;
      // l'aiguille se fige immédiatement à l'endroit du clic, et c'est cette position qui est jugée
      gaugeOn = false;
      busy = true;
      const hit = needle >= PIROUETTE_ZONE.from && needle <= PIROUETTE_ZONE.to;
      const gauge = slot('gauge');
      gauge.classList.add(hit ? 'is-hit' : 'is-miss');
      if (!hit) shake(gauge);
      await track(createTimer({ duration: PIROUETTE_FREEZE_MS }));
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
        say(KING_LINES.firstMiss, KING_FACE.joie, 'err');
        track(animate(slot('cup'), { y: '-110%', duration: motionDuration(600), ease: 'outQuad' }));
        busy = false;
        gaugeOn = true;
        return;
      }
      gauge.hidden = true;
      // le Roi boit, vacille et s'effondre derrière la table
      say('Le Roi boit une longue gorgée…', KING_FACE.etourdi, 'err');
      await track(createTimeline()
        .add(slot('cup'), { y: '-150%', duration: motionDuration(500) })
        .add(slot('king'), { rotate: [0, -6, 8, -4], duration: motionDuration(1200), ease: 'inOutSine' })
        .add([slot('king'), slot('cup')], { rotate: 85, y: '40%', opacity: 0, duration: motionDuration(700), ease: 'inQuad' }));
      await finish('roi-effondre');
    }

    async function playPirouette(): Promise<void> {
      busy = true;
      const jester = slot('jester');
      jester.hidden = false;
      setPose('pirouette');
      await track(createTimeline()
        // le Bouffon bondit du bord de la scène en arc, en tournant sur lui-même…
        .add(jester, { x: ['-120%', '0%'], duration: motionDuration(700), ease: 'outQuad' })
        .add(jester, { y: ['35%', '-10%', '0%'], rotate: [-12, 6, 0], duration: motionDuration(700), ease: 'outSine' }, '<<')
        .add(jesterBody, { scaleX: [1, -1, 1], duration: motionDuration(700), ease: 'inOutSine' }, '<<')
        // …la coupe s'envole, la carafe bascule et se fracasse sur les dalles
        .add(slot('cup'), { x: '420%', y: '-260%', rotate: 540, opacity: 0, duration: motionDuration(700), ease: 'outQuad' }, '-=150')
        .add(slot('carafe'), { rotate: 110, x: '-60%', y: '160%', duration: motionDuration(550), ease: 'inQuad' }, '<<')
        .add(slot('carafe'), { opacity: 0, duration: motionDuration(120) })
        .add(slot('king'), { x: [0, -10, 10, -6, 0], duration: motionDuration(400) }, '<<'));
      slot('puddle').hidden = false;
      track(animate(slot('puddle'), { scale: [0.2, 1], opacity: [0, 1], duration: motionDuration(500), ease: 'outQuad' }));
      // il retombe sur ses pieds, de dos, face au Roi furieux
      setPose('idle');
      say(KING_LINES.saved, KING_FACE.colere, 'ok');
      await track(animate(slot('king'), { scale: [1, 1.04, 1], duration: motionDuration(2600) }));
      if (phase !== 'pirouette') return;
      startVerdict();
    }

    // ── Phase B : l'objection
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
            ${art(face, 's7-panel-face', s.name)}
            <div>
              <h3>${s.name}</h3>
              <p class="s7-deposition">${cleared ? 'Disculpé : il te remercie d’un regard.' : s.deposition}</p>
              <p class="s7-detail">${s.detail}</p>
            </div>
          </div>
          ${cleared ? '' : `<p>Présenter une preuve :</p>
          <div class="s7-evidence">
            ${owned.map((e) => `<button type="button" class="wire-card s7-ev" data-present="${e}">
              <img src="${ITEM_VISUALS[e].src ?? ''}" alt=""><span>${evidenceName(e)}</span></button>`).join('')}
          </div>`}
          <button type="button" class="lab-btn s1-close">Fermer</button>
        </div>`;
      zoom.hidden = false;
      bindPlaceholders(zoom);
      zoom.querySelector<HTMLElement>('.s1-close')!.addEventListener('click', closeZoom);
      zoom.querySelectorAll<HTMLButtonElement>('[data-present]').forEach((b) =>
        b.addEventListener('click', () => void present(id, b.dataset.present as EvidenceId)));
      zoom.querySelector<HTMLElement>('[data-present], .s1-close')!.focus();
    }
    function closeZoom(): void {
      zoom.hidden = true;
      zoom.innerHTML = '';
    }

    /** La preuve vole du sac vers sa cible ; le lambeau reste accroché à la déchirure (raccord). */
    async function flyEvidence(e: EvidenceId, target: SuspectId, stick: boolean): Promise<void> {
      const fly = slot('fly');
      const b = ROOM7_LAYOUT[target];
      const tx = stick ? b.x + (b.w * CAPE_TEAR.x) / 100 : b.x + b.w / 2;
      const ty = stick ? b.y + (b.h * CAPE_TEAR.y) / 100 : b.y + b.h * 0.45;
      fly.innerHTML = `<img src="${ITEM_VISUALS[e].src ?? ''}" alt="">`;
      fly.hidden = false;
      utils.set(fly, { left: `${tx}%`, top: `${ty}%`, x: 0, y: 0, opacity: 1, rotate: 0, scale: 1 });
      const sr = scene.getBoundingClientRect();
      await track(animate(fly, {
        x: [sr.width * (0.5 - tx / 100), 0],
        y: [sr.height * (1.05 - ty / 100), 0],
        rotate: [-20, stick ? 8 : 0],
        scale: [1.6, stick ? 0.7 : 1],
        duration: motionDuration(700),
        ease: 'outQuad',
      }));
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
          await flyEvidence(e, suspect, false);
          const innocent = suspect as Exclude<SuspectId, 'chambellan'>;
          say(`Le Bouffon : « ${CLEARED_LINES[innocent]} »`, s.faceAfter, 'ok');
          track(animate(suspectEl(suspect), { y: [0, -18, 0], duration: motionDuration(500), ease: 'outQuad' }));
          if (verdict.cleared.length === INNOCENTS.length) {
            setStatus(`${speechText.textContent ?? ''} — ${KING_LINES.allCleared}`, 'ok');
            track(animate(suspectEl('chambellan'), { x: [0, 14], duration: motionDuration(500), ease: 'outQuad' }));
          }
          break;
        }
        case 'accusation':
        case 'guilty': {
          await flyEvidence(e, 'chambellan', e === 'lambeau-bleu');
          const line = ACCUSATION_LINES[e]!;
          say(`Le Bouffon : « ${line.bouffon} » — Le Chambellan : ${line.reply}`, s.face, 'ok');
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
          const lost = slot('hearts').children[verdict.hearts];
          if (lost) track(animate(lost, { scale: [1.4, 1], rotate: [0, -20, 0], duration: motionDuration(500), ease: 'outBack' }));
          say(KING_LINES.wrong[verdict.errors % KING_LINES.wrong.length]!, KING_FACE.colere, 'err');
          shake(scene, 6);
          break;
        }
      }
      refreshVerdict();
      if (outcome === 'wrong' || outcome === 'defeat') {
        // pris en faute, il rentre la tête dans les épaules
        setPose('idle');
        await track(animate(jesterBody, { scaleY: [1, 0.93, 1], y: [0, 8, 0], duration: motionDuration(600), ease: 'outQuad' }));
      } else if (outcome !== 'guilty') {
        await track(createTimer({ duration: motionDuration(500) }));
        setPose('idle');
      }
      busy = false;
      if (outcome === 'guilty') await arrest();
      if (outcome === 'defeat') {
        busy = true;
        await track(animate(scene, { opacity: [1, 0.85, 1], duration: motionDuration(1200) }));
        await finish('cachot');
      }
    }

    async function arrest(): Promise<void> {
      busy = true;
      suspectEl('chambellan').classList.add('is-guilty');
      // le Connétable, innocenté, va lui-même passer les fers au Chambellan
      const gap = ROOM7_LAYOUT.chambellan.x - ROOM7_LAYOUT.connetable.x - ROOM7_LAYOUT.connetable.w * 0.45;
      await track(animate(suspectEl('connetable'), {
        x: `${(gap / ROOM7_LAYOUT.connetable.w) * 100}%`,
        duration: motionDuration(1600),
        ease: 'inOutSine',
      }));
      await track(animate(suspectEl('chambellan'), { rotate: [0, -6, 4, 0], duration: motionDuration(700) }));
      // révérence du Bouffon devant la cour
      setPose('salut');
      await track(createTimer({ duration: motionDuration(1300) }));
      await finish('victoire');
    }

    listen(slot('twins'), 'click', () => {
      if (!canPresentTwins(verdict, owned) || busy) return;
      verdict = presentTwins(verdict);
      say(KING_LINES.twins, KING_FACE.colere, 'ok');
      void flyEvidence('flacon-belladone-2', 'chambellan', false);
      refreshVerdict();
    });

    // ── Fins
    async function finish(id: EndingId): Promise<void> {
      if (phase === 'end') return;
      phase = 'end';
      gaugeOn = false;
      busy = true;
      closeZoom();
      const end = ENDINGS[id];
      const won = id === 'victoire';
      const rank = won ? RANK_LABELS[computeRank({ secondsLeft, errors: verdict.errors, paidHints, twinBonus: verdict.twinBonus })] : null;
      const el = slot('end');
      el.className = `s7-end${won ? ' is-win' : ''}`;
      el.innerHTML = `
        <div class="s7-end-card">
          ${art(`salle7/${end.art}.webp`, 's7-end-art')}
          <h2>${end.title}</h2>
          <p>${end.text}</p>
          ${rank ? `<p class="s7-rank">Rang : <strong>${rank.title}</strong><br><small>${rank.text}</small></p>
          <p class="s7-stats">Bougie : ${clock(Math.max(0, secondsLeft))} · Erreurs : ${verdict.errors} · Indices payants : ${paidHints}${verdict.twinBonus ? ' · Bonus des flacons jumeaux' : ''}</p>` : ''}
          <button type="button" class="lab-btn is-primary" data-action="replay">Rejouer la salle 7</button>
        </div>`;
      el.hidden = false;
      bindPlaceholders(el);
      el.querySelector<HTMLElement>('[data-action="replay"]')!.addEventListener('click', remount);
      setStatus(`${end.title} ${rank ? `— Rang : ${rank.title}` : ''}`, won ? 'ok' : 'err');
      await track(animate(el, { opacity: [0, 1], duration: motionDuration(700) }));
      el.querySelector<HTMLElement>('[data-action="replay"]')!.focus();
    }

    // ── Entrées
    for (const id of SUSPECT_IDS) listen(suspectEl(id), 'click', () => openSuspect(id));
    // pointerdown et non click : click part au relâchement, l'aiguille avait déjà bougé
    listen(slot('gauge'), 'pointerdown', (e) => {
      e.preventDefault();
      void firePirouette();
    });
    listen(root, 'keydown', (e) => {
      if (e.key === 'Escape' && !zoom.hidden) closeZoom();
      if ((e.key === ' ' || e.key === 'Enter') && gaugeOn && !e.repeat) {
        e.preventDefault();
        void firePirouette();
      }
    });
    listen(q('[data-action="hint"]'), 'click', () => {
      if (phase === 'end') return;
      const key = phase === 'pirouette' ? 'pirouette' : 'verdict';
      const tier = hintTier[key];
      const cost = HINT_COSTS[tier]!;
      if (cost > 0) {
        paidHints += 1;
        secondsLeft = Math.max(1, secondsLeft - cost);
        renderCandle();
      }
      say(`Le rat (indice ${tier + 1}/3${cost ? `, −${cost} s` : ', gratuit'}) : ${RAT_HINTS[key][tier]}`);
      hintTier[key] = Math.min(tier + 1, 2);
    });
    listen(q('[data-action="bell"]'), 'click', () => {
      bellRang = !bellRang;
      remount();
    });
    listen(q('[data-action="skip"]'), 'click', () => {
      if (phase !== 'pirouette') return;
      for (const a of running) a.pause();
      running = [];
      utils.set(slot('cup'), { opacity: 0 });
      utils.set(slot('carafe'), { opacity: 0 });
      slot('puddle').hidden = false;
      slot('jester').hidden = false;
      setPose('idle');
      startVerdict();
    });
    listen(q('[data-action="late"]'), 'click', () => {
      secondsLeft = Math.min(secondsLeft, 15);
      renderCandle();
    });
    listen(q('[data-action="reset"]'), 'click', remount);

    renderHearts();
    renderCandle();
    renderCounter();
    void startPirouette();
  }

  function remount(): void {
    const root = rootEl;
    unmount();
    if (root) mount(root);
  }

  function unmount(): void {
    for (const a of running) a.pause();
    running = [];
    for (const c of cleanups) c();
    cleanups = [];
    if (rootEl) rootEl.innerHTML = '';
    rootEl = null;
  }

  return { id: 'banquet-s7', label: 'Banquet & verdict (S7)', roomTag: 'S7', mount, unmount };
}
