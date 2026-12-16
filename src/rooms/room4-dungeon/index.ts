import './style.css';
import { animate, createTimeline, type JSAnimation } from 'animejs';
import { asset, ensureGameFonts } from '../../engine/assets';
import { boxStyle, isEditableTarget } from '../../engine/dom';
import { normalizeAngleDelta } from '../../engine/interactions';
import { motionDuration, prefersReducedMotion } from '../../engine/motion';
import type { GameContext, ItemId, Point2D, RoomModule } from '../../engine/types';
import {
  applyMoonPass,
  isMoonCipherSolved,
  normalizeSignedShift,
  ROOM4_CIPHERTEXT,
  ROOM4_MOON_PHASES,
} from '../../puzzles/caesar';
import {
  createPuppetTrackingEngine,
  DEFAULT_PUPPET_TRACK_CONFIG,
  type PuppetTrackSnapshot,
} from '../../puzzles/puppet-show';
import { CLOSE_ICON_SRC } from '../../ui/pouch-hud';
import {
  AFTER_LINE,
  APOTHECARY_DIALOGUE,
  ITEM_LABELS,
  LAUGH_MILESTONES,
  RIDDLE,
  ROOM4_LAYOUT,
  SPEAKER_NAMES,
  SULK_LINES,
  type ApoMood,
  type DialogueNodeId,
  type Speaker,
} from './data';

type Phase = 'explore' | 'show' | 'talk' | 'cipher' | 'done';

interface SparkMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
}

interface PuppetSpringState {
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  bodyRot: number;
  bodySkew: number;
  bodySquash: number;
  hatRot: number;
  hatVRot: number;
  hatSkew: number;
  hatVSkew: number;
  hatBounce: number;
  hatVBounce: number;
}

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const BILLET_SPRITE_SRC = asset('salle3/salle3_obj_boule-papier.webp');
const CRUMPLED_NOTE_SRC = asset('salle3/salle3_ui_papier-froisse.webp');
const GRAVURE_LUNES_SRC = asset('salle4/salle4_ui_gravure-lunes.webp');
const TABLE_PIERRE_SRC = asset('salle4/salle4_ui_table-pierre.webp');
const ROUE_EXT_SRC = asset('salle4/salle4_ui_roue-exterieure.webp');
const ROUE_INT_SRC = asset('salle4/salle4_ui_roue-interieure.webp');
const PLUME_SRC = asset('salle4/salle4_ui_plume.webp');
const TONNEAU_SRC = asset('salle4/salle4_obj_tonneau.webp');

const formatLine = (text: string): string => text.replace(/\*(.+?)\*/g, '<em>$1</em>').replace(/\n/g, '<br>');

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function formatSignedShift(shift: number): string {
  if (shift === 0) return '0';
  return shift < 0 ? `↺ −${Math.abs(shift)}` : `↻ +${shift}`;
}

function art(name: string, cls = 's4-art'): string {
  return `<img class="${cls}" src="${asset(`salle4/${name}.webp`)}" alt="" draggable="false">`;
}

function puppetArt(cls = 's4-art'): string {
  return `<span class="s4-puppet-composite ${cls}" data-slot="puppet-rig" aria-hidden="true">
    <img class="s4-puppet-skull" src="${asset('salle4/salle4_obj_crane.webp')}" alt="" draggable="false">
    <img class="s4-puppet-hat" data-slot="puppet-hat" src="${asset('salle4/salle4_obj_chapeau-garde.webp')}" alt="" draggable="false">
  </span>`;
}

function createRoom4(): RoomModule {
  let rootEl: HTMLElement | null = null;
  let rafId = 0;
  let cleanups: Array<() => void> = [];
  let anims: Array<{ pause(): void }> = [];
  let destroyed = false;

  function play(target: Element, params: Parameters<typeof animate>[1]): JSAnimation {
    const a = animate(target, { ...params, duration: motionDuration(Number(params.duration ?? 400)) });
    anims.push(a);
    return a;
  }

  function mount(root: HTMLElement, ctx: GameContext): void {
    ensureGameFonts();
    rootEl = root;
    destroyed = false;
    const { store, hud } = ctx;

    const initialState = store.get();
    const reducedMotion = prefersReducedMotion();

    let riddleLearned = store.getFlag('room4.cipherSolved') || initialState.notebook.includes('message-decode');
    const talkDone = store.getFlag('room4.talkDone') || riddleLearned;
    const showDone = store.getFlag('room4.showDone') || talkDone;
    let billetDropped = store.getFlag('room4.billetDropped') || talkDone;
    let billetPicked =
      store.getFlag('room4.billetPicked') || initialState.inventory.includes('billet-chiffre') || riddleLearned;
    let wheelDropped = store.getFlag('room4.wheelDropped');
    let wheelOwned = store.getFlag('room4.wheelOwned');
    let wheelFlying = false;

    const skullPicked =
      store.getFlag('room4.skullPicked') ||
      initialState.inventory.includes('crane-bois') ||
      initialState.inventory.includes('marionnette') ||
      showDone;
    const hatPicked =
      store.getFlag('room4.hatPicked') ||
      initialState.inventory.includes('chapeau-garde') ||
      initialState.inventory.includes('marionnette') ||
      showDone;

    let phase: Phase = riddleLearned ? 'done' : talkDone ? 'cipher' : showDone ? 'talk' : 'explore';
    let mood: ApoMood = riddleLearned || talkDone ? 'rieur' : showDone ? 'rieur' : 'prostre';
    let sulkIndex = 0;
    let node: DialogueNodeId = 'intro';
    let lineIndex = 0;
    const visited = new Set<DialogueNodeId>();

    let currentPass = 0;
    let committedText = ROOM4_CIPHERTEXT;
    let writtenShifts: Array<number | null> = [null, null, null];
    let wheelShift = 0;
    let wheelAngleRad = 0;
    let draggingWheel = false;
    let lastWheelAngle = 0;
    let writingPass = false;
    let cipherSolvedInModal = false;

    const trackConfig = {
      ...DEFAULT_PUPPET_TRACK_CONFIG,
      baseSpeed: reducedMotion ? 0.16 : DEFAULT_PUPPET_TRACK_CONFIG.baseSpeed,
      maxSpeed: reducedMotion ? 0.28 : DEFAULT_PUPPET_TRACK_CONFIG.maxSpeed,
    };
    const trackEngine = createPuppetTrackingEngine(trackConfig);

    const puppetPos: Point2D = { x: 0.5, y: 0.56 };
    const spring: PuppetSpringState = {
      prevX: 0.5,
      prevY: 0.56,
      vx: 0,
      vy: 0,
      bodyRot: 0,
      bodySkew: 0,
      bodySquash: 0,
      hatRot: 0,
      hatVRot: 0,
      hatSkew: 0,
      hatVSkew: 0,
      hatBounce: 0,
      hatVBounce: 0,
    };
    let lastFrameMs = performance.now();
    let sparks: SparkMote[] = [];
    let nextSparkIn = 0;
    let passedMilestones = new Set<number>();

    root.innerHTML = `
      <div class="s1-scene s4-scene" data-slot="scene">
        ${art('salle4_fond', 's1-bg')}

        <!-- Escalier éclairé gauche → montée vers les couloirs (Salle 5) -->
        <button type="button" class="s4-exit-stairs${riddleLearned ? ' is-ready' : ''}" data-slot="exit-stairs"
                aria-label="Monter l’escalier vers les couloirs" style="${boxStyle(ROOM4_LAYOUT.exitStairs)}"></button>

        <button type="button" class="s1-layer s1-hot s4-chalk-hot" data-hot="lunes" aria-label="Gravures des phases de lune à la craie sur le mur du fond" style="${boxStyle(ROOM4_LAYOUT.lunes)}"></button>
        <button type="button" class="s1-layer s1-hot" data-hot="apo" aria-label="L’Apothicaire derrière les barreaux" style="${boxStyle(ROOM4_LAYOUT.apothicaire)}"><span class="s4-fill" data-slot="apo-art"></span></button>
        <div class="s4-bars" aria-hidden="true" style="${boxStyle(ROOM4_LAYOUT.barreaux)}">${art('salle4_obj_barreaux')}</div>
        <button type="button" class="s1-layer s1-hot" data-hot="registre" aria-label="Registre d’écrou cloué près de la grille" style="${boxStyle(ROOM4_LAYOUT.registre)}">${art('salle4_obj_registre-ecrou')}</button>
        <button type="button" class="s1-layer s1-hot s4-chalk-hot" data-hot="graffiti" aria-label="Chiffres gravés sur le mur de droite" style="${boxStyle(ROOM4_LAYOUT.graffiti)}"></button>
        <div class="s4-barrel-group" data-slot="barrel-group" style="${boxStyle(ROOM4_LAYOUT.tonneau)}">
          <button type="button" class="s1-layer s1-hot s4-barrel" data-hot="tonneau" aria-label="Tonneau en bois contre le mur droit">
            <img src="${TONNEAU_SRC}" alt="" draggable="false">
          </button>
          <button type="button" class="s1-layer s1-hot s4-hat-layer" data-hot="chapeau-garde" ${hatPicked ? 'hidden' : ''} aria-label="Vieux chapeau de garde, posé sur le tonneau">${art('salle4_obj_chapeau-garde')}</button>
        </div>
        <button type="button" class="s1-layer s1-hot s4-wheel-floor" data-hot="roue-chiffre" ${wheelDropped && !wheelOwned ? '' : 'hidden'} aria-label="Roue de déchiffrement en laiton tombée derrière le tonneau" style="${boxStyle(ROOM4_LAYOUT.roueSol)}">
          <span class="s4-wheel-mini" aria-hidden="true">
            <img class="s4-wheel-outer-img" src="${ROUE_EXT_SRC}" alt="" draggable="false" />
            <img class="s4-wheel-inner-mini" src="${ROUE_INT_SRC}" alt="" draggable="false" />
          </span>
        </button>
        <button type="button" class="s1-layer s1-hot" data-hot="crane-bois" ${skullPicked ? 'hidden' : ''} aria-label="Crâne en bois, posé sur le tabouret" style="${boxStyle(ROOM4_LAYOUT.crane)}">${art('salle4_obj_crane')}</button>
        <button type="button" class="s1-layer s1-hot s4-billet-floor" data-hot="billet-chiffre" ${billetDropped && !billetPicked ? '' : 'hidden'} aria-label="Billet chiffré glissé sous les barreaux" style="${boxStyle(ROOM4_LAYOUT.billet)}">
          <img src="${BILLET_SPRITE_SRC}" alt="" draggable="false">
        </button>

        <canvas class="s4-osu-canvas" data-slot="osu-canvas" hidden aria-label="Zone du numéro de marionnette"></canvas>
        <div class="s4-puppet" data-slot="puppet" hidden aria-hidden="true">${puppetArt()}</div>

        <div class="s4-dialog" data-slot="dialog" hidden aria-live="polite"></div>
        <div class="s1-zoom" data-slot="zoom" hidden></div>

        <div class="s4-cipher-stage" data-slot="cipher-modal" hidden role="dialog" aria-modal="true" aria-label="Table de déchiffrement de l'Apothicaire">
          <img class="s4-table-bg" src="${TABLE_PIERRE_SRC}" alt="" draggable="false" />
          <button type="button" class="ui-close-btn s4-table-close" data-action="close-cipher" aria-label="Retour au cachot" title="Retour au cachot (Échap)">
            <img src="${CLOSE_ICON_SRC}" alt="" draggable="false" />
          </button>

          <div class="s4-table-left">
            <div class="s4-brass-wheel" data-slot="wheel" tabindex="0" role="slider" aria-label="Roue de déchiffrement : tourne le disque intérieur (souris, doigt ou flèches ← →)" aria-valuemin="-13" aria-valuemax="13" aria-valuenow="0">
              <img class="s4-wheel-outer-img" src="${ROUE_EXT_SRC}" alt="" draggable="false" />
              <div class="s4-wheel-letters is-outer" data-slot="outer-ring" aria-hidden="true"></div>
              <div class="s4-wheel-rotor" data-slot="inner-rotor">
                <img class="s4-wheel-inner-img" src="${ROUE_INT_SRC}" alt="" draggable="false" />
                <div class="s4-wheel-letters is-inner" data-slot="inner-ring" aria-hidden="true"></div>
              </div>
            </div>
            <div class="s4-wheel-bar">
              <button type="button" class="lab-btn s4-nudge-btn" data-shift="-1" aria-label="Tourner d'un cran vers la gauche">↺ −1</button>
              <span class="s4-shift-pill" data-slot="shift-val">0</span>
              <button type="button" class="lab-btn s4-nudge-btn" data-shift="1" aria-label="Tourner d'un cran vers la droite">+1 ↻</button>
            </div>
          </div>

          <div class="s4-table-right" data-slot="table-right">
            <div class="s4-moon-passes" data-slot="moon-passes" aria-label="Progression des trois phases lunaires"></div>
            <div class="s4-desk-note" data-slot="cipher-note">
              <img class="s4-desk-note-bg" src="${CRUMPLED_NOTE_SRC}" alt="" draggable="false" />
              <div class="s4-desk-note-ink is-reenie" data-slot="decoded-lines"></div>
              <img class="s4-quill" data-slot="quill" src="${PLUME_SRC}" alt="" draggable="false" />
            </div>
            <div class="s4-desk-actions">
              <button type="button" class="lab-btn is-primary" data-slot="write-btn" data-action="write-pass">Écrire cette passe</button>
              <button type="button" class="lab-btn" data-slot="reset-cipher-btn" data-action="reset-cipher" hidden>Reprendre le billet</button>
            </div>
          </div>
        </div>
      </div>
    `;

    const $ = <T extends HTMLElement>(slot: string): T => root.querySelector<T>(`[data-slot="${slot}"]`)!;
    const scene = $('scene');
    const exitStairsBtn = $<HTMLButtonElement>('exit-stairs');
    const apoBtn = scene.querySelector<HTMLElement>('[data-hot="apo"]')!;
    const apoArt = $('apo-art');
    const barrelGroup = $('barrel-group');
    const wheelSpot = scene.querySelector<HTMLButtonElement>('[data-hot="roue-chiffre"]')!;
    const billetSpot = scene.querySelector<HTMLButtonElement>('[data-hot="billet-chiffre"]')!;
    const osuCanvas = $<HTMLCanvasElement>('osu-canvas');
    const puppet = $('puppet');
    const puppetRig = $('puppet-rig');
    const puppetHat = $('puppet-hat');
    const dialog = $('dialog');
    const zoom = $('zoom');
    const cipherModal = $('cipher-modal');
    const tableRightEl = $('table-right');
    const wheelEl = $('wheel');
    const outerRing = $('outer-ring');
    const innerRotor = $('inner-rotor');
    const innerRing = $('inner-ring');
    const shiftValEl = $('shift-val');
    const moonPassesEl = $('moon-passes');
    const decodedLinesEl = $('decoded-lines');
    const cipherNoteEl = $('cipher-note');
    const quillEl = $<HTMLImageElement>('quill');
    const writeBtn = $<HTMLButtonElement>('write-btn');
    const resetCipherBtn = $<HTMLButtonElement>('reset-cipher-btn');

    // Bouton roue en laiton attaché proprement dans le dock unifié du HUD
    const wheelHudBtn = document.createElement('button');
    wheelHudBtn.type = 'button';
    wheelHudBtn.className = 's4-wheel-hud-btn';
    wheelHudBtn.hidden = !wheelOwned;
    wheelHudBtn.setAttribute('aria-label', 'Ouvrir la roue de déchiffrement');
    wheelHudBtn.title = 'Ouvrir la roue de déchiffrement';
    wheelHudBtn.innerHTML = `
      <span class="s4-wheel-mini" aria-hidden="true">
        <img class="s4-wheel-outer-img" src="${ROUE_EXT_SRC}" alt="" draggable="false" />
        <img class="s4-wheel-inner-mini" src="${ROUE_INT_SRC}" alt="" draggable="false" />
      </span>
    `;
    const onWheelHudClick = (e: MouseEvent): void => {
      e.stopPropagation();
      openCipherModal();
    };
    wheelHudBtn.addEventListener('click', onWheelHudClick);
    hud.attachDockTool(wheelHudBtn);
    cleanups.push(() => {
      wheelHudBtn.removeEventListener('click', onWheelHudClick);
      hud.detachDockTool(wheelHudBtn);
    });

    function setMood(next: ApoMood): void {
      if (next === mood && apoArt.childElementCount) return;
      mood = next;
      apoArt.innerHTML = art(`salle4_perso_apothicaire-${next}`);
      const labels: Record<ApoMood, string> = { prostre: 'prostré', amuse: 'qui se déride', rieur: 'hilare' };
      apoBtn.setAttribute('aria-label', `L’Apothicaire, ${labels[next]}, derrière les barreaux`);
      play(apoArt, { scale: [0.94, 1], duration: 300, ease: 'outBack' });
    }

    hud.setRoomHooks({
      canOpenOverlays: () => phase !== 'show',
      onBeforeOpenOverlay: () => {
        dialog.hidden = true;
        zoom.hidden = true;
        cipherModal.hidden = true;
      },
      onCraft: (_a, _b, result) => {
        if (result === 'marionnette') {
          ctx.audio.playSfx('ramasser');
          hud.notify('Marionnette assemblée ! Ferme ta bourse puis parle à l’Apothicaire pour la sortir.', 'ok');
        }
      },
      onInspect: (id) => {
        if (id === 'billet-chiffre') {
          if (store.get().notebook.includes('message-decode')) {
            hud.notify('Billet déchiffré ! Tu peux relire le poème des portraits à tout moment depuis ta bourse.', 'ok');
          } else if (wheelOwned) {
            hud.notify('Billet chiffré ! Ferme ta bourse puis clique sur la roue en laiton dans le dock.');
          } else {
            hud.notify('Billet chiffré ! Il faudrait trouver un outil pour le déchiffrer quelque part dans le cachot…');
          }
        } else if (id === 'flacon-vide' && phase === 'cipher') {
          hud.notify('Poinçon du flacon : ☽ III ! Observe les gravures lunaires sur le mur du fond.', 'ok');
        }
      },
    });

    function hasUndecodedBillet(): boolean {
      return store.get().inventory.includes('billet-chiffre') && !riddleLearned;
    }

    function syncActionButtons(): void {
      const s = store.get();
      const canCraft = s.inventory.includes('crane-bois') && s.inventory.includes('chapeau-garde');
      const hasPuppet = s.inventory.includes('marionnette');

      hud.pouch.setHidden(phase === 'show');
      hud.pouch.setHighlight(
        canCraft || hasPuppet,
        canCraft
          ? 'Ouvrir le sac — tu peux assembler la marionnette !'
          : hasPuppet
            ? 'Marionnette prête ! Parle à l’Apothicaire.'
            : 'Ouvrir le sac du Bouffon',
      );
      wheelHudBtn.hidden = !wheelOwned || wheelFlying || phase === 'show';
      wheelHudBtn.classList.toggle('is-ready', wheelOwned && hasUndecodedBillet());
      wheelHudBtn.title = hasUndecodedBillet()
        ? 'Ouvrir la table de déchiffrement avec le billet'
        : 'Observer la roue de déchiffrement';
      exitStairsBtn.classList.toggle('is-ready', riddleLearned);
    }

    const unsubStore = store.subscribe(syncActionButtons);
    cleanups.push(unsubStore);

    function inspectBarrel(): void {
      if (phase === 'show') return;
      play(barrelGroup, { rotate: [0, -3, 2, -0.8, 0], x: [0, -2, 1.5, 0], duration: 320, ease: 'inOutSine' });
      if (wheelDropped) {
        hud.notify('Il n’y a plus rien caché derrière le tonneau.');
        return;
      }
      wheelDropped = true;
      store.setFlag('room4.wheelDropped', true);
      wheelSpot.hidden = false;
      play(wheelSpot, {
        x: ['115%', '20%', '0%'],
        y: ['-45%', '-12%', '0%'],
        rotate: [140, -18, 0],
        scale: [0.6, 1.08, 1],
        opacity: [0, 1, 1],
        duration: 580,
        ease: 'outBounce',
      });
      hud.notify('En bousculant le tonneau, une roue en laiton roule sur les dalles ! Clique dessus.', 'ok');
    }

    function pickUpWheel(): void {
      if (wheelOwned || wheelSpot.hidden) return;
      const fromRect = wheelSpot.getBoundingClientRect();
      const sceneRect = scene.getBoundingClientRect();
      wheelSpot.hidden = true;
      wheelOwned = true;
      wheelFlying = !reducedMotion && sceneRect.width > 0 && fromRect.width > 0;
      store.setFlag('room4.wheelOwned', true);
      ctx.audio.playSfx('ramasser');

      const finishEquip = (): void => {
        if (destroyed) return;
        wheelFlying = false;
        syncActionButtons();
        play(wheelHudBtn, {
          scaleX: [0.4, 1.24, 0.88, 1.08, 1],
          scaleY: [0.4, 0.8, 1.18, 0.94, 1],
          rotate: [-28, 10, -4, 0],
          duration: 460,
          ease: 'outQuad',
        });
        hud.notify(
          hasUndecodedBillet()
            ? 'Roue de déchiffrement ajoutée au dock ! Clique dessus pour déchiffrer le billet.'
            : 'Roue de déchiffrement ajoutée au dock ! Il te faudra un billet chiffré pour t’en servir.',
          'ok',
        );
      };

      if (reducedMotion || sceneRect.width <= 0 || fromRect.width <= 0) {
        finishEquip();
        return;
      }

      const dockRect = hud.dockLeft.getBoundingClientRect();
      const startX = fromRect.left - sceneRect.left + fromRect.width * 0.5;
      const startY = fromRect.top - sceneRect.top + fromRect.height * 0.5;
      const endX = dockRect.width > 0 ? Math.min(sceneRect.width * 0.3, dockRect.left - sceneRect.left + sceneRect.width * 0.22) : sceneRect.width * 0.22;
      const endY = dockRect.height > 0 ? dockRect.top - sceneRect.top + dockRect.height * 0.5 : sceneRect.height * 0.9;
      const size = Math.max(54, Math.min(110, Math.max(fromRect.width, fromRect.height)));
      const dist = Math.hypot(endX - startX, endY - startY);
      const ctrlX = (startX + endX) * 0.5;
      const ctrlY = Math.min(startY, endY) - Math.max(80, Math.min(180, dist * 0.34));

      const flyer = document.createElement('div');
      flyer.className = 'pouch-hud-flyer s4-wheel-mini';
      flyer.style.width = `${size.toFixed(1)}px`;
      flyer.style.height = `${size.toFixed(1)}px`;
      flyer.innerHTML = `<img class="s4-wheel-outer-img" src="${ROUE_EXT_SRC}" alt="" draggable="false" />
        <img class="s4-wheel-inner-mini" src="${ROUE_INT_SRC}" alt="" draggable="false" />`;
      scene.appendChild(flyer);
      cleanups.push(() => flyer.remove());

      const proxy = { t: 0 };
      const updateFlyer = (t: number): void => {
        const omt = 1 - t;
        const x = omt * omt * startX + 2 * omt * t * ctrlX + t * t * endX;
        const y = omt * omt * startY + 2 * omt * t * ctrlY + t * t * endY;
        const scale = t < 0.24 ? 1 + (t / 0.24) * 0.32 : 1.32 - ((t - 0.24) / 0.76) * 0.65;
        const rot = -t * 160;
        flyer.style.transform = `translate3d(${(x - size * 0.5).toFixed(1)}px, ${(y - size * 0.5).toFixed(1)}px, 0) scale(${scale.toFixed(3)}) rotate(${rot.toFixed(1)}deg)`;
      };
      updateFlyer(0);

      anims.push(
        animate(proxy, {
          t: [0, 1],
          duration: motionDuration(600),
          ease: 'inOutCubic',
          onUpdate: () => updateFlyer(proxy.t),
          onComplete: () => {
            flyer.remove();
            finishEquip();
          },
        }),
      );
    }

    function pickUp(id: ItemId): void {
      const spot = scene.querySelector<HTMLElement>(`[data-hot="${id}"]`);
      if (!spot || spot.hidden) return;
      const fromRect = spot.getBoundingClientRect();
      spot.hidden = true;
      ctx.audio.playSfx('ramasser');

      if (id === 'crane-bois') store.setFlag('room4.skullPicked', true);
      if (id === 'chapeau-garde') store.setFlag('room4.hatPicked', true);
      if (id === 'billet-chiffre') {
        billetPicked = true;
        store.setFlag('room4.billetPicked', true);
      }

      hud.pouch.flyToPouch({
        fromEl: fromRect,
        entryId: id,
        onArrive: () => {
          if (destroyed) return;
          const inv = store.get().inventory;
          if (id === 'billet-chiffre') {
            hud.notify(
              wheelOwned
                ? 'Billet chiffré récupéré ! Clique sur la roue en laiton dans le dock pour le déchiffrer.'
                : 'Billet chiffré récupéré ! Fouille le cachot (du côté du tonneau) pour trouver l’outil de déchiffrement.',
              'ok',
            );
          } else if (inv.includes('crane-bois') && inv.includes('chapeau-garde')) {
            hud.notify('Crâne et chapeau réunis ! Ouvre ta bourse et glisse-les dans ta main pour assembler la marionnette.', 'ok');
          } else {
            hud.notify(`Ramassé : ${ITEM_LABELS[id] ?? id} (rangé dans ta bourse).`);
          }
          syncActionButtons();
        },
      });
    }

    function resizeCanvas(): { width: number; height: number; dpr: number } {
      const rect = scene.getBoundingClientRect();
      const width = Math.max(320, rect.width);
      const height = Math.max(180, rect.height);
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const targetW = Math.round(width * dpr);
      const targetH = Math.round(height * dpr);
      if (osuCanvas.width !== targetW || osuCanvas.height !== targetH) {
        osuCanvas.width = targetW;
        osuCanvas.height = targetH;
      }
      return { width, height, dpr };
    }

    function resetSpring(): void {
      spring.prevX = puppetPos.x;
      spring.prevY = puppetPos.y;
      spring.vx = 0;
      spring.vy = 0;
      spring.bodyRot = 0;
      spring.bodySkew = 0;
      spring.bodySquash = 0;
      spring.hatRot = 0;
      spring.hatVRot = 0;
      spring.hatSkew = 0;
      spring.hatVSkew = 0;
      spring.hatBounce = 0;
      spring.hatVBounce = 0;
    }

    function stepPuppetDeformation(dt: number, inside: boolean): void {
      const safeDt = Math.max(0.004, Math.min(0.04, dt));
      const rawVx = (puppetPos.x - spring.prevX) / safeDt;
      const rawVy = (puppetPos.y - spring.prevY) / safeDt;
      spring.prevX = puppetPos.x;
      spring.prevY = puppetPos.y;

      const velSmooth = 1 - Math.exp(-16 * safeDt);
      const nextVx = spring.vx + (rawVx - spring.vx) * velSmooth;
      const nextVy = spring.vy + (rawVy - spring.vy) * velSmooth;
      const ax = (nextVx - spring.vx) / safeDt;
      const ay = (nextVy - spring.vy) / safeDt;
      spring.vx = nextVx;
      spring.vy = nextVy;

      const intensity = reducedMotion ? 0.25 : 1;
      const targetRot = clamp(spring.vx * 18, -16, 16) * intensity;
      const targetSkew = clamp(-spring.vx * 7, -8, 8) * intensity;
      const speed = Math.hypot(spring.vx, spring.vy);
      const targetSquash = clamp(speed * 0.1, 0, 0.12) * intensity;

      const bodyLerp = 1 - Math.exp(-15 * safeDt);
      spring.bodyRot += (targetRot - spring.bodyRot) * bodyLerp;
      spring.bodySkew += (targetSkew - spring.bodySkew) * bodyLerp;
      spring.bodySquash += (targetSquash - spring.bodySquash) * bodyLerp;

      const forceRot = clamp(-ax * 1.65 - spring.vx * 42, -980, 980) * intensity;
      const forceSkew = clamp(ax * 1.15 + spring.vx * 30, -760, 760) * intensity;
      const forceBounce = clamp(-ay * 0.22 - Math.abs(spring.vx) * 1.8, -160, 140) * intensity;

      spring.hatVRot += (forceRot - 145 * spring.hatRot - 8.2 * spring.hatVRot) * safeDt;
      spring.hatVSkew += (forceSkew - 152.25 * spring.hatSkew - 8.2 * spring.hatVSkew) * safeDt;
      spring.hatVBounce += (forceBounce - 181.25 * spring.hatBounce - 9.02 * spring.hatVBounce) * safeDt;

      spring.hatRot = clamp(spring.hatRot + spring.hatVRot * safeDt, -38, 38);
      spring.hatSkew = clamp(spring.hatSkew + spring.hatVSkew * safeDt, -24, 24);
      spring.hatBounce = clamp(spring.hatBounce + spring.hatVBounce * safeDt, -6, 3);

      const rect = scene.getBoundingClientRect();
      const w = Math.max(320, rect.width);
      const h = Math.max(180, rect.height);
      const puppetW = h * 0.175;
      const puppetH = h * 0.21;
      puppet.style.width = `${puppetW.toFixed(1)}px`;
      puppet.style.height = `${puppetH.toFixed(1)}px`;
      puppet.style.transform = `translate3d(${(puppetPos.x * w - puppetW * 0.5).toFixed(1)}px, ${(puppetPos.y * h - puppetH * 0.5).toFixed(1)}px, 0)`;

      const horizontalBias = Math.abs(spring.vx) >= Math.abs(spring.vy) ? 1 : -1;
      const insidePulse = inside ? 0.03 : 0;
      const rigSx = 1 + spring.bodySquash * 0.7 * horizontalBias + insidePulse;
      const rigSy = 1 / Math.max(0.86, rigSx) + insidePulse * 0.5;
      puppetRig.style.transform = `rotate(${spring.bodyRot.toFixed(1)}deg) skewX(${spring.bodySkew.toFixed(1)}deg) scale(${rigSx.toFixed(3)}, ${rigSy.toFixed(3)})`;

      const hatStretchY = 1 - spring.hatBounce * 0.025;
      const hatSquashX = 1 / Math.max(0.84, hatStretchY);
      puppetHat.style.transform = `translate3d(0, ${spring.hatBounce.toFixed(1)}%, 0) rotate(${(-8 + spring.hatRot).toFixed(1)}deg) skewX(${spring.hatSkew.toFixed(1)}deg) scale(${hatSquashX.toFixed(3)}, ${hatStretchY.toFixed(3)})`;
    }

    function burst(text: string): void {
      const b = document.createElement('span');
      b.className = 's4-burst';
      b.textContent = text;
      b.style.left = `${ROOM4_LAYOUT.apothicaire.x + ROOM4_LAYOUT.apothicaire.w * (0.25 + Math.random() * 0.5)}%`;
      b.style.top = `${ROOM4_LAYOUT.apothicaire.y + 4}%`;
      scene.appendChild(b);
      play(b, { y: [0, -48], opacity: [1, 0], duration: 850, ease: 'outQuad' }).then(() => b.remove());
    }

    function drawTrackingFrame(snap: PuppetTrackSnapshot, dt: number, nowMs: number): void {
      const ctx2d = osuCanvas.getContext('2d');
      if (!ctx2d) return;
      const { width, height, dpr } = resizeCanvas();
      ctx2d.save();
      ctx2d.scale(dpr, dpr);
      ctx2d.clearRect(0, 0, width, height);

      ctx2d.fillStyle = 'rgba(8, 10, 15, 0.22)';
      ctx2d.fillRect(0, 0, width, height);

      const cx = snap.circle.x * width;
      const cy = snap.circle.y * height;
      const r = snap.circle.radius * height;
      const pulse = snap.inside ? 1 + Math.sin(nowMs * 0.012) * 0.03 : 1;

      const auraR = r * (snap.inside ? 1.55 : 1.28) * pulse;
      const aura = ctx2d.createRadialGradient(cx, cy, r * 0.2, cx, cy, auraR);
      if (snap.inside) {
        aura.addColorStop(0, snap.centered ? 'rgba(255, 228, 122, 0.34)' : 'rgba(244, 185, 66, 0.26)');
        aura.addColorStop(0.65, 'rgba(244, 185, 66, 0.10)');
        aura.addColorStop(1, 'rgba(244, 185, 66, 0)');
      } else {
        aura.addColorStop(0, 'rgba(240, 224, 184, 0.12)');
        aura.addColorStop(0.7, 'rgba(180, 120, 80, 0.06)');
        aura.addColorStop(1, 'rgba(180, 120, 80, 0)');
      }
      ctx2d.fillStyle = aura;
      ctx2d.beginPath();
      ctx2d.arc(cx, cy, auraR, 0, Math.PI * 2);
      ctx2d.fill();

      ctx2d.beginPath();
      ctx2d.arc(cx, cy, r, 0, Math.PI * 2);
      ctx2d.fillStyle = snap.inside ? 'rgba(32, 22, 10, 0.22)' : 'rgba(14, 12, 10, 0.36)';
      ctx2d.fill();

      const ringW = Math.max(5, r * 0.095);
      ctx2d.beginPath();
      ctx2d.arc(cx, cy, r, 0, Math.PI * 2);
      ctx2d.lineWidth = ringW;
      ctx2d.strokeStyle = snap.inside ? 'rgba(240, 224, 184, 0.28)' : 'rgba(215, 165, 120, 0.32)';
      ctx2d.stroke();

      const startAngle = -Math.PI * 0.5;
      const endAngle = startAngle + snap.progress * Math.PI * 2;
      if (snap.progress > 0.002) {
        ctx2d.save();
        ctx2d.lineCap = 'round';
        ctx2d.beginPath();
        ctx2d.arc(cx, cy, r, startAngle, endAngle);
        ctx2d.lineWidth = ringW + 1.5;
        ctx2d.strokeStyle = snap.inside ? '#ffe066' : '#d4845a';
        ctx2d.shadowColor = snap.inside ? 'rgba(255, 215, 70, 0.85)' : 'rgba(212, 132, 90, 0.45)';
        ctx2d.shadowBlur = snap.inside ? 14 : 6;
        ctx2d.stroke();

        const tipX = cx + Math.cos(endAngle) * r;
        const tipY = cy + Math.sin(endAngle) * r;
        ctx2d.beginPath();
        ctx2d.arc(tipX, tipY, ringW * 0.72, 0, Math.PI * 2);
        ctx2d.fillStyle = snap.inside ? '#fff8d6' : '#f0b892';
        ctx2d.fill();
        ctx2d.restore();

        if (snap.inside && !reducedMotion) {
          nextSparkIn -= dt;
          if (nextSparkIn <= 0) {
            nextSparkIn = snap.centered ? 0.045 : 0.085;
            const tangent = endAngle + Math.PI * 0.5;
            const spread = (Math.random() - 0.5) * 1.4;
            const spd = 24 + Math.random() * 48;
            sparks.push({
              x: tipX,
              y: tipY,
              vx: Math.cos(tangent + spread) * spd,
              vy: Math.sin(tangent + spread) * spd - 16,
              life: 0,
              maxLife: 0.35 + Math.random() * 0.25,
              size: 1.8 + Math.random() * 2.4,
            });
          }
        }
      }

      const nextSparks: SparkMote[] = [];
      for (const s of sparks) {
        s.life += dt;
        if (s.life >= s.maxLife) continue;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        const alpha = 1 - s.life / s.maxLife;
        ctx2d.beginPath();
        ctx2d.arc(s.x, s.y, s.size * alpha, 0, Math.PI * 2);
        ctx2d.fillStyle = `rgba(255, 232, 140, ${alpha.toFixed(3)})`;
        ctx2d.fill();
        nextSparks.push(s);
      }
      sparks = nextSparks;
      ctx2d.restore();
    }

    function startShow(): void {
      if (phase !== 'explore') return;
      hud.pouch.close();

      phase = 'show';
      dialog.hidden = true;
      zoom.hidden = true;
      osuCanvas.hidden = false;
      puppet.hidden = false;
      syncActionButtons();

      puppetPos.x = 0.5;
      puppetPos.y = 0.54;
      resetSpring();
      sparks = [];
      nextSparkIn = 0;
      passedMilestones = new Set<number>();
      lastFrameMs = performance.now();

      const snap = trackEngine.start();
      resizeCanvas();
      stepPuppetDeformation(0.016, snap.inside);
      play(puppet, { opacity: [0, 1], duration: 280, ease: 'outQuad' });
      hud.notify('Maintiens la marionnette dans le cercle lumineux pour faire rire l’Apothicaire !');
    }

    function endShow(): void {
      phase = 'talk';
      // Consomme la marionnette uniquement à la réussite (évite un softlock si le joueur recharge pendant le mini-jeu)
      if (store.consumeItem('marionnette')) {
        hud.pouch.jigglePouch('out');
      }
      store.setFlag('room4.showDone', true);
      osuCanvas.hidden = true;
      sparks = [];
      syncActionButtons();
      ctx.audio.playSfx('rire');

      const ctx2d = osuCanvas.getContext('2d');
      ctx2d?.clearRect(0, 0, osuCanvas.width, osuCanvas.height);

      play(puppet, { opacity: [1, 0], duration: 360 }).then(() => {
        if (!destroyed) puppet.hidden = true;
      });
      hud.notify('L’Apothicaire éclate de rire ! Il accepte enfin de te parler.', 'ok');
      startNode('intro');
    }

    function updatePointerOnCanvas(clientX: number, clientY: number): void {
      const rect = scene.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      puppetPos.x = clamp((clientX - rect.left) / rect.width, 0.06, 0.94);
      puppetPos.y = clamp((clientY - rect.top) / rect.height, 0.08, 0.92);
    }

    const onCanvasMove = (e: PointerEvent): void => {
      if (phase === 'show') updatePointerOnCanvas(e.clientX, e.clientY);
    };
    const onCanvasDown = (e: PointerEvent): void => {
      if (phase !== 'show') return;
      updatePointerOnCanvas(e.clientX, e.clientY);
      if (e.pointerType !== 'mouse') osuCanvas.setPointerCapture(e.pointerId);
    };

    osuCanvas.addEventListener('pointermove', onCanvasMove);
    osuCanvas.addEventListener('pointerdown', onCanvasDown);
    cleanups.push(
      () => osuCanvas.removeEventListener('pointermove', onCanvasMove),
      () => osuCanvas.removeEventListener('pointerdown', onCanvasDown),
    );

    function say(who: Speaker, text: string, choicesHtml = '', canAdvance = false): void {
      dialog.hidden = false;
      dialog.dataset.speaker = who;
      dialog.classList.toggle('is-clickable', canAdvance);
      dialog.innerHTML = `<div class="s4-bd-bubble"${canAdvance ? ' data-action="next" role="button" tabindex="0"' : ''}>
          <p class="s4-speaker">${SPEAKER_NAMES[who]}</p>
          <p class="s4-line${text === RIDDLE ? ' is-riddle' : ''}">${formatLine(text)}</p>
        </div>${choicesHtml ? `<div class="s4-bd-choices">${choicesHtml}</div>` : ''}`;
      play(dialog, { opacity: [0, 1], y: [6, 0], duration: 200 });
    }

    function openSulkDialog(): void {
      const hasPuppet = store.get().inventory.includes('marionnette');
      const line = SULK_LINES[sulkIndex++ % SULK_LINES.length]!;
      const choices = hasPuppet
        ? '<button type="button" class="s4-choice-btn is-accent" data-action="equip-puppet">Sortir la marionnette</button>'
        : '';
      say('apothicaire', line, choices, false);
    }

    function startNode(id: DialogueNodeId): void {
      node = id;
      lineIndex = 0;
      visited.add(id);
      const n = APOTHECARY_DIALOGUE[id];
      if (n.mood) setMood(n.mood);
      showLine();
    }

    function showLine(): void {
      const n = APOTHECARY_DIALOGUE[node];
      const line = n.lines[lineIndex];
      if (line) {
        say(line[0], line[1], '', true);
        return;
      }
      const choices = (n.choices ?? []).filter((c) => !visited.has(c.next));
      dialog.hidden = false;
      dialog.dataset.speaker = 'bouffon';
      dialog.classList.remove('is-clickable');
      dialog.innerHTML = `<div class="s4-bd-bubble">
          <p class="s4-speaker">${SPEAKER_NAMES.bouffon}</p>
          <p class="s4-line"><em>Que lui répondre ?</em></p>
        </div>
        <div class="s4-bd-choices">${choices.map((c) => `<button type="button" class="s4-choice-btn" data-choice="${c.next}">${c.label}</button>`).join('')}</div>`;
      play(dialog, { opacity: [0, 1], y: [6, 0], duration: 200 });
    }

    function isWaitingChoice(): boolean {
      if (phase !== 'talk') return false;
      const n = APOTHECARY_DIALOGUE[node];
      return !n.lines[lineIndex] && (n.choices?.length ?? 0) > 0;
    }

    function advance(): void {
      if (phase !== 'talk' || isWaitingChoice()) return;
      const n = APOTHECARY_DIALOGUE[node];
      lineIndex += 1;
      if (lineIndex < n.lines.length) showLine();
      else if (n.next) startNode(n.next);
      else if (n.choices) showLine();
      else dropCipherBillet();
    }

    function dropCipherBillet(): void {
      dialog.hidden = true;
      phase = 'cipher';
      store.setFlag('room4.talkDone', true);
      if (!billetDropped && !billetPicked) {
        billetDropped = true;
        store.setFlag('room4.billetDropped', true);
        billetSpot.hidden = false;
        play(billetSpot, {
          y: [-36, 0],
          scale: [0.6, 1.08, 1],
          rotate: [-40, 12],
          opacity: [0, 1],
          duration: 520,
          ease: 'outBack',
        });
      }
      hud.notify('L’Apothicaire a glissé un billet chiffré sous les barreaux ! Ramasse-le.', 'ok');
      syncActionButtons();
    }

    // Construction des 26 lettres sur les deux anneaux de la roue
    for (let i = 0; i < 26; i += 1) {
      const deg = (i / 26) * 360;
      const ch = ALPHABET[i] ?? '';
      const outChar = document.createElement('span');
      outChar.className = 's4-brass-char is-outer';
      outChar.textContent = ch;
      outChar.style.setProperty('--deg', `${deg}deg`);
      outerRing.appendChild(outChar);

      const inChar = document.createElement('span');
      inChar.className = 's4-brass-char is-inner';
      inChar.textContent = ch;
      inChar.style.setProperty('--deg', `${deg}deg`);
      innerRing.appendChild(inChar);
    }

    function getPreviewText(): string {
      if (currentPass >= ROOM4_MOON_PHASES.length) return committedText;
      return applyMoonPass(committedText, currentPass, wheelShift);
    }

    function renderMoonPassesUI(): void {
      moonPassesEl.innerHTML = ROOM4_MOON_PHASES.map((m, idx) => {
        const written = writtenShifts[idx] ?? null;
        const isCurrent = idx === currentPass && !cipherSolvedInModal;
        const isDone = written !== null;
        return `<div class="s4-moon-step${isCurrent ? ' is-active' : ''}${isDone ? ' is-written' : ''}">
          <span class="s4-moon-step-glyph" aria-hidden="true">${m.symbol}</span>
          <span class="s4-moon-step-label">${m.label}</span>
          <span class="s4-moon-step-val">${written !== null ? formatSignedShift(written) : isCurrent ? formatSignedShift(wheelShift) : '·'}</span>
        </div>`;
      }).join('<span class="s4-moon-sep" aria-hidden="true">→</span>');
    }

    function updateWheelUI(): void {
      const withSheet = hasUndecodedBillet();
      tableRightEl.hidden = !withSheet;
      cipherModal.classList.toggle('is-wheel-only', !withSheet);

      const deg = (wheelShift / 26) * 360;
      innerRotor.style.transform = `rotate(${deg.toFixed(2)}deg)`;
      shiftValEl.textContent = formatSignedShift(wheelShift);
      wheelEl.setAttribute('aria-valuenow', String(wheelShift));

      if (!withSheet) return;

      const preview = getPreviewText();
      decodedLinesEl.innerHTML = preview
        .split('\n')
        .map((line) => `<p class="s4-cipher-line">${line}</p>`)
        .join('');

      cipherNoteEl.classList.toggle('is-solved', cipherSolvedInModal);
      renderMoonPassesUI();

      if (cipherSolvedInModal) {
        writeBtn.textContent = 'Ranger le billet déchiffré';
        writeBtn.disabled = false;
        resetCipherBtn.hidden = true;
      } else if (currentPass >= ROOM4_MOON_PHASES.length) {
        writeBtn.textContent = 'Toujours illisible…';
        writeBtn.disabled = true;
        resetCipherBtn.hidden = false;
      } else {
        const phaseMeta = ROOM4_MOON_PHASES[currentPass]!;
        writeBtn.textContent = `Écrire la passe ${phaseMeta.symbol} (${currentPass + 1}/3)`;
        writeBtn.disabled = writingPass;
        resetCipherBtn.hidden = currentPass === 0;
      }
    }

    function resetCipherPasses(): void {
      if (writingPass) return;
      currentPass = 0;
      committedText = ROOM4_CIPHERTEXT;
      writtenShifts = [null, null, null];
      wheelShift = 0;
      wheelAngleRad = 0;
      cipherSolvedInModal = false;
      updateWheelUI();
      hud.notify('Tu reprends le billet original : croissant → demi-lune → pleine lune.');
    }

    function setWheelShift(nextRaw: number): void {
      if (writingPass || cipherSolvedInModal) return;
      if (hasUndecodedBillet() && currentPass >= ROOM4_MOON_PHASES.length) return;
      wheelShift = normalizeSignedShift(nextRaw);
      wheelAngleRad = (wheelShift / 26) * Math.PI * 2;
      updateWheelUI();
    }

    function openCipherModal(): void {
      if (!wheelOwned || phase === 'show') return;
      dialog.hidden = true;
      zoom.hidden = true;
      hud.pouch.close();
      cipherModal.hidden = false;
      updateWheelUI();
      if (!hasUndecodedBillet()) {
        hud.notify(
          riddleLearned
            ? 'Ta roue de déchiffrement en laiton. Le billet est déjà déchiffré dans ta bourse.'
            : 'Une roue de déchiffrement en laiton… Il te faudrait un message chiffré à poser à côté.',
        );
      }
      wheelEl.focus();
    }

    function closeCipherModal(): void {
      if (writingPass) return;
      cipherModal.hidden = true;
      draggingWheel = false;
    }

    function commitCurrentPass(): void {
      if (writingPass) return;

      if (cipherSolvedInModal) {
        const noteRect = cipherNoteEl.getBoundingClientRect();
        closeCipherModal();
        store.addNotebookEntry('message-decode');
        store.setFlag('room4.cipherSolved', true);
        if (!store.get().inventory.includes('billet-chiffre')) {
          store.addItem('billet-chiffre');
        }
        riddleLearned = true;
        phase = 'done';
        syncActionButtons();
        ctx.audio.playSfx('ramasser');
        hud.pouch.flyToPouch({
          fromEl: noteRect,
          src: BILLET_SPRITE_SRC,
          addToStore: false,
        });
        say('bouffon', `Message déchiffré !\n${RIDDLE}`);
        hud.notify('Billet déchiffré et rangé dans ta bourse ! Monte l’escalier éclairé à gauche vers les couloirs.', 'ok', 6000);
        return;
      }

      if (currentPass >= ROOM4_MOON_PHASES.length) return;
      writingPass = true;
      writeBtn.disabled = true;

      const appliedShift = wheelShift;
      const nextText = applyMoonPass(committedText, currentPass, appliedShift);

      const finishWrite = (): void => {
        if (destroyed) return;
        committedText = nextText;
        writtenShifts[currentPass] = appliedShift;
        currentPass += 1;
        wheelShift = 0;
        wheelAngleRad = 0;
        writingPass = false;

        if (currentPass >= ROOM4_MOON_PHASES.length) {
          if (isMoonCipherSolved(committedText)) {
            cipherSolvedInModal = true;
            hud.notify('Le poème apparaît enfin en clair ! Clique sur « Ranger le billet déchiffré ».', 'ok');
          } else {
            store.recordError();
            ctx.audio.playSfx('erreur');
            play(cipherNoteEl, { x: [0, -8, 8, -5, 5, 0], duration: 360, ease: 'inOutSine' });
            hud.notify('Le texte reste du charabia… Vérifie les lunes au mur et le poinçon sous le flacon dans ta bourse.', 'err');
          }
        } else {
          const nextMeta = ROOM4_MOON_PHASES[currentPass]!;
          hud.notify(`Passe écrite ! Poursuis avec la phase suivante : ${nextMeta.symbol} ${nextMeta.label}.`);
        }
        updateWheelUI();
      };

      if (reducedMotion) {
        finishWrite();
        return;
      }

      const tl = createTimeline({ onComplete: finishWrite });
      tl.add(quillEl, {
        x: ['0%', '-155%', '-55%', '-160%', '-45%', '-145%', '-25%', '0%'],
        y: ['0%', '-125%', '-118%', '-68%', '-60%', '-12%', '-4%', '0%'],
        rotate: [0, -16, -6, -18, -5, -15, -4, 0],
        duration: 820,
        ease: 'inOutSine',
      }).add(decodedLinesEl, { opacity: [1, 0.3, 1], duration: 520, ease: 'inOutQuad' }, 160);
      anims.push(tl);
    }

    const pointerAngleOnWheel = (clientX: number, clientY: number): number => {
      const r = wheelEl.getBoundingClientRect();
      return Math.atan2(clientY - (r.top + r.height / 2), clientX - (r.left + r.width / 2));
    };

    const onWheelDown = (e: PointerEvent): void => {
      if (writingPass || cipherSolvedInModal) return;
      if (hasUndecodedBillet() && currentPass >= ROOM4_MOON_PHASES.length) return;
      draggingWheel = true;
      lastWheelAngle = pointerAngleOnWheel(e.clientX, e.clientY);
      wheelEl.setPointerCapture(e.pointerId);
    };
    const onWheelMove = (e: PointerEvent): void => {
      if (!draggingWheel) return;
      const a = pointerAngleOnWheel(e.clientX, e.clientY);
      const delta = normalizeAngleDelta(a - lastWheelAngle);
      lastWheelAngle = a;
      wheelAngleRad += delta;
      wheelShift = normalizeSignedShift(Math.round((wheelAngleRad / (Math.PI * 2)) * 26));
      updateWheelUI();
    };
    const onWheelUp = (): void => {
      draggingWheel = false;
    };
    const onWheelKey = (e: KeyboardEvent): void => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setWheelShift(wheelShift - 1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setWheelShift(wheelShift + 1);
      } else if (e.key === 'Enter' && hasUndecodedBillet()) {
        e.preventDefault();
        commitCurrentPass();
      }
    };

    wheelEl.addEventListener('pointerdown', onWheelDown);
    wheelEl.addEventListener('pointermove', onWheelMove);
    wheelEl.addEventListener('pointerup', onWheelUp);
    wheelEl.addEventListener('pointercancel', onWheelUp);
    wheelEl.addEventListener('keydown', onWheelKey);
    cleanups.push(
      () => wheelEl.removeEventListener('pointerdown', onWheelDown),
      () => wheelEl.removeEventListener('pointermove', onWheelMove),
      () => wheelEl.removeEventListener('pointerup', onWheelUp),
      () => wheelEl.removeEventListener('pointercancel', onWheelUp),
      () => wheelEl.removeEventListener('keydown', onWheelKey),
    );

    function openRegister(): void {
      if (phase === 'show') return;
      store.addNotebookEntry('registre-ecrou');
      zoom.hidden = false;
      zoom.innerHTML = `<div class="pouch-inspect-sheet" data-inspect-card>
          <img class="pouch-inspect-bg" src="${asset('salle2/salle2_ui_affiche-zoom.webp')}" alt="" draggable="false" />
          <div class="pouch-inspect-ink is-badscript">
            <h3>Registre d’écrou</h3>
            <p class="pouch-inspect-sub"><b>Cellule III</b> — Maître Apothicaire de la Cour.</p>
            <p>Écroué <b>il y a deux jours</b>, au soir, pour « complot d’empoisonnement contre Sa Majesté ».</p>
            <p class="pouch-inspect-note">Aucune visite autorisée depuis son incarcération.</p>
          </div>
        </div>`;
      const card = zoom.querySelector<HTMLElement>('[data-inspect-card]');
      if (card) play(card, { scale: [0.86, 1], opacity: [0, 1], duration: 220, ease: 'outBack' });
    }

    function openMoonSchema(): void {
      if (phase === 'show') return;
      zoom.hidden = false;
      zoom.innerHTML = `<div class="s4-gravure-zoom" data-inspect-card>
          <img class="s4-gravure-img" src="${GRAVURE_LUNES_SRC}" alt="Gravures à la craie : croissant flèche gauche et fiole, demi-lune flèche droite V, pleine lune flèche gauche IX" draggable="false" />
        </div>`;
      const card = zoom.querySelector<HTMLElement>('[data-inspect-card]');
      if (card) play(card, { scale: [0.9, 1], opacity: [0, 1], duration: 220, ease: 'outBack' });
      hud.notify('Trois phases lunaires gravées à la craie… Le chiffre sous le croissant renvoie à ton flacon.');
    }

    function openGraffitiLeurre(): void {
      if (phase === 'show') return;
      zoom.hidden = false;
      zoom.innerHTML = `<div class="s4-chalk-zoom is-stone" data-inspect-card>
          <h3>Griffonnage dans la pierre</h3>
          <p class="s4-graffiti-code">VII – II – IX</p>
          <p class="s4-chalk-note">Gratté à l’ongle par un ancien prisonnier… Sans doute un vieux compte de jours (ou une fausse piste).</p>
        </div>`;
      const card = zoom.querySelector<HTMLElement>('[data-inspect-card]');
      if (card) play(card, { scale: [0.86, 1], opacity: [0, 1], duration: 220, ease: 'outBack' });
    }

    exitStairsBtn.addEventListener('click', () => {
      if (phase === 'show') return;
      if (!riddleLearned) {
        hud.notify('Ne pars pas sans avoir déchiffré le message secret de l’Apothicaire !', 'err');
        return;
      }
      void ctx.goTo('room5', { kind: 'fade' });
    });

    const onClick = (e: MouseEvent): void => {
      if (e.target === zoom && !zoom.hidden) {
        zoom.hidden = true;
        return;
      }
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-hot],[data-action],[data-choice],[data-shift]');
      if (!el) {
        if (!dialog.hidden && phase !== 'talk' && !(e.target as HTMLElement).closest('.s4-dialog')) {
          dialog.hidden = true;
        }
        return;
      }
      const { hot, action, choice, shift } = el.dataset;
      if (shift) {
        setWheelShift(wheelShift + Number(shift));
        return;
      }

      if (hot === 'apo') {
        if (phase === 'talk') advance();
        else if (phase === 'explore') openSulkDialog();
        else if (phase === 'cipher') {
          if (!dialog.hidden) dialog.hidden = true;
          else say('apothicaire', 'Suis le cycle des lunes du croissant jusqu’à la pleine lune… Le premier chiffre est sous ton flacon !');
        } else if (phase === 'done') {
          if (!dialog.hidden) dialog.hidden = true;
          else say('apothicaire', AFTER_LINE);
        }
      } else if (hot === 'registre') openRegister();
      else if (hot === 'lunes') openMoonSchema();
      else if (hot === 'graffiti') openGraffitiLeurre();
      else if (hot === 'tonneau') inspectBarrel();
      else if (hot === 'roue-chiffre') pickUpWheel();
      else if (hot === 'crane-bois' || hot === 'chapeau-garde' || hot === 'billet-chiffre') pickUp(hot);
      else if (choice) startNode(choice as DialogueNodeId);
      else if (action === 'equip-puppet') startShow();
      else if (action === 'close-cipher') closeCipherModal();
      else if (action === 'write-pass') commitCurrentPass();
      else if (action === 'reset-cipher') resetCipherPasses();
      else if (action === 'next') advance();
    };

    const onKey = (e: KeyboardEvent): void => {
      if (isEditableTarget(e.target) || hud.isAnyOverlayOpen()) return;
      if (e.key === 'Escape') {
        if (!cipherModal.hidden) {
          e.preventDefault();
          closeCipherModal();
          return;
        }
        if (!zoom.hidden) {
          e.preventDefault();
          zoom.hidden = true;
          return;
        }
        if (phase !== 'talk' && !dialog.hidden) {
          e.preventDefault();
          dialog.hidden = true;
        }
        return;
      }

      if (phase === 'show') {
        const step = 0.055;
        if (e.key === 'ArrowLeft') { e.preventDefault(); puppetPos.x = clamp(puppetPos.x - step, 0.06, 0.94); }
        else if (e.key === 'ArrowRight') { e.preventDefault(); puppetPos.x = clamp(puppetPos.x + step, 0.06, 0.94); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); puppetPos.y = clamp(puppetPos.y - step, 0.08, 0.92); }
        else if (e.key === 'ArrowDown') { e.preventDefault(); puppetPos.y = clamp(puppetPos.y + step, 0.08, 0.92); }
      }
    };

    root.addEventListener('click', onClick);
    window.addEventListener('keydown', onKey);
    cleanups.push(
      () => root.removeEventListener('click', onClick),
      () => window.removeEventListener('keydown', onKey),
    );

    const frame = (nowMs: number): void => {
      if (destroyed) return;
      const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameMs) / 1000));
      lastFrameMs = nowMs;

      if (phase === 'show') {
        const rect = scene.getBoundingClientRect();
        const aspectRatio = Math.max(1, rect.width) / Math.max(1, rect.height);
        const snap = trackEngine.tick(dt, puppetPos, aspectRatio);

        for (let i = 0; i < LAUGH_MILESTONES.length; i += 1) {
          const m = LAUGH_MILESTONES[i]!;
          if (snap.progress >= m.at && !passedMilestones.has(i)) {
            passedMilestones.add(i);
            burst(m.text);
          }
        }
        if (snap.amused && mood === 'prostre') {
          setMood('amuse');
          hud.notify('Il se déride… Ne lâche pas le cercle !');
        }

        stepPuppetDeformation(dt, snap.inside);
        drawTrackingFrame(snap, dt, nowMs);
        if (snap.completed) endShow();
      }
      rafId = requestAnimationFrame(frame);
    };
    rafId = requestAnimationFrame(frame);

    setMood(mood);
    syncActionButtons();

    if (phase === 'talk') {
      startNode('intro');
    } else if (phase === 'done') {
      hud.notify('Le billet est déchiffré ! Monte l’escalier éclairé à gauche vers les couloirs.');
    } else if (phase === 'cipher') {
      hud.notify('Déchiffre le billet de l’Apothicaire grâce à la roue en laiton et aux lunes gravées.');
    } else {
      hud.notify('Les cachots. L’Apothicaire boude derrière les barreaux. Fouille la pièce pour le faire rire.');
    }
  }

  function unmount(): void {
    destroyed = true;
    cancelAnimationFrame(rafId);
    for (const a of anims) a.pause();
    anims = [];
    for (const fn of cleanups) fn();
    cleanups = [];
    if (rootEl) {
      rootEl.innerHTML = '';
      rootEl = null;
    }
  }

  return { id: 'room4', mount, unmount };
}

export const room4 = createRoom4();
