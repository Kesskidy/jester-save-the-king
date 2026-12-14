---
trigger: always_on
description: "Fluidité, son, accessibilité"
---

# Performance et accessibilité

## Fluidité (60 fps visés)
- Animer seulement `transform` et `opacity`. `will-change` seulement pendant l'animation.
- Images : WebP, 1920 px de large maximum pour un fond, ≤ 300 Ko si possible. Les objets en sprites ou PNG/WebP détourés.
- Précharger les assets de la salle N+1 pendant la salle N (`engine/preload.ts`).
- Mini-jeux canvas : `requestAnimationFrame`, `devicePixelRatio` pris en compte, boucle arrêtée dans `unmount()`.
- Lumière de bougie / lampe : `radial-gradient` piloté par variables CSS (`--lx`, `--ly`) mises à jour sur `pointermove`, pas de canvas.
- Pas de fuite : tout listener, timer, animation ou son lancé dans une salle est stoppé dans `unmount()`.

## Son
- Les navigateurs bloquent l'audio avant un geste : écran d'accueil « Entrer dans le château » qui déverrouille Howler.
- Bouton muet permanent dans le HUD (état sauvegardé).
- **Tout indice sonore a un double visuel** (poussière, sous-titre, onde, tremblement). Le jeu doit être finissable sans son.
- Formats : `.webm` (Opus) + `.mp3` en secours, sons courts < 100 Ko.

## Accessibilité (raisonnable pour 2 jours)
- Hotspots = `<button>` avec `aria-label` (ou `role="button"` + `tabindex="0"`), activables au clavier.
- Contraste lisible pour les textes de documents (parchemins) : taille ≥ 18 px, zoom possible au clic.
- `prefers-reduced-motion` respecté.
- `touch-action: none` uniquement sur les zones de mini-jeu.
