import { describe, expect, it } from 'vitest';
import {
  auditGaps,
  checkAuditCode,
  isDecreeDateLure,
  placedTotals,
  ROOM6_LEDGER,
  ROOM6_RECEIPTS,
  type AuditCategoryId,
} from './audit';

describe('audit puzzle (salle 6)', () => {
  it('ignore les quittances pièges et la ligne à 0 pour donner [7, 4, 9]', () => {
    const result = auditGaps(ROOM6_LEDGER, ROOM6_RECEIPTS);
    expect(result.nonZeroGaps).toEqual([7, 4, 9]);
    expect(result.code).toBe('749');

    const gardes = result.rows.find((r) => r.id === 'gardes');
    expect(gardes?.gap).toBe(0);

    const vins = result.rows.find((r) => r.id === 'vins');
    expect(vins?.ignoredReceipts).toEqual(['q9-trap']);

    const chandelles = result.rows.find((r) => r.id === 'chandelles');
    expect(chandelles?.ignoredReceipts).toEqual(['q10-trap']);
  });

  it('placedTotals compte ce que le joueur a posé, pièges compris', () => {
    const placements = new Map<string, AuditCategoryId>([
      ['q1', 'vins'],
      ['q2', 'vins'],
      ['q9-trap', 'vins'],
      ['q5', 'chandelles'],
    ]);
    const rows = placedTotals(ROOM6_LEDGER, ROOM6_RECEIPTS, placements);
    expect(rows.find((r) => r.id === 'vins')?.gap).toBe(0); // le piège comble l'écart : mauvais code
    expect(rows.find((r) => r.id === 'chandelles')?.gap).toBe(32);
    expect(rows.find((r) => r.id === 'orfevrerie')?.gap).toBe(320);
  });

  it('checkAuditCode accepte 7-4-9 seulement, isDecreeDateLure repère la date', () => {
    expect(checkAuditCode([7, 4, 9])).toBe(true);
    expect(checkAuditCode([7, 0, 4])).toBe(false);
    expect(checkAuditCode([9, 4, 7])).toBe(false);
    expect(isDecreeDateLure([1, 7, 1])).toBe(true);
    expect(isDecreeDateLure([7, 4, 9])).toBe(false);
  });
});
