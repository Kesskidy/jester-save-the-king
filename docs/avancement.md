# Tableau de bord d'avancement — Le Bouffon et le banquet empoisonné

> Dernière mise à jour : **15/12/2026** (branche `lab/mecaniques`).
> Références : [docs/game-design.md](./game-design.md) · [docs/assets-manifest.md](./assets-manifest.md) · [docs/jalons.md](./jalons.md) · [SAE_Escape_game_-_Inventaire_des_assets.md](../SAE_Escape_game_-_Inventaire_des_assets.md).

---

## 1. Vue d'ensemble par salle

| Salle | Logique pure (`src/puzzles/`) | Scène / Lab (`src/lab/`) | Assets visuels (`public/assets/`) | Audio | Statut global |
|---|---|---|---|---|---|
| **Salle 1 — Office** | ✅ `padlock.ts` (5 tests) | ✅ `office-s1.ts` jouable | 🟡 31 fichiers présents *(manque rat mort, seau, dessous flacon, épices sol)* | ❌ 0/3 | 🟢 Très avancée |
| **Salle 2 — Cuisine** | ✅ `cooking.ts` + `stealth.ts` (5 tests) | ✅ `kitchen-s2.ts` jouable (4 vidéos VP9 alpha, livre/affiche/cadenas RP, coffre ouvert + 2 objets) | ✅ 20 fichiers présents *(100% visuel + audio chef)* | 🟡 Audio chef intégré | 🟢 Complète |
| **Salle 3 — Armes** | ✅ `seating.ts` (2 tests) | ✅ `chains-s3.ts` jouable (chaînes Verlet, blasons, gags, levier, boule/note, coffre ouvert + 3 objets) | ✅ 19 fichiers présents *(100% visuel complet)* | ❌ 0/2 | 🟢 Complète (hors audio) |
| **Salle 4 — Cachots** | ✅ `caesar.ts` + oscillation (4 tests) | ✅ `cell-s4.ts` habillée (fond, barreaux, registre, 3 poses Apothicaire, crâne, chapeau, marionnette) | ✅ 9 fichiers présents *(100% vue globale complète)* | ❌ 0/4 | 🟢 Très avancée (chiffrement à enrichir) |
| **Salle 5 — Couloirs & Boyau** | ✅ `portraits.ts` (3 tests) + manivelle (`interactions.ts`) | ✅ `crank-tunnel-s5.ts` jouable (galerie parallaxe, 5 portraits, niche + manivelle sortant du sac, boyau 3D, 2 preuves, tenture) | ✅ 13 fichiers présents *(100% visuel complet)* | ❌ 0/5 | 🟢 Complète (hors audio) |
| **Salle 6 — Cabinet** | ✅ `audit.ts` (1 test) | 🟡 Wireframe `balance-s6.ts` | ❌ 0 fichier dans le repo *(prompts générés sauf Chambellan)* | ❌ 0/2 | 🟠 Prototype prêt, assets à poser |
| **Salle 7 — Banquet (Finale)** | 🟡 Jauge pirouette en lab *(reste `verdict.ts`)* | 🟡 Wireframe pirouette `stealth-reflex-s2-s7.ts` | ❌ 0 fichier dans le repo *(à déposer/convertir)* | ❌ 0/6 | 🔴 À assembler |

---

## 2. Moteur commun & UI (`src/engine/` & `src/ui/`)

### ✅ Déjà faits et testés (`27/27` tests Vitest, `npm run build` OK)
- `src/engine/types.ts` — unions littérales (`RoomId`, `ItemId`, `EvidenceId`, `NotebookEntryId`, `ShieldId`)
- `src/engine/state.ts` — store persistant `localStorage` (`escape-chateau-v1`), séparation `inventory` / `evidence` / `notebook`
- `src/engine/assets.ts` — helper `asset()` compatible GitHub Pages (`import.meta.env.BASE_URL`)
- `src/engine/motion.ts` — support `prefers-reduced-motion`
- `src/engine/drag.ts` — drag & drop unifié Pointer Events
- `src/engine/chain.ts` — physique Verlet rigide + maillons face/profil + chute/rétraction
- `src/engine/interactions.ts` — trackers purs d'oscillation (S4) et d'angle cumulé (S5)

### ❌ Reste à faire pour boucler le jeu de bout en bout
- [ ] `src/engine/scenes.ts` — enchaînement des 7 salles (`goTo`, transitions Anime.js v4, retour arrière, préchargement)
- [ ] `src/engine/debug.ts` — raccourcis `?salle=N` et `?debug=1`
- [ ] `src/engine/timer.ts` — chrono bougie 25 min, cloche à 0 (2 cœurs au lieu de 3), calcul du rang final
- [ ] `src/engine/hints.ts` — système d'indices du rat (3 paliers : `0 s` / `−20 s` / `−40 s`)
- [ ] `src/engine/audio.ts` — lecteur Howler.js + bouton muet persistant + sous-titres visuels
- [ ] `src/ui/` — écran d'accueil (« Entrer dans le château »), HUD permanent (bougie, inventaire, carnet, rat, muet), écrans de victoire et 3 défaites
- [ ] `src/puzzles/verdict.ts` + tests — logique de la confrontation finale (Salle 7 : disculper les 3 innocents puis 3 preuves sur le Chambellan + bonus flacons jumeaux)

---

## 3. Reste à faire côté assets (`public/assets/`)

### Priorité 1 — Déposer & convertir en WebP les assets déjà générés
- [ ] **Salle 1** : déposer `rat mort` (déjà dessiné) + `seau en cuivre` + `dessous du flacon (☽ III)`.
- [x] **Salle 3** : les **3 objets dans `[data-slot="chest-loot"]`** (Manivelle, Clé des cachots, Registre des rondes) + boule & papier froissé sont convertis en WebP et intégrés.
- [x] **Salle 4** : fond cachots, barreaux, registre d’écrou, Apothicaire (3 poses), crâne, chapeau et marionnette convertis en WebP et branchés dans `cell-s4.ts`.
- [x] **Salle 5** : galerie parallaxe + piliers, 5 portraits, engrenage, arche boyau 3D, fond boyau, tenture, lambeau bleu et livre de comptes convertis en WebP et intégrés.
- [ ] **Salle 6** : déposer fond cabinet (+ coffret/décret), bureau vu de dessus, balance (3 pièces) + pièce d'or, 5 sceaux fournisseurs, sceau du Chambellan taché d'or.

### Priorité 2 — Dernières générations manquantes
- [ ] **Chambellan** (fiche perso + pose de dos cape déchirée pour S6 + pose de face/démasqué pour S7).
- [ ] **Salle 7** : fond banquet + tablée + carafe, sprites **Roi** (toast/colère/effondré), **Connétable** (face), **Grand Échanson** (face), **Maître Queux** (face/colère), **Bouffon** (dialogues + pirouette).
- [ ] **`common/`** : **Rat compagnon** (bulle d'indices), icônes HUD (carnet, bougie, cœurs) si pas faits en CSS/SVG.

### Priorité 3 — Audio (32 sons listés, 0 présent)
- [ ] **Minimum viable (8 sons prioritaires)** : musique ambiance château, ramasser objet, réussite/déclic, erreur, cloche chrono, fracas (seau/heaume), sifflotement chef, rire Apothicaire / coupable démasqué. *(Chaque son a déjà ou doit avoir son équivalent visuel.)*
