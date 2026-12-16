---
date: 2026-12-14
tags: [claude, sae, escape-game]
---

# SAE Escape game - Inventaire des assets

Basé sur le scénario détaillé en 7 salles. Prompts : [[SAE Escape game - Prompts des assets]].

## Totaux

**134 assets à produire : 102 fichiers image et 32 sons**, plus 14 éléments faits en code.

| | Fichiers image | Images à générer |
|---|---|---|
| Essentiel | 88 | 69 |
| Bonus | 14 | 13 |
| **Total** | **102** | **82** |

Il y a moins d'images à générer que de fichiers, car certaines planches se découpent en plusieurs fichiers. Un asset réutilisé est compté une seule fois.

**Prompts** : 27 images ont un prompt prêt, 15 un prompt à adapter, 40 un prompt à écrire.

| Salle | Fichiers | À générer | Sons |
|---|---|---|---|
| Communs à plusieurs salles | 13 | 13 | 7 |
| Salle 1, l'office | 17 | 11 | 3 |
| Salle 2, la cuisine | 8 | 7 | 3 |
| Salle 3, la salle des armes | 11 | 7 | 2 |
| Salle 4, les cachots | 7 | 6 | 4 |
| Salle 5, les couloirs et le boyau | 15 | 13 | 5 |
| Salle 6, le cabinet | 13 | 7 | 2 |
| Salle 7, le banquet | 18 | 18 | 6 |

## Images

### Communs à plusieurs salles

| Fait | Asset | Description | Fichiers | À générer | Priorité | Prompt |
|---|---|---|---|---|---|---|
| ☐ | `parchemin` | Parchemin vierge : bons, registres, billet, décret, quittances, plan de table | 1 | 1 | Essentiel | prêt |
| ☐ | `livre` | Livre ouvert vierge : recettes, registre des comptes | 1 | 1 | Essentiel | prêt |
| ☑ | `coffre-ferme` | Coffre fermé (salles 1, 2, 3, 6) — présents en S1/S2/S3 | 1 | 1 | Essentiel | prêt |
| ☑ | `coffre-ouvert` | Coffre ouvert — présent en S3 (`ouvert-back` + `ouvert-front`) | 1 | 1 | Essentiel | prêt |
| ☑ | `cadenas` | Cadenas à bagues vierge, symboles ou chiffres ajoutés en code (salles 1, 2, 6) — présent en S1 | 1 | 1 | Essentiel | à écrire |
| ☑ | `cle` | Clé (couloir et cachots) — présente en S1 | 1 | 1 | Essentiel | prêt |
| ☑ | `flacon` | Flacon vide (salles 1, 4, 6, 7) — présent en S1 | 1 | 1 | Essentiel | prêt |
| ☐ | `cire` | Cachet de cire rouge (plan de table, décret, ordre) | 1 | 1 | Essentiel | à adapter |
| ☐ | `tenture` | Tenture (salles 5 et 6) | 1 | 1 | Essentiel | à écrire |
| ☐ | `carnet` | Carnet de preuves | 1 | 1 | Essentiel | à écrire |
| ☐ | `rat-guide` | Rat qui donne les indices | 1 | 1 | Essentiel | à écrire |
| ☐ | `rat-guide-parle` | Rat, deuxième pose | 1 | 1 | Bonus | à écrire |
| ☐ | `bouffon` | Bouffon, pour les dialogues | 1 | 1 | Essentiel | prêt |

### Salle 1, l'office

| Fait | Asset | Description | Fichiers | À générer | Priorité | Prompt |
|---|---|---|---|---|---|---|
| ☑ | `bg-office` | Décor : fond et premier plan (`salle1_fond`, `dessous-porte`, `dessous-porte_avant`) | 2 | 2 | Essentiel | à adapter |
| ☐ | `rat` | Rat mort | 1 | 1 | Essentiel | prêt |
| ☐ | `flacon-dessous` | Dessous du flacon avec le croissant de lune | 1 | 1 | Essentiel | à écrire |
| ☐ | `epices` | Épices renversées | 1 | 1 | Essentiel | prêt |
| ☑ | `torchon` | Torchon qui cache le bon | 1 | 1 | Essentiel | à écrire |
| ☑ | `bocal` | 6 bocaux (`salle1_obj_bocal-*.webp`) + 6 vidéos d'ouverture (`.webm`) | 2 | 1 | Essentiel | à écrire |
| ☑ | `epices-bocaux` | 6 symboles UI (`salle1_ui_symbole-*.webp`) | 6 | 1 | Essentiel | à écrire |
| ☑ | `tige` | Tige + crochet assemblés (`salle1_obj_tige-crochet.webp`) | 1 | 1 | Essentiel | prêt |
| ☐ | `crochet` | Crochet séparé (optionnel si assemblé en code) | 1 | 1 | Essentiel | prêt |
| ☐ | `seau` | Seau en cuivre | 1 | 1 | Essentiel | à écrire |

### Salle 2, la cuisine

| Fait | Asset | Description | Fichiers | À générer | Priorité | Prompt |
|---|---|---|---|---|---|---|
| ☑ | `bg-cuisine` | Décor : fond et meubles/objets (`salle2_fond`, `meubles`, `affiche`, `livre`, `coffre`, `mortier`, `porte`) | 2 | 2 | Essentiel | à adapter |
| ☑ | `chef-dos` | Maître Queux de dos (`salle2_perso_chef-dos.webp`) | 1 | 1 | Essentiel | prêt |
| ☑ | `chef-pivot` | Maître Queux qui se retourne / surpris (`salle2_perso_chef-surpris.webp`) | 1 | 1 | Essentiel | à écrire |
| ☐ | `chef-face` | Maître Queux en colère (aussi salle 7) | 1 | 1 | Essentiel | prêt |
| ☐ | `marmitons` | Deux marmitons | 2 | 1 | Bonus | à écrire |
| ☑ | `tonneau` | Tonneau pour se cacher (`salle2_obj_tonneau.webp`) | 1 | 1 | Essentiel | à écrire |

### Salle 3, la salle des armes

| Fait | Asset | Description | Fichiers | À générer | Priorité | Prompt |
|---|---|---|---|---|---|---|
| ☑ | `bg-armes` | Décor, avec le râtelier (`salle3_fond.webp`) | 1 | 1 | Essentiel | à adapter |
| ☑ | `bouclier` | 5 boucliers complets (`salle3_obj_bouclier-*.webp`) | 1 | 1 | Essentiel | prêt |
| ☑ | `blasons` | Emblèmes : lion, cerf, tour, corbeau, sanglier (intégrés aux 5 boucliers) | 5 | 1 | Essentiel | à adapter |
| ☑ | `chaine` | Maillons face & profil (`salle3_obj_maillon-face/profil.webp`), assemblés en code | 1 | 1 | Essentiel | à écrire |
| ☐ | `manivelle` | Manivelle en bronze (aussi salle 5) — à déposer dans le repo | 1 | 1 | Essentiel | prêt |
| ☑ | `heaume` | Gag : heaume qui tombe (`salle3_obj_heaume.webp`) + levier haut/bas derrière | 1 | 1 | Bonus | à écrire |
| ☑ | `mannequin` | Gag : mannequin d'entraînement (`salle3_obj_mannequin.webp`) | 1 | 1 | Bonus | à écrire |

### Salle 4, les cachots

| Fait | Asset | Description | Fichiers | À générer | Priorité | Prompt |
|---|---|---|---|---|---|---|
| ☐ | `bg-prison` | Décor | 1 | 1 | Essentiel | prêt |
| ☐ | `apothicaire-triste` | Apothicaire prostré | 1 | 1 | Essentiel | prêt |
| ☐ | `apothicaire-amuse` | Apothicaire amusé | 1 | 1 | Bonus | à écrire |
| ☐ | `apothicaire-rire` | Apothicaire qui rit | 1 | 1 | Essentiel | prêt |
| ☐ | `crane` | Crâne : haut et mâchoire séparés | 2 | 1 | Essentiel | prêt |
| ☐ | `chapeau` | Chapeau de garde | 1 | 1 | Essentiel | prêt |

### Salle 5, les couloirs et le boyau

| Fait | Asset | Description | Fichiers | À générer | Priorité | Prompt |
|---|---|---|---|---|---|---|
| ☐ | `bg-couloirs` | Galerie : trois plans de parallaxe | 3 | 3 | Essentiel | à adapter |
| ☐ | `cadre` | Cadre doré, réutilisé 5 fois | 1 | 1 | Essentiel | à écrire |
| ☐ | `portrait-roi` | Roi au calice débordant | 1 | 1 | Essentiel | à adapter |
| ☐ | `portrait-duc` | Duc à la coupe vide | 1 | 1 | Essentiel | à écrire |
| ☐ | `portrait-reine` | Reine à l'anneau d'argent | 1 | 1 | Essentiel | à adapter |
| ☐ | `portrait-comtesse` | Comtesse à la bague d'or | 1 | 1 | Essentiel | à écrire |
| ☐ | `portrait-prince` | Prince à l'épée dégainée | 1 | 1 | Essentiel | à adapter |
| ☐ | `engrenage` | Engrenage | 1 | 1 | Essentiel | prêt |
| ☐ | `pan-de-mur` | Pan de mur qui pivote, découpé dans la galerie | 1 | 0 | Essentiel | découpe |
| ☐ | `boyau-arche` | Arche de pierre du boyau, répétée en profondeur | 1 | 1 | Essentiel | à écrire |
| ☐ | `clou` | Clou rouillé | 1 | 1 | Bonus | à écrire |
| ☐ | `lambeau` | Lambeau bleu, découpé dans la cape du Chambellan | 1 | 0 | Essentiel | découpe |
| ☐ | `livre-comptes` | Livre de comptes fermé, couvert de poudre d'or | 1 | 1 | Essentiel | à écrire |

### Salle 6, le cabinet

| Fait | Asset | Description | Fichiers | À générer | Priorité | Prompt |
|---|---|---|---|---|---|---|
| ☐ | `bg-cabinet` | Décor | 1 | 1 | Essentiel | prêt |
| ☐ | `bureau-dessus` | Plateau du bureau vu de dessus, pour l'audit | 1 | 1 | Essentiel | à écrire |
| ☐ | `sceaux-fournisseurs` | Sceaux : quatre vrais et un faux | 5 | 1 | Essentiel | à écrire |
| ☐ | `balance` | Balance : pied, fléau, plateau | 3 | 1 | Essentiel | à écrire |
| ☐ | `piece` | Pièce d'or | 1 | 1 | Essentiel | à écrire |
| ☐ | `sceau-chambellan` | Sceau à manche taché de poudre d'or | 1 | 1 | Essentiel | à écrire |
| ☐ | `chambellan-dos` | Chambellan de dos, cape déchirée | 1 | 1 | Essentiel | à écrire |

### Salle 7, le banquet

| Fait | Asset | Description | Fichiers | À générer | Priorité | Prompt |
|---|---|---|---|---|---|---|
| ☐ | `bg-banquet` | Décor | 1 | 1 | Essentiel | prêt |
| ☐ | `tablee` | Tablée au premier plan | 1 | 1 | Essentiel | à écrire |
| ☐ | `courtisans` | Groupe de courtisans | 1 | 1 | Bonus | à écrire |
| ☐ | `roi-toast` | Roi qui lève sa coupe | 1 | 1 | Essentiel | prêt |
| ☐ | `roi-colere` | Roi en colère | 1 | 1 | Essentiel | prêt |
| ☐ | `roi-effondre` | Roi effondré | 1 | 1 | Essentiel | à écrire |
| ☐ | `connetable` | Connétable avec l'anneau de clé vide | 1 | 1 | Essentiel | à adapter |
| ☐ | `echanson` | Échanson avec la tache de vin | 1 | 1 | Essentiel | à adapter |
| ☐ | `chambellan` | Chambellan de face | 1 | 1 | Essentiel | prêt |
| ☐ | `chambellan-demasque` | Chambellan démasqué | 1 | 1 | Bonus | à écrire |
| ☐ | `bouffon-pirouette` | Bouffon en pirouette | 1 | 1 | Essentiel | à écrire |
| ☐ | `gardes` | Gardes pour l'arrestation | 1 | 1 | Bonus | à écrire |
| ☐ | `carafe` | Carafe d'hypocras | 1 | 1 | Essentiel | prêt |
| ☐ | `flaque` | Flaque de vin | 1 | 1 | Essentiel | à écrire |
| ☐ | `fins` | Illustrations des fins : une victoire, trois défaites | 4 | 4 | Bonus | à écrire |

## Sons

**Communs**
- [ ] ramasser un objet
- [ ] réussite
- [ ] erreur
- [ ] cran de cadenas ou de roue
- [ ] page tournée
- [ ] cloche du chrono
- [ ] musique d'enquête

**Salle 1**
- [ ] feu et bougie
- [ ] fracas (seau et heaume)
- [ ] porte qui s'ouvre

**Salle 2**
- [ ] ambiance de cuisine
- [ ] sifflotement du chef
- [ ] cri du chef

**Salle 3**
- [ ] claquement de bouclier
- [ ] chaînes qui tremblent

**Salle 4**
- [ ] gouttes et écho
- [ ] pas du garde
- [ ] rire de l'Apothicaire
- [ ] mâchoire qui claque

**Salle 5**
- [ ] frappe pleine
- [ ] frappe creuse
- [ ] grincement
- [ ] manivelle
- [ ] tremblement de pierre

**Salle 6**
- [ ] balance
- [ ] pièces qui tombent

**Salle 7**
- [ ] musique de banquet
- [ ] roulement de tambour
- [ ] carafe qui se brise
- [ ] stupeur de la foule
- [ ] victoire
- [ ] défaite

## À faire en code, sans image

- [x] lumière de bougie qui suit le curseur *(lab S1)*
- [ ] bulle de dialogue
- [x] inventaire et carnet *(prototype lab `inventory-dnd.ts`, à brancher en HUD global)*
- [ ] chrono et bouton d'indice
- [x] tous les textes des documents *(prototype S1/S2/S3/S6)*
- [x] six symboles des bocaux *(S1 intégrés)*
- [ ] schéma des phases de lune
- [ ] graffiti VII-II-IX
- [x] roue de déchiffrement *(prototype lab S4)*
- [x] pupilles des portraits *(prototype lab S5)*
- [ ] nuage de poussière
- [x] jauges (rire, manivelle, réflexe) *(prototypes lab S4/S5/S7)*
- [ ] cœurs de patience
- [x] éclairage des maillons *(S3 intégré)*
