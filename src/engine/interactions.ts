import type { Point2D } from './types';

export interface OscillationConfig {
  /** Déplacement minimal (px) dans une direction avant de compter un retournement */
  minSwingPx?: number;
  /** Gain de jauge (0..1) à chaque retournement valide */
  gainPerReversal?: number;
  /** Décroissance par seconde quand le joueur ralentit ou s'arrête */
  decayPerSecond?: number;
}

export interface OscillationSnapshot {
  progress: number;
  reversals: number;
  completed: boolean;
}

export interface OscillationTracker {
  push(x: number, timestampMs: number): OscillationSnapshot;
  tick(timestampMs: number): OscillationSnapshot;
  reset(): void;
  getSnapshot(): OscillationSnapshot;
}

/**
 * Détecte les allers-retours rapides sur l'axe X (secouer la marionnette en salle 4).
 */
export function createOscillationTracker(
  config: OscillationConfig = {},
): OscillationTracker {
  const minSwingPx = config.minSwingPx ?? 28;
  const gainPerReversal = config.gainPerReversal ?? 0.085;
  const decayPerSecond = config.decayPerSecond ?? 0.14;

  let progress = 0;
  let reversals = 0;
  let lastX: number | null = null;
  let extremeX: number | null = null;
  let direction: -1 | 0 | 1 = 0;
  let lastTimestamp: number | null = null;

  function applyDecay(timestampMs: number): void {
    if (lastTimestamp === null) {
      lastTimestamp = timestampMs;
      return;
    }
    const dtSec = Math.max(0, (timestampMs - lastTimestamp) / 1000);
    lastTimestamp = timestampMs;
    if (progress < 1 && dtSec > 0) {
      progress = Math.max(0, progress - decayPerSecond * dtSec);
    }
  }

  function getSnapshot(): OscillationSnapshot {
    return { progress, reversals, completed: progress >= 1 };
  }

  return {
    push(x: number, timestampMs: number): OscillationSnapshot {
      applyDecay(timestampMs);

      if (lastX === null || extremeX === null) {
        lastX = x;
        extremeX = x;
        return getSnapshot();
      }

      const delta = x - lastX;
      lastX = x;

      if (Math.abs(delta) < 1) {
        return getSnapshot();
      }

      const moveDir: -1 | 1 = delta > 0 ? 1 : -1;

      if (direction === 0) {
        if (Math.abs(x - extremeX) >= minSwingPx) {
          direction = moveDir;
          extremeX = x;
        }
        return getSnapshot();
      }

      if (moveDir === direction) {
        // Poursuit dans la même direction : on met à jour l'extrémité atteinte
        if ((direction === 1 && x > extremeX) || (direction === -1 && x < extremeX)) {
          extremeX = x;
        }
      } else if (Math.abs(x - extremeX) >= minSwingPx) {
        // Changement de direction franc : on valide une oscillation
        direction = moveDir;
        extremeX = x;
        reversals += 1;
        progress = Math.min(1, progress + gainPerReversal);
      }

      return getSnapshot();
    },

    tick(timestampMs: number): OscillationSnapshot {
      applyDecay(timestampMs);
      return getSnapshot();
    },

    reset(): void {
      progress = 0;
      reversals = 0;
      lastX = null;
      extremeX = null;
      direction = 0;
      lastTimestamp = null;
    },

    getSnapshot,
  };
}

export interface CrankConfig {
  /** Nombre de tours complets requis pour remplir la jauge */
  targetTurns?: number;
  /** Rayon minimal (px) depuis le centre pour éviter le bruit au pivot */
  minRadiusPx?: number;
  /** Sens imposé : 1 horaire, -1 anti-horaire, 0 les deux sens */
  direction?: -1 | 0 | 1;
}

export interface CrankSnapshot {
  angleRad: number;
  totalRad: number;
  turns: number;
  progress: number;
  completed: boolean;
}

export interface CrankTracker {
  start(point: Point2D, center: Point2D): CrankSnapshot;
  move(point: Point2D, center: Point2D): CrankSnapshot;
  end(): void;
  reset(): void;
  getSnapshot(): CrankSnapshot;
}

/**
 * Normalise un écart angulaire dans [-π, π] pour gérer proprement le passage ±180°.
 */
export function normalizeAngleDelta(deltaRad: number): number {
  let d = deltaRad;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Détecte la rotation cumulée d'une manivelle autour d'un centre (salle 5).
 */
export function createCrankTracker(config: CrankConfig = {}): CrankTracker {
  const targetTurns = config.targetTurns ?? 3;
  const minRadiusPx = config.minRadiusPx ?? 18;
  const requiredDir = config.direction ?? 1;

  let currentAngle = 0;
  let lastRawAngle: number | null = null;
  let totalRad = 0;

  function getSnapshot(): CrankSnapshot {
    const turns = totalRad / (Math.PI * 2);
    const rawProgress = turns / targetTurns;
    const completed = rawProgress >= 0.999;
    const progress = completed ? 1 : Math.min(1, Math.max(0, rawProgress));
    return {
      angleRad: currentAngle,
      totalRad,
      turns,
      progress,
      completed,
    };
  }

  return {
    start(point: Point2D, center: Point2D): CrankSnapshot {
      const dx = point.x - center.x;
      const dy = point.y - center.y;
      if (Math.hypot(dx, dy) >= minRadiusPx) {
        lastRawAngle = Math.atan2(dy, dx);
        currentAngle = lastRawAngle;
      } else {
        lastRawAngle = null;
      }
      return getSnapshot();
    },

    move(point: Point2D, center: Point2D): CrankSnapshot {
      const dx = point.x - center.x;
      const dy = point.y - center.y;
      if (Math.hypot(dx, dy) < minRadiusPx) {
        return getSnapshot();
      }

      const rawAngle = Math.atan2(dy, dx);
      if (lastRawAngle === null) {
        lastRawAngle = rawAngle;
        currentAngle = rawAngle;
        return getSnapshot();
      }

      const delta = normalizeAngleDelta(rawAngle - lastRawAngle);
      lastRawAngle = rawAngle;
      currentAngle += delta;

      if (requiredDir === 0) {
        totalRad += Math.abs(delta);
      } else if (delta * requiredDir > 0) {
        totalRad += Math.abs(delta);
      } else {
        // Tourner à l'envers fait légèrement reculer sans passer sous 0
        totalRad = Math.max(0, totalRad - Math.abs(delta) * 0.5);
      }

      return getSnapshot();
    },

    end(): void {
      lastRawAngle = null;
    },

    reset(): void {
      currentAngle = 0;
      lastRawAngle = null;
      totalRad = 0;
    },

    getSnapshot,
  };
}
