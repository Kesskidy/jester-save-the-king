import { describe, expect, it } from 'vitest';
import { auditGaps, ROOM6_LEDGER, ROOM6_RECEIPTS } from './audit';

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

});
