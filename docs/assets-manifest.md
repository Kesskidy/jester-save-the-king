# Manifeste des assets (contrat Web ↔ Multimédia)

> Convention de nommage : `salleN_type_nom[_etat].ext` (minuscules, sans accent ni espace, cf. `.agents/rules/05-assets.md`).
> - **Images** : `.webp` (fonds 1920×1080 ≤ 300 Ko, objets détourés transparents).
> - **Sons** : `.webm` (Opus) + `.mp3` en secours (< 100 Ko pour les SFX).
> - **Types** : `fond`, `obj`, `perso`, `ui`, `sfx`, `music`, `fx`.
> - **Règle d'accessibilité** : chaque `sfx` d'indice doit être doublé d'un effet visuel (`fx`, animation CSS/Anime.js ou sous-titre).

---

## `public/assets/common/` (UI, personnages récurrents, sons communs)

### Interface & personnages
- ✅ `common_ui_bourse-icone.webp` — Icône sac/bourse du Bouffon (HUD bas-gauche)
- ✅ `common_ui_inventaire-fond-sac.webp` / `common_ui_inventaire-top.webp` — Vue intérieure bourse + main
- ✅ `common_ui_fermer.webp` — Bouton fermer pierre/or (256×256, réservé aux vues plein écran)
- ✅ `common_ui_son-on.webp` / `common_ui_son-off.webp` — Bouton son cor médiéval actif / coupé (256×256, HUD haut-droite)
- ✅ `common_ui_carnet-icone.webp` — Icône du carnet libre du Bouffon (calepin cuir vert forêt, plume et grelot)
- ✅ `common_ui_carnet-ouvert.webp` — Carnet libre ouvert en **simple page** verticale (gros plan zoomé & scrollable)
- ✅ Chrono bougie en 4 calques superposés (côté droit) :
  - `common_ui_bougie-socle.webp` — Bougeoir en laiton (fixe en bas)
  - `common_ui_bougie-corps.webp` — Colonne cylindrique de cire (masquée/translatée vers le bas sans écrasement)
  - `common_ui_bougie-sommet.webp` — Sommet fondu + coulures de cire + mèche (glisse sans couture sur la colonne)
  - `common_ui_bougie-flamme.webp` — Flamme dorée détourée (posée sur la mèche, vacillement CSS + halo radial)
- `common_ui_coeur-plein.webp` / `common_ui_coeur-vide.webp` — Cœurs de patience royale
- `common_perso_rat-neutre.webp` / `common_perso_rat-indice.webp` — Compagnon rat (bulle d'indices)
- ✅ Bouffon, découpé de la fiche perso : `common_perso_bouffon-face|trois-quarts|profil|dos.webp` + portraits ronds `common_perso_bouffon-visage-surpris|narquois|determine.webp`
- ✅ Poses branchées : `salle2_perso_bouffon-fuite`, `salle2_perso_bouffon-cache`, `salle7_perso_bouffon-pirouette|objection|salut` (salle 7 : vu de dos, `common_perso_bouffon-dos` au repos)
- ❌ `salle4_perso_bouffon-marionnette` *(prompt dans `Téléchargements/Escape Game Bouffon/bouffon/bouffon-nano-banana/`)* — on ne voit pas le Bouffon en salles 1, 3, 5 et 6

### Polices (`public/assets/common/fonts/`)
- Police médiévale/parchemin (`.woff2`) — titres et documents
- Police sans-serif / serif très lisible (`.woff2`) — UI et textes longs

### Vidéos & cinématiques
- ✅ `common_video_intro.webm` — Cinématique d'introduction (après l'écran d'accueil, avant la salle 1)
- ✅ `common_video_generique.webm` — Générique de fin (accessible après la victoire en salle 7)

### Audio commun
- `common_music_theme.webm` / `.mp3` — Ambiance château (boucle douce)
- `common_sfx_cloche.webm` / `.mp3` — Cloche du banquet (temps écoulé avant salle 7)
- `common_sfx_page.webm` / `.mp3` — Ouverture / feuilletage du carnet
- `common_sfx_ramasser.webm` / `.mp3` — Ramassage d'objet ou preuve
- `common_sfx_rat.webm` / `.mp3` — Couinement du rat (indice)
- `common_sfx_erreur.webm` / `.mp3` — Retour d'erreur générique

---

## `public/assets/salle1/` — L'office de service
- `salle1_fond.webp` *(+ plans éventuels `salle1_fond_plan-avant.webp`)*
- `salle1_obj_rat-mort.webp`
- `salle1_obj_flacon.webp` / `salle1_obj_flacon_zoom.webp` *(poinçon croissant + III lisible)*
- `salle1_obj_epices-sol.webp`
- `salle1_obj_bon-leurre.webp` / `salle1_obj_bon-banquet.webp`
- `salle1_obj_torchon.webp`
- `salle1_obj_bocal-1.webp` … `salle1_obj_bocal-6.webp` *(six couvercles/symboles distincts)*
- `salle1_obj_coffret.webp` / `salle1_obj_cadenas-bagues.webp`
- `salle1_obj_tige.webp` / `salle1_obj_crochet.webp` / `salle1_obj_tige-crochet.webp`
- `salle1_obj_seau-cuivre.webp`
- `salle1_obj_cle-couloir.webp`
- `salle1_sfx_bougie.webm` / `.mp3` — Crépitement discret *(doublé par halo lumineux)*
- `salle1_sfx_fracas-seau.webm` / `.mp3` — Contact seau en cuivre *(doublé par secousse + flash)*
- `salle1_sfx_cadenas.webm` / `.mp3` — Déclic du cadenas

---

## `public/assets/salle2/` — La cuisine
- `salle2_fond.webp`
- `salle2_perso_chef-dos.webp` / `salle2_perso_chef-alerte.webp` / `salle2_perso_chef-face.webp` / `salle2_perso_chef-colere.webp`
- `salle2_perso_marmitons.webp`
- `salle2_obj_tonneau.webp`
- `salle2_obj_livre-recettes.webp` *(trois onglets : potage, tourte, hypocras)*
- `salle2_obj_table-conversion.webp` *(Ave, Pater, Miserere)*
- `salle2_obj_coffre-epices.webp`
- `salle2_obj_registre-reserve.webp` *(preuve)*
- `salle2_obj_plan-table.webp` *(cachet de cire rouge)*
- `salle2_sfx_sifflotement.webm` / `.mp3` — Sifflotement du chef *(doublé par oscillation de la toque)*
- `salle2_sfx_marmites.webm` / `.mp3` — Ambiance cuisine
- `salle2_sfx_colere.webm` / `.mp3` — Chef qui chasse le Bouffon

---

## `public/assets/salle3/` — La salle des armes
- `salle3_fond.webp`
- `salle3_obj_bouclier-lion.webp`
- `salle3_obj_bouclier-cerf.webp`
- `salle3_obj_bouclier-tour.webp`
- `salle3_obj_bouclier-corbeau.webp`
- `salle3_obj_bouclier-sanglier.webp`
- `salle3_obj_chaine-maillon.webp` / `salle3_obj_chaine-maillon_actif.webp`
- `salle3_obj_coffre-connetable.webp`
- `salle3_obj_heaume.webp` / `salle3_obj_ratelier.webp` / `salle3_obj_mannequin.webp` *(gags)*
- `salle3_obj_registre-rondes.webp` *(preuve)*
- `salle3_obj_cle-cachots.webp`
- `salle3_obj_manivelle.webp`
- `salle3_sfx_claquement.webm` / `.mp3` — Pivot d'un bouclier
- `salle3_sfx_fracas-gag.webm` / `.mp3` — Heaume / armes

---

## `public/assets/salle4/` — Les cachots
- `salle4_fond.webp`
- `salle4_perso_apothicaire-prostre.webp` / `salle4_perso_apothicaire-amuse.webp` / `salle4_perso_apothicaire-rieur.webp`
- `salle4_obj_registre-ecrou.webp`
- `salle4_obj_crane.webp` / `salle4_obj_chapeau-garde.webp` / `salle4_obj_marionnette.webp`
- `salle4_obj_schema-lunes.webp` *(phases de lune ↔ chiffres romains)*
- `salle4_obj_graffiti-leurre.webp` *(VII – II – IX)*
- `salle4_obj_billet.webp`
- `salle4_ui_roue-exterieure.webp` / `salle4_ui_roue-interieure.webp`
- `salle4_sfx_pas-garde.webm` / `.mp3` — Patrouille en haut de l'escalier *(doublé par onde/poussière/sous-titre)*
- `salle4_sfx_rire.webm` / `.mp3` — Rire de l'Apothicaire

---

## `public/assets/salle5/` — Les couloirs et le boyau
- `salle5_fond_galerie-arriere.webp` / `salle5_fond_galerie-avant.webp` *(parallaxe horizontale)*
- `salle5_obj_portrait-roi.webp` *(calice débordant + pupilles mobiles)*
- `salle5_obj_portrait-duc.webp` *(coupe vide, leurre)*
- `salle5_obj_portrait-reine.webp` *(anneau d'argent)*
- `salle5_obj_portrait-comtesse.webp` *(bague d'or, leurre)*
- `salle5_obj_portrait-prince.webp` *(épée dégainée)*
- `salle5_obj_engrenage.webp`
- `salle5_fond_boyau-couche1.webp` … `salle5_fond_boyau-couche3.webp` *(perspective CSS)*
- `salle5_obj_lambeau-bleu.webp` *(preuve)*
- `salle5_obj_livre-comptes.webp` *(couvert de poudre d'or, preuve)*
- `salle5_obj_tenture-barre.webp`, `salle5_obj_tenture-gauche.webp`, `salle5_obj_tenture-droite.webp` *(fond du boyau : barre + deux rideaux séparés ; le droit est le gauche en miroir. Remplace `salle5_obj_tenture.webp`)*
- `salle5_fx_poussiere-1..3.webp` *(nuages de poussière détourés : effondrement de la niche)*
- `salle5_fx_eclat-1..6.webp` *(éclats de pierre détourés qui tombent de la niche)*
- `salle5_obj_niche-effondree.webp` *(même cadrage que `salle5_ui_niche-mecanisme`, brèche transparente sur le boyau)*
- `salle5_sfx_frappe-plein.webm` / `.mp3`
- `salle5_sfx_frappe-creux.webm` / `.mp3` *(doublé par `salle5_fx_poussiere`)*
- `salle5_sfx_grincement.webm` / `.mp3` / `salle5_sfx_tremblement.webm` / `.mp3`

---

## `public/assets/salle6/` — Le cabinet du Chambellan
- `salle6_fond.webp`
- `salle6_obj_tenture.webp`
- `salle6_obj_decret.webp` *(daté 17/12, leurre)*
- `salle6_obj_registre-balance.webp` *(calque du bureau : trébuchet et pièces, ouvre le mini-jeu)*
- `salle6_obj_balance-socle.webp` / `salle6_obj_balance-fleau.webp` / `salle6_obj_balance-plateau-gauche.webp` / `salle6_obj_balance-plateau-droit.webp` *(trébuchet du mini-jeu)*
- `salle6_obj_coffret.webp` *(fermé, avec cadran)* / `salle6_obj_coffret-ouvert-fond.webp` / `salle6_obj_coffret-ouvert-devant.webp` *(ouvert, dessiné face à droite : retourné en CSS)*
- `salle6_ui_bureau.webp` / `salle6_ui_frise.webp` *(textures du panneau du mini-jeu, prélevées dans le fond)*
- `salle6_obj_sceau-or.webp` *(preuve)*
- `salle6_obj_flacon-2.webp` *(pièce à conviction, bonus)*
- `salle6_obj_ordre-requisition.webp` *(preuve)*
- `salle6_perso_chambellan-dos.svg` / `salle6_perso_chambellan-profil.svg` *(sortie animée, cape bleu roi déchirée ; vectorisés depuis le model sheet)*
  - Profil découpé pour la marche (même cadre 780×1980) : `salle6_perso_chambellan-profil-corps.svg` (sans jambes), `-profil-cuisse.svg` (pivot hanche 455,1292), `-profil-mollet.svg` (mollet + botte, pivot genou 455,1570). Le profil complet a été refait avec deux jambes distinctes.
- Dessinés en CSS, sans fichier : les 8 pièces, les 3 empreintes du coffret, la plaque `VII · IV · IX` et le cadran 0-9.
- `salle6_sfx_pieces.webm` / `.mp3` — Pièces tombant sur la balance *(à livrer)*

---

## `public/assets/salle7/` — La salle de banquet (finale)
- ✅ `salle7_fond.webp` *(salle vide, trône au fond)*
- ✅ `salle7_obj_tablee.webp` *(boîte % : x 12.65, y 50.39, w 74.71, h 35.16 ; la coupe centrale est peinte dans la nappe)*
- ✅ `salle7_obj_carafe.webp` *(boîte % : x 40.92, y 40.33, w 4.63, h 26.99 ; fumée incluse)*
- ✅ `salle7_perso_roi.webp` + `salle7_perso_roi-visage-joie|colere|etourdi.webp`
- ✅ `salle7_perso_connetable.webp` *(anneau de clé vide)* + `-visage-bougon|penaud.webp`
- ✅ `salle7_perso_echanson.webp` *(tache de vin sur la manche)* + `-visage-panique|soulage.webp`
- ♻️ Maître Queux : `salle2/salle2_perso_chef-surpris.webp` réutilisé
- ✅ `salle7_perso_chambellan.webp` *(de face, déchirure en bas à gauche de la cape)*
- ✅ `salle7_perso_chambellan-visage-sur|demasque.webp`
- ✅ `salle7_perso_bouffon-pirouette|objection|salut.webp` *(de dos)*
- ✅ `salle7_obj_coupe.webp`
- ✅ `salle7_fx_flaque-hypocras.webp` *(carafe renversée sur les dalles)*
- ✅ Fins : `salle7_fin_victoire.webp`, `salle7_fin_roi-effondre.webp`
- ❌ Fins : `salle7_fin_cachot.webp`, `salle7_fin_temps-ecoule.webp`
- ✅ Mini-jeu pirouette : `salle7_ui_jauge-cadre.webp` *(barre de bois dorée, fente vide ; la zone verte reste en CSS)* + `salle7_ui_jauge-curseur.webp` *(marotte de bouffon, pointe en bas)*
- Prompts Gemini de tous les ❌ salle 7 : `Téléchargements/salle7-nano-banana/` (hors dépôt)
- `salle7_fx_pirouette.webp` / `salle7_fx_arrestation.webp`
- `salle7_fond_fin-victoire.webp`
- `salle7_fond_fin-roi-effondre.webp` *(défaite pirouette)*
- `salle7_fond_fin-cachot.webp` *(défaite patience épuisée)*
- `salle7_fond_fin-temps.webp` *(défaite temps écoulé)*
- `salle7_music_banquet.webm` / `.mp3`
- `salle7_sfx_objection.webm` / `.mp3` / `salle7_sfx_carafe.webm` / `.mp3`
