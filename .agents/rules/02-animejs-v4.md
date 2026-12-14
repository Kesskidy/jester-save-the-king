---
trigger: glob
globs: "src/**/*.ts"
description: "Syntaxe obligatoire Anime.js v4 (l'API v3 est cassée)"
---

# Anime.js v4 : syntaxe obligatoire

Le projet utilise **Anime.js v4**. La plupart des exemples en ligne sont en v3 : **ils ne fonctionnent pas**.

## ✅ À faire
```ts
import { animate, createTimeline, stagger, utils } from 'animejs';

animate('.bouclier', {
  rotate: [-4, 4],
  duration: 120,
  loop: 3,
  alternate: true,
  ease: 'inOutSine',
});

const tl = createTimeline({ defaults: { duration: 400, ease: 'outQuad' } });
tl.add('.porte', { x: '-100%' })
  .add('.poussiere', { opacity: [0, 1], scale: [0.8, 1.2] }, '-=200');

await animate(el, { opacity: 0 }); // une animation est « thenable »
```
- Draggable si utile : `import { createDraggable } from 'animejs';`
- Nettoyage : garder la référence et appeler `.revert()` (ou `.pause()`) dans `unmount()`.

## ❌ Interdit (syntaxe v3)
```ts
import anime from 'animejs';          // n'existe plus
anime({ targets: '.x', ... });         // n'existe plus
anime.timeline(...)                    // → createTimeline()
easing: 'easeInOutQuad'                // → ease: 'inOutQuad'
anime.stagger(...)                     // → stagger(...)
complete: () => {}                     // → onComplete
.finished.then(...)                    // → .then(...)
```

## Bonnes pratiques
- Animer `x`, `y`, `scale`, `rotate`, `opacity` (transformations), jamais `left/top/width`.
- Si `prefers-reduced-motion` est actif, passer par `src/engine/motion.ts` qui réduit les durées à ~0 et coupe les tremblements.
- Les animations **servent l'histoire** : chaque animation répond à une action du joueur ou annonce un événement.
- En cas de doute sur une API : documentation officielle https://animejs.com/documentation/
