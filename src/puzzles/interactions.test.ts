import { describe, expect, it } from 'vitest';
import {
  createChainInstance,
  sampleVerletChainLinks,
  stepVerletChain,
} from '../engine/chain';
import {
  createCrankTracker,
  createOscillationTracker,
  normalizeAngleDelta,
} from '../engine/interactions';

describe('interaction trackers & chain math', () => {
  it('détecte les oscillations rapides de la marionnette et remplit la jauge', () => {
    const tracker = createOscillationTracker({
      minSwingPx: 20,
      gainPerReversal: 0.25,
      decayPerSecond: 0.1,
    });
    let t = 0;
    const xs = [100, 150, 80, 150, 80, 150, 80];
    let snap = tracker.getSnapshot();
    for (const x of xs) {
      t += 60;
      snap = tracker.push(x, t);
    }
    expect(snap.reversals).toBeGreaterThanOrEqual(4);
    expect(snap.completed).toBe(true);
  });

  it('cumule les tours de manivelle proprement au passage ±π', () => {
    expect(normalizeAngleDelta(Math.PI * 1.9)).toBeCloseTo(-Math.PI * 0.1, 4);

    const tracker = createCrankTracker({ targetTurns: 2, minRadiusPx: 10, direction: 1 });
    const center = { x: 100, y: 100 };
    const radius = 50;
    const totalSteps = 72; // 2 tours complets par pas de 10°
    tracker.start({ x: center.x + radius, y: center.y }, center);

    let snap = tracker.getSnapshot();
    for (let i = 1; i <= totalSteps; i += 1) {
      const angle = (i / 36) * Math.PI * 2;
      snap = tracker.move(
        { x: center.x + Math.cos(angle) * radius, y: center.y + Math.sin(angle) * radius },
        center,
      );
    }
    expect(snap.turns).toBeCloseTo(2, 2);
    expect(snap.completed).toBe(true);
  });

  it('simule une chaîne métallique inextensible (Verlet) avec collision sol et rétraction', () => {
    const chain = createChainInstance(
      'c1',
      { x: 0, y: 0 },
      { x: 140, y: 120 },
      { segmentLength: 14, slackRatio: 1.15 },
    );

    const floorY = 145;
    for (let step = 0; step < 60; step += 1) {
      stepVerletChain(chain, 0.016, { floorY });
    }

    // Aucune élasticité excessive : chaque segment reste proche de segmentLength
    for (let i = 0; i < chain.nodes.length - 1; i += 1) {
      const a = chain.nodes[i];
      const b = chain.nodes[i + 1];
      if (!a || !b) continue;
      const dist = Math.hypot(b.x - a.x, b.y - a.y);
      expect(dist).toBeGreaterThan(12.5);
      expect(dist).toBeLessThan(15.5);
      expect(a.y).toBeLessThanOrEqual(floorY + 0.01);
    }

    const full = sampleVerletChainLinks(chain);
    expect(full.length).toBe(chain.nodes.length - 1);
    expect(full[0]?.isFront).toBe(true);
    expect(full[1]?.isFront).toBe(false);

    chain.retract = 0.5;
    expect(sampleVerletChainLinks(chain).length).toBeLessThan(full.length);

    chain.retract = 1;
    expect(sampleVerletChainLinks(chain)).toHaveLength(0);
  });
});
