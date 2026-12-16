import { animate } from 'animejs';
import { asset, ensureGameFonts } from '../../engine/assets';
import { prefersReducedMotion } from '../../engine/motion';
import { createGameStore } from '../../engine/state';
import type { LabDemo } from '../../engine/types';
import { DEFAULT_CANDLE_DURATION_SEC, formatTimerDigital } from '../../puzzles/candle-timer';
import {
  mountGameHud,
  NOTEBOOK_ICON_SRC,
  SOUND_OFF_ICON_SRC,
  SOUND_ON_ICON_SRC,
  type GameHudHandle,
} from '../../ui/game-hud';
import { CLOSE_ICON_SRC, POUCH_ICON_SRC } from '../../ui/pouch-hud';

const ROUE_EXT_SRC = asset('salle4/salle4_ui_roue-exterieure.webp');
const ROUE_INT_SRC = asset('salle4/salle4_ui_roue-interieure.webp');

type ViewMode = 'scene' | 'spec';
type StageSample = 'bubble' | 'item-card' | 'none';

export function createUiKitDemo(): LabDemo {
  const store = createGameStore('lab-ui-kit-v1');
  let rootEl: HTMLElement | null = null;
  let hud: GameHudHandle | null = null;
  let cleanups: Array<() => void> = [];

  function mount(root: HTMLElement): void {
    ensureGameFonts();
    rootEl = root;
    store.reset({
      currentRoom: 'room4',
      inventory: ['tige-fer', 'crochet', 'crane-bois', 'chapeau-garde'],
      evidence: ['flacon-vide', 'lambeau-bleu', 'sceau-or'],
      notebook: ['poincon-iii'],
    });

    let viewMode: ViewMode = 'scene';
    let sample: StageSample = 'bubble';
    let fastMode = false;
    let wheelEquipped = true;

    root.innerHTML = `
      <div class="lab-hud">
        <span><strong>Charte UI & HUD unifié</strong></span>
        <div class="lab-hud-actions">
          <button type="button" class="lab-btn is-primary" data-view="scene">Scène HUD 16:9</button>
          <button type="button" class="lab-btn" data-view="spec">Charte UI complète</button>
          <label class="uikit-scrub-label">
            Bougie
            <input type="range" data-slot="candle-scrub" min="0" max="${DEFAULT_CANDLE_DURATION_SEC}" value="${DEFAULT_CANDLE_DURATION_SEC}" />
          </label>
          <button type="button" class="lab-btn" data-action="toggle-fast">Vitesse ×1</button>
          <button type="button" class="lab-btn" data-action="penalty">−20 s</button>
          <button type="button" class="lab-btn" data-action="pause">Pause</button>
          <button type="button" class="lab-btn is-primary" data-action="show-rat">Apparition Rat</button>
          <button type="button" class="lab-btn is-primary" data-action="toggle-wheel">Roue S4 : ON</button>
          <button type="button" class="lab-btn" data-sample="bubble">Bulle BD</button>
          <button type="button" class="lab-btn" data-sample="item-card">Carte Item</button>
          <button type="button" class="lab-btn" data-action="open-floating">Zoom (clic dehors)</button>
          <button type="button" class="lab-btn" data-action="open-fullscreen">Plein écran (×)</button>
        </div>
      </div>

      <div class="uikit-wrap">
        <!-- VUE 1 : SCÈNE 16:9 AVEC HUD COMPLET INTERACTIF -->
        <div class="uikit-scene" data-slot="scene">
          <img class="uikit-stage-backdrop" src="${asset('salle4/salle4_fond.webp')}" alt="" draggable="false" />

          <div class="uikit-center-sandbox" data-slot="sandbox"></div>

          <!-- Démo modale flottante : AUCUNE croix, clic extérieur ou Échap ferme -->
          <div class="uikit-overlay" data-slot="floating-overlay" hidden role="dialog" aria-modal="true" aria-label="Exemple de zoom flottant">
            <div class="ui-card" data-stop-close style="max-width: 440px;">
              <span class="ui-kicker">Modale flottante · Sans croix</span>
              <h3 class="ui-card-title">Inspection rapide d’un indice</h3>
              <p class="ui-card-body">
                Quand l’utilisateur peut voir le contour assombri autour de la carte (zoom d’objet, parchemin, carnet de notes),
                <strong>aucun bouton croix n’est affiché</strong> : un clic à l’extérieur ou la touche <b>Échap</b> suffit.
              </p>
              <p class="ui-card-muted">Clique n’importe où en dehors de cette carte pour la refermer.</p>
            </div>
          </div>

          <!-- Démo vue plein écran : clic dehors impossible → icône common_ui_fermer.webp -->
          <div class="uikit-overlay is-fullscreen" data-slot="fullscreen-overlay" hidden role="dialog" aria-modal="true" aria-label="Exemple de vue plein écran">
            <button type="button" class="ui-close-btn uikit-overlay-close" data-action="close-fullscreen" aria-label="Fermer la vue plein écran" title="Fermer (Échap)">
              <img src="${CLOSE_ICON_SRC}" alt="" draggable="false" />
            </button>
            <div class="ui-card" style="max-width: 500px; text-align: center;">
              <span class="ui-kicker">Vue plein écran · Croix requise</span>
              <h3 class="ui-card-title">Atelier plein cadre (ex. Bourse ou Table)</h3>
              <p class="ui-card-body">
                Lorsque la vue occupe tout le cadre 16:9 et qu’il n’y a pas de fond extérieur cliquable,
                on affiche le bouton unifié <strong>common_ui_fermer.webp</strong> en haut à droite.
              </p>
            </div>
          </div>
        </div>

        <!-- VUE 2 : CHARTE UI COMPLÈTE (TYPO, COULEURS, ICÔNES, BULLES, CALQUES BOUGIE) -->
        <div class="uikit-spec" data-slot="spec" hidden>
          <section class="uikit-spec-card">
            <div class="uikit-spec-head">
              <h3>1. Typographie — Hors-RP vs RP</h3>
              <span class="ui-kicker">Hiérarchie stricte</span>
            </div>
            <div class="uikit-typo-row">
              <span class="uikit-typo-meta">Hors-RP Titre · --font-ui-display (Palatino / Georgia)</span>
              <span style="font-family: var(--font-ui-display); font-size: 20px; font-weight: 700; color: var(--ui-gold-bright);">
                Flacon de belladone noire — Noms d’items & titres UI
              </span>
            </div>
            <div class="uikit-typo-row">
              <span class="uikit-typo-meta">Hors-RP Indicatif · --font-ui-body (Sans-serif système)</span>
              <span style="font-family: var(--font-ui-body); font-size: 14.5px; line-height: 1.5; color: var(--ui-text);">
                Descriptions d’objets, bulles de dialogue lisibles, boutons d’action, tooltips et chrono numérique <b>24:59</b>.
              </span>
            </div>
            <div class="uikit-typo-row" style="background: var(--ui-parchment); color: var(--ui-parchment-ink);">
              <span class="uikit-typo-meta" style="color: #7c3810;">RP Manuscrit · --font-rp-hand (Bad Script)</span>
              <span style="font-family: var(--font-rp-hand); font-size: 21px;">
                Registres officiels, parchemins du château & notes libres du carnet.
              </span>
            </div>
            <div class="uikit-typo-row" style="background: var(--ui-parchment-warm); color: var(--ui-parchment-ink);">
              <span class="uikit-typo-meta" style="color: #7c3810;">RP Gribouillage · --font-rp-scrawl (Reenie Beanie)</span>
              <span style="font-family: var(--font-rp-scrawl); font-size: 25px; line-height: 1.1;">
                Billet chiffré froissé de l’Apothicaire — gribouillis rapides.
              </span>
            </div>
          </section>

          <section class="uikit-spec-card">
            <div class="uikit-spec-head">
              <h3>2. Palette pierre, or & parchemin</h3>
              <span class="ui-kicker">Tokens CSS</span>
            </div>
            <div class="uikit-swatches">
              <span class="uikit-swatch"><i style="background: var(--ui-slate);"></i>--ui-slate #535a66</span>
              <span class="uikit-swatch"><i style="background: var(--ui-slate-dark);"></i>--ui-slate-dark #22262e</span>
              <span class="uikit-swatch"><i style="background: var(--ui-gold);"></i>--ui-gold #e5b13a</span>
              <span class="uikit-swatch"><i style="background: var(--ui-gold-deep);"></i>--ui-gold-deep #9c6f1c</span>
              <span class="uikit-swatch"><i style="background: var(--ui-crimson);"></i>--ui-crimson #c82e2e</span>
              <span class="uikit-swatch"><i style="background: var(--ui-parchment);"></i>--ui-parchment #f5ebd3</span>
              <span class="uikit-swatch"><i style="background: var(--ui-parchment-ink);"></i>--ui-parchment-ink #20160d</span>
              <span class="uikit-swatch"><i style="background: var(--ui-ok);"></i>--ui-ok #5bc46d</span>
            </div>
            <div style="display: flex; flex-wrap: wrap; gap: 8px; margin-top: 4px;">
              <button type="button" class="ui-btn is-primary">Action principale</button>
              <button type="button" class="ui-btn">Bouton standard</button>
              <button type="button" class="ui-btn is-ghost">Secondaire</button>
              <button type="button" class="ui-btn is-danger">Alerte / Effacer</button>
            </div>
            <div style="display: flex; flex-wrap: wrap; gap: 8px;">
              <span class="ui-toast">Notification indicative neutre</span>
              <span class="ui-toast is-ok">Indice validé !</span>
              <span class="ui-toast is-err">Pénalité −20 s</span>
            </div>
          </section>

          <section class="uikit-spec-card">
            <div class="uikit-spec-head">
              <h3>3. Bulles & Cartes unifiées</h3>
              <span class="ui-kicker">Dialogue + Hors-RP</span>
            </div>
            <div class="ui-bubble has-tail-bl">
              <p class="ui-bubble-speaker">L’Apothicaire</p>
              <p class="ui-bubble-text">Un bouffon dans mon cachot ? Si tu veux mon aide, il va falloir me faire rire d’abord.</p>
            </div>
            <div class="ui-choices" style="margin-top: 12px;">
              <button type="button" class="ui-choice-btn is-accent">Sortir la marionnette</button>
              <button type="button" class="ui-choice-btn">Qui t’a fait enfermer ?</button>
            </div>
            <div class="ui-bubble is-indicative" style="margin-top: 6px;">
              <p class="ui-bubble-speaker">Indice · Le Rat</p>
              <p class="ui-bubble-text">Regarde sous le flacon vide dans ta bourse : un symbole lunaire y est gravé.</p>
            </div>
          </section>

          <section class="uikit-spec-card">
            <div class="uikit-spec-head">
              <h3>4. Icônes HUD & Règle de fermeture</h3>
              <span class="ui-kicker">common_ui_*.webp</span>
            </div>
            <div class="uikit-icons-row">
              <div class="uikit-icon-demo">
                <img src="${POUCH_ICON_SRC}" alt="Bourse" />
                <span>bourse-icone</span>
              </div>
              <div class="uikit-icon-demo">
                <img src="${NOTEBOOK_ICON_SRC}" alt="Carnet" />
                <span>carnet-icone</span>
              </div>
              <div class="uikit-icon-demo">
                <img src="${CLOSE_ICON_SRC}" alt="Fermer" />
                <span>fermer</span>
              </div>
              <div class="uikit-icon-demo">
                <img src="${SOUND_ON_ICON_SRC}" alt="Son actif" />
                <span>son-on</span>
              </div>
              <div class="uikit-icon-demo">
                <img src="${SOUND_OFF_ICON_SRC}" alt="Son coupé" />
                <span>son-off</span>
              </div>
            </div>
            <p class="ui-card-muted" style="margin: 0;">
              <strong>Dock bas-gauche ordonné</strong> : <code>Bourse → Carnet → Outils de salle</code> (ex. roue de déchiffrement en Salle 4), alignés en flex sans jamais se chevaucher.<br />
              <strong>Politique « zéro croix superflue »</strong> : clic extérieur + Échap ferment les zooms,
              cartes d’objets et carnet libre. <b>common_ui_fermer.webp</b> n’apparaît que sur les vues plein écran
              (Bourse, Table de déchiffrement).
            </p>
          </section>

          <section class="uikit-spec-card is-wide">
            <div class="uikit-spec-head">
              <h3>5. Chrono Bougie — Architecture en 4 calques superposés</h3>
              <span class="ui-kicker">public/assets/common/</span>
            </div>
            <div class="uikit-candle-layers">
              <div class="uikit-layer-chip">
                <strong>1. common_ui_bougie-socle.webp</strong>
                Bougeoir en laiton fixé en bas. Ne bouge jamais pendant la fonte.
              </div>
              <div class="uikit-layer-chip">
                <strong>2. common_ui_bougie-corps.webp</strong>
                Cylindre de cire verticale dans un masque <code>overflow: hidden</code>. Descend en <code>translateY</code> sans jamais écraser la texture.
              </div>
              <div class="uikit-layer-chip">
                <strong>3. common_ui_bougie-sommet.webp</strong>
                Cratère de cire fondue + coulures + mèche noire. Suit exactement le haut du corps de cire.
              </div>
              <div class="uikit-layer-chip">
                <strong>4. common_ui_bougie-flamme.webp</strong>
                Flamme posée sur la mèche + halo CSS radial + vacillement doux. S’éteint à <code>00:00</code> avec un filet de fumée.
              </div>
            </div>
          </section>
        </div>
      </div>

      <div class="lab-status" data-slot="status">
        Teste le HUD en direct : dock bas-gauche ordonné (bourse → carnet → roue S4), son + slider au survol (haut-droite) et bougie chrono (bas-droite).
      </div>
    `;

    const sceneEl = root.querySelector<HTMLElement>('[data-slot="scene"]')!;
    const specEl = root.querySelector<HTMLElement>('[data-slot="spec"]')!;
    const sandboxEl = root.querySelector<HTMLElement>('[data-slot="sandbox"]')!;
    const floatingOverlay = root.querySelector<HTMLElement>('[data-slot="floating-overlay"]')!;
    const fullscreenOverlay = root.querySelector<HTMLElement>('[data-slot="fullscreen-overlay"]')!;
    const statusEl = root.querySelector<HTMLElement>('[data-slot="status"]')!;
    const scrubInput = root.querySelector<HTMLInputElement>('[data-slot="candle-scrub"]')!;
    const fastBtn = root.querySelector<HTMLButtonElement>('[data-action="toggle-fast"]')!;
    const pauseBtn = root.querySelector<HTMLButtonElement>('[data-action="pause"]')!;
    const wheelToggleBtn = root.querySelector<HTMLButtonElement>('[data-action="toggle-wheel"]')!;

    function setStatus(msg: string, tone: '' | 'ok' | 'err' = ''): void {
      statusEl.textContent = msg;
      statusEl.className = tone ? `lab-status is-${tone}` : 'lab-status';
    }

    hud = mountGameHud(sceneEl, {
      store,
      totalDurationSec: DEFAULT_CANDLE_DURATION_SEC,
      initialRemainingSec: DEFAULT_CANDLE_DURATION_SEC,
      onBeforeOpenOverlay: () => {
        floatingOverlay.hidden = true;
        fullscreenOverlay.hidden = true;
      },
      onCraft: (_a, _b, result) => {
        setStatus(`Assemblage réussi dans la bourse : ${result}`, 'ok');
      },
      onTimerExpire: () => {
        setStatus('La bougie vient de s’éteindre (00:00) — la cloche du banquet sonne !', 'err');
      },
    });

    // Exemple d'outil contextuel de salle (Roue de déchiffrement Salle 4) monté dans le dock bas-gauche
    const wheelHudBtn = document.createElement('button');
    wheelHudBtn.type = 'button';
    wheelHudBtn.className = 's4-wheel-hud-btn';
    wheelHudBtn.setAttribute('data-action', 'demo-wheel');
    wheelHudBtn.setAttribute('aria-label', 'Roue de déchiffrement (outil Salle 4)');
    wheelHudBtn.title = 'Roue de déchiffrement (Salle 4) — alignée dans le dock après le carnet';
    wheelHudBtn.hidden = !wheelEquipped;
    wheelHudBtn.innerHTML = `
      <span class="s4-wheel-mini" aria-hidden="true">
        <img class="s4-wheel-outer-img" src="${ROUE_EXT_SRC}" alt="" draggable="false" />
        <img class="s4-wheel-inner-mini" src="${ROUE_INT_SRC}" alt="" draggable="false" />
      </span>
    `;
    hud.attachDockTool(wheelHudBtn);

    function renderSandbox(): void {
      if (sample === 'none') {
        sandboxEl.innerHTML = '';
        return;
      }
      if (sample === 'bubble') {
        sandboxEl.innerHTML = `
          <div class="uikit-sample-bubble-wrap">
            <div class="ui-bubble has-tail-bl">
              <p class="ui-bubble-speaker">Le Bouffon</p>
              <p class="ui-bubble-text">
                Regarde ce HUD : la bourse et le carnet libre en bas à gauche, le son avec son slider au survol en haut à droite,
                et la bougie qui fond tout doucement sur le flanc droit !
              </p>
            </div>
            <div class="ui-choices">
              <button type="button" class="ui-choice-btn is-accent" data-action="open-notebook">Ouvrir le carnet libre</button>
              <button type="button" class="ui-choice-btn" data-action="open-pouch">Ouvrir la bourse</button>
              <button type="button" class="ui-choice-btn" data-sample="none">Masquer l’exemple</button>
            </div>
          </div>
          <div class="ui-toast">Exemple de bandeau hors-RP : clic extérieur pour fermer les zooms & le carnet.</div>
        `;
        return;
      }

      sandboxEl.innerHTML = `
        <div class="ui-card uikit-sample-item-card">
          <img src="${asset('salle1/salle1_obj_flacon.webp')}" alt="" draggable="false" />
          <div>
            <span class="ui-kicker">Preuve · Pièce à conviction</span>
            <h3 class="ui-card-title">Flacon de belladone vide</h3>
            <p class="ui-card-body">
              Typographie <b>hors-RP indicative</b> : titre serif doré, corps sans-serif à fort contraste sur fond ardoise biseauté,
              totalement harmonisé avec les icônes pierre/or du HUD.
            </p>
            <div style="margin-top: 10px; display: flex; gap: 8px;">
              <button type="button" class="ui-btn is-primary" data-sample="bubble">Voir bulle BD</button>
              <button type="button" class="ui-btn is-ghost" data-sample="none">Masquer</button>
            </div>
          </div>
        </div>
      `;
    }

    function syncView(): void {
      const isScene = viewMode === 'scene';
      sceneEl.hidden = !isScene;
      specEl.hidden = isScene;
      for (const btn of root.querySelectorAll<HTMLButtonElement>('[data-view]')) {
        btn.classList.toggle('is-primary', btn.dataset.view === viewMode);
      }
    }

    const onScrub = (): void => {
      const sec = Number(scrubInput.value);
      if (viewMode !== 'scene') {
        viewMode = 'scene';
        syncView();
      }
      hud?.setRemainingSeconds(sec);
      setStatus(`Chrono bougie réglé à ${formatTimerDigital(sec)}.`);
    };

    const onClick = (e: MouseEvent): void => {
      if (e.target === floatingOverlay && !floatingOverlay.hidden) {
        floatingOverlay.hidden = true;
        return;
      }

      const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-view],[data-sample],[data-action]');
      if (!btn) return;
      const { view, sample: nextSample, action } = btn.dataset;

      if (view === 'scene' || view === 'spec') {
        viewMode = view;
        syncView();
        return;
      }
      if (nextSample === 'bubble' || nextSample === 'item-card' || nextSample === 'none') {
        viewMode = 'scene';
        sample = nextSample;
        syncView();
        renderSandbox();
        return;
      }
      if (action === 'toggle-fast') {
        fastMode = !fastMode;
        hud?.setTimeScale(fastMode ? 60 : 1);
        fastBtn.textContent = fastMode ? 'Vitesse ×60' : 'Vitesse ×1';
        fastBtn.classList.toggle('is-primary', fastMode);
        setStatus(fastMode ? 'Fonte accélérée (×60) pour prévisualiser la bougie !' : 'Vitesse temps réel (×1).');
      } else if (action === 'penalty') {
        hud?.applyPenalty(20);
        scrubInput.value = String(Math.round(hud?.getRemainingSeconds() ?? 0));
        setStatus('Pénalité d’indice appliquée : −20 secondes sur la bougie.', 'err');
      } else if (action === 'pause') {
        if (hud?.isTimerPaused()) {
          hud.resumeTimer();
          pauseBtn.textContent = 'Pause';
          setStatus('Chrono bougie relancé.');
        } else {
          hud?.pauseTimer();
          pauseBtn.textContent = 'Reprendre';
          setStatus('Chrono bougie en pause.');
        }
      } else if (action === 'show-rat') {
        viewMode = 'scene';
        syncView();
        hud?.showRatNow();
        setStatus('Le rat fantôme sort du bord droit…');
      } else if (action === 'toggle-wheel') {
        wheelEquipped = !wheelEquipped;
        wheelHudBtn.hidden = !wheelEquipped;
        wheelToggleBtn.textContent = wheelEquipped ? 'Roue S4 : ON' : 'Roue S4 : OFF';
        wheelToggleBtn.classList.toggle('is-primary', wheelEquipped);
        if (wheelEquipped && !prefersReducedMotion()) {
          animate(wheelHudBtn, {
            scale: [0.45, 1.15, 1],
            rotate: [-24, 8, 0],
            duration: 360,
            ease: 'outBack',
          });
        }
        setStatus(
          wheelEquipped
            ? 'Roue de déchiffrement ajoutée au dock bas-gauche (après le carnet, sans chevauchement).'
            : 'Roue de déchiffrement retirée du dock bas-gauche.',
        );
      } else if (action === 'demo-wheel') {
        setStatus('Roue de déchiffrement (Salle 4) cliquée — en jeu elle ouvre la table de déchiffrement.', 'ok');
      } else if (action === 'open-floating') {
        viewMode = 'scene';
        syncView();
        hud?.closeNotebook();
        hud?.pouch.close();
        fullscreenOverlay.hidden = true;
        floatingOverlay.hidden = false;
      } else if (action === 'open-fullscreen') {
        viewMode = 'scene';
        syncView();
        hud?.closeNotebook();
        hud?.pouch.close();
        floatingOverlay.hidden = true;
        fullscreenOverlay.hidden = false;
      } else if (action === 'close-fullscreen') {
        fullscreenOverlay.hidden = true;
      } else if (action === 'open-notebook') {
        hud?.openNotebook();
      } else if (action === 'open-pouch') {
        hud?.pouch.open();
      }
    };

    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        if (!floatingOverlay.hidden) floatingOverlay.hidden = true;
        if (!fullscreenOverlay.hidden) fullscreenOverlay.hidden = true;
      }
    };

    // Synchronise doucement le slider de scrub avec la fonte réelle
    const scrubSyncInterval = window.setInterval(() => {
      if (document.activeElement === scrubInput || !hud) return;
      scrubInput.value = String(Math.round(hud.getRemainingSeconds()));
    }, 400);

    scrubInput.addEventListener('input', onScrub);
    root.addEventListener('click', onClick);
    window.addEventListener('keydown', onKeyDown);
    cleanups.push(
      () => window.clearInterval(scrubSyncInterval),
      () => scrubInput.removeEventListener('input', onScrub),
      () => root.removeEventListener('click', onClick),
      () => window.removeEventListener('keydown', onKeyDown),
    );

    syncView();
    renderSandbox();
  }

  function unmount(): void {
    hud?.destroy();
    hud = null;
    for (const fn of cleanups) fn();
    cleanups = [];
    if (rootEl) {
      rootEl.innerHTML = '';
      rootEl = null;
    }
  }

  return {
    id: 'ui-kit',
    label: 'UI & HUD (Charte)',
    roomTag: 'Commun',
    mount,
    unmount,
  };
}
