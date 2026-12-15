import type { EvidenceId, ItemId, Point2D } from './types';

export type PouchEntryId = ItemId | EvidenceId;

export interface CraftRecipe {
  a: ItemId;
  b: ItemId;
  result: ItemId;
}

/** Toutes les recettes d'assemblage du jeu (GDD §3) */
export const CRAFT_RECIPES: readonly CraftRecipe[] = [
  { a: 'tige-fer', b: 'crochet', result: 'tige-crochet' },
  { a: 'crane-bois', b: 'chapeau-garde', result: 'marionnette' },
];

/**
 * Cherche une recette correspondant à la paire (a, b) indépendamment de l'ordre.
 * Retourne null si aucun assemblage n'existe.
 */
export function findCraftRecipe(a: ItemId, b: ItemId): CraftRecipe | null {
  if (a === b) return null;
  for (const recipe of CRAFT_RECIPES) {
    if (
      (recipe.a === a && recipe.b === b) ||
      (recipe.a === b && recipe.b === a)
    ) {
      return recipe;
    }
  }
  return null;
}

export interface PouchBody {
  id: PouchEntryId;
  /** Position du centre de l'objet dans le repère de la scène d'inventaire (px) */
  x: number;
  y: number;
  vx: number;
  vy: number;
  rotation: number;
  vr: number;
  /** Rayon de collision douce de l'objet (px) */
  radius: number;
  /** Emplacement courant : dans le disque de la bourse ou dans la paume de la main */
  zone: 'pouch' | 'palm';
  dragging: boolean;
}

export interface PouchPhysicsConfig {
  /** Friction du cuir/tissu par frame (~0.90 = glisse légère puis s'arrête) */
  friction?: number;
  /** Rebond doux sur le bord circulaire de la bourse */
  wallBounce?: number;
  /** Force de répulsion douce quand deux objets se chevauchent */
  repulsion?: number;
}

/**
 * Contraint un point (x, y) à l'intérieur d'un disque (center, maxDist).
 */
export function clampInsideCircle(
  point: Point2D,
  center: Point2D,
  maxDist: number,
): { x: number; y: number; hitWall: boolean; nx: number; ny: number } {
  const safeMax = Math.max(0, maxDist);
  const dx = point.x - center.x;
  const dy = point.y - center.y;
  const dist = Math.hypot(dx, dy);

  if (dist <= safeMax || dist < 0.0001) {
    return { x: point.x, y: point.y, hitWall: false, nx: 0, ny: 0 };
  }

  const nx = dx / dist;
  const ny = dy / dist;
  return {
    x: center.x + nx * safeMax,
    y: center.y + ny * safeMax,
    hitWall: true,
    nx,
    ny,
  };
}

/**
 * Fait avancer d'un pas de temps la physique légère 2D des objets dans le disque de la bourse :
 * - inertie douce + friction de tissu/cuir
 * - séparation souple entre objets qui se touchent
 * - rebond amorti contre la paroi circulaire de la bourse
 */
export function stepPouchPhysics(
  bodies: readonly PouchBody[],
  pouchCenter: Point2D,
  pouchRadius: number,
  dtSec: number,
  config: PouchPhysicsConfig = {},
): void {
  const dt = Math.min(0.033, Math.max(0.001, dtSec));
  const frictionPer60 = config.friction ?? 0.9;
  const wallBounce = config.wallBounce ?? 0.32;
  const repulsion = config.repulsion ?? 0.42;
  const damping = Math.pow(frictionPer60, dt * 60);

  const pouchBodies = bodies.filter((b) => b.zone === 'pouch');

  // 1. Intégration vitesse + friction
  for (const b of pouchBodies) {
    if (b.dragging) continue;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.rotation += b.vr * dt;
    b.vx *= damping;
    b.vy *= damping;
    b.vr *= damping;

    if (Math.abs(b.vx) < 2) b.vx = 0;
    if (Math.abs(b.vy) < 2) b.vy = 0;
    if (Math.abs(b.vr) < 0.4) b.vr = 0;
  }

  // 2. Collision douce objet ↔ objet (même un objet déplacé pousse gentiment les autres)
  for (let i = 0; i < pouchBodies.length; i += 1) {
    const a = pouchBodies[i];
    if (!a) continue;
    for (let j = i + 1; j < pouchBodies.length; j += 1) {
      const b = pouchBodies[j];
      if (!b) continue;

      let dx = b.x - a.x;
      let dy = b.y - a.y;
      let dist = Math.hypot(dx, dy);
      const minDist = (a.radius + b.radius) * 0.88;

      if (dist < minDist) {
        if (dist < 0.001) {
          // Départage déterministe si exactement superposés
          const angle = (i * 1.7 + j * 2.3) % (Math.PI * 2);
          dx = Math.cos(angle);
          dy = Math.sin(angle);
          dist = 1;
        }
        const nx = dx / dist;
        const ny = dy / dist;
        const overlap = minDist - dist;
        const push = overlap * repulsion;

        if (a.dragging && !b.dragging) {
          b.x += nx * push * 1.4;
          b.y += ny * push * 1.4;
          b.vx += nx * overlap * 3.2;
          b.vy += ny * overlap * 3.2;
          b.vr += (nx * 18 - ny * 18) * 0.25;
        } else if (b.dragging && !a.dragging) {
          a.x -= nx * push * 1.4;
          a.y -= ny * push * 1.4;
          a.vx -= nx * overlap * 3.2;
          a.vy -= ny * overlap * 3.2;
          a.vr -= (nx * 18 - ny * 18) * 0.25;
        } else if (!a.dragging && !b.dragging) {
          a.x -= nx * push * 0.5;
          a.y -= ny * push * 0.5;
          b.x += nx * push * 0.5;
          b.y += ny * push * 0.5;
          a.vx -= nx * overlap * 1.6;
          a.vy -= ny * overlap * 1.6;
          b.vx += nx * overlap * 1.6;
          b.vy += ny * overlap * 1.6;
        }
      }
    }
  }

  // 3. Confinement dans le disque circulaire sombre de la bourse
  for (const b of pouchBodies) {
    if (b.dragging) continue;
    const maxDist = Math.max(4, pouchRadius - b.radius);
    const clamped = clampInsideCircle({ x: b.x, y: b.y }, pouchCenter, maxDist);
    if (clamped.hitWall) {
      b.x = clamped.x;
      b.y = clamped.y;
      // Réflexion douce de la composante normale sortante
      const vn = b.vx * clamped.nx + b.vy * clamped.ny;
      if (vn > 0) {
        b.vx -= (1 + wallBounce) * vn * clamped.nx;
        b.vy -= (1 + wallBounce) * vn * clamped.ny;
        b.vr += (b.vx * clamped.ny - b.vy * clamped.nx) * 0.08;
      }
    }
  }
}
