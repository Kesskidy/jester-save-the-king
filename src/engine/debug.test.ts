import { expect, test } from 'vitest';
import { debugState } from './debug';

test.each([
  [1, [], 0, 0],
  [2, [], 1, 2],
  [3, ['plan-table'], 2, 2],
  [4, ['manivelle'], 3, 1],
  [5, ['manivelle'], 3, 2],
  [6, [], 5, 2],
  [7, [], 8, 7],
])('?salle=%i donne le contenu prévu', (n, inventory, evidenceCount, notebookCount) => {
  const state = debugState(`?salle=${n}&debug=1`);
  expect(state).toMatchObject({ currentRoom: `room${n}`, inventory });
  expect(new Set(state?.evidence).size).toBe(evidenceCount);
  expect(new Set(state?.notebook).size).toBe(notebookCount);
  expect(state?.visited).toHaveLength(n);
  expect(Object.keys(state?.flags ?? {})).toHaveLength(n - 1);
});

test.each(['', '?salle=', '?salle=0', '?salle=8', '?salle=abc'])('paramètre ignoré : "%s"', (search) => {
  expect(debugState(search)).toBeNull();
});
