import { describe, expect, it } from 'vitest';
import {
  findCraftRecipe,
  stepPouchPhysics,
  type PouchBody,
} from '../engine/pouch';

describe('pouch inventory & craft (bourse + main)', () => {
  it('résout les recettes valides dans les deux ordres et renvoie null sinon', () => {
    expect(findCraftRecipe('tige-fer', 'crochet')?.result).toBe('tige-crochet');
    expect(findCraftRecipe('crochet', 'tige-fer')?.result).toBe('tige-crochet');
    expect(findCraftRecipe('crane-bois', 'chapeau-garde')?.result).toBe('marionnette');
    expect(findCraftRecipe('chapeau-garde', 'crane-bois')?.result).toBe('marionnette');
    expect(findCraftRecipe('cle-couloir', 'manivelle')).toBeNull();
    expect(findCraftRecipe('tige-fer', 'tige-fer')).toBeNull();
  });

  it('maintient les objets dans le disque circulaire de la bourse et les sépare doucement', () => {
    const center = { x: 200, y: 200 };
    const radius = 120;
    const bodies: PouchBody[] = [
      {
        id: 'tige-fer',
        x: 200,
        y: 200,
        vx: 400,
        vy: 0,
        rotation: 0,
        vr: 0,
        radius: 26,
        zone: 'pouch',
        dragging: false,
      },
      {
        id: 'crochet',
        x: 202,
        y: 200,
        vx: 0,
        vy: 0,
        rotation: 0,
        vr: 0,
        radius: 26,
        zone: 'pouch',
        dragging: false,
      },
    ];

    for (let i = 0; i < 90; i += 1) {
      stepPouchPhysics(bodies, center, radius, 0.016);
    }

    const a = bodies[0]!;
    const b = bodies[1]!;

    // Restent confinés à l'intérieur du disque de la bourse
    expect(Math.hypot(a.x - center.x, a.y - center.y)).toBeLessThanOrEqual(radius - a.radius + 0.5);
    expect(Math.hypot(b.x - center.x, b.y - center.y)).toBeLessThanOrEqual(radius - b.radius + 0.5);

    // Ne restent pas empilés au même pixel
    expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeGreaterThan(35);

    // Finissent par ralentir / s'immobiliser grâce à la friction du cuir
    expect(Math.hypot(a.vx, a.vy)).toBeLessThan(15);
  });
});
