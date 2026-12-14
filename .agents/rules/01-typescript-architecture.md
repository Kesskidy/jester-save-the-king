---
trigger: always_on
description: "Conventions TypeScript et architecture du moteur de jeu"
---

# TypeScript et architecture

## TypeScript
- `strict: true`, pas de `any` (utiliser `unknown` puis affiner). Pas de `// @ts-ignore`.
- Types partagés dans `src/engine/types.ts` : `RoomId`, `ItemId`, `Hotspot`, `RoomModule`, `GameState`.
- `ItemId` et `RoomId` sont des unions littérales (`'tige' | 'poincon-iii' | …`), jamais des `string` libres : une faute de frappe doit casser la compilation.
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
