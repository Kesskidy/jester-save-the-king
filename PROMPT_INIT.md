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
- `types.ts` : `RoomId` (`'room1'`…`'room7'`), `ItemId` (union littérale), `Hotspot`, `RoomModule`, `GameContext`, `GameState`.
- `state.ts` : store (get/set/subscribe) persistant dans `localStorage` (clé `escape-chateau-v1`), avec `reset()`.
- `scenes.ts` : chargement des salles en `import()` dynamique, transition animée (fondu / volet) avec Anime.js v4, `unmount()` de la salle précédente, préchargement de la suivante. Retour possible vers une salle déjà visitée.
- `hotspots.ts` : rend des `<button>` positionnés en % sur une scène 16:9, `aria-label`, `requires` (objet nécessaire), `once`.
- `inventory.ts` : ajouter, sélectionner, utiliser (consomme l'objet avec une animation).
- `notebook.ts` : carnet des documents lus.
- `timer.ts` : chrono configurable (défaut 25 min) affiché en **bougie qui fond** (CSS), `penalize(seconds)`, calcul du titre final (Bouffon du Roi / Fou de la cour / Fou tout court).
- `hints.ts` : indices du rat, 3 niveaux par énigme, coût en temps croissant.
- `audio.ts` : Howler, déverrouillé par l'écran « Entrer », bouton muet persistant, helper `play(id, { subtitle })` qui affiche toujours un sous-titre/indice visuel.
- `motion.ts` : lit `prefers-reduced-motion` et expose des durées adaptées.
- `assets.ts` : `asset(path)` qui préfixe `import.meta.env.BASE_URL`.
- `debug.ts` : `?salle=N` (saute à la salle N avec l'inventaire et les drapeaux attendus) et `?debug=1` (contours des hotspots).

## Étape 3 : UI (`src/ui/`)
- Écran d'accueil (titre, bouton « Entrer dans le château »).
- HUD : bougie-chrono, inventaire, bouton carnet, bouton rat (indice), bouton muet.
- Bulle de dialogue du rat, modale de document (parchemin zoomable), écran de fin avec le titre obtenu.
- `src/styles/tokens.css` : palette médiévale (bois sombre, or, parchemin, rouge sang), typographies avec fallback.

## Étape 4 : salles placeholder (`src/rooms/room1-office` … `room7-finale`)
Pour chaque salle : `index.ts` (RoomModule), `data.ts`, `style.css`. Fond coloré différent + nom de la salle + 2 ou 3 hotspots factices nommés d'après le GDD + un bouton « Énigme résolue (debug) » qui ouvre la salle suivante. La salle 7 mène à l'écran de fin.

## Étape 5 : logique d'énigmes testée (`src/puzzles/`)
- `seating.ts` : `checkSeating(order)` renvoie `{ solved, correctCount }` ; et `solveSeating()` qui brute-force toutes les permutations (5 blasons, 4 places) et prouve que la seule solution est **Tour, Lion, Cerf, Corbeau**. Test Vitest de l'unicité.
- `caesar.ts` : `caesarEncode/Decode(text, shift)` en gardant accents, espaces et ponctuation. Tests avec un décalage de 3.
- `audit.ts` : `auditGaps(entries, receipts)` qui ignore les quittances d'une autre semaine et renvoie les écarts ; test : écarts `[7, 4, 9]`, la ligne à 0 n'est pas retenue.
- `cooking.ts` : conversion des unités médiévales en secondes et tri ; test avec des données d'exemple (à remplacer par celles du GDD).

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