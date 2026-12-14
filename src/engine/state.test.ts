import { beforeEach, expect, test, vi } from 'vitest';
import { createStore } from './state';

const KEY = 'escape-chateau-v1';
let saved: Map<string, string>;

beforeEach(() => {
  saved = new Map();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => saved.set(key, value),
  });
});

test('la partie est reprise après rechargement', () => {
  const store = createStore();
  store.set({ currentRoom: 'room3', inventory: ['plan-table'] });
  store.setFlag('room2.done');
  expect(createStore().get()).toEqual(store.get());
});

test.each(['{pas du json', 'null', '{"currentRoom":"room99"}', '{"inventory":"x","hearts":null}'])(
  'une sauvegarde abîmée ne bloque pas le jeu : %s',
  (raw) => {
    saved.set(KEY, raw);
    expect(createStore().get()).toMatchObject({ currentRoom: 'room1', inventory: [], hearts: 3 });
  },
);

test('reset efface la progression, sauvegarde comprise', () => {
  const store = createStore();
  store.setFlag('room1.done');
  store.reset();
  expect(createStore().get().flags).toEqual({});
});

test('subscribe prévient, puis plus après désabonnement', () => {
  const store = createStore();
  const listener = vi.fn();
  const unsubscribe = store.subscribe(listener);
  store.set({ hearts: 2 });
  unsubscribe();
  store.set({ hearts: 1 });
  expect(listener).toHaveBeenCalledTimes(1);
});
