// Maître Queux (salle 2) : une seule image, animée en déformant un maillage 2D en temps réel (Canvas 2D natif).
// Le bas du personnage (30 %) reste ancré au sol ; le haut se balance et s'écrase comme quand on hache.
import { prefersReducedMotion } from '../engine/motion';

export type CookState = 'cooking' | 'alert';

export interface CookParams {
  /** cycles de hachage par seconde */
  speed: number;
  /** balancement horizontal, en fraction de la largeur de l'image */
  amplitude: number;
  /** squash & stretch vertical, en fraction de la hauteur animée */
  squash: number;
  /** nervosité, de 0 (calme) à 1 (paniqué) : tremblement, regards en arrière, dos voûté, rythme irrégulier */
  stress: number;
}

/** Pose instantanée appliquée au maillage. */
export interface CookPose {
  sway: number;
  squash: number;
}

export interface CookAnimator {
  readonly params: CookParams;
  readonly state: CookState;
  setState(state: CookState): void;
  setImage(image: HTMLImageElement | HTMLCanvasElement): void;
  showMesh(on: boolean): void;
  destroy(): void;
}

/** Part de la hauteur (depuis le haut) qui bouge ; en dessous, l'image est fixe. */
export const COOK_ANCHOR = 0.7;

export const DEFAULT_COOK_PARAMS: CookParams = { speed: 1.4, amplitude: 0.06, squash: 0.05, stress: 0.7 };

const smoothstep = (x: number): number => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

/** Pose pendant la cuisine : balancement asymétrique (aller vif, retour lent) et écrasement deux fois par cycle. */
export function cookingPose(phase: number, p: CookParams): CookPose {
  return {
    sway: p.amplitude * (Math.sin(phase) + 0.4 * Math.sin(2 * phase + 0.8)) / 1.3,
    squash: p.squash * Math.sin(2 * phase),
  };
}

/** Couche de stress, ajoutée à la pose de cuisine. t = secondes écoulées. */
export function stressPose(t: number, stress: number): CookPose {
  // tremblement : deux sinus de fréquences sans rapport simple, donc jamais régulier
  const tremble = (Math.sin(t * 47) + 0.7 * Math.sin(t * 31.7 + 1.3)) / 1.7;
  // coup d'œil par-dessus l'épaule toutes les 2,6 s, une fois à gauche, une fois à droite : départ vif, retour lent
  const cycle = Math.floor(t / 2.6);
  const since = t - cycle * 2.6;
  const glance = since < 0.7 ? (cycle % 2 ? 1 : -1) * Math.sin(Math.PI * Math.sqrt(since / 0.7)) : 0;
  return {
    sway: stress * (0.006 * tremble + 0.035 * glance),
    // dos voûté en permanence + souffle court ; il se redresse un peu pour regarder
    squash: stress * (0.025 + 0.012 * Math.sin(t * 9) - 0.03 * Math.abs(glance)),
  };
}

/** Pose d'alerte : arrêt net, puis un sursaut (étirement vers le haut, léger recul) qui s'amortit en ~0,4 s. */
export function alertPose(secondsSinceAlert: number): CookPose {
  const k = Math.exp(-secondsSinceAlert * 9) * Math.cos(secondsSinceAlert * 28);
  return { sway: -0.015 * k, squash: -0.09 * k };
}

/**
 * Position déformée d'un sommet. (u, v) en coordonnées normalisées de l'image, v = 0 en haut.
 * Retourne aussi des coordonnées normalisées (peuvent sortir de [0, 1]).
 */
export function deformPoint(u: number, v: number, pose: CookPose): { x: number; y: number } {
  const w = smoothstep((COOK_ANCHOR - v) / COOK_ANCHOR); // 0 sous l'ancre, 1 en haut
  const lift = COOK_ANCHOR - v; // distance à la ligne d'ancrage
  return {
    // le balancement croît vers le haut ; l'écrasement élargit un peu (volume conservé)
    x: u + pose.sway * w ** 1.6 + (u - 0.5) * pose.squash * 0.5 * w,
    y: v + lift * pose.squash * w,
  };
}

/** Texture de test : silhouette de cuisinier (toque, tablier, bras) sur fond transparent. */
export function createCookPlaceholder(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 300;
  c.height = 440;
  const g = c.getContext('2d')!;
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.lineWidth = 5;
  g.strokeStyle = '#1a120c';
  const shape = (fill: string, draw: () => void): void => {
    g.beginPath();
    draw();
    g.fillStyle = fill;
    g.fill();
    g.stroke();
  };
  // jambes et sabots (zone ancrée)
  shape('#4a3426', () => { g.rect(105, 330, 36, 90); g.rect(160, 330, 36, 90); });
  shape('#2a1c12', () => { g.ellipse(118, 425, 30, 12, 0, 0, Math.PI * 2); g.ellipse(184, 425, 30, 12, 0, 0, Math.PI * 2); });
  // corps (veste blanche)
  shape('#efe8dc', () => { g.moveTo(80, 170); g.quadraticCurveTo(150, 140, 220, 170); g.lineTo(235, 345); g.quadraticCurveTo(150, 365, 65, 345); g.closePath(); });
  // tablier
  shape('#d9c9a8', () => { g.moveTo(105, 215); g.lineTo(195, 215); g.lineTo(212, 352); g.quadraticCurveTo(150, 366, 88, 352); g.closePath(); });
  shape('#d9c9a8', () => { g.moveTo(105, 215); g.lineTo(120, 175); g.moveTo(195, 215); g.lineTo(180, 175); });
  // bras gauche le long du corps, bras droit tendu qui tient le couteau
  shape('#efe8dc', () => { g.moveTo(82, 180); g.quadraticCurveTo(50, 240, 62, 290); g.lineTo(84, 288); g.quadraticCurveTo(80, 240, 100, 200); g.closePath(); });
  shape('#e8b48a', () => { g.arc(72, 297, 13, 0, Math.PI * 2); });
  shape('#efe8dc', () => { g.moveTo(215, 180); g.quadraticCurveTo(265, 215, 262, 255); g.lineTo(240, 262); g.quadraticCurveTo(238, 228, 200, 208); g.closePath(); });
  shape('#e8b48a', () => { g.arc(252, 266, 13, 0, Math.PI * 2); });
  shape('#b8bcc2', () => { g.moveTo(258, 250); g.lineTo(292, 226); g.lineTo(296, 240); g.lineTo(262, 270); g.closePath(); });
  // tête, moustache
  shape('#e8b48a', () => { g.arc(150, 128, 42, 0, Math.PI * 2); });
  shape('#3a2414', () => { g.ellipse(136, 140, 16, 6, 0.3, 0, Math.PI * 2); g.ellipse(164, 140, 16, 6, -0.3, 0, Math.PI * 2); });
  g.fillStyle = '#1a120c';
  g.beginPath(); g.arc(136, 120, 4, 0, Math.PI * 2); g.arc(164, 120, 4, 0, Math.PI * 2); g.fill();
  // toque : bandeau + trois bouffants
  shape('#ffffff', () => { g.arc(118, 52, 28, 0, Math.PI * 2); g.moveTo(208, 52); g.arc(182, 52, 28, 0, Math.PI * 2); g.moveTo(180, 32); g.arc(150, 32, 30, 0, Math.PI * 2); });
  shape('#ffffff', () => { g.rect(106, 64, 88, 30); });
  return c;
}

export function createCookAnimator(
  canvas: HTMLCanvasElement,
  options: { image?: HTMLImageElement | HTMLCanvasElement; cols?: number; rows?: number; params?: Partial<CookParams> } = {},
): CookAnimator {
  const ctx = canvas.getContext('2d')!;
  const cols = options.cols ?? 10;
  const rows = options.rows ?? 10;
  const params: CookParams = { ...DEFAULT_COOK_PARAMS, ...options.params };
  const reduced = prefersReducedMotion();
  let image: HTMLImageElement | HTMLCanvasElement = options.image ?? createCookPlaceholder();
  let state: CookState = 'cooking';
  let phase = 0;
  let elapsed = 0;
  let alertAt = 0;
  let last = 0;
  let mesh = false;
  let w = 0;
  let h = 0;
  let rafId = 0;

  const resize = (): void => {
    const r = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    w = r.width;
    h = r.height;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  };
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();

  // un triangle de l'image (coordonnées source, en px) plaqué sur un triangle déformé (coordonnées écran)
  function drawTriangle(
    s: [number, number, number, number, number, number],
    d: [number, number, number, number, number, number],
  ): void {
    const [s0x, s0y, s1x, s1y, s2x, s2y] = s;
    const [d0x, d0y, d1x, d1y, d2x, d2y] = d;
    const den = (s1x - s0x) * (s2y - s0y) - (s2x - s0x) * (s1y - s0y);
    if (den === 0) return;
    const a = ((d1x - d0x) * (s2y - s0y) - (d2x - d0x) * (s1y - s0y)) / den;
    const b = ((d1y - d0y) * (s2y - s0y) - (d2y - d0y) * (s1y - s0y)) / den;
    const c = ((d2x - d0x) * (s1x - s0x) - (d1x - d0x) * (s2x - s0x)) / den;
    const dd = ((d2y - d0y) * (s1x - s0x) - (d1y - d0y) * (s2x - s0x)) / den;
    const e = d0x - a * s0x - c * s0y;
    const f = d0y - b * s0x - dd * s0y;
    // découpe légèrement agrandie autour du centre, sinon des fils transparents apparaissent entre triangles
    const cx = (d0x + d1x + d2x) / 3;
    const cy = (d0y + d1y + d2y) / 3;
    const grow = (x: number, y: number): [number, number] => {
      const len = Math.hypot(x - cx, y - cy) || 1;
      return [x + ((x - cx) / len) * 1.5, y + ((y - cy) / len) * 1.5];
    };
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(...grow(d0x, d0y));
    ctx.lineTo(...grow(d1x, d1y));
    ctx.lineTo(...grow(d2x, d2y));
    ctx.closePath();
    ctx.clip();
    ctx.transform(a, b, c, dd, e, f);
    // seule la case concernée de l'image est copiée
    const minX = Math.max(0, Math.floor(Math.min(s0x, s1x, s2x)) - 1);
    const minY = Math.max(0, Math.floor(Math.min(s0y, s1y, s2y)) - 1);
    const maxX = Math.min(image.width, Math.ceil(Math.max(s0x, s1x, s2x)) + 1);
    const maxY = Math.min(image.height, Math.ceil(Math.max(s0y, s1y, s2y)) + 1);
    ctx.drawImage(image, minX, minY, maxX - minX, maxY - minY, minX, minY, maxX - minX, maxY - minY);
    ctx.restore();
  }

  function frame(now: number): void {
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    let pose: CookPose;
    if (state === 'cooking') {
      elapsed += dt;
      // rythme haché irrégulier : il accélère et ralentit nerveusement
      const tempo = 1 + params.stress * 0.4 * Math.sin(elapsed * 1.7) * Math.sin(elapsed * 0.6 + 0.5);
      phase += dt * params.speed * tempo * Math.PI * 2;
      pose = cookingPose(phase, params);
      if (reduced) pose = { sway: pose.sway * 0.3, squash: pose.squash * 0.3 }; // pas de tremblement
      else {
        const s = stressPose(elapsed, params.stress);
        pose = { sway: pose.sway + s.sway, squash: pose.squash + s.squash };
      }
    } else {
      pose = reduced ? { sway: 0, squash: 0 } : alertPose((now - alertAt) / 1000);
    }

    // l'image tient dans le canvas, posée en bas (les pieds au sol), avec de la marge pour l'étirement
    const iw = image.width;
    const ih = image.height;
    const scale = Math.min((w * 0.8) / iw, (h * 0.85) / ih);
    const ox = (w - iw * scale) / 2;
    const oy = h - ih * scale - h * 0.03;

    const pts: Array<[number, number]> = [];
    for (let r = 0; r <= rows; r++) {
      for (let c = 0; c <= cols; c++) {
        const p = deformPoint(c / cols, r / rows, pose);
        pts.push([ox + p.x * iw * scale, oy + p.y * ih * scale]);
      }
    }
    const at = (c: number, r: number): [number, number] => pts[r * (cols + 1) + c]!;
    const src = (c: number, r: number): [number, number] => [(c / cols) * iw, (r / rows) * ih];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const [a, b, cc, d] = [at(c, r), at(c + 1, r), at(c, r + 1), at(c + 1, r + 1)];
        const [sa, sb, sc, sd] = [src(c, r), src(c + 1, r), src(c, r + 1), src(c + 1, r + 1)];
        drawTriangle([...sa, ...sb, ...sc], [...a, ...b, ...cc]);
        drawTriangle([...sb, ...sd, ...sc], [...b, ...d, ...cc]);
      }
    }

    if (mesh) {
      ctx.strokeStyle = 'rgba(244,185,66,.7)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let r = 0; r <= rows; r++) for (let c = 0; c < cols; c++) { ctx.moveTo(...at(c, r)); ctx.lineTo(...at(c + 1, r)); }
      for (let c = 0; c <= cols; c++) for (let r = 0; r < rows; r++) { ctx.moveTo(...at(c, r)); ctx.lineTo(...at(c, r + 1)); }
      ctx.stroke();
      const ay = oy + COOK_ANCHOR * ih * scale;
      ctx.strokeStyle = '#e63946';
      ctx.setLineDash([6, 4]);
      ctx.beginPath(); ctx.moveTo(ox - 20, ay); ctx.lineTo(ox + iw * scale + 20, ay); ctx.stroke();
      ctx.setLineDash([]);
    }
    rafId = requestAnimationFrame(frame);
  }
  rafId = requestAnimationFrame(frame);

  return {
    params,
    get state() { return state; },
    setState(next) {
      if (next === state) return;
      state = next;
      if (next === 'alert') alertAt = performance.now();
    },
    setImage(next) { image = next; },
    showMesh(on) { mesh = on; },
    destroy() {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    },
  };
}
