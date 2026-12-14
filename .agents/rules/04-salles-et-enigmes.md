---
trigger: model_decision
description: "À lire pour toute tâche qui crée ou modifie une salle, une énigme, un indice ou un objet d'inventaire"
---

# Salles et énigmes

**Source de vérité du contenu : `docs/game-design.md`.** En cas de conflit avec ce résumé, le GDD gagne.

## Systèmes communs
- **Chrono** : 20 à 25 min réelles, affiché comme une **bougie qui fond**. Pas de game over avant la salle 7. Le temps restant donne le titre final : *Bouffon du Roi* > *Fou de la cour* > *Fou tout court*.
- **Indices du rat** (compagnon, nom à définir) : 3 niveaux par énigme (piste vague → piste précise → quasi-solution). Chaque indice **coûte du temps** (ex. 30 s, 60 s, 90 s).
- **Inventaire** : chaque objet sert **une seule fois** puis disparaît (animation de consommation).
- **Carnet** : garde automatiquement les documents lus (recettes, plan de table, billet…), consultable à tout moment.
- **Retour arrière** : on peut revisiter une salle déjà ouverte ; les énigmes résolues restent résolues.
- **Erreur** = retour visuel clair + petite pénalité, jamais de blocage définitif (sauf finale : 3 cœurs / 2 essais).

## Résumé des 7 salles (verbe de jeu de chaque salle)
1. **Office : explorer et viser (tutoriel).** Cadenas d'épices, faux bon de livraison, torchon à déplacer. Mini-jeu canvas « main sûre » : guider la tige sous la porte dans un couloir étroit, le seau en cuivre en obstacle ; contact = fracas + recommencer. Le poinçon **III** trouvé ici sert de clé en salle 4.
2. **Cuisine : furtivité sous pression.** Le Maître Queux se retourne à intervalle **variable**, annoncé (il arrête de siffloter + signal visuel). Cliquer pendant qu'il regarde = bruit/pénalité. Code : recette avec temps de cuisson en unités médiévales (« un Pater », « une demi-chandelle »…) + table de conversion au mur ; classer du plus court au plus long.
3. **Salle des armes : déduction.** 5 boucliers (Lion, Cerf, Tour, Corbeau, Sanglier) pour 4 places, lues de gauche à droite depuis l'estrade du Roi. Indices : le Lion est strictement à gauche du Cerf, jamais en 1 ; la Tour est à une extrémité et jamais à côté du Corbeau ; le Corbeau est immédiatement à droite du Cerf ; le Sanglier a déclaré forfait (note barrée). **Solution unique : Tour, Lion, Cerf, Corbeau.** Si faux : les boucliers tremblent et des chaînes s'éclairent pour dire **combien** sont bien placés.
4. **Prison : jouer la comédie, puis déchiffrer.** Assembler crâne + chapeau en marionnette, la secouer au curseur jusqu'au fou rire du garde. Billet chiffré en César, roue à tourner à la souris, **décalage 3** (poinçon III). Leurre : faux chiffre VII-II-IX. Message décodé poétique, qui renvoie aux portraits de la salle 5.
5. **Couloirs et boyau : écouter, tourner, avancer.** Frapper le mur : un endroit sonne creux (+ poussière visible). 5 portraits dont 2 pièges. Manivelle tournée en cercle au curseur (détection d'angle). Boyau en **perspective CSS** : le scroll fait avancer, les objets grossissent (lambeau bleu sur un clou, livre de comptes).
6. **Cabinet du Chambellan : audit à la balance.** Glisser chaque quittance sur la bonne ligne du registre ; les quittances pièges viennent d'une autre semaine (sceau du fournisseur + date). Écarts **7, 4, 9** ; la ligne à 0 est un leurre. La balance penche, les pièces manquantes tombent, le code se lit sur 3 cylindres.
7. **Finale : l'objection.** Pirouette en jauge de réflexe (2 essais). Puis confrontation façon *Ace Attorney* : chaque suspect fait une déposition, le joueur oppose la bonne preuve.
   - Maître Queux → registre de la réserve ;
   - Connétable → registre des rondes ;
   - Grand Échanson → ordre de réquisition falsifié ;
   - **Chambellan (coupable)** → lambeau bleu glissé sur sa cape déchirée (animation de raccord), puis livre de comptes et sceau doré.
   Mauvaise preuve = −1 cœur sur 3 (patience royale).

## Règles de code des énigmes
- Vérification des réponses dans `src/puzzles/*.ts` (pures, testées). Ex. `checkSeating(order)`, `caesarDecode(text, shift)`, `auditGaps(receipts)`.
- Ne jamais mettre la solution en clair dans le DOM ou dans un `data-` attribut.
- Un raccourci `?salle=N` doit donner l'inventaire et les drapeaux attendus à l'entrée de la salle N (`engine/debug.ts`).
