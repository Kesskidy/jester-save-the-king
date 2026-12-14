---
trigger: always_on
description: "Travail en équipe, Git, périmètre des modifications"
---

# Git et travail en équipe

- Branche `main` = toujours jouable et déployée. Une branche par salle : `salle-3-armes`, ou par système : `engine-hints`.
- Commits courts au format : `salle3: chaînes indiquant les boucliers bien placés`, `engine: chrono bougie`.
- **Périmètre** : ne modifier que les fichiers liés à la tâche. Toucher `src/engine/` ou un type partagé seulement si c'est indispensable, et le signaler dans le résumé final.
- Ne jamais lancer `git push --force`, ne jamais supprimer de branche, ne jamais modifier `.github/workflows/` sans demande explicite.
- Ne jamais ajouter de dépendance npm sans accord humain.
- En fin de tâche, toujours résumer : fichiers modifiés, comment tester (`?salle=N`), ce qui reste à faire.
