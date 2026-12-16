---
trigger: model_decision
description: "À lire pour toute tâche qui crée ou modifie une salle, une énigme, un indice ou un objet d'inventaire"
---

# Salles et énigmes

**Source de vérité du contenu : `docs/game-design.md`.** En cas de conflit avec ce résumé, le GDD gagne.

## Systèmes communs
- **Chrono** : **25 min réelles** (argument narratif « 10 minutes »), affiché comme une **bougie qui fond**.
  - Temps écoulé **avant la salle 7** : pas de défaite ; la cloche sonne et le joueur arrive au verdict avec **2 cœurs au lieu de 3**.
  - Temps écoulé **pendant le verdict (salle 7)** : **défaite** (fin satirique muette).
- **Rang final (victoire)** : dépend du temps restant, des indices demandés, des erreurs et du bonus flacons jumeaux : *Bouffon du Roi* (parfait) > *Fou de la cour* (correct) > *Fou tout court* (laborieux).
- **Indices du rat** (compagnon, nom à trancher) : **3 paliers** par énigme :
  - Palier 1 (observation) : **gratuit (0 s)**
  - Palier 2 (piste précise) : **−20 s**
  - Palier 3 (solution guidée) : **−40 s**
- **Règle « chaque élément utilisé une fois »** :
  - **Objets d'inventaire** : consommés par une seule énigme puis retirés (animation de consommation).
  - **Documents / notes** : enregistrés et consultables librement dans le **carnet** (non consommés par la lecture).
  - **Preuves** : **jamais consommées** par une énigme (même consultées en salle 4 ou 6) ; elles ne servent qu'au **verdict final (salle 7)**.
- **Retour arrière** : on peut revisiter une salle déjà ouverte ; les énigmes résolues restent résolues.
- **Erreur** : retour visuel clair + petite conséquence narrative/pénalité, jamais de blocage définitif (sauf finale : 2 essais pirouette, 3 cœurs / 2 si cloche sonnée).

## Résumé des 7 salles (verbe de jeu de chaque salle)
1. **Office de service : explorer à la lueur, viser (tutoriel).**
   - Lumière de bougie suivant le curseur (`--lx` / `--ly`). Zoom sur le **flacon vide** → poinçon **croissant de lune + III** (noté au carnet ; flacon gardé en **preuve**).
   - Deux bons de livraison : un leurre (semaine dernière) + le vrai derrière le **torchon** (**cannelle, girofle, gingembre**).
   - Six bocaux d'épices avec symbole sur le couvercle → régler le cadenas à 3 bagues (scroll / boutons) → **crochet** assemblé avec la **tige de fer** de l'âtre.
   - Mini-jeu canvas : guider la tige sous la porte sans toucher le **seau en cuivre** (contact = fracas visuel + sonore + recommencer) → **clé du couloir**.
2. **Cuisine : se cacher, lire sous pression.**
   - Scène d'entrée : Maître Queux chasse le Bouffon ; retour discret par l'entrée de service.
   - Furtivité : chef dos tourné **4 à 9 s**, alerte **~1 s** avant (cesse de siffloter + **toque oscille**). Se cacher derrière un **tonneau** (clic ou touche dédiée). Actions bruyantes uniquement dos tourné.
   - Livre à 3 onglets : potage (leurre), tourte (leurre), **hypocras royal** (3 étapes en unités médiévales `Ave = 30 s`, `Pater = 1 min`, `Miserere = 4 min` + table de conversion au mur).
   - Exemple : girofle « deux Pater » (n° 3), gingembre « un Miserere » (n° 8), cannelle « douze Ave » (n° 5) → ordre court → long = **`3 – 8 – 5`**.
   - **Échec** (repéré ou mauvais code) : expulsé + l'annotation en marge s'inverse (long → court) → code **`5 – 8 – 3`**.
   - Récompense : **registre de la réserve** (preuve) + **plan de table officiel**.
3. **Salle des armes : déduire.**
   - 5 boucliers muraux (Lion, Cerf, Tour, Corbeau, Sanglier) pour 4 places (gauche → droite depuis l'estrade du Roi) + gags (heaume, râtelier, mannequin).
   - Indices : Lion strictement à gauche du Cerf et jamais en 1 ; Tour à une extrémité (1 ou 4) et jamais à côté du Corbeau ; Corbeau immédiatement à droite du Cerf ; Sanglier forfait (note barrée).
   - **Solution unique : Tour, Lion, Cerf, Corbeau** (Sanglier hors séquence).
   - Erreur : tremblement des boucliers + maillons de chaîne éclairés indiquant **combien** de boucliers sont bien placés.
   - Récompense : **registre des rondes** (preuve), **clé des cachots**, **manivelle en bronze**.
4. **Cachots : jouer la comédie, déchiffrer.**
   - Un garde patrouille en haut de l'escalier (pas lointains + équivalent visuel). Registre d'écrou innocentant l'**Apothicaire** (enfermé depuis 2 jours, prostré).
   - Étape A : ramasser **crâne en bois** + **vieux chapeau de garde** → assembler la **marionnette** → secouer au curseur (**détection d'oscillation**) pour remplir la jauge de rire de l'Apothicaire.
   - Étape B : l'Apothicaire examine le **flacon vide** (non consommé) → diagnostique la **belladone noire** (invisible dans l'hypocras) et glisse un **billet chiffré**.
   - Étape C : billet **`FRXSH SOHLQH, EDJXH DUJHQW, HSHH QXH`** + roue de César interactive. Décalage **−3** via croissant de lune (`III`) croisé au schéma des phases de lune (fausse piste murale `VII – II – IX`). Décodé : **`COUPE PLEINE, BAGUE ARGENT, EPEE NUE`** *(variante poétique à trancher)*.
5. **Couloirs et boyau : écouter, tourner, avancer.**
   - Galerie en parallaxe horizontale (scroll). Frapper le mur : sonne creux derrière les portraits + **nuage de poussière visible**.
   - 5 portraits (yeux qui suivent le curseur) : Roi (calice débordant ✅), Duc (coupe vide ❌), Reine (anneau d'argent ✅), Comtesse (bague d'or ❌), Prince (épée dégainée ✅). Cliquer dans l'ordre exact : **coupe pleine → bague d'argent → épée nue**.
   - Engrenage : glisser la **manivelle en bronze** (consommée) et tourner en cercle (**détection d'angle**).
   - Boyau en **perspective CSS** (scroll) : ramasser **lambeau de tissu bleu roi** (preuve) et **livre de comptes falsifié couvert de poudre d'or** (preuve). S'achève sur une **tenture**.
6. **Cabinet du Chambellan : peser, comparer.**
   - Écarter la tenture (glisser). Décret royal daté `17 / 12` (leurre) : le trésor sera pesé pièce à pièce demain.
   - **Trébuchet** : 8 pièces `I` à `VIII`, dont **3 fausses** plus légères (tirées au hasard). Pesées libres, **5 par essai** (réarmables).
   - **Coffret à contrepoids** : glisser 3 pièces dans les 3 empreintes. Les 3 fausses → une **plaque gravée `VII · IV · IX`** sort ; sinon le coffret recrache les pièces.
   - **Cadran de coffre-fort** 0 à 9 (glisser en cercle ou flèches, validation au bouton central / Entrée) : code **`7 – 4 – 9`**. Mauvais code → cadran remis à zéro. Le livre de comptes de salle 5 est consulté dans le carnet (non consommé).
   - Récompense : **sceau taché d'or** (preuve), **second flacon de belladone** (pièce à conviction, bonus), **ordre de réquisition falsifié** (preuve). Courte animation du Chambellan partant avec la cape bleu roi déchirée.
7. **Salle de banquet (finale) : réflexe, puis confrontation.**
   - Phase A (**Pirouette**) : jauge rapide (zone verte), **2 essais** ; double échec → défaite (Roi s'effondre).
   - Phase B (**Objection**) : ouverture optionnelle avec les **deux flacons jumeaux** (**bonus de score**). Puis disculper les 3 innocents avant de pouvoir accuser définitivement le Chambellan :
     - Maître Queux → **registre de la réserve** ;
     - Connétable → **registre des rondes** ;
     - Grand Échanson → **ordre de réquisition falsifié** ;
     - **Chambellan (coupable)** → **lambeau de tissu bleu** (animation de raccord sur cape), **livre de comptes falsifié** (mobile), **sceau taché d'or** (poudre d'or).
   - Mauvaise preuve = **−1 cœur** (sur 3, ou 2 si la cloche a sonné). 3 défaites satiriques muettes : pirouette ratée, patience épuisée (cachot), temps écoulé pendant le verdict.

## Matrice de raccourci `?salle=N` (`engine/debug.ts`)
| Paramètre | Objets d'inventaire présents | Preuves présentes | Carnet (notes clés) |
|---|---|---|---|
| `?salle=1` | *(vide)* | *(vide)* | *(vide)* |
| `?salle=2` | *(vide)* | `flacon-vide` | `poincon-iii`, `bon-banquet` |
| `?salle=3` | `plan-table` | `flacon-vide`, `registre-reserve` | `poincon-iii`, `plan-table` |
| `?salle=4` | `manivelle` | `flacon-vide`, `registre-reserve`, `registre-rondes` | `poincon-iii` |
| `?salle=5` | `manivelle` | `flacon-vide`, `registre-reserve`, `registre-rondes` | `poincon-iii`, `message-decode` |
| `?salle=6` | *(vide)* | `flacon-vide`, `registre-reserve`, `registre-rondes`, `lambeau-bleu`, `livre-comptes` | `poincon-iii`, `message-decode` |
| `?salle=7` | *(vide)* | Toutes les preuves (`flacon-vide`, `registre-reserve`, `registre-rondes`, `lambeau-bleu`, `livre-comptes`, `sceau-or`, `ordre-requisition`, `flacon-belladone-2`) | Toutes les notes |

## Plan de secours en cas de retard (GDD §5)
À n'activer qu'avec validation d'équipe :
- Fusionner les couloirs et le boyau (salle 5).
- Retirer la table de conversion en cuisine (garder les numéros soulignés).
- Simplifier la confrontation finale à un seul tour de preuves.

## Règles de code des énigmes
- Vérification des réponses dans `src/puzzles/*.ts` (fonctions pures, testées Vitest). Ex. `checkCookingCode`, `checkSeating` / `solveSeating`, `caesarEncode` / `caesarDecode`, `checkCoffer`, `checkDialCode`, `checkVerdict`.
- Ne jamais mettre la solution en clair dans le DOM ou dans un attribut `data-`.
- Toujours maintenir `engine/debug.ts` synchronisé avec la matrice `?salle=N` ci-dessus.
