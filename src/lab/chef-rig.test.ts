import { describe, expect, it } from 'vitest';
import { chopAngle, chopImpact, rigPose } from './chef-rig';

describe('rig du Maître Queux (salle 2)', () => {
  it('le couteau monte lentement puis frappe', () => {
    expect(chopAngle(0.5)).toBeGreaterThan(8); // main levée
    expect(chopAngle(0.72)).toBeCloseTo(-3); // lame sur la planche
    expect(chopAngle(0)).toBeCloseTo(chopAngle(0.9999), 1); // boucle sans à-coup
    expect(chopImpact(0.72)).toBe(1);
    expect(chopImpact(0.3)).toBe(0);
  });

  it('les jambes ne bougent jamais', () => {
    for (const p of [0, 0.3, 0.72, 0.9]) expect(rigPose(p, p * 7, 1, 0).legs).toEqual({ rot: 0, dy: 0, sy: 1 });
  });

  it("à l'alerte il se fige, tête relevée, quel que soit le moment du geste", () => {
    expect(rigPose(0.1, 3, 0, 1).head.rot).toBe(7);
    expect(rigPose(0.72, 5, 0, 1).forearm.rot).toBe(9);
  });
});
