import { describe, expect, it } from 'vitest';
import { alertPose, COOK_ANCHOR, cookingPose, DEFAULT_COOK_PARAMS, deformPoint, stressPose } from './cook-animator';

describe('maillage du Maître Queux (salle 2)', () => {
  const pose = cookingPose(1.1, DEFAULT_COOK_PARAMS);

  it('le bas (30 %) reste ancré au sol', () => {
    for (const v of [COOK_ANCHOR, 0.85, 1]) {
      for (const u of [0, 0.5, 1]) expect(deformPoint(u, v, pose)).toEqual({ x: u, y: v });
    }
  });

  it('le haut bouge pendant la cuisine', () => {
    const top = deformPoint(0.5, 0, pose);
    expect(Math.abs(top.x - 0.5) + Math.abs(top.y)).toBeGreaterThan(0.01);
  });

  it('le balancement est asymétrique', () => {
    const peaks = Array.from({ length: 360 }, (_, i) => cookingPose((i * Math.PI) / 180, DEFAULT_COOK_PARAMS).sway);
    expect(Math.max(...peaks)).not.toBeCloseTo(-Math.min(...peaks), 3);
  });

  it('le stress fait trembler, regarder des deux côtés et voûter le dos', () => {
    expect(stressPose(1.234, 0)).toEqual({ sway: 0, squash: 0 });
    const sways = Array.from({ length: 600 }, (_, i) => stressPose(i / 100, 1).sway);
    expect(Math.min(...sways)).toBeLessThan(-0.02); // regard à gauche
    expect(Math.max(...sways)).toBeGreaterThan(0.02); // regard à droite
    expect(stressPose(1.5, 1).squash).toBeGreaterThan(0); // hors regard : voûté
  });

  it("l'alerte sursaute puis s'arrête net", () => {
    expect(alertPose(0).squash).toBeLessThan(0); // étirement vers le haut
    expect(Math.abs(alertPose(1).squash)).toBeLessThan(0.001);
  });
});
