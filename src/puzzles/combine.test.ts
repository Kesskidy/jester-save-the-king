import { describe, expect, it } from 'vitest';
import { combineItems } from './combine';

describe('assemblage des objets', () => {
  it('le chapeau sur le crâne donne la marionnette, dans les deux sens', () => {
    expect(combineItems('crane-bois', 'chapeau-garde')).toBe('marionnette');
    expect(combineItems('chapeau-garde', 'crane-bois')).toBe('marionnette');
  });

  it("le reste ne s'assemble pas", () => {
    expect(combineItems('crane-bois', 'crane-bois')).toBeNull();
    expect(combineItems('marionnette', 'chapeau-garde')).toBeNull();
    expect(combineItems('manivelle', 'crane-bois')).toBeNull();
  });
});
