# Le Bouffon et le banquet empoisonné — Document de game design

> Projet BUT3 Multimédia / Web — version 1, base de travail pour le développement et la production graphique.
> **Source de vérité du contenu** pour tous les agents et membres de l'équipe.

---

## 1. Concept

- **Pitch.** À dix minutes du banquet royal, le Bouffon découvre un rat mort et un flacon vide dans l'office de service : quelqu'un va empoisonner le Roi au premier toast. S'il échoue, il perd sa place, voire sa tête. Il doit s'échapper de l'office, traverser le château, rassembler des preuves et démasquer le coupable devant la cour.
- **Cible.** Adultes, tout public : humour de cour, ton satirique, aucune violence graphique.
- **Format.** Web app 2D, jouable à la souris ou au doigt, 20 à 25 minutes. Sept lieux, chacun bâti autour d'un verbe de jeu différent pour éviter la répétition « trouver un code puis le taper ».
- **Direction artistique.** Château médiéval-fantaisie, éclairage à la bougie, ambiance sombre mais drôle. La 3D n'est qu'une illusion : parallaxe, perspective CSS et zooms sur des objets.
- **Ton.** Le Bouffon est sarcastique. Son compagnon, un petit rat vivant (nom à choisir), commente l'action et fait office de système d'indices.

---

## 2. Règles générales

### Interface
- **Carnet du Bouffon** : il se remplit automatiquement (documents, notes, symboles, indices) et se consulte à tout moment. Il évite de forcer le joueur à prendre des notes sur papier.
- **Inventaire** : une barre d'objets en bas de l'écran, avec glisser-déposer pour utiliser ou assembler.
- **Chrono** : une bougie qui fond, d'une durée réelle d'environ **25 minutes** (le « dix minutes » reste un argument d'histoire). Si le temps est écoulé avant la salle 7, **aucune défaite** : la cloche sonne et le joueur arrive au verdict avec **2 cœurs au lieu de 3**. Si le temps s'écoule **pendant le verdict**, c'est la défaite.
- **Indices du rat** : trois paliers par énigme.
  - **Palier 1** (une observation) : **gratuit** (0 s)
  - **Palier 2** (piste précise) : **−20 secondes**
  - **Palier 3** (la solution guidée) : **−40 secondes**
- **Accessibilité** : tout indice sonore a un équivalent visuel, car le jury peut jouer sans son.

### Règle « chaque élément utilisé une fois »
- **Objets d'inventaire** : un objet est **consommé** par une seule énigme (inséré, assemblé, ouvert, donné), puis retiré de l'inventaire.
- **Documents / notes** : un document est consulté dans le carnet, ce qui n'est pas une utilisation.
- **Preuves** : les preuves ne sont consommées par aucune énigme (même si elles sont examinées en cours de route, ex. flacon en salle 4 ou livre de comptes en salle 6) ; elles ne servent qu'au **verdict final** (salle 7), où chacune a un rôle précis.

### Score final
Le rang dépend du temps restant, des indices demandés et des erreurs :
1. **Bouffon du Roi** (parfait)
2. **Fou de la cour** (correct)
3. **Fou tout court** (laborieux)

Les défaites ont chacune une **courte animation muette satirique**.

### Raccourci de test
Un paramètre d'URL (par exemple `?salle=5`) permet de lancer n'importe quelle salle avec les objets, preuves et entrées de carnet requis déjà présents. Il sert au développement et à la démonstration devant le jury.

---

## 3. Flux des objets et des preuves

| Élément | Salle | Catégorie | Usage / rôle |
|---|---|---|---|
| **Flacon vide** | Salle 1 | Preuve | Consulté par l'Apothicaire en salle 4 (non consommé), présenté au verdict en ouverture (avec le second flacon). |
| **Poinçon en croissant et chiffre III** | Salle 1 | Note (carnet) | Info enregistrée dans le carnet, utilisée pour le déchiffrement en salle 4. |
| **Tige de fer** et **crochet** | Salle 1 | Objets consommables | Assemblés puis consommés pour récupérer la clé du couloir. |
| **Clé du couloir** | Salle 1 | Objet consommable | Consommée pour sortir de l'office. |
| **Registre de la réserve** | Salle 2 | Preuve | Disculpe le Maître Queux au verdict. |
| **Plan de table** | Salle 2 | Document / consommé | Utilisé pour résoudre l'énigme des boucliers en salle 3. |
| **Registre des rondes** | Salle 3 | Preuve | Disculpe le Connétable au verdict. |
| **Clé des cachots** | Salle 3 | Objet consommable | Consommée pour ouvrir l'accès à la salle 4. |
| **Manivelle en bronze** | Salle 3 | Objet consommable | Consommée par l'engrenage en salle 5. |
| **Crâne en bois** et **chapeau de garde** | Salle 4 | Objets consommables | Assemblés en marionnette, consommés par le numéro comique. |
| **Billet chiffré** | Salle 4 | Document / consommé | Consommé par le déchiffrement, qui inscrit la consigne des portraits dans le carnet. |
| **Lambeau de tissu bleu roi** | Salle 5 | Preuve | Preuve contre le Chambellan au verdict (raccord sur la cape). |
| **Livre de comptes falsifié** | Salle 5 | Preuve | Preuve contre le Chambellan au verdict (mobile) ; consulté dans le carnet en salle 6 (non consommé). |
| **Sceau du Chambellan, taché d'or** | Salle 6 | Preuve | Preuve contre le Chambellan au verdict (lien poudre d'or). |
| **Ordre de réquisition falsifié** | Salle 6 | Preuve | Disculpe le Grand Échanson au verdict. |
| **Second flacon de belladone** | Salle 6 | Preuve (pièce à conviction) | Présenté avec le flacon vide à l'ouverture du verdict (bonus de score). |

---

## 4. Les sept salles

### Salle 1 — L'office de service *(verbe : explorer à la lueur, viser)*

- **Objectif.** Sortir de l'office et comprendre que la prochaine piste mène à la cuisine. C'est le tutoriel : volontairement facile, mais avec un petit moment de jeu vidéo.
- **Ambiance et mécanique de base.** Pièce plongée dans le noir, la lumière de la bougie suit le curseur (masque radial). Le joueur apprend à cliquer, zoomer, ramasser et ouvrir le carnet.
- **Éléments interactifs.** Rat mort, flacon vide (vue zoomée), épices renversées au sol, deux bons de livraison, torchon, six bocaux d'épices, coffret à ustensiles mural avec cadenas à trois symboles, âtre avec tige de fer, porte verrouillée avec une clé visible derrière le seuil.
- **Déroulé.**
  1. Le joueur zoome sur le flacon et repère le **poinçon en croissant de lune avec le chiffre romain III** (noté dans le carnet).
  2. Deux bons de livraison sont cloués au mur. Le plus visible est daté de la semaine dernière (leurre). Le second, caché derrière le torchon, correspond au banquet du soir et liste : **cannelle, girofle, gingembre**.
  3. Chaque bocal, une fois ouvert, montre une épice et un symbole gravé sur son couvercle. Le joueur règle les trois bagues du cadenas (au scroll / molette ou boutons tactiles) sur les symboles des épices du bon, dans l'ordre.
  4. Le coffret livre un **crochet**. Le joueur l'assemble à la **tige de fer** dans l'inventaire.
  5. **Mini-jeu de la clé (canvas)** : le joueur guide la tige sous la porte, au curseur ou au doigt, dans un couloir étroit qui contourne le seau en cuivre. Toucher le seau fait un fracas (visuel + sonore) et le joueur recommence. Réussir ramène la clé.
- **Récompense.** Clé du couloir, flacon vide gardé comme preuve, et indice sur la cuisine (les épices).
- **Indices du rat.**
  1. *(Gratuit)* « Regarde les dates sur les papiers. »
  2. *(−20 s)* « Le bon qui compte est caché derrière le torchon. »
  3. *(−40 s)* « Associe chaque épice du bon au symbole du couvercle de son bocal. »
- **Assets.** Fond de l'office en plusieurs plans, rat mort, flacon, bocaux (six couvercles distincts), cadenas à bagues, tige et crochet, seau en cuivre, sons de bougie et de fracas.

---

### Salle 2 — La cuisine *(verbe : se cacher, lire sous pression)*

- **Objectif.** Ouvrir le coffre à épices du Maître Queux sans se faire repérer, pour récupérer le registre de la réserve et le plan de table.
- **Mise en scène.** À l'entrée, le Maître Queux hurle et chasse le Bouffon (scène animée). Le joueur revient discrètement, par une entrée de service, pendant que le chef engueule ses marmitons.
- **Mécanique furtive.**
  - Le chef tourne le dos à la pièce pendant une durée variable de **4 à 9 secondes**, puis pivote vers la salle.
  - Un signal annonce son retour environ **1 seconde à l'avance** : il cesse de siffloter et **sa toque oscille** (signal visuel et sonore).
  - Dès l'alerte, le joueur doit se cacher derrière un **tonneau** (clic sur le tonneau ou touche dédiée).
  - Les actions bruyantes (ouvrir le livre, changer d'onglet, tourner une molette de la serrure) ne sont possibles que **dos tourné**. Un clic hors cachette au mauvais moment envoie le joueur dehors.
- **Énigme du code.**
  - Le livre de recettes a trois onglets : le **potage** (leurre), la **tourte** (leurre), l'**hypocras royal**. Seul l'hypocras correspond aux épices de l'office.
  - Sur l'onglet de l'hypocras, trois étapes portent chacune un numéro de recette en gras et un temps de cuisson exprimé en unités médiévales (`un Ave`, `un Pater`, `un Miserere`). Une table de conversion est épinglée au mur de la cuisine.
  - Une annotation rageuse du chef en marge indique l'ordre de lecture : **du temps le plus court au plus long**.
  - Le joueur convertit les temps, classe les trois étapes et lit les numéros dans cet ordre pour obtenir le code à trois chiffres.
  - **Valeurs d'exemple (à ajuster si besoin)** : `Ave = 30 s`, `Pater = 1 min`, `Miserere = 4 min` ;
    - Girofle : « deux Pater » (`2 min = 120 s`) → **n° 3**
    - Gingembre : « un Miserere » (`4 min = 240 s`) → **n° 8**
    - Cannelle : « douze Ave » (`6 min = 360 s`) → **n° 5**
    - Code initial (du plus court au plus long) : **`3 – 8 – 5`**.
  - **En cas d'échec** (repéré ou mauvais code) : le chef met le joueur dehors, puis modifie l'annotation en marge (**« du plus long au plus court »**). À son retour, le joueur doit relire le livre : le code devient **`5 – 8 – 3`**.
- **Récompense.**
  - **Registre de la réserve** (preuve : seuls le Connétable, le Grand Échanson et le Chambellan y sont entrés la veille, ce qui disculpe le cuisinier).
  - **Plan de table officiel**, marqué « Établi par le Chambellan » avec un cachet de cire rouge.
- **Indices du rat.**
  1. *(Gratuit)* « Surveille le dos du chef. »
  2. *(−20 s)* « Seule la recette de l'hypocras compte. »
  3. *(−40 s)* « Convertis les temps avec la table du mur et classe-les comme le chef le demande. »
- **Assets.** Fond de cuisine, Maître Queux animé (dos, pivot, colère), marmitons, tonneaux, livre de recettes à trois onglets, table de conversion, coffre à épices, sifflotement et son de marmites.

---

### Salle 3 — La salle des armes *(verbe : déduire)*

- **Objectif.** Faire pivoter les boucliers dans le bon ordre pour ouvrir le coffre du Connétable.
- **Ambiance.** Pièce froide aux reflets métalliques. Cinq boucliers muraux, dans le désordre, reliés par des chaînes au coffre sans serrure : **Lion, Cerf, Tour, Corbeau, Sanglier**. Gags interactifs : un heaume qui retombe, un râtelier d'épées, un mannequin d'entraînement. Si le joueur examine le coffre avant la cuisine, le Bouffon note qu'il lui faut la liste des invités.
- **L'énigme.** Le plan de table, lu de gauche à droite depuis l'estrade du Roi, donne **quatre places** à pourvoir. Le parchemin de déduction affiche :
  - Le **Lion** est strictement à gauche du **Cerf**, mais jamais en position 1.
  - La **Tour** est à une extrémité (1 ou 4), et jamais à côté du **Corbeau**.
  - Le **Corbeau** est immédiatement à droite du **Cerf**.
  - *Note barrée en marge : le seigneur du **Sanglier** a déclaré forfait pour maladie.*
- **Solution unique.**
  - Position 1 : **Tour**
  - Position 2 : **Lion**
  - Position 3 : **Cerf**
  - Position 4 : **Corbeau**
  - *(Le **Sanglier** est le bouclier en trop, laissé hors séquence.)*
- **Raisonnement.** Le Corbeau est juste à droite du Cerf, donc le Cerf n'est pas en position 4. S'il était en position 2, le Lion devrait être en position 1, ce qui est interdit. Le Cerf est donc en position 3, le Corbeau en position 4 et le Lion en position 2. La Tour prend la dernière place, la position 1, qui est bien une extrémité et n'est pas à côté du Corbeau.
- **Interaction.** Le joueur clique sur les boucliers dans l'ordre des places. Chaque choix fait pivoter le bouclier avec un claquement. Une erreur fait trembler les boucliers, et des **maillons de chaîne s'éclairent** pour indiquer **combien** de boucliers sont bien placés. Le Bouffon lâche une réplique sarcastique.
- **Note de scénario optionnelle.** Le seigneur du Sanglier « malade » peut avoir servi de cobaye au Chambellan. Le rat y fait allusion plus tard (salle 5 ou 6).
- **Variante plus difficile (optionnelle).** Cinq places et cinq emblèmes (le Sanglier ne déclare plus forfait), avec six indices au lieu de trois.
- **Récompense.** Registre des rondes (preuve : le Connétable patrouillait toute la nuit), clé des cachots, manivelle de maintenance en bronze.
- **Indices du rat.**
  1. *(Gratuit)* « Le plan de table est la clé : relis-le. »
  2. *(−20 s)* « Commence par la Tour, elle n'a que deux places possibles. »
  3. *(−40 s)* « Le Cerf est forcément en position 3. »
- **Assets.** Fond de la salle, cinq boucliers avec emblèmes distincts, chaînes, coffre, animation de pivot, parchemin, gags (heaume, râtelier, mannequin), claquements et fracas.

---

### Salle 4 — Les cachots *(verbe : jouer la comédie, déchiffrer)*

- **Objectif.** Faire parler l'Apothicaire et obtenir la consigne secrète pour les couloirs.
- **Ambiance.** Cachots humides, un garde patrouille en haut de l'escalier (bruit de pas lointains + équivalent visuel). Le **registre d'écrou** cloué près de la grille confirme que l'Apothicaire est enfermé depuis deux jours, ce qui l'innocente. Prostré, il refuse de parler.
- **Étape A — Le numéro du Bouffon.**
  1. Le joueur fouille le couloir et ramasse un **crâne en bois** et un **vieux chapeau de garde**.
  2. Sur la scène devant les barreaux, il glisse le chapeau sur le crâne pour former la **marionnette**.
  3. Il **secoue la marionnette** avec le curseur (détection d'oscillation) pour remplir une **jauge de rire**.
  4. Il peut aussi faire quelques pitreries pendant que l'Apothicaire se déride peu à peu.
- **Étape B — Le diagnostic.** Amusé, l'Apothicaire examine le **flacon vide** (preuve de la salle 1, non consommée) : **belladone noire**, foudroyante à l'état pur (d'où le rat mort), mais inodore, sans goût et invisible dans le vin chaud épicé, l'hypocras. Comme le garde est proche, il ne peut pas parler du passage secret et glisse sous les barreaux un **billet chiffré**.
- **Étape C — La roue de déchiffrement.**
  - Le billet porte : **`FRXSH SOHLQH, EDJXH DUJHQW, HSHH QXH`**.
  - Le joueur utilise une **roue interactive** (deux alphabets concentriques qu'on fait tourner à la souris ou au doigt) avec aperçu en direct.
  - Pour trouver le décalage, il croise le **croissant de lune gravé sous le flacon** (poinçon avec `III`) avec le **schéma d'alchimie** de la cellule, qui associe chaque phase de lune à un chiffre romain : le croissant correspond à `III`, donc un **recul de 3 lettres**.
  - Une fausse piste est gravée sur le mur opposé : `VII – II – IX`, qui ne donne que du charabia.
  - **Message décodé (variante poétique retenue)** :
    > *L'ivresse déborde et rit de la soif vaine,*
    > *Un pâle anneau de lune éclipse l'or hautain,*
    > *L'acier sans fourreau ouvre la pierre ancienne.*
    *(Enregistré dans le carnet ; désigne Roi → Reine → Prince.)*
- **Indices du rat.**
  1. *(Gratuit)* « Regarde sous le flacon de l'étape 1. »
  2. *(−20 s)* « Compare les lunes du mur. »
  3. *(−40 s)* « Le décalage est de trois lettres vers l'arrière. »
- **Assets.** Fond des cachots, Apothicaire animé (prostré, amusé, rieur), registre d'écrou, crâne et chapeau de garde, marionnette assemblée, schéma des phases de lune, graffiti `VII-II-IX`, roue de déchiffrement, billet, bruits de pas du garde.

---

### Salle 5 — Les couloirs et le boyau *(verbe : écouter, tourner, avancer)*

- **Objectif.** Découvrir le passage secret, l'ouvrir à la manivelle et traverser le boyau.
- **Ambiance.** Une grande galerie qui défile en parallaxe horizontale (scroll), avec cinq portraits côte à côte.
- **Étape A — Écouter.** Le joueur frappe sur le mur le long de la galerie (clic). Presque partout le son est plein, mais derrière les portraits il **sonne creux**, avec un **petit nuage de poussière visible** qui double le son. L'Apothicaire avait entendu des pas derrière ce mur.
- **Étape B — Les portraits.** Cinq portraits dont les **yeux suivent le curseur** :
  1. **Le Roi** au calice débordant *(coupe pleine)* ✅
  2. **Un Duc** à la coupe vide *(leurre)* ❌
  3. **La Reine** à l'anneau d'argent *(bague d'argent)* ✅
  4. **Une Comtesse** à la bague d'or *(leurre)* ❌
  5. **Le Prince** à l'épée dégainée *(épée nue)* ✅
  - Le joueur doit cliquer sur les trois détails dans l'ordre exact de la phrase décodée : **coupe pleine → bague d'argent → épée nue**.
  - Toute erreur de portrait ou d'ordre fait retomber le mécanisme avec un grincement (son + tremblement visuel).
- **Étape C — La manivelle.** Un pan de mur pivote et dévoile un engrenage. Le joueur glisse la **manivelle en bronze** depuis l'inventaire (consommée), puis la fait **tourner en cercle** avec le curseur (détection d'angle) jusqu'à remplir la jauge. Le mur s'ouvre dans un tremblement de pierre.
- **Étape D — Le boyau (illusion 3D).** Un couloir étroit en perspective CSS : le scroll fait avancer et les objets grossissent à mesure qu'on s'en approche. Le joueur ramasse :
  - un **lambeau de tissu bleu roi** accroché à un clou *(preuve)* ;
  - un **livre de comptes falsifié couvert de poudre d'or** *(preuve)*.
  - Le rat commente la couleur du tissu : premier vrai soupçon sur le Chambellan. Le boyau s'achève derrière une **tenture**.
- **Indices du rat.**
  1. *(Gratuit)* « Frappe le mur, quelque chose sonne creux. »
  2. *(−20 s)* « Relis ta phrase décodée dans le carnet. »
  3. *(−40 s)* « Coupe, bague, épée : clique dans cet ordre précis. »
- **Assets.** Galerie en plusieurs plans de parallaxe, cinq portraits avec détails lisibles, mécanisme et engrenage, manivelle, boyau en perspective (couches), lambeau, livre de comptes, sons de frappe pleine et creuse, grincement, tremblement.

---

### Salle 6 — Le cabinet du Chambellan *(verbe : peser, comparer)*

- **Objectif.** Ouvrir le coffret du bureau et récupérer les dernières preuves.
- **Mise en scène.** Le joueur écarte la **tenture** (glisser) et entre dans le cabinet. Sur le bureau trône un **décret royal** : le trésor sera **pesé pièce à pièce** dès le lendemain matin, et toute monnaie fourrée sera saisie. Il est daté **`17 / 12`** (leurre pour les joueurs pressés qui tapent la date comme code). Sur le bureau, un **trébuchet**, **huit pièces d'or** numérotées de `I` à `VIII`, et un **coffret à contrepoids** muni de trois empreintes de pièce et d'un **cadran de coffre-fort**.
- **Étape A : les fausses pièces au trébuchet.**
  - **Trois des huit pièces sont fausses** (fourrées au plomb, donc plus légères). Elles sont tirées au hasard à chaque partie.
  - Le joueur pose des pièces sur les deux plateaux (glisser-déposer, ou clic sur la pièce puis sur le plateau) et **pèse** : le fléau penche du côté le plus lourd.
  - Le mécanisme se bloque après **5 pesées** (voyants sur le socle). Le joueur peut alors tenter le coffret ou réinitialiser le trébuchet (5 nouvelles pesées).
- **Étape B : le coffret à contrepoids.**
  - Le joueur glisse **trois pièces** dans les trois empreintes rondes du coffret.
  - **Les trois fausses** : le contrepoids bascule, les pièces sont avalées par le mécanisme et une **plaque de laiton gravée** sort du coffret : **`VII · IV · IX`**.
  - **Au moins une vraie** : le coffret tremble et recrache les pièces ; le trébuchet est réarmé (5 pesées).
- **Étape C : le cadran.**
  - Le joueur tourne le **cadran gradué de 0 à 9** (glisser en cercle, ou flèches du clavier). Le disque se cale sur le cran le plus proche ; le bouton central (ou Entrée) valide le chiffre lu sous le repère. Trois voyants montrent les chiffres validés.
  - Code : **`7 – 4 – 9`** (les chiffres romains de la plaque). Mauvais code : le coffret tremble et le cadran repart à zéro.
  - Le **livre de comptes falsifié** de la salle 5 se consulte dans le carnet, sans être consommé : il reste une preuve pour le verdict.
- **Récompense.** Le coffret livre :
  - le **sceau officiel du Chambellan maculé de poudre d'or** *(preuve)* ;
  - un **second flacon de belladone** identique à celui de l'office *(pièce à conviction, bonus de score)* ;
  - un **ordre de réquisition falsifié**, qui faisait transiter la carafe d'hypocras du Roi par l'office et blanchit le Grand Échanson *(preuve)*.
  - Une courte animation montre ensuite le Chambellan qui s'éloigne dans le couloir, **le bas de sa cape bleu roi visiblement déchiré** : vu de dos, il se tourne de profil et disparaît derrière l'arche.
- **Indices du rat.**
  1. *(Gratuit)* « Le Chambellan rogne l'or du trésor avant l'audit de demain : trois de ces pièces sont fourrées au plomb, donc plus légères. »
  2. *(−20 s)* « Pèse les pièces deux par deux : dans une paire qui penche, la plus légère est fausse. Mais attention, le mécanisme se bloque après cinq pesées. »
  3. *(−40 s)* « Une paire à l'équilibre cache deux vraies… ou deux fausses. Compare une pièce de chaque paire suspecte, puis glisse les trois légères dans les fentes du coffret : la plaque qui en sort donne le code du cadran, en chiffres romains. »
- **Assets.** Fond du cabinet, tenture, décret, trébuchet (socle, fléau, deux plateaux), coffret fermé et ouvert, sceau, second flacon, ordre de réquisition, Chambellan de dos et de profil (SVG). Les pièces, les empreintes, la plaque et le cadran sont dessinés en CSS.

---

### Salle 7 — La salle de banquet *(verbe : réflexe, puis confrontation)*

- **Objectif.** Empêcher le Roi de boire, puis démasquer le coupable devant la cour.
- **Phase A — La pirouette.**
  - Le Grand Échanson remplit la coupe du Roi avec l'hypocras fumant. Quand le Roi la porte à ses lèvres, une **jauge rapide** s'affiche : le joueur doit cliquer dans la **zone verte** pour déclencher la pirouette du Bouffon, qui renverse la carafe sur les dalles.
  - **Deux essais** sont accordés. Un double échec mène à la fin où le Roi s'effondre.
- **Phase B — L'objection.**
  - Sous la colère du Roi, le joueur affronte **quatre suspects** : **Maître Queux, le Connétable, le Grand Échanson et le Chambellan**. Chacun arbore un détail trompeur (tache de vin sur la manche de l'Échanson, anneau de clé vide à la ceinture du Connétable…).
  - **Ouverture (optionnelle)** : le joueur peut présenter les **deux flacons jumeaux** (salle 1 + salle 6) comme pièce à conviction (**bonus de score**).
  - **Dépositions et preuves attendues** :
    - **Maître Queux** : *« Cette cuisine est mon royaume, je n'ai jamais touché au vin du Roi ! »* → **Registre de la réserve** *(disculpé)*.
    - **Le Connétable** : *« J'ai le trousseau d'un homme qui garde ce château, qui m'accuse ? »* → **Registre des rondes** *(disculpé)*.
    - **Le Grand Échanson** : *« Je sers la carafe, donc c'est forcément moi ! Mais je le jure : on me l'a prise à la cave avant le banquet, sur ordre écrit… et rendue déjà pleine ! »* → **Ordre de réquisition falsifié** *(disculpé)*.
    - **Le Chambellan (accusation finale)** : *« Où sont les preuves de ce bouffon ? »* → Le joueur doit présenter **trois preuves** :
      1. **Lambeau de tissu bleu** sur sa cape déchirée *(animation de raccord)* ;
      2. **Livre de comptes falsifié** *(le mobile)* ;
      3. **Sceau taché d'or** *(correspond à la poudre d'or du livre)*.
  - **Règle d'ordre.** Le Chambellan ne peut être accusé définitivement qu'après avoir **disculpé les trois autres**.
  - **Patience royale.** Une mauvaise preuve coûte **1 cœur** (3 cœurs au départ, ou **2 cœurs** si la cloche a sonné avant la salle 7). À **0 cœur**, la fin satirique mène au cachot.
- **Fins.**
  - **Victoire** : le Chambellan est arrêté sur-le-champ, le banquet reprend, le Bouffon garde sa place. Le rang s'affiche selon le temps, les indices et les erreurs (*Bouffon du Roi*, *Fou de la cour*, *Fou tout court*).
  - **Défaites** *(chacune avec une courte animation muette satirique)* :
    1. **Pirouette ratée** (le Roi s'effondre) ;
    2. **Patience épuisée** (le Bouffon finit au cachot) ;
    3. **Temps écoulé pendant le verdict**.
- **Assets.** Fond de la salle, tablée, Roi, quatre suspects avec leurs détails, jauge de réflexe, animations de pirouette, de carafe renversée, de raccord du lambeau et d'arrestation, cœurs de patience, musique de banquet, trois fins.

---

## 5. Aspects techniques (pour le développement)

- **Structure.** Un gestionnaire de scènes piloté par un fichier de données (une salle = fond, zones cliquables, objets, conditions), un état global (inventaire, carnet, preuves, temps, indices, cœurs) et un système de transitions entre salles avec retour possible dans les anciennes.
- **Bibliothèques retenues.** Cf. `AGENTS.md` : Vite + TypeScript strict + **Anime.js v4** (animations) + **Howler.js** (son) + scroll piloté maison / CSS pour la galerie et le boyau (sans dépendance tierce supplémentaire).
- **Interactions à tester tôt.**
  - Détection d'oscillation *(marionnette, salle 4)* ;
  - Détection d'angle *(manivelle, salle 5)* ;
  - Glisser-déposer tactile *(inventaire, marionnette, tenture, pièces sur le trébuchet et dans le coffret)* ;
  - Masque de lumière à la bougie *(variables CSS `--lx` / `--ly`, salle 1)*.
- **Ordre de développement conseillé.**
  1. D'abord le **moteur commun** (scènes, inventaire, carnet, preuves, indices, chrono, raccourci de test `?salle=N`) ;
  2. Puis les salles dans l'ordre **`1 → 3 → 4 → 5 → 6 → 2 → 7`**, en gardant la **cuisine (2)** et le **final (7)** — les plus lourds — pour quand le moteur est stable.
- **Plan de secours en cas de retard.**
  - Fusionner les couloirs et le boyau (salle 5) ;
  - Retirer la table de conversion de la cuisine (garder simplement les numéros soulignés) ;
  - Simplifier la confrontation finale à un seul tour de preuves.

---

## 6. Répartition et planning suggérés

- **Équipe Web** : moteur de jeu, gestion de l'état, énigmes, détection des interactions, hébergement (GitHub Pages) et envoi du lien par mail avec la liste des membres du groupe.
- **Équipe Multimédia** : fonds des sept salles, objets et personnages, animations, sons, interface (carnet, inventaire, jauge, cœurs), fins. Voir `docs/assets-manifest.md` pour la liste détaillée et le nommage.
- **Jour 1** : moteur et kit d'interface, salle 1, salle 3, salle 4, premiers fonds.
- **Jour 2** : salles 5, 6, 2 et 7, intégration, sons, tests complets, ajustement de la difficulté, mise en ligne et envoi.

---

## 7. Points à trancher en équipe

- [ ] **Nom du rat compagnon** :
- [ ] **Durée exacte du chrono** *(25 minutes proposées par défaut)* :
- [x] **Message du billet de la salle 4** : variante poétique retenue (*« L'ivresse déborde et rit de la soif vaine / Un pâle anneau de lune éclipse l'or hautain / L'acier sans fourreau ouvre la pierre ancienne. »*) — chiffrement à renforcer (hors simple décalage).
- [ ] **Ordre de développement des salles lourdes** *(cuisine et final)* selon l'avancement :
- [ ] **Note de scénario salle 3** *(Sanglier « cobaye » évoqué en salle 5 ou 6)* : activée ou non :
