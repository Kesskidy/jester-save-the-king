import type { Point2D } from './types';

export interface ChainLinkSample {
  x: number;
  y: number;
  angle: number;
  index: number;
  isFront: boolean;
}

export interface VerletNode {
  x: number;
  y: number;
  oldX: number;
  oldY: number;
}

export interface ChainInstance {
  id: string;
  start: Point2D;
  end: Point2D;
  /** Longueur fixe d'un maillon (px) — garantit une chaîne métallique inextensible */
  segmentLength: number;
  nodes: VerletNode[];
  /** Nombre de maillons illuminés (retour d'erreur salle 3) */
  litLinks: number;
  /** Progression de rétraction/disparition : 0 = entière, 1 = disparue */
  retract: number;
  /** Fixation de l'extrémité start (défaut true ; false = se décroche et tombe) */
  pinStart?: boolean;
  /** Fixation de l'extrémité end (défaut true ; false = se décroche et tombe) */
  pinEnd?: boolean;
  /** Opacité globale de la chaîne (0..1, utile pour fondre après la chute) */
  opacity?: number;
}

export interface ChainSpriteSet {
  front: HTMLImageElement | null;
  side: HTMLImageElement | null;
}

export interface ChainPhysicsConfig {
  gravity?: number;
  damping?: number;
  iterations?: number;
  floorY?: number;
  minX?: number;
  maxX?: number;
}

/**
 * Crée une chaîne métallique à nombre fixe de maillons (inextensible).
 */
export function createChainInstance(
  id: string,
  start: Point2D,
  end: Point2D,
  options: { segmentLength?: number; slackRatio?: number; minLinks?: number } = {},
): ChainInstance {
  const segmentLength = options.segmentLength ?? 14;
  const slackRatio = options.slackRatio ?? 1.14;
  const minLinks = options.minLinks ?? 12;

  const dist = Math.hypot(end.x - start.x, end.y - start.y);
  const linkCount = Math.max(minLinks, Math.ceil((dist * slackRatio) / segmentLength));
  const nodes: VerletNode[] = [];

  for (let i = 0; i <= linkCount; i += 1) {
    const t = i / linkCount;
    const x = start.x + (end.x - start.x) * t;
    const y = start.y + (end.y - start.y) * t;
    nodes.push({ x, y, oldX: x, oldY: y });
  }

  return {
    id,
    start: { ...start },
    end: { ...end },
    segmentLength,
    nodes,
    litLinks: 0,
    retract: 0,
  };
}

/**
 * Recalcule le nombre de maillons au repos lors d'un redimensionnement de scène.
 */
export function resetChainGeometry(
  chain: ChainInstance,
  start: Point2D,
  end: Point2D,
  slackRatio: number = 1.14,
): void {
  chain.start = { ...start };
  chain.end = { ...end };
  const dist = Math.hypot(end.x - start.x, end.y - start.y);
  const linkCount = Math.max(12, Math.ceil((dist * slackRatio) / chain.segmentLength));
  const nodes: VerletNode[] = [];
  for (let i = 0; i <= linkCount; i += 1) {
    const t = i / linkCount;
    const x = start.x + (end.x - start.x) * t;
    const y = start.y + (end.y - start.y) * t;
    nodes.push({ x, y, oldX: x, oldY: y });
  }
  chain.nodes = nodes;
}

/**
 * Longueur maximale réelle de la chaîne en pixels (utile pour brider un drag sans élasticité).
 */
export function getChainMaxLength(chain: ChainInstance): number {
  return Math.max(0, chain.nodes.length - 1) * chain.segmentLength;
}

/**
 * Intégration Verlet + relaxation de contraintes de distance :
 * produit une chaîne lourde, métallique et non élastique.
 */
export function stepVerletChain(
  chain: ChainInstance,
  dtSec: number,
  config: ChainPhysicsConfig = {},
): void {
  const nodes = chain.nodes;
  const lastIdx = nodes.length - 1;
  if (lastIdx < 1) return;

  const gravity = config.gravity ?? 2100;
  const damping = config.damping ?? 0.92;
  const iterations = config.iterations ?? 16;
  const floorY = config.floorY ?? Number.POSITIVE_INFINITY;
  const minX = config.minX ?? Number.NEGATIVE_INFINITY;
  const maxX = config.maxX ?? Number.POSITIVE_INFINITY;
  const dt = Math.min(0.022, Math.max(0.001, dtSec));
  const dtSq = dt * dt;

  const pinStart = chain.pinStart !== false;
  const pinEnd = chain.pinEnd !== false;

  // 1. Intégration Verlet sur les nœuds libres
  const firstFree = pinStart ? 1 : 0;
  const lastFree = pinEnd ? lastIdx - 1 : lastIdx;
  for (let i = firstFree; i <= lastFree; i += 1) {
    const n = nodes[i];
    if (!n) continue;
    const vx = (n.x - n.oldX) * damping;
    const vy = (n.y - n.oldY) * damping;
    n.oldX = n.x;
    n.oldY = n.y;
    n.x += vx;
    n.y += vy + gravity * dtSq;
  }

  // 2. Contraintes de distance strictes (inextensibilité)
  const segLen = chain.segmentLength;
  for (let iter = 0; iter < iterations; iter += 1) {
    const first = nodes[0];
    const last = nodes[lastIdx];
    if (pinStart && first) {
      first.x = chain.start.x;
      first.y = chain.start.y;
    }
    if (pinEnd && last) {
      last.x = chain.end.x;
      last.y = chain.end.y;
    }

    for (let i = 0; i < lastIdx; i += 1) {
      const a = nodes[i];
      const b = nodes[i + 1];
      if (!a || !b) continue;

      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 0.0001) continue;

      const diff = (dist - segLen) / dist;
      const aPinned = pinStart && i === 0;
      const bPinned = pinEnd && i + 1 === lastIdx;

      if (aPinned && bPinned) continue;
      if (aPinned) {
        b.x -= dx * diff;
        b.y -= dy * diff;
      } else if (bPinned) {
        a.x += dx * diff;
        a.y += dy * diff;
      } else {
        const half = diff * 0.5;
        a.x += dx * half;
        a.y += dy * half;
        b.x -= dx * half;
        b.y -= dy * half;
      }
    }

    // 3. Collisions sol & murs gauche/droite
    for (let i = firstFree; i <= lastFree; i += 1) {
      const n = nodes[i];
      if (!n) continue;
      if (Number.isFinite(floorY) && n.y > floorY) {
        n.y = floorY;
        n.oldX = n.x - (n.x - n.oldX) * 0.7;
      }
      if (Number.isFinite(minX) && n.x < minX) {
        n.x = minX;
      } else if (Number.isFinite(maxX) && n.x > maxX) {
        n.x = maxX;
      }
    }
  }
}

/**
 * Convertit les segments Verlet fixes en maillons alternés face / profil.
 */
export function sampleVerletChainLinks(chain: ChainInstance): ChainLinkSample[] {
  const nodes = chain.nodes;
  const totalSegments = nodes.length - 1;
  if (totalSegments <= 0) return [];

  const retract = Math.min(1, Math.max(0, chain.retract));
  if (retract >= 0.99) return [];

  // Rétraction progressive depuis start (mur) vers end (coffre)
  const startSeg = Math.floor(totalSegments * retract);
  const samples: ChainLinkSample[] = [];

  for (let i = startSeg; i < totalSegments; i += 1) {
    const a = nodes[i];
    const b = nodes[i + 1];
    if (!a || !b) continue;
    const x = (a.x + b.x) * 0.5;
    const y = (a.y + b.y) * 0.5;
    const angle = Math.atan2(b.y - a.y, b.x - a.x) + Math.PI * 0.5;
    samples.push({
      x,
      y,
      angle,
      index: i,
      isFront: i % 2 === 0,
    });
  }

  return samples;
}

export interface ChainCanvasRenderer {
  setSprites(sprites: ChainSpriteSet): void;
  setBounds(bounds: { floorY?: number; minX?: number; maxX?: number }): void;
  setFloorY(floorY: number): void;
  impulse(chainId: string, vx: number, vy: number): void;
  resize(): void;
  destroy(): void;
}

/**
 * Rendu Canvas 2D des chaînes métalliques Verlet (60 fps, devicePixelRatio pris en compte).
 */
export function createChainCanvasRenderer(
  canvas: HTMLCanvasElement,
  chains: ChainInstance[],
  options: { linkWidth?: number; linkHeight?: number; floorY?: number; minX?: number; maxX?: number } = {},
): ChainCanvasRenderer {
  const ctx = canvas.getContext('2d');
  const linkWidth = options.linkWidth ?? 15;
  const linkHeight = options.linkHeight ?? 20;

  let floorY = options.floorY ?? Number.POSITIVE_INFINITY;
  let minX = options.minX ?? Number.NEGATIVE_INFINITY;
  let maxX = options.maxX ?? Number.POSITIVE_INFINITY;
  let sprites: ChainSpriteSet = { front: null, side: null };
  let rafId = 0;
  let lastTime = performance.now();
  let destroyed = false;

  function resize(): void {
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  function drawPlaceholderLink(
    c: CanvasRenderingContext2D,
    isFront: boolean,
    isLit: boolean,
  ): void {
    const strokeColor = isLit ? '#ffd166' : '#8d99ae';
    const highlight = isLit ? '#fff3b0' : '#edf2f4';

    if (isLit) {
      c.shadowColor = '#ffb703';
      c.shadowBlur = 12;
    } else {
      c.shadowBlur = 0;
    }

    if (isFront) {
      c.beginPath();
      c.ellipse(0, 0, linkWidth * 0.36, linkHeight * 0.46, 0, 0, Math.PI * 2);
      c.lineWidth = 3.2;
      c.strokeStyle = strokeColor;
      c.stroke();

      c.beginPath();
      c.ellipse(-1, -1, linkWidth * 0.3, linkHeight * 0.4, 0, Math.PI * 1.1, Math.PI * 1.85);
      c.lineWidth = 1.2;
      c.strokeStyle = highlight;
      c.stroke();
    } else {
      c.beginPath();
      c.roundRect(-2.4, -linkHeight * 0.46, 4.8, linkHeight * 0.92, 2.4);
      c.fillStyle = strokeColor;
      c.fill();
      c.strokeStyle = highlight;
      c.lineWidth = 1;
      c.stroke();
    }
  }

  function drawLink(
    c: CanvasRenderingContext2D,
    sample: ChainLinkSample,
    isLit: boolean,
  ): void {
    c.save();
    c.translate(sample.x, sample.y);
    c.rotate(sample.angle);

    const img = sample.isFront ? sprites.front : sprites.side;
    if (img && img.complete && img.naturalWidth > 0) {
      if (isLit) {
        c.filter = 'brightness(1.55) sepia(1) saturate(4) hue-rotate(-5deg)';
        c.shadowColor = '#ffb703';
        c.shadowBlur = 14;
      }
      const aspect = img.naturalWidth / img.naturalHeight;
      const w = linkHeight * aspect;
      c.drawImage(img, -w * 0.5, -linkHeight * 0.5, w, linkHeight);
    } else {
      drawPlaceholderLink(c, sample.isFront, isLit);
    }

    c.restore();
  }

  function renderFrame(now: number): void {
    if (destroyed) return;
    const dtSec = (now - lastTime) / 1000;
    lastTime = now;

    if (ctx) {
      const rect = canvas.getBoundingClientRect();
      ctx.clearRect(0, 0, rect.width, rect.height);

      for (const chain of chains) {
        const opacity = chain.opacity ?? 1;
        if (opacity <= 0.01) continue;

        stepVerletChain(chain, dtSec, { floorY, minX, maxX });
        const samples = sampleVerletChainLinks(chain);
        const totalSegs = chain.nodes.length - 1;

        ctx.save();
        ctx.globalAlpha = opacity;

        if (chain.retract < 0.99 && chain.pinEnd !== false) {
          ctx.fillStyle = '#4a5568';
          ctx.beginPath();
          ctx.arc(chain.end.x, chain.end.y, 4, 0, Math.PI * 2);
          ctx.fill();
        }

        // Deux passes : face d'abord, puis profil au-dessus pour un entrelacement réaliste
        for (const passFront of [true, false]) {
          for (const sample of samples) {
            if (sample.isFront !== passFront) continue;
            const distFromChest = totalSegs - 1 - sample.index;
            const isLit = chain.litLinks > 0 && distFromChest < chain.litLinks;
            drawLink(ctx, sample, isLit);
          }
        }

        ctx.restore();
      }
    }

    rafId = window.requestAnimationFrame(renderFrame);
  }

  resize();
  window.addEventListener('resize', resize);
  rafId = window.requestAnimationFrame(renderFrame);

  return {
    setSprites(next: ChainSpriteSet): void {
      sprites = next;
    },
    setBounds(bounds: { floorY?: number; minX?: number; maxX?: number }): void {
      if (bounds.floorY !== undefined) floorY = bounds.floorY;
      if (bounds.minX !== undefined) minX = bounds.minX;
      if (bounds.maxX !== undefined) maxX = bounds.maxX;
    },
    setFloorY(nextFloorY: number): void {
      floorY = nextFloorY;
    },
    impulse(chainId: string, vx: number, vy: number): void {
      const found = chains.find((c) => c.id === chainId);
      if (!found) return;
      // Impulsion réaliste et lourde répartie sur les maillons du milieu
      const len = found.nodes.length;
      const startI = found.pinStart === false ? 0 : 1;
      const endI = found.pinEnd === false ? len - 1 : len - 2;
      for (let i = startI; i <= endI; i += 1) {
        const n = found.nodes[i];
        if (!n) continue;
        const weight =
          found.pinStart === false || found.pinEnd === false
            ? 0.85
            : Math.sin((i / (len - 1)) * Math.PI);
        n.oldX -= vx * weight * 0.012;
        n.oldY -= vy * weight * 0.012;
      }
    },
    resize,
    destroy(): void {
      destroyed = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    },
  };
}
