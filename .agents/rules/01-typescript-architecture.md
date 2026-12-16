---
trigger: always_on
description: "Conventions TypeScript et architecture du moteur de jeu"
---

# TypeScript et architecture

## TypeScript
- `strict: true`, pas de `any` (utiliser `unknown` puis affiner). Pas de `// @ts-ignore`.
- Types partagés dans `src/engine/types.ts` : `RoomId`, `ItemId`, `EvidenceId`, `NotebookEntryId`, `Hotspot`, `RoomModule`, `GameState`, `GameContext`.
- `RoomId`, `ItemId`, `EvidenceId` et `NotebookEntryId` sont des unions littérales, jamais des `string` libres : une faute de frappe doit casser la compilation.
  - `RoomId` : `'room1' | 'room2' | 'room3' | 'room4' | 'room5' | 'room6' | 'room7'`
  - `ItemId` (consommables d'inventaire) : `'tige-fer' | 'crochet' | 'tige-crochet' | 'cle-couloir' | 'plan-table' | 'cle-cachots' | 'manivelle' | 'crane-bois' | 'chapeau-garde' | 'marionnette' | 'billet-chiffre'`
  - `EvidenceId` (preuves non consommables, présentées au verdict) : `'flacon-vide' | 'registre-reserve' | 'registre-rondes' | 'lambeau-bleu' | 'livre-comptes' | 'sceau-or' | 'ordre-requisition' | 'flacon-belladone-2'`
  - `NotebookEntryId` (notes / documents enregistrés dans le carnet) : `'poincon-iii' | 'bon-banquet' | 'recette-hypocras' | 'plan-table' | 'registre-ecrou' | 'message-decode' | 'decret-royal'`
- Modules ES, imports nommés, pas d'export par défaut.

## Contrat d'une salle
Chaque salle exporte un objet conforme à :
```ts
export interface RoomModule {
  id: RoomId;
  mount(root: HTMLElement, ctx: GameContext): void | Promise<void>; // construit le DOM, branche les événements
  unmount(): void;                                                  // nettoie TOUT (listeners, timers, animations)
}
```
- `GameContext` donne accès à : `state`, `inventory`, `notebook`, `hints`, `audio`, `goTo(roomId)`, `timer`.
- L'état global conserve séparément : `inventory` (objets consommables), `evidence` (preuves conservées jusqu'en salle 7), `notebook` (notes et documents lus), `hearts` (3 par défaut, 2 si la cloche a sonné avant la salle 7), `bellRang` (booléen), `hintsUsed`, `errorsCount`, et les drapeaux `room1.*` … `room7.*`.
- Les salles sont chargées en `import()` dynamique par `scenes.ts` (Vite découpe le code par salle), et la salle suivante est préchargée pendant que le joueur joue.

## État
- Un seul store (`state.ts`) : `get()`, `set(patch)`, `subscribe(fn)`. Sérialisé dans `localStorage` (clé `escape-chateau-v1`).
- Ne jamais stocker d'éléments DOM ou de fonctions dans l'état.
- Drapeaux de progression nommés `roomX.puzzleDone` plutôt que des index.

## Hotspots (zones cliquables)
- Positions en **pourcentages** de la scène (`x, y, w, h` de 0 à 100), pour suivre le redimensionnement.
- La scène a un ratio fixe 16:9 (`aspect-ratio`), centrée, avec bandes noires si besoin.
- Chaque hotspot : `id`, `label` (pour `aria-label`), `cursor`, `onActivate`, `requires?: ItemId`, `once?: boolean`.
- Mode `?debug=1` : contour visible et nom de chaque hotspot.

## Style de code
- Fonctions courtes, pas de classe si une fonction suffit.
- Pas de `setTimeout` brut pour enchaîner des animations : utiliser les timelines Anime.js ou `await animation`.
- Commentaires en français autorisés pour expliquer une énigme.
- Interactions dédiées (souris + tactile via Pointer Events, nettoyées dans `unmount()`) :
  - Lumière de bougie (salle 1) : variables CSS `--lx` / `--ly` sur `pointermove`.
  - Glisser-déposer (inventaire, marionnette salle 4, tenture, pièces et cadran salle 6) : Pointer Events (`setPointerCapture`).
  - Détection d'oscillation (marionnette salle 4) et détection d'angle cumulé (manivelle salle 5) : logique testable isolée si possible, arrêtée dans `unmount()`.
