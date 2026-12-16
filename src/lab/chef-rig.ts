// Maître Queux (salle 2) : rig « papier découpé » de l'image de dos (salle2_perso_chef-dos.webp, 383×491).
// L'image est découpée en membres (polygones en px de l'image) qui tournent chacun autour de leur pivot, en hiérarchie :
// jambes (fixes) → buste → tête → toque ; buste → bras arrière ; buste → avant-bras (celui qui coupe).
// Chaque membre déborde de quelques px sur son parent le long de l'articulation (« cut ») : pas de trou quand il tourne.
import { prefersReducedMotion } from '../engine/motion';
import { DEFAULT_COOK_PARAMS, type CookAnimator, type CookParams, type CookState } from './cook-animator';

type Pt = [number, number];
export type BoneId = 'legs' | 'torso' | 'head' | 'toque' | 'backArm' | 'forearm';

interface Bone {
  id: BoneId;
  parent: BoneId | null;
  pivot: Pt;
  /** zone de l'image qui appartient au membre ; null = tout ce qui reste (le buste) */
  poly: Pt[] | null;
  /** ligne d'articulation avec le parent : bande de recouvrement */
  cut: Pt[];
}

// parents avant enfants
const BONES: Bone[] = [
  // le bas du tablier appartient aux jambes : sinon il se balance avec le buste et les jambes semblent bouger
  { id: 'legs', parent: null, pivot: [200, 390], poly: [[40, 385], [330, 385], [330, 495], [40, 495]], cut: [] },
  { id: 'torso', parent: 'legs', pivot: [200, 390], poly: null, cut: [[40, 385], [330, 385]] },
  {
    id: 'head', parent: 'torso', pivot: [165, 236],
    poly: [[30, 173], [245, 177], [224, 208], [208, 219], [150, 241], [125, 252], [105, 260], [30, 258]],
    cut: [[105, 260], [125, 252], [150, 241], [208, 219], [224, 208]],
  },
  { id: 'toque', parent: 'head', pivot: [150, 174], poly: [[30, -5], [300, -5], [300, 177], [30, 173]], cut: [[60, 172], [240, 177]] },
  {
    id: 'backArm', parent: 'torso', pivot: [122, 275],
    poly: [[25, 258], [105, 260], [122, 258], [124, 289], [108, 289], [84, 293], [48, 293], [38, 287], [25, 286]],
    cut: [[122, 258], [124, 289]],
  },
  {
    id: 'forearm', parent: 'torso', pivot: [111, 315],
    poly: [[-5, 282], [25, 286], [38, 287], [48, 293], [84, 293], [108, 289], [114, 289], [114, 347], [60, 347], [-5, 342]],
    cut: [[114, 289], [114, 347]],
  },
];
const DRAW_ORDER: BoneId[] = ['backArm', 'legs', 'torso', 'head', 'toque', 'forearm'];
const OVERLAP = 5;

export interface BonePose { rot: number; dy: number; sy: number }
export type RigPose = Record<BoneId, BonePose>;

const smooth = (x: number): number => x * x * (3 - 2 * x);
const CHOP_UP = 11;
const CHOP_DOWN = -3;

/** Angle de l'avant-bras (degrés, + = main levée) sur un cycle p ∈ [0, 1) : montée lente, frappe rapide, petit rebond. */
export function chopAngle(p: number): number {
  if (p < 0.6) return CHOP_DOWN + (CHOP_UP - CHOP_DOWN) * smooth(p / 0.6);
  if (p < 0.72) {
    const q = (p - 0.6) / 0.12;
    return CHOP_UP + (CHOP_DOWN - CHOP_UP) * q * q; // accélère jusqu'à l'impact
  }
  const q = (p - 0.72) / 0.28;
  return CHOP_DOWN + 1.5 * Math.sin(Math.PI * q) * (1 - q);
}

/** Force du choc de la lame sur la planche : 1 à l'impact, retombe à 0. */
export function chopImpact(p: number): number {
  return p >= 0.72 && p < 0.9 ? 1 - (p - 0.72) / 0.18 : 0;
}

/**
 * Pose de chaque membre. p = avancement du coup de couteau, t = secondes écoulées,
 * stress de 0 à 1, alert de 0 (il coupe) à 1 (il s'est figé et redressé).
 */
export function rigPose(p: number, t: number, stress: number, alert: number): RigPose {
  const imp = chopImpact(p);
  const tremble = (stress * (Math.sin(t * 47) + 0.7 * Math.sin(t * 31.7 + 1.3))) / 1.7;
  // coup d'œil nerveux toutes les 2,6 s : il relève la tête vers la salle
  const since = t % 2.6;
  const glance = stress * (since < 0.9 ? Math.sin(Math.PI * Math.sqrt(since / 0.9)) : 0);
  const breath = Math.sin(t * (2 + 3 * stress));
  const k = 1 - alert;
  const still = { rot: 0, dy: 0, sy: 1 };
  return {
    legs: still,
    torso: {
      rot: k * (-0.6 - 0.6 * imp + 0.1 * tremble) + alert * 0.8, // penché sur la planche ; se redresse à l'alerte
      dy: k * 0.6 * imp,
      sy: 1 + k * (0.008 * breath - 0.012 * imp) + alert * 0.015,
    },
    head: { rot: k * (-2 * imp + 6 * glance + 0.6 * tremble) + alert * 7, dy: 0, sy: 1 },
    toque: still, // gérée par un ressort dans l'animateur
    backArm: { rot: k * (-1.8 * imp + 0.5 * tremble) + alert * 3, dy: 0, sy: 1 }, // la main qui tient l'aliment appuie au choc
    forearm: { rot: k * chopAngle(p) + alert * 9, dy: 0, sy: 1 },
  };
}

function tracePath(g: CanvasRenderingContext2D, pts: Pt[], close: boolean): void {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  if (close) g.closePath();
}

function buildTextures(img: HTMLImageElement | HTMLCanvasElement): Map<BoneId, HTMLCanvasElement> {
  const out = new Map<BoneId, HTMLCanvasElement>();
  for (const bone of BONES) {
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const g = c.getContext('2d')!;
    g.fillStyle = '#000';
    if (bone.poly) {
      tracePath(g, bone.poly, true);
      g.fill();
    } else {
      g.fillRect(0, 0, c.width, c.height);
      g.globalCompositeOperation = 'destination-out';
      for (const other of BONES) if (other.poly) { tracePath(g, other.poly, true); g.fill(); }
      g.globalCompositeOperation = 'source-over';
    }
    if (bone.cut.length) {
      g.lineWidth = OVERLAP * 2;
      g.lineJoin = 'round';
      g.lineCap = 'round';
      tracePath(g, bone.cut, false);
      g.stroke();
    }
    g.globalCompositeOperation = 'source-in';
    g.drawImage(img, 0, 0);
    out.set(bone.id, c);
  }
  return out;
}

/** Même contrat que CookAnimator : l'image de dos est riggée, toute autre image (chef surpris) est affichée telle quelle. */
export function createChefRig(
  canvas: HTMLCanvasElement,
  options: { image: HTMLImageElement | HTMLCanvasElement; params?: Partial<CookParams> },
): CookAnimator {
  const ctx = canvas.getContext('2d')!;
  const params: CookParams = { ...DEFAULT_COOK_PARAMS, ...options.params };
  const reduced = prefersReducedMotion();
  const rigImage = options.image;
  const textures = buildTextures(rigImage);
  let image: HTMLImageElement | HTMLCanvasElement = rigImage;
  let state: CookState = 'cooking';
  let alert = 0;
  let phase = 0;
  let elapsed = 0;
  let last = 0;
  let bones = false;
  let w = 0;
  let h = 0;
  let rafId = 0;
  // toque : suit la tête avec un ressort amorti (elle traîne puis oscille)
  let toqueAngle = 0;
  let toqueVel = 0;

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

  function frame(now: number): void {
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    elapsed += dt;
    const stress = reduced ? 0 : params.stress;
    alert = Math.min(1, Math.max(0, alert + (state === 'alert' ? dt : -dt) / 0.12));
    if (state === 'cooking') {
      const tempo = 1 + stress * 0.4 * Math.sin(elapsed * 1.7) * Math.sin(elapsed * 0.6 + 0.5);
      phase = (phase + dt * params.speed * tempo) % 1;
    }
    const pose = rigPose(phase, elapsed, stress, alert);
    if (reduced) pose.forearm.rot *= 0.4;

    const target = pose.torso.rot + pose.head.rot;
    if (!reduced) {
      toqueVel += (160 * (target - toqueAngle) - 10 * toqueVel) * dt;
      toqueAngle += toqueVel * dt;
    } else toqueAngle = target;
    pose.toque.rot = toqueAngle - target;

    const dpr = window.devicePixelRatio || 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // même cadrage que createCookAnimator : posé en bas, 80 % de la largeur, 85 % de la hauteur
    const scale = Math.min((w * 0.8) / image.width, (h * 0.85) / image.height);
    const ox = (w - image.width * scale) / 2;
    const oy = h - image.height * scale - h * 0.03;
    const base = new DOMMatrix([dpr * scale, 0, 0, dpr * scale, dpr * ox, dpr * oy]);

    if (image !== rigImage) {
      ctx.setTransform(base);
      ctx.drawImage(image, 0, 0);
    } else {
      const world = new Map<BoneId, DOMMatrix>();
      for (const b of BONES) {
        const { rot, dy, sy } = pose[b.id];
        const [px, py] = b.pivot;
        const local = new DOMMatrix().translate(px, py + dy).rotate(rot).scale(1, sy).translate(-px, -py);
        world.set(b.id, b.parent ? world.get(b.parent)!.multiply(local) : local);
      }
      for (const id of DRAW_ORDER) {
        ctx.setTransform(base.multiply(world.get(id)!));
        ctx.drawImage(textures.get(id)!, 0, 0);
      }
      if (bones) {
        ctx.lineWidth = 1.5 / scale;
        for (const b of BONES) {
          ctx.setTransform(base.multiply(world.get(b.id)!));
          ctx.strokeStyle = 'rgba(244,185,66,.9)';
          if (b.poly) { tracePath(ctx, b.poly, true); ctx.stroke(); }
          ctx.fillStyle = '#e63946';
          ctx.beginPath();
          ctx.arc(b.pivot[0], b.pivot[1], 4 / scale, 0, Math.PI * 2);
          ctx.fill();
        }
      }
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
      if (next === 'alert' && !reduced) toqueVel += 90; // la toque oscille : le signal visuel avant qu'il se retourne
    },
    setImage(next) { image = next; },
    showMesh(on) { bones = on; },
    destroy() {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    },
  };
}
