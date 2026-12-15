export type AuditCategoryId = 'vins' | 'gardes' | 'chandelles' | 'orfevrerie';

export interface LedgerEntry {
  id: AuditCategoryId;
  label: string;
  declaredAmount: number;
  expectedSeal: string;
  barred?: boolean;
}

export interface SupplierReceipt {
  id: string;
  category: AuditCategoryId;
  amount: number;
  week: string;
  seal: string;
  label: string;
}

export interface AuditRowResult {
  id: AuditCategoryId;
  declaredAmount: number;
  receiptsSum: number;
  gap: number;
  ignoredReceipts: string[];
}

export interface AuditResult {
  rows: AuditRowResult[];
  nonZeroGaps: number[];
  code: string;
}

export const CURRENT_AUDIT_WEEK = 'semaine-banquet';

export const ROOM6_LEDGER: readonly LedgerEntry[] = [
  { id: 'vins', label: 'Vins', declaredAmount: 145, expectedSeal: 'tonneau' },
  {
    id: 'gardes',
    label: 'Solde des gardes',
    declaredAmount: 210,
    expectedSeal: 'hallebarde',
    barred: true,
  },
  { id: 'chandelles', label: 'Chandelles', declaredAmount: 64, expectedSeal: 'flamme' },
  { id: 'orfevrerie', label: 'Orfèvrerie', declaredAmount: 320, expectedSeal: 'enclume' },
];

export const ROOM6_RECEIPTS: readonly SupplierReceipt[] = [
  { id: 'q1', category: 'vins', amount: 80, week: CURRENT_AUDIT_WEEK, seal: 'tonneau', label: 'Tonnellerie Nord (80)' },
  { id: 'q2', category: 'vins', amount: 58, week: CURRENT_AUDIT_WEEK, seal: 'tonneau', label: 'Vignoble Royal (58)' },
  { id: 'q3', category: 'gardes', amount: 120, week: CURRENT_AUDIT_WEEK, seal: 'hallebarde', label: 'Garde Est (120)' },
  { id: 'q4', category: 'gardes', amount: 90, week: CURRENT_AUDIT_WEEK, seal: 'hallebarde', label: 'Garde Ouest (90)' },
  { id: 'q5', category: 'chandelles', amount: 32, week: CURRENT_AUDIT_WEEK, seal: 'flamme', label: 'Cirier du Bourg (32)' },
  { id: 'q6', category: 'chandelles', amount: 28, week: CURRENT_AUDIT_WEEK, seal: 'flamme', label: 'Cire d’abeille (28)' },
  { id: 'q7', category: 'orfevrerie', amount: 195, week: CURRENT_AUDIT_WEEK, seal: 'enclume', label: 'Maître Orfèvre (195)' },
  { id: 'q8', category: 'orfevrerie', amount: 116, week: CURRENT_AUDIT_WEEK, seal: 'enclume', label: 'Dorures & Plats (116)' },
  // 2 quittances pièges (mauvaise semaine / mauvais sceau)
  { id: 'q9-trap', category: 'vins', amount: 7, week: 'semaine-precedente', seal: 'tonneau', label: 'Ancienne quittance (7)' },
  { id: 'q10-trap', category: 'chandelles', amount: 4, week: CURRENT_AUDIT_WEEK, seal: 'faux-sceau', label: 'Faux sceau cire (4)' },
];

export function isReceiptValidForEntry(
  entry: LedgerEntry,
  receipt: SupplierReceipt,
  currentWeek: string = CURRENT_AUDIT_WEEK,
): boolean {
  return (
    receipt.category === entry.id &&
    receipt.week === currentWeek &&
    receipt.seal === entry.expectedSeal
  );
}

/**
 * Calcule les écarts d'audit entre le registre et les quittances valides.
 * Ignore les quittances d'une autre semaine ou portant un mauvais sceau.
 */
export function auditGaps(
  entries: readonly LedgerEntry[],
  receipts: readonly SupplierReceipt[],
  currentWeek: string = CURRENT_AUDIT_WEEK,
): AuditResult {
  const rows: AuditRowResult[] = entries.map((entry) => {
    let receiptsSum = 0;
    const ignoredReceipts: string[] = [];

    for (const r of receipts) {
      if (r.category !== entry.id) continue;
      if (isReceiptValidForEntry(entry, r, currentWeek)) {
        receiptsSum += r.amount;
      } else {
        ignoredReceipts.push(r.id);
      }
    }

    return {
      id: entry.id,
      declaredAmount: entry.declaredAmount,
      receiptsSum,
      gap: entry.declaredAmount - receiptsSum,
      ignoredReceipts,
    };
  });

  const nonZeroGaps = rows
    .filter((row) => row.gap !== 0)
    .map((row) => row.gap);

  return {
    rows,
    nonZeroGaps,
    code: nonZeroGaps.join(''),
  };
}

export interface PlacedLineTotal {
  id: AuditCategoryId;
  declaredAmount: number;
  receiptsSum: number;
  gap: number;
}

/**
 * Totaux tels que le joueur les a posés (quittance → ligne), sans filtrer les pièges :
 * une quittance piège posée fausse vraiment l'écart, c'est au joueur de la repérer.
 */
export function placedTotals(
  entries: readonly LedgerEntry[],
  receipts: readonly SupplierReceipt[],
  placements: ReadonlyMap<string, AuditCategoryId>,
): PlacedLineTotal[] {
  return entries.map((entry) => {
    const receiptsSum = receipts
      .filter((r) => placements.get(r.id) === entry.id)
      .reduce((sum, r) => sum + r.amount, 0);
    return { id: entry.id, declaredAmount: entry.declaredAmount, receiptsSum, gap: entry.declaredAmount - receiptsSum };
  });
}

/** Cadenas du coffret : la suite des écarts non nuls du vrai audit (jamais écrite en clair). */
export function checkAuditCode(digits: readonly number[]): boolean {
  return digits.join('-') === auditGaps(ROOM6_LEDGER, ROOM6_RECEIPTS).nonZeroGaps.join('-');
}

/** Le joueur pressé tape la date du décret (17 / 12) : on le lui fait remarquer. */
export function isDecreeDateLure(digits: readonly number[]): boolean {
  return ['171', '172', '712', '121', '217'].includes(digits.join(''));
}
