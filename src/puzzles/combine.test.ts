import { describe, expect, it } from 'vitest';
import { combineItems } from './combine';

describe('assemblage des objets', () => {
  it('le chapeau sur le crâne donne la marionnette, dans les deux sens', () => {
    expect(combineItems('crane-bois', 'chapeau-garde')).toBe('marionnette');
    expect(combineItems('chapeau-garde', 'crane-bois')).toBe('marionnette');
  });

  it('la tige de fer et le crochet donnent la tige à crochet, dans les deux sens', () => {
    expect(combineItems('tige-fer', 'crochet')).toBe('tige-crochet');
    expect(combineItems('crochet', 'tige-fer')).toBe('tige-crochet');
    expect(combineItems('tige-crochet', 'tige-fer')).toBeNull();
    expect(combineItems('tige-crochet', 'crochet')).toBeNull();
  });

  it("le reste ne s'assemble pas", () => {
    expect(combineItems('crane-bois', 'crane-bois')).toBeNull();
    expect(combineItems('marionnette', 'chapeau-garde')).toBeNull();
    expect(combineItems('manivelle', 'crane-bois')).toBeNull();
  });
});
