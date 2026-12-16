import { describe, expect, it } from 'vitest';
import { circleDistanceRatio, createPuppetTrackingEngine } from './puppet-show';

describe('puppet-show (salle 4 — suivi de cercle mobile)', () => {
  it('détecte la distance normalisée en tenant compte du ratio 16:9', () => {
    const circle = { x: 0.5, y: 0.5, radius: 0.1 };
    expect(circleDistanceRatio({ x: 0.5, y: 0.5 }, circle, 16 / 9)).toBeCloseTo(0);
    expect(circleDistanceRatio({ x: 0.5, y: 0.6 }, circle, 16 / 9)).toBeCloseTo(1);
    // Horizontalement, un écart de 0.1 en X vaut ~0.177 en hauteur sur 16:9
    expect(circleDistanceRatio({ x: 0.6, y: 0.5 }, circle, 16 / 9)).toBeGreaterThan(1.5);
  });

  it('remplit la progression quand la marionnette suit le cercle et la vide sinon', () => {
    const engine = createPuppetTrackingEngine(
      {
        fillPerSecond: 0.5,
        centerBonusMultiplier: 1,
        decayPerSecond: 0.25,
        baseSpeed: 0.2,
        maxSpeed: 0.3,
      },
      () => 0.75,
    );

    let snap = engine.start();
    // Suit parfaitement le centre pendant 1 seconde (20 steps de 0.05s)
    for (let i = 0; i < 20; i += 1) {
      snap = engine.tick(0.05, { x: snap.circle.x, y: snap.circle.y }, 16 / 9);
    }
    expect(snap.inside).toBe(true);
    expect(snap.progress).toBeCloseTo(0.5, 1);
    expect(snap.amused).toBe(true);
    expect(snap.completed).toBe(false);

    // Sort du cercle pendant 0.5s → la progression recule
    const beforeOut = snap.progress;
    for (let i = 0; i < 10; i += 1) {
      snap = engine.tick(0.05, { x: 0, y: 0 }, 16 / 9);
    }
    expect(snap.inside).toBe(false);
    expect(snap.progress).toBeLessThan(beforeOut);

    // Revient suivre le cercle jusqu'à 100 % → completed
    for (let i = 0; i < 40 && !snap.completed; i += 1) {
      snap = engine.tick(0.05, { x: snap.circle.x, y: snap.circle.y }, 16 / 9);
    }
    expect(snap.completed).toBe(true);
    expect(snap.progress).toBe(1);
  });

  it('maintient toujours le cercle dans les bornes de la scène en bougeant', () => {
    const bounds = { minX: 0.2, maxX: 0.8, minY: 0.25, maxY: 0.75 };
    let seed = 0.13;
    const rng = (): number => {
      seed = (seed * 16807) % 1;
      return seed;
    };
    const engine = createPuppetTrackingEngine({ bounds, baseSpeed: 0.4, maxSpeed: 0.6 }, rng);
    let snap = engine.start();
    const startX = snap.circle.x;
    const startY = snap.circle.y;
    let moved = false;

    for (let i = 0; i < 120; i += 1) {
      snap = engine.tick(0.03, { x: 0, y: 0 }, 16 / 9);
      expect(snap.circle.x).toBeGreaterThanOrEqual(bounds.minX);
      expect(snap.circle.x).toBeLessThanOrEqual(bounds.maxX);
      expect(snap.circle.y).toBeGreaterThanOrEqual(bounds.minY);
      expect(snap.circle.y).toBeLessThanOrEqual(bounds.maxY);
      if (Math.hypot(snap.circle.x - startX, snap.circle.y - startY) > 0.05) {
        moved = true;
      }
    }
    expect(moved).toBe(true);
  });
});
