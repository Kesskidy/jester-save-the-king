const NOTES_STORAGE_KEY = 'escape-chateau-notes-v1';

type NotesListener = (text: string) => void;

export interface NotebookNotesStore {
  getText(): string;
  setText(next: string): void;
  clear(): void;
  subscribe(fn: NotesListener): () => void;
}

function loadNotes(storageKey: string): string {
  if (typeof window === 'undefined' || !window.localStorage) return '';
  try {
    return window.localStorage.getItem(storageKey) ?? '';
  } catch {
    return '';
  }
}

export function createNotebookNotesStore(storageKey: string = NOTES_STORAGE_KEY): NotebookNotesStore {
  let text = loadNotes(storageKey);
  const listeners = new Set<NotesListener>();

  function commit(next: string): void {
    if (next === text) return;
    text = next;
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.setItem(storageKey, text);
      } catch {
        // Ignore quota / mode privé
      }
    }
    for (const fn of listeners) fn(text);
  }

  return {
    getText: () => text,
    setText: commit,
    clear: () => commit(''),
    subscribe(fn: NotesListener): () => void {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
  };
}

export const notebookNotes = createNotebookNotesStore();
