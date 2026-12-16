import type { EvidenceId } from '../engine/types';

/** Salle 7 : la confrontation. Logique pure (aucun DOM) : quelle preuve disculpe ou accuse qui. */
export type SuspectId = 'queux' | 'connetable' | 'echanson' | 'chambellan';
export type InnocentId = Exclude<SuspectId, 'chambellan'>;

export const INNOCENTS: readonly InnocentId[] = ['queux', 'connetable', 'echanson'];

/** La seule preuve qui disculpe chaque innocent (GDD salle 7). */
const EXONERATING: Readonly<Record<InnocentId, EvidenceId>> = {
  queux: 'registre-reserve',
  connetable: 'registre-rondes',
  echanson: 'ordre-requisition',
};

/** Les trois preuves à présenter contre le Chambellan, dans n'importe quel ordre. */
export const ACCUSATIONS: readonly EvidenceId[] = ['lambeau-bleu', 'livre-comptes', 'sceau-or'];

export const TWIN_FLASKS: readonly EvidenceId[] = ['flacon-vide', 'flacon-belladone-2'];

export interface VerdictState {
  hearts: number;
  errors: number;
  cleared: readonly InnocentId[];
  accusations: readonly EvidenceId[];
  twinBonus: boolean;
}

export type VerdictOutcome =
  | 'cleared' // un innocent disculpé
  | 'accusation' // une preuve de plus contre le Chambellan
  | 'guilty' // troisième preuve : le Chambellan est démasqué
  | 'already' // déjà fait : aucune pénalité
  | 'locked' // Chambellan visé avant d'avoir disculpé les trois autres : aucune pénalité
  | 'wrong' // mauvaise preuve : −1 cœur
  | 'defeat'; // mauvaise preuve et plus aucun cœur

/** 3 cœurs, ou 2 si la cloche a sonné avant la salle 7. */
export function initialVerdict(bellRang: boolean): VerdictState {
  return { hearts: bellRang ? 2 : 3, errors: 0, cleared: [], accusations: [], twinBonus: false };
}

export function isCleared(state: VerdictState, suspect: SuspectId): boolean {
  return suspect !== 'chambellan' && state.cleared.includes(suspect);
}

export function isGuilty(state: VerdictState): boolean {
  return ACCUSATIONS.every((e) => state.accusations.includes(e));
}

export function presentEvidence(
  state: VerdictState,
  suspect: SuspectId,
  evidence: EvidenceId,
): { state: VerdictState; outcome: VerdictOutcome } {
  if (isGuilty(state) || state.hearts <= 0) return { state, outcome: 'already' };

  if (suspect === 'chambellan') {
    if (INNOCENTS.some((s) => !state.cleared.includes(s))) return { state, outcome: 'locked' };
    if (ACCUSATIONS.includes(evidence)) {
      if (state.accusations.includes(evidence)) return { state, outcome: 'already' };
      const next = { ...state, accusations: [...state.accusations, evidence] };
      return { state: next, outcome: isGuilty(next) ? 'guilty' : 'accusation' };
    }
  } else {
    if (state.cleared.includes(suspect)) return { state, outcome: 'already' };
    if (EXONERATING[suspect] === evidence) {
      return { state: { ...state, cleared: [...state.cleared, suspect] }, outcome: 'cleared' };
    }
  }

  const next = { ...state, hearts: state.hearts - 1, errors: state.errors + 1 };
  return { state: next, outcome: next.hearts <= 0 ? 'defeat' : 'wrong' };
}

/** Ouverture optionnelle : les deux flacons jumeaux, seulement avant la première disculpation. */
export function canPresentTwins(state: VerdictState, owned: readonly EvidenceId[]): boolean {
  return !state.twinBonus && state.cleared.length === 0 && TWIN_FLASKS.every((f) => owned.includes(f));
}

export function presentTwins(state: VerdictState): VerdictState {
  return { ...state, twinBonus: true };
}

export type RankId = 'bouffon-du-roi' | 'fou-de-la-cour' | 'fou-tout-court';
export const RANKS: readonly RankId[] = ['bouffon-du-roi', 'fou-de-la-cour', 'fou-tout-court'];

/**
 * Rang de victoire. Parfait : ≥ 5 min restantes, 0 erreur, ≤ 1 indice payant.
 * Laborieux : ≥ 2 erreurs ou > 3 indices payants. Les flacons jumeaux font monter d'un rang.
 */
export function computeRank(r: { secondsLeft: number; errors: number; paidHints: number; twinBonus: boolean }): RankId {
  let tier = 1;
  if (r.secondsLeft >= 300 && r.errors === 0 && r.paidHints <= 1) tier = 0;
  else if (r.errors >= 2 || r.paidHints > 3) tier = 2;
  if (r.twinBonus) tier = Math.max(0, tier - 1);
  return RANKS[tier]!;
}
