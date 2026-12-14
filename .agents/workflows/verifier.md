---
description: Vérifier que le projet est jouable et prêt à être poussé
---

1. `npm run test` : toutes les énigmes testées passent.
2. `npm run build` : aucune erreur TypeScript.
3. `npm run preview` puis parcourir `?salle=1` à `?salle=7` : aucune erreur console, aucune ressource en 404.
4. Vérifier pour chaque salle : un objet consommé disparaît de l'inventaire ; chaque son a son double visuel ; `unmount()` ne laisse ni son ni timer actif en changeant de salle.
5. Tester une fois avec le son coupé et une fois avec `prefers-reduced-motion` émulé.
6. Rendre un rapport court : OK / problèmes trouvés, avec le fichier concerné.
