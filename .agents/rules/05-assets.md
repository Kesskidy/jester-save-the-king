---
trigger: model_decision
description: "À lire pour ajouter, nommer, charger ou remplacer une image, un son ou une police"
---

# Assets (contrat Web ↔ Mul)

## Où
- `public/assets/salleN/` pour une salle, `public/assets/common/` pour ce qui est partagé.
- **Inventaire complet des fichiers attendus par salle** : voir `docs/assets-manifest.md`.

## Nommage
`salleN_type_nom[_etat].ext`, en minuscules, sans accent ni espace :
- `salle3_fond.webp`, `salle3_obj_bouclier-lion.webp`, `salle3_obj_bouclier-lion_hover.webp`
- `salle2_sfx_tonneau.webm` + `.mp3`, `common_ui_carnet.webp`, `common_music_theme.webm`

Types : `fond`, `obj`, `perso`, `ui`, `sfx`, `music`, `fx` (particules, poussière).

## Placeholders
- Tant que l'asset Mul n'existe pas, utiliser un placeholder **avec le nom final** (rectangle coloré + texte), pour que le remplacement se fasse sans toucher au code.
- `src/engine/assets.ts` centralise les chemins : `asset('salle3/salle3_fond.webp')` → préfixe `import.meta.env.BASE_URL`.

## Formats
- Fonds : WebP 1920×1080. Objets : WebP avec transparence. Pas de PNG > 500 Ko.
- Sons : `.webm` (Opus) + `.mp3`.
- Polices : woff2 dans `public/assets/common/fonts/`, `font-display: swap`. Une police « parchemin/médiévale » pour les documents, une police lisible pour l'UI.
