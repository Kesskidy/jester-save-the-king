import { describe, expect, it } from 'vitest';
import { createGameStore } from './state';
import { DEFAULT_CANDLE_DURATION_SEC } from '../puzzles/candle-timer';

describe('GameStore (state.ts)', () => {
  it('initialise proprement sans sauvegarde existante', () => {
    const store = createGameStore('test-state-init');
    const s = store.get();
    expect(s.currentRoom).toBe('room1');
    expect(s.visited).toEqual(['room1']);
    expect(s.remainingSec).toBe(DEFAULT_CANDLE_DURATION_SEC);
    expect(s.paidHintsUsed).toBe(0);
    expect(s.hintsUsed).toBe(0);
    expect(store.hasSavedGame()).toBe(false);
  });

  it('gère les flags, visites, erreurs, indices et détecte une partie en cours', () => {
    const store = createGameStore('test-state-progress');
    store.setFlag('room1.towelMoved', true);
    expect(store.getFlag('room1.towelMoved')).toBe(true);
    expect(store.hasSavedGame()).toBe(true);

    store.markVisited('room2');
    store.markVisited('room2');
    expect(store.get().visited).toEqual(['room1', 'room2']);

    store.recordError();
    store.recordError();
    expect(store.get().errorsCount).toBe(2);

    store.recordHint('room1', 1, false);
    store.recordHint('room1', 2, true);
    expect(store.get().hintsUsed).toBe(2);
    expect(store.get().paidHintsUsed).toBe(1);
    expect(store.get().hintTiers.room1).toBe(2);
  });

  it('gère inventaire, craft tige+crochet, consommation et preuves sans duplication', () => {
    const store = createGameStore('test-state-items');
    store.addItem('tige-fer');
    store.addItem('tige-fer');
    store.addItem('crochet');
    expect(store.get().inventory).toEqual(['tige-fer', 'crochet']);

    expect(store.combineItems('tige-fer', 'crochet', 'tige-crochet')).toBe(true);
    expect(store.get().inventory).toEqual(['tige-crochet']);

    expect(store.consumeItem('tige-crochet')).toBe(true);
    expect(store.consumeItem('tige-crochet')).toBe(false);
    expect(store.get().inventory).toEqual([]);

    store.addEvidence('flacon-vide');
    store.addEvidence('flacon-vide');
    expect(store.get().evidence).toEqual(['flacon-vide']);
  });

  it('clearSavedGame remet à zéro et réinitialise hasSavedGame', () => {
    const store = createGameStore('test-state-clear');
    store.setFlag('game.started', true);
    store.addEvidence('flacon-vide');
    expect(store.hasSavedGame()).toBe(true);

    store.clearSavedGame();
    expect(store.hasSavedGame()).toBe(false);
    expect(store.get().evidence).toEqual([]);
    expect(store.get().currentRoom).toBe('room1');
  });
});
