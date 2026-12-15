import { describe, expect, it } from 'vitest';
import { APOTHECARY_DIALOGUE, type DialogueNodeId } from './room4-dialogue';

describe("dialogue de l'Apothicaire (salle 4)", () => {
  const ids = Object.keys(APOTHECARY_DIALOGUE) as DialogueNodeId[];

  it('chaque suite et chaque choix mène à un passage qui existe', () => {
    for (const id of ids) {
      const n = APOTHECARY_DIALOGUE[id];
      for (const target of [n.next, ...(n.choices ?? []).map((c) => c.next)]) {
        if (target) expect(ids).toContain(target);
      }
      // un passage sans réplique doit au moins proposer des choix
      expect(n.lines.length > 0 || (n.choices?.length ?? 0) > 0).toBe(true);
    }
  });

  it("quels que soient les choix, on finit toujours par l'énigme", () => {
    // parcours de tous les chemins depuis l'intro, en retirant les choix déjà faits (comme à l'écran)
    const walk = (id: DialogueNodeId, done: Set<DialogueNodeId>, depth: number): boolean => {
      expect(depth).toBeLessThan(20); // pas de boucle infinie
      const n = APOTHECARY_DIALOGUE[id];
      if (id === 'riddle') return true;
      if (n.next) return walk(n.next, done, depth + 1);
      const open = (n.choices ?? []).filter((c) => !done.has(c.next));
      expect(open.length).toBeGreaterThan(0);
      return open.every((c) => walk(c.next, new Set([...done, c.next]), depth + 1));
    };
    expect(walk('intro', new Set(), 0)).toBe(true);
  });
});
