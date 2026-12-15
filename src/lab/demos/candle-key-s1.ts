import type { LabDemo } from '../../engine/types';

export function createCandleKeyS1Demo(): LabDemo {
  let rootEl: HTMLElement | null = null;
  let rafId = 0;
  let cleanups: Array<() => void> = [];

  function mount(root: HTMLElement): void {
    rootEl = root;

    root.innerHTML = `
      <div class="lab-hud">
        <span><strong>Salle 1 — Lumière bougie CSS (--lx/--ly) & Mini-jeu clé/seau (Canvas 2D)</strong></span>
        <div class="lab-hud-actions">
          <button type="button" class="lab-btn" data-action="reset">Reset</button>
        </div>
      </div>
      <div class="lab-body" style="display:grid;grid-template-columns:1fr 1fr;gap:12px;padding:12px;">
        <!-- Masque de bougie CSS -->
        <div data-slot="candle-room"
             style="position:relative;border:1px solid var(--border);border-radius:6px;overflow:hidden;background:#26211c;--lx:50%;--ly:50%;">
          <div style="position:absolute;inset:0;padding:16px;display:flex;flex-direction:column;justify-content:space-between;">
            <div style="display:flex;justify-content:space-between;">
              <span class="wire-card" style="pointer-events:none;">Bon leurre (semaine passée)</span>
              <span class="wire-card" style="pointer-events:none;border-color:var(--accent);">Bon caché : Cannelle, Girofle, Gingembre</span>
            </div>
            <div style="display:flex;justify-content:space-around;">
              <span class="wire-card" style="pointer-events:none;">Flacon : Poinçon ☽ III</span>
              <span class="wire-card" style="pointer-events:none;">Tige de fer</span>
            </div>
          </div>
          <!-- Couche sombre percée par radial-gradient piloté par --lx / --ly -->
          <div style="position:absolute;inset:0;pointer-events:none;background:radial-gradient(circle 115px at var(--lx) var(--ly), rgba(255,214,120,0.06) 0%, rgba(10,8,6,0.96) 100%);"></div>
        </div>

        <!-- Mini-jeu Canvas 2D : main sûre sous la porte -->
        <div class="wire-box" style="display:flex;flex-direction:column;gap:6px;">
          <small style="color:var(--muted);">Guide la pointe jaune depuis DÉPART jusqu'à la CLÉ sans toucher le seau en cuivre ni les murs.</small>
          <canvas data-slot="game-canvas" style="flex:1;width:100%;height:100%;background:#101318;border-radius:4px;touch-action:none;"></canvas>
        </div>
      </div>
      <div class="lab-status" data-slot="status">
        Balaye la zone gauche pour tester le halo bougie CSS 60 fps ; clique-glisse dans le couloir à droite pour attraper la clé.
      </div>
    `;

    const candleRoom = root.querySelector<HTMLElement>('[data-slot="candle-room"]');
    const canvas = root.querySelector<HTMLCanvasElement>('[data-slot="game-canvas"]');
    const statusEl = root.querySelector<HTMLElement>('[data-slot="status"]');

    function setStatus(msg: string, tone: 'neutral' | 'ok' | 'err' = 'neutral'): void {
      if (!statusEl) return;
      statusEl.textContent = msg;
      statusEl.className = `lab-status${tone === 'ok' ? ' is-ok' : tone === 'err' ? ' is-err' : ''}`;
    }

    if (candleRoom) {
      const onMove = (e: PointerEvent): void => {
        const r = candleRoom.getBoundingClientRect();
        const lx = ((e.clientX - r.left) / r.width) * 100;
        const ly = ((e.clientY - r.top) / r.height) * 100;
        candleRoom.style.setProperty('--lx', `${lx.toFixed(1)}%`);
        candleRoom.style.setProperty('--ly', `${ly.toFixed(1)}%`);
      };
      candleRoom.addEventListener('pointermove', onMove);
      cleanups.push(() => candleRoom.removeEventListener('pointermove', onMove));
    }

    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    let width = 360;
    let height = 240;
    let active = false;
    let won = false;
    let flashFrames = 0;
    const tip = { x: 42, y: 120 };

    function resize(): void {
      if (!canvas) return;
      const r = canvas.getBoundingClientRect();
      width = Math.max(100, r.width);
      height = Math.max(100, r.height);
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!active && !won) {
        tip.x = width * 0.12;
        tip.y = height * 0.5;
      }
    }

    function resetGame(): void {
      active = false;
      won = false;
      tip.x = width * 0.12;
      tip.y = height * 0.5;
    }

    function draw(): void {
      if (ctx) {
        ctx.clearRect(0, 0, width, height);

        const wallTop = height * 0.16;
        const wallBottom = height * 0.84;
        const bucket = { x: width * 0.52, y: height * 0.52, r: Math.min(width, height) * 0.19 };
        const keyPos = { x: width * 0.88, y: height * 0.5, r: 16 };

        // Murs haut/bas du couloir sous la porte
        ctx.fillStyle = '#252b36';
        ctx.fillRect(0, 0, width, wallTop);
        ctx.fillRect(0, wallBottom, width, height - wallBottom);

        // Flash rouge de fracas (double visuel du bruit de seau)
        if (flashFrames > 0) {
          ctx.fillStyle = `rgba(230, 57, 70, ${(flashFrames / 14) * 0.55})`;
          ctx.fillRect(0, 0, width, height);
          flashFrames -= 1;
        }

        // Zone départ
        ctx.fillStyle = '#2d6a4f';
        ctx.fillRect(0, wallTop, width * 0.18, wallBottom - wallTop);
        ctx.fillStyle = '#e6ebf2';
        ctx.font = '11px sans-serif';
        ctx.fillText('DÉPART', 10, height * 0.5 + 4);

        // Seau en cuivre (obstacle)
        ctx.beginPath();
        ctx.arc(bucket.x, bucket.y, bucket.r, 0, Math.PI * 2);
        ctx.fillStyle = '#b86b35';
        ctx.fill();
        ctx.strokeStyle = '#f4a261';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.fillText('SEAU', bucket.x - 16, bucket.y + 4);

        // Clé cible
        ctx.beginPath();
        ctx.arc(keyPos.x, keyPos.y, keyPos.r, 0, Math.PI * 2);
        ctx.fillStyle = won ? '#38b000' : '#f4b942';
        ctx.fill();
        ctx.fillStyle = '#111';
        ctx.fillText('CLÉ', keyPos.x - 11, keyPos.y + 4);

        // Tige + crochet
        ctx.beginPath();
        ctx.moveTo(0, height * 0.5);
        ctx.lineTo(tip.x, tip.y);
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 4;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(tip.x, tip.y, 7, 0, Math.PI * 2);
        ctx.fillStyle = active ? '#ffd166' : '#94a3b8';
        ctx.fill();

        // Collisions si actif
        if (active && !won) {
          const hitWall = tip.y - 7 < wallTop || tip.y + 7 > wallBottom;
          const hitBucket = Math.hypot(tip.x - bucket.x, tip.y - bucket.y) < bucket.r + 7;
          if (hitWall || hitBucket) {
            flashFrames = 14;
            resetGame();
            setStatus('CLANG ! Tu as touché le seau ou le mur — recommence depuis DÉPART.', 'err');
          } else if (Math.hypot(tip.x - keyPos.x, tip.y - keyPos.y) < keyPos.r + 7) {
            won = true;
            active = false;
            setStatus('Clé du couloir attrapée sans bruit !', 'ok');
          }
        }
      }

      rafId = window.requestAnimationFrame(draw);
    }

    const onDown = (e: PointerEvent): void => {
      const r = canvas.getBoundingClientRect();
      const x = e.clientX - r.left;
      const y = e.clientY - r.top;
      if (x <= width * 0.22) {
        won = false;
        active = true;
        tip.x = x;
        tip.y = y;
        canvas.setPointerCapture(e.pointerId);
        setStatus('En cours : contourne le seau en cuivre jusqu’à la clé !');
      } else {
        setStatus('Commence depuis la zone verte DÉPART à gauche.', 'err');
      }
    };
    const onMove = (e: PointerEvent): void => {
      if (!active) return;
      const r = canvas.getBoundingClientRect();
      tip.x = Math.max(0, Math.min(width, e.clientX - r.left));
      tip.y = Math.max(0, Math.min(height, e.clientY - r.top));
    };
    const onUp = (): void => {
      if (active && !won) {
        resetGame();
        setStatus('Relâché avant la clé : recommence depuis DÉPART.');
      }
    };

    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    window.addEventListener('resize', resize);
    cleanups.push(() => {
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      window.removeEventListener('resize', resize);
    });

    root.querySelector<HTMLButtonElement>('[data-action="reset"]')?.addEventListener('click', () => {
      resetGame();
      setStatus('Réinitialisé.');
    });

    resize();
    rafId = window.requestAnimationFrame(draw);
  }

  function unmount(): void {
    window.cancelAnimationFrame(rafId);
    for (const fn of cleanups) fn();
    cleanups = [];
    if (rootEl) {
      rootEl.innerHTML = '';
      rootEl = null;
    }
  }

  return {
    id: 'candle-key-s1',
    label: 'Bougie & Clé (S1)',
    roomTag: 'Salle 1',
    mount,
    unmount,
  };
}
