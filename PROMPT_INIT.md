# Prompt d'initialisation (à coller dans Antigravity, mode Planning)

> Avant de coller : copie dans un dossier vide (qui deviendra ton dépôt) les fichiers du pack :
> `AGENTS.md`, `CLAUDE.md`, `.agents/`, `.claude/`, `.github/`, `docs/`.
> Remplis `docs/game-design.md` avec ton GDD complet. Ouvre ce dossier dans Antigravity, puis colle le texte ci-dessous.

---

Tu es le lead dev d'un escape game web en 2 jours (projet BUT3 MMI). Lis d'abord `AGENTS.md`, toutes les règles de `.agents/rules/` et `docs/game-design.md`. Respecte-les strictement.

**Objectif de cette tâche : initialiser le projet et livrer un moteur jouable avec les 7 salles en placeholder.** Pas de vrai contenu graphique ; les assets arriveront plus tard.

Commence par un plan d'implémentation (artifact) que je valide, puis exécute-le étape par étape.

## Étape 1 : scaffolding
- Vérifie `node -v` (≥ 22 attendu ; sinon arrête-toi et dis-le moi).
- Le dossier contient déjà des fichiers de configuration : crée le projet Vite **dans le dossier courant**, sans les écraser (`npm create vite@latest . -- --template vanilla-ts`, ou génère les fichiers à la main si la commande refuse un dossier non vide). Supprime le contenu de démo (compteur, logos).
- Installe : `animejs` (v4), `howler`, et en dev : `typescript`, `vitest`, `@types/howler`. Rien d'autre.
- Scripts npm : `dev`, `build` (`tsc --noEmit && vite build`), `preview`, `test` (`vitest run`), `test:watch`.
- `tsconfig.json` en `strict`, avec `noUncheckedIndexedAccess`.
- `vite.config.ts` avec `base: './'` et la config Vitest (`environment: 'node'` pour `src/puzzles`).
- `.gitignore` (node_modules, dist, .DS_Store). **Ne mets pas `.agents/` dans le .gitignore.**
- `git init`, branche `main`.

## Étape 2 : moteur (`src/engine/`)
- `types.ts` : `RoomId` (`'room1'`…`'room7'`), `ItemId` (consommables), `EvidenceId` (preuves non consommables), `NotebookEntryId`, `Hotspot`, `RoomModule`, `GameContext`, `GameState`.
- `state.ts` : store (get/set/subscribe) persistant dans `localStorage` (clé `escape-chateau-v1`), avec `reset()`, gestion séparée de `inventory` / `evidence` / `notebook`, `hearts` (3 ou 2 si cloche), `bellRang`, `hintsUsed`, `errorsCount`.
- `scenes.ts` : chargement des salles en `import()` dynamique, transition animée (fondu / volet) avec Anime.js v4, `unmount()` de la salle précédente, préchargement de la suivante. Retour possible vers une salle déjà visitée.
- `hotspots.ts` : rend des `<button>` positionnés en % sur une scène 16:9, `aria-label`, `requires` (objet nécessaire), `once`.
- `inventory.ts` : ajouter, sélectionner, assembler, utiliser (consomme l'objet avec une animation) ; gestion distincte des preuves (jamais consommées avant la salle 7).
- `notebook.ts` : carnet du Bouffon (documents, notes, preuves consultables à tout moment).
- `timer.ts` : chrono configurable (défaut 25 min) affiché en **bougie qui fond** (CSS), `penalize(seconds)`, cloche si temps écoulé avant salle 7 (2 cœurs au lieu de 3), défaite si temps écoulé pendant le verdict, calcul du rang final (*Bouffon du Roi* / *Fou de la cour* / *Fou tout court*).
- `hints.ts` : indices du rat, 3 paliers par énigme : palier 1 gratuit (`0 s`), palier 2 (`−20 s`), palier 3 (`−40 s`).
- `audio.ts` : Howler, déverrouillé par l'écran « Entrer », bouton muet persistant, helper `play(id, { subtitle })` qui affiche toujours un sous-titre/indice visuel.
- `motion.ts` : lit `prefers-reduced-motion` et expose des durées adaptées.
- `assets.ts` : `asset(path)` qui préfixe `import.meta.env.BASE_URL`.
- `debug.ts` : `?salle=N` (saute à la salle N avec l'inventaire, les preuves et les notes définis dans `.agents/rules/04-salles-et-enigmes.md`) et `?debug=1` (contours des hotspots).

## Étape 3 : UI (`src/ui/`)
- Écran d'accueil (titre, bouton « Entrer dans le château »).
- HUD : bougie-chrono, inventaire, bouton carnet, bouton rat (indice), bouton muet.
- Bulle de dialogue du rat, modale de document (parchemin zoomable), écran de fin avec le titre obtenu.
- `src/styles/tokens.css` : palette médiévale (bois sombre, or, parchemin, rouge sang), typographies avec fallback.

## Étape 4 : salles placeholder (`src/rooms/room1-office` … `room7-finale`)
Pour chaque salle : `index.ts` (RoomModule), `data.ts`, `style.css`. Fond coloré différent + nom de la salle + 2 ou 3 hotspots factices nommés d'après le GDD + un bouton « Énigme résolue (debug) » qui ouvre la salle suivante. La salle 7 mène à l'écran de fin.

## Étape 5 : logique d'énigmes testée (`src/puzzles/`)
- `seating.ts` : `checkSeating(order)` renvoie `{ solved, correctCount }` ; et `solveSeating()` qui brute-force toutes les permutations (5 blasons, 4 places) et prouve que la seule solution est **Tour, Lion, Cerf, Corbeau**. Test Vitest de l'unicité.
- `caesar.ts` : `caesarEncode/Decode(text, shift)` en gardant accents, espaces et ponctuation. Tests avec un décalage de 3 sur le billet du GDD (`FRXSH SOHLQH, EDJXH DUJHQW, HSHH QXH` → `COUPE PLEINE, BAGUE ARGENT, EPEE NUE`).
- `audit.ts` : `auditGaps(entries, receipts)` qui ignore les quittances pièges (mauvaise semaine / mauvais sceau) et renvoie les écarts non nuls ; test avec les chiffres du GDD : écarts `[7, 4, 9]`, la ligne à 0 (solde des gardes) n'est pas retenue.
- `cooking.ts` : conversion des unités médiévales (`Ave = 30 s`, `Pater = 1 min`, `Miserere = 4 min`) en secondes et tri croissant/décroissant ; tests avec les étapes de l'hypocras (`3-8-5` en mode normal, `5-8-3` après échec).

## Étape 6 : déploiement
- `.github/workflows/deploy.yml` existe déjà : ne le modifie pas, vérifie seulement qu'il correspond aux scripts npm.
- `README.md` : lancer le projet, raccourcis `?salle=` / `?debug=`, conventions d'assets pour les Mul (résumé de `.agents/rules/05-assets.md`), activation de GitHub Pages (Settings → Pages → Source : GitHub Actions).
- Crée les dossiers `public/assets/common` et `public/assets/salle1` à `salle7` avec un `.gitkeep`.

## Critères de fin (vérifie-les toi-même avant de rendre la main)
- `npm run test` et `npm run build` passent sans erreur.
- Dans le navigateur : accueil → salle 1 → … → salle 7 → écran de fin, sans erreur console.
- `?salle=4&debug=1` fonctionne ; recharger la page reprend la partie ; le bouton muet marche.
- Aucun import `anime from 'animejs'` (syntaxe v3) dans le code.
- Premier commit : `init: moteur + salles placeholder`.

Termine par un résumé : arborescence créée, commandes, ce que chaque membre de l'équipe peut maintenant prendre en charge (une salle par personne via le workflow `/nouvelle-salle`).