import { describe, expect, it } from 'vitest';
import { computeNextHint, HINT_COSTS, RAT_HINTS_BANK } from './hints';

describe('Banque d’indices du rat (hints.ts)', () => {
  it('enchaîne 3 paliers (0s, -20s, -40s) puis réaffiche le palier 3 gratuitement', () => {
    const h1 = computeNextHint('room1', 0);
    expect(h1.tier).toBe(0);
    expect(h1.costSec).toBe(HINT_COSTS[0]);
    expect(h1.isNewPaid).toBe(false);
    expect(h1.nextStoredCount).toBe(1);

    const h2 = computeNextHint('room1', h1.nextStoredCount);
    expect(h2.tier).toBe(1);
    expect(h2.costSec).toBe(20);
    expect(h2.isNewPaid).toBe(true);
    expect(h2.nextStoredCount).toBe(2);

    const h3 = computeNextHint('room1', h2.nextStoredCount);
    expect(h3.tier).toBe(2);
    expect(h3.costSec).toBe(40);
    expect(h3.isNewPaid).toBe(true);
    expect(h3.nextStoredCount).toBe(3);

    const h4 = computeNextHint('room1', h3.nextStoredCount);
    expect(h4.tier).toBe(2);
    expect(h4.costSec).toBe(0);
    expect(h4.isNewPaid).toBe(false);
    expect(h4.text).toBe(h3.text);
  });

  it('possède 3 textes non vides pour chaque salle et les 2 phases de S7', () => {
    for (const [key, list] of Object.entries(RAT_HINTS_BANK)) {
      expect(list.length, key).toBe(3);
      for (const text of list) {
        expect(text.trim().length, key).toBeGreaterThan(10);
      }
    }
  });

  it('retombe proprement sur room1 pour une clé inconnue', () => {
    const h = computeNextHint('inconnue', 0);
    expect(h.key).toBe('room1');
  });
});
