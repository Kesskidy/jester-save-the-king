---
description: Mettre le jeu en ligne sur GitHub Pages
---

1. Lancer le workflow `/verifier`. S'arrêter s'il y a un problème.
2. Vérifier que `vite.config.ts` a bien `base: './'`.
3. Vérifier que la branche courante est `main` et à jour (`git pull`).
4. Demander confirmation à l'humain avant de pousser.
5. `git push origin main` : le workflow GitHub Actions construit et publie.
6. Donner l'URL : `https://<utilisateur>.github.io/<repo>/` et rappeler de tester en navigation privée.
