# AGENTS.md : Escape game « Le Bouffon et le banquet empoisonné » (BUT3 MMI)

> Source de vérité pour tous les agents (Antigravity, Claude Code, Cursor…).
> Le game design complet est dans `docs/game-design.md` : **le lire avant toute tâche sur une salle**.

## Le projet en bref
- Site web façon escape game, en 2D (illusion de 3D possible), dans un château médiéval.
- 7 salles enchaînées : Office → Cuisine → Salle des armes → Cachots → Couloirs & boyau → Cabinet du Chambellan → Salle de banquet (finale).
- Public : adultes, tout public (humour satirique, aucune violence graphique). Durée cible : 20 à 25 minutes réelles (chrono bougie de 25 min).
- Projet de 2 jours en équipe (Web + Mul), codé avec l'IA. **La priorité : un jeu jouable de bout en bout, puis le polish.** Ordre conseillé de dev des salles : `1 → 3 → 4 → 5 → 6 → 2 → 7` (cuisine et finale en dernier).
- Hébergement : GitHub Pages (site statique), déployé par GitHub Actions.

## Stack (ne pas en sortir sans validation humaine)
| Rôle | Choix |
|---|---|
| Build | Vite (dernière version stable), template `vanilla-ts` |
| Langage | TypeScript **strict** |
| Rendu | DOM + CSS (image de fond + zones cliquables). Canvas 2D **uniquement** pour les mini-jeux |
| Animations | **Anime.js v4** (`import { animate, createTimeline, stagger } from 'animejs'`) |
| Son | Howler.js |
| État | Store maison (`src/engine/state.ts`) + `localStorage` |
| Tests | Vitest, sur la logique pure (`src/puzzles/`) |
| Node | 22 LTS ou plus récent (Vite exige ≥ 20.19 ou ≥ 22.12) |

**Interdits** : React, Vue, Next, Svelte, Three.js, Phaser, Pixi, jQuery, Tailwind, GSAP. Aucune nouvelle dépendance sans accord humain explicite.

## Arborescence
```
src/
  main.ts            # point d'entrée : écran « Entrer », déverrouillage audio, boot du moteur
  engine/            # scenes.ts, state.ts, inventory.ts, notebook.ts, hints.ts, timer.ts, audio.ts, debug.ts
  rooms/             # room1-office/ … room7-finale/ (index.ts + data.ts + style.css)
  puzzles/           # logique pure, sans DOM, testée (*.test.ts à côté)
  ui/                # HUD, inventaire, carnet, bulle du rat, écrans de fin
  styles/            # tokens.css (variables), base.css
public/assets/
  common/            # UI, curseurs, polices, sons communs
  salle1/ … salle7/  # images WebP, sons, sprites de chaque salle
docs/
  game-design.md      # le GDD complet (source de vérité du contenu)
  assets-manifest.md  # liste et nommage des assets attendus (contrat Web ↔ Mul)
```

## Commandes
- `npm run dev` : serveur local
- `npm run build` : `tsc --noEmit` + build Vite
- `npm run test` : Vitest
- `npm run preview` : tester le build (vérifier les chemins d'assets)
- Raccourci de test : `?salle=N` ouvre directement la salle N avec l'inventaire attendu à ce stade. `?debug=1` affiche les zones cliquables.

## Règles d'or
1. **Une salle = un dossier** dans `src/rooms/`. Ne jamais toucher la salle d'un autre sans le dire.
2. Toute logique d'énigme (vérifier une réponse, résoudre, déchiffrer) va dans `src/puzzles/` en **fonctions pures** avec un test Vitest.
3. Le contenu (textes, positions des zones, solutions) va dans `data.ts`, pas dans le code de rendu.
4. **Chaque objet consommable n'est utilisé qu'une fois** (retiré de l'inventaire après usage). Les **documents** se consultent dans le carnet ; les **preuves** ne sont jamais consommées par une énigme et servent uniquement au verdict final (salle 7).
5. **Chaque indice sonore a un équivalent visuel** (le jury peut jouer sans son).
6. N'animer que `transform` et `opacity`. Respecter `prefers-reduced-motion`.
7. Événements **Pointer** (`pointerdown/move/up`) : souris et tactile unifiés.
8. Tous les chemins d'assets passent par `import.meta.env.BASE_URL` (sinon 404 sur GitHub Pages).
9. Textes du jeu en **français**, code et noms de variables en anglais.
10. Avant de dire « fini » : `npm run build` et `npm run test` passent, et la salle se joue de bout en bout via `?salle=N`.

Règles détaillées : `.agents/rules/`. Procédures : `.agents/workflows/`.
