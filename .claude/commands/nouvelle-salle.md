---
description: Implémenter une salle complète à partir du game design (argument : numéro de salle)
---

Salle demandée : $ARGUMENTS

1. Lire la section de la salle demandée dans `docs/game-design.md`, la règle `.agents/rules/04-salles-et-enigmes.md` et la liste des fichiers attendus dans `docs/assets-manifest.md`.
2. Lister dans un plan court : hotspots, objets reçus/consommés, énigme(s), animations, sons (avec leur double visuel), condition de sortie.
3. Écrire d'abord la logique pure dans `src/puzzles/` avec son test Vitest. Lancer `npm run test`.
4. Remplir `src/rooms/roomN-*/data.ts` (textes FR, hotspots en %, objets).
5. Implémenter `index.ts` (mount/unmount) et `style.css`. Placeholders nommés selon `.agents/rules/05-assets.md` si les assets Mul manquent.
6. Brancher les 3 paliers d'indices du rat (0 s / −20 s / −40 s) pour chaque énigme de la salle.
7. Mettre à jour `engine/debug.ts` pour que `?salle=N` donne l'inventaire, les preuves et les notes définis dans la matrice de `.agents/rules/04-salles-et-enigmes.md`.
8. Lancer `npm run build` et `npm run test`, puis ouvrir `http://localhost:5173/?salle=N&debug=1` dans le navigateur et jouer la salle de bout en bout.
9. Résumer : fichiers modifiés, comment tester, assets attendus des Mul, points restants.
