import type { Point2D } from '../engine/types';

export interface PuppetTrackConfig {
  /** Rayon du cercle cible en fraction de la hauteur de scène */
  circleRadius: number;
  /** Progression gagnée par seconde quand la marionnette est dans le cercle */
  fillPerSecond: number;
  /** Multiplicateur de gain si la marionnette reste proche du centre */
  centerBonusMultiplier: number;
  /** Progression perdue par seconde hors du cercle */
  decayPerSecond: number;
  /** Vitesse de base du cercle (en unités normalisées/s) */
  baseSpeed: number;
  /** Vitesse maximale à l'approche de 100 % */
  maxSpeed: number;
  /** Intervalle min/max (s) entre deux changements de cap aléatoires */
  retargetMinSec: number;
  retargetMaxSec: number;
  /** Réactivité de virage du cercle (plus élevé = virages plus secs) */
  turnRate: number;
  /** Seuil de progression où l'Apothicaire passe en pose amusée */
  amusedRatio: number;
  /** Zone normalisée (0..1) où le cercle se déplace devant les barreaux */
  bounds: { minX: number; maxX: number; minY: number; maxY: number };
}

export interface MovingCircle {
  x: number;
  y: number;
  radius: number;
  vx: number;
  vy: number;
}

export interface PuppetTrackSnapshot {
  circle: MovingCircle;
  /** Progression 0..1 (rendue directement en arc sur le cercle) */
  progress: number;
  inside: boolean;
  centered: boolean;
  amused: boolean;
  completed: boolean;
  holdSeconds: number;
}

export interface PuppetTrackingEngine {
  start(): PuppetTrackSnapshot;
  tick(dtSec: number, puppetPos: Point2D, aspectRatio: number): PuppetTrackSnapshot;
  getSnapshot(): PuppetTrackSnapshot;
}

export const DEFAULT_PUPPET_TRACK_CONFIG: PuppetTrackConfig = {
  circleRadius: 0.088,
  fillPerSecond: 0.125,
  centerBonusMultiplier: 1.25,
  decayPerSecond: 0.095,
  baseSpeed: 0.24,
  maxSpeed: 0.4,
  retargetMinSec: 0.45,
  retargetMaxSec: 1.0,
  turnRate: 4.2,
  amusedRatio: 0.4,
  bounds: { minX: 0.16, maxX: 0.84, minY: 0.18, maxY: 0.82 },
};

/** Distance normalisée au centre du cercle (corrigée par le ratio largeur/hauteur). */
export function circleDistanceRatio(
  puppetPos: Point2D,
  circle: Pick<MovingCircle, 'x' | 'y' | 'radius'>,
  aspectRatio: number,
): number {
  const dx = (puppetPos.x - circle.x) * aspectRatio;
  const dy = puppetPos.y - circle.y;
  return Math.hypot(dx, dy) / Math.max(0.0001, circle.radius);
}

/**
 * Moteur pur du mini-jeu de la marionnette :
 * un cercle se déplace aléatoirement devant les barreaux et se remplit
 * tant que la marionnette reste à l'intérieur.
 */
export function createPuppetTrackingEngine(
  config: Partial<PuppetTrackConfig> = {},
  rng: () => number = Math.random,
): PuppetTrackingEngine {
  const cfg: PuppetTrackConfig = {
    ...DEFAULT_PUPPET_TRACK_CONFIG,
    ...config,
    bounds: { ...DEFAULT_PUPPET_TRACK_CONFIG.bounds, ...config.bounds },
  };

  let cx = 0.5;
  let cy = 0.52;
  let vx = 0;
  let vy = 0;
  let targetX = 0.5;
  let targetY = 0.52;
  let retargetIn = 0.6;
  let elapsed = 0;
  let wobblePhase = 0;
  let progress = 0;
  let holdSeconds = 0;
  let inside = false;
  let centered = false;
  let completed = false;

  function randomInRange(min: number, max: number): number {
    return min + (max - min) * rng();
  }

  function pickNewWaypoint(): void {
    const { minX, maxX, minY, maxY } = cfg.bounds;
    let bestX = randomInRange(minX, maxX);
    let bestY = randomInRange(minY, maxY);

    // Cherche un cap suffisamment éloigné pour éviter que le cercle stagne
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const candidateX = randomInRange(minX, maxX);
      const candidateY = randomInRange(minY, maxY);
      const dist = Math.hypot(candidateX - cx, candidateY - cy);
      bestX = candidateX;
      bestY = candidateY;
      if (dist >= 0.22) break;
    }

    targetX = bestX;
    targetY = bestY;
    const tempoScale = 1 - progress * 0.3;
    retargetIn = randomInRange(cfg.retargetMinSec, cfg.retargetMaxSec) * tempoScale;
  }

  function getSnapshot(): PuppetTrackSnapshot {
    return {
      circle: { x: cx, y: cy, radius: cfg.circleRadius, vx, vy },
      progress,
      inside,
      centered,
      amused: progress >= cfg.amusedRatio,
      completed,
      holdSeconds,
    };
  }

  return {
    start(): PuppetTrackSnapshot {
      cx = 0.5;
      cy = 0.52;
      vx = 0;
      vy = 0;
      elapsed = 0;
      wobblePhase = rng() * Math.PI * 2;
      progress = 0;
      holdSeconds = 0;
      inside = false;
      centered = false;
      completed = false;
      pickNewWaypoint();
      return getSnapshot();
    },

    tick(dtSec: number, puppetPos: Point2D, aspectRatio: number): PuppetTrackSnapshot {
      if (completed) return getSnapshot();

      const dt = Math.max(0, Math.min(0.05, dtSec));
      elapsed += dt;
      retargetIn -= dt;

      const toTargetX = targetX - cx;
      const toTargetY = targetY - cy;
      const distToTarget = Math.hypot(toTargetX, toTargetY);

      if (retargetIn <= 0 || distToTarget < 0.06) {
        pickNewWaypoint();
      }

      // Direction vers le cap + courbe organique + à-coups de rythme
      const dx = targetX - cx;
      const dy = targetY - cy;
      const len = Math.max(0.0001, Math.hypot(dx, dy));
      const nx = dx / len;
      const ny = dy / len;
      const perpX = -ny;
      const perpY = nx;
      const curve = Math.sin(elapsed * 4.2 + wobblePhase) * 0.44;
      const dirX = nx + perpX * curve;
      const dirY = ny + perpY * curve;
      const dirLen = Math.max(0.0001, Math.hypot(dirX, dirY));

      const surge = 1 + Math.sin(elapsed * 2.9 + wobblePhase * 1.7) * 0.18;
      const speed = (cfg.baseSpeed + (cfg.maxSpeed - cfg.baseSpeed) * progress) * surge;
      const desiredVx = (dirX / dirLen) * speed;
      const desiredVy = (dirY / dirLen) * speed;

      const steer = 1 - Math.exp(-cfg.turnRate * dt);
      vx += (desiredVx - vx) * steer;
      vy += (desiredVy - vy) * steer;

      cx += vx * dt;
      cy += vy * dt;

      // Rebond doux sur les limites de la scène
      const { minX, maxX, minY, maxY } = cfg.bounds;
      if (cx < minX) {
        cx = minX;
        vx = Math.abs(vx) * 0.7;
        pickNewWaypoint();
      } else if (cx > maxX) {
        cx = maxX;
        vx = -Math.abs(vx) * 0.7;
        pickNewWaypoint();
      }
      if (cy < minY) {
        cy = minY;
        vy = Math.abs(vy) * 0.7;
        pickNewWaypoint();
      } else if (cy > maxY) {
        cy = maxY;
        vy = -Math.abs(vy) * 0.7;
        pickNewWaypoint();
      }

      // Évaluation : la marionnette est-elle maintenue dans le cercle ?
      const distRatio = circleDistanceRatio(puppetPos, { x: cx, y: cy, radius: cfg.circleRadius }, aspectRatio);
      inside = distRatio <= 1;
      centered = distRatio <= 0.48;

      if (inside) {
        const rate = cfg.fillPerSecond * (centered ? cfg.centerBonusMultiplier : 1);
        progress = Math.min(1, progress + rate * dt);
        holdSeconds += dt;
      } else {
        progress = Math.max(0, progress - cfg.decayPerSecond * dt);
      }

      if (progress >= 1) {
        progress = 1;
        completed = true;
      }

      return getSnapshot();
    },

    getSnapshot,
  };
}
