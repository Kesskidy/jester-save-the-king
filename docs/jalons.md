# Jalons : Mathéo et Nathanaël

Répartition du code. Les points estiment l'effort (1 = petite tâche, 5 = grosse salle) : à corriger ensemble si une tâche se révèle plus lourde.

| Jalon | Résultat attendu | Mathéo | Nathanaël |
|---|---|---|---|
| J0 | Décisions prises, contrat commun écrit | 1 | 1 |
| J1 | Moteur + 7 salles vides jouables à la suite | 7 | 7 |
| J2 | Salles 1 à 4 jouables | 8 | 8 |
| J3 | Salles 5 à 7 jouables, jeu complet | 8 | 8 |
| J4 | Vraies images et sons, tests, mise en ligne | 4 | 4 |
| **Total** | | **28** | **28** |

Salles : **Mathéo 1, 3, 6** · **Nathanaël 2, 4, 5** · **salle 7 partagée**.

## J0 : se mettre d'accord (ensemble)

- [ ] Remplir `docs/game-design.md` avec la dernière version du scénario
- [ ] Trancher : nom du rat, durée du chrono, message du billet de la salle 4
- [ ] Trancher les preuves du final (salle 7) et qui il faut faire rire en salle 4
- [ ] Écrire à deux `src/engine/types.ts` : `RoomId`, `ItemId`, `Hotspot`, `RoomModule`, `GameContext`, `GameState`

**Fini quand** : `types.ts` est sur `main`. Tout le reste en dépend.

## J1 : le moteur

**Mathéo (7)**, branche `engine-scenes`
- [ ] `state.ts` : état du jeu et sauvegarde (1)
- [ ] `scenes.ts` : chargement, transitions, retour arrière, préchargement (2)
- [ ] `hotspots.ts` : zones cliquables en % (1)
- [ ] `debug.ts` : `?salle=N` et `?debug=1`, avec un test de l'inventaire attendu par salle (1)
- [ ] `assets.ts`, `motion.ts`, `styles/tokens.css` (1)
- [ ] Les 7 salles vides (1)

**Nathanaël (7)**, branche `engine-hud`
- [ ] `inventory.ts` : objets à usage unique (1)
- [ ] `notebook.ts` et lecture des documents en grand (1)
- [ ] `timer.ts` et HUD : bougie, pénalités, titre final (2)
- [ ] `hints.ts` et bulle du rat (1)
- [ ] `audio.ts` : muet, sous-titres (1)
- [ ] Écrans d'accueil et de fin (1)

**Fini quand** : on va de l'accueil à l'écran de fin en passant par les 7 salles vides, et recharger la page reprend la partie.

## J2 : salles 1 à 4

**Mathéo (8)**
- [ ] Salle 1, office : cadenas d'épices, torchon, mini-jeu de la tige (5)
- [ ] Salle 3, armes : placement des boucliers, `seating.ts` et ses tests (3)

**Nathanaël (8)**
- [ ] Salle 2, cuisine : chef qui se retourne, code des cuissons, `cooking.ts` et ses tests (4)
- [ ] Salle 4, cachots : marionnette, roue de déchiffrement, `caesar.ts` et ses tests (4)

**Fini quand** : on joue de la salle 1 à la salle 4 sans raccourci de debug.

## J3 : salles 5 à 7

**Mathéo (8)**
- [ ] Salle 6, cabinet : quittances, balance, code à 3 cylindres, `audit.ts` et ses tests (4)
- [ ] Salle 7, confrontation : dépositions, choix des preuves, cœurs de patience (4)

**Nathanaël (8)**
- [ ] Salle 5, couloirs et boyau : mur creux, portraits, manivelle, avancée au scroll (5)
- [ ] Salle 7, ouverture et fins : arrivée au banquet, pirouette, victoire et défaites (3)

Pour la salle 7, Nathanaël crée la structure du dossier et Mathéo ajoute la confrontation dans un fichier séparé.

**Fini quand** : une partie complète se joue de l'accueil à chaque fin.

## J4 : finitions et mise en ligne

**Mathéo (4)**
- [ ] Images et sons des salles 1, 3, 6 et de la confrontation (1)
- [ ] Jouer et relire les salles 2, 4 et 5 (1)
- [ ] Fluidité, préchargement, aucune ressource en 404 (1)
- [ ] Mise en ligne sur GitHub Pages (1)

**Nathanaël (4)**
- [ ] Images et sons communs, des salles 2, 4, 5 et du reste de la salle 7 (1)
- [ ] Jouer et relire les salles 1, 3 et 6 (1)
- [ ] Jeu finissable sans le son, au clavier et en animations réduites (1)
- [ ] `README.md` et réglage du chrono et des indices (1)

**Fini quand** : le jeu en ligne a été terminé par une personne extérieure à l'équipe.

## Règles communes

- Une branche par salle (`salle-3-armes`). L'autre relit avant la fusion dans `main`.
- Une salle n'attend pas la précédente : `?salle=N` donne les objets nécessaires.
- Chaque salle comprend ses 3 niveaux d'indices et des images provisoires portant déjà leur nom final.
- Prévenir l'autre avant de modifier `types.ts` ou `src/engine/`.
- `npm run test` et `npm run build` passent avant chaque fusion.
- En cas de retard, couper d'abord les assets bonus et les gags, jamais une salle.
