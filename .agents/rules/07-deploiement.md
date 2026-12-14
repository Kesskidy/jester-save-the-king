---
trigger: model_decision
description: "À lire pour toute question de build, de chemins d'assets ou de mise en ligne sur GitHub Pages"
---

# Déploiement GitHub Pages

- Déploiement via **GitHub Actions** (`.github/workflows/deploy.yml`) à chaque push sur `main`. Settings → Pages → Source : **GitHub Actions**.
- `vite.config.ts` : `base: './'` (ou `'/nom-du-repo/'`). Sans ça, les assets renvoient des 404 en ligne.
- Tous les chemins d'assets passent par `import.meta.env.BASE_URL` (via `engine/assets.ts`). Jamais de chemin absolu `/assets/...` en dur.
- Pas de routeur basé sur l'URL (pas d'historique HTML5) : la navigation entre salles se fait dans l'état du jeu. Les paramètres `?salle=` et `?debug=` sont lus au démarrage.
- Avant de pousser : `npm run build && npm run preview` et vérifier qu'aucune ressource ne renvoie 404.
- Limites Pages : site ≤ 1 Go, dépôt public sur l'offre gratuite.
