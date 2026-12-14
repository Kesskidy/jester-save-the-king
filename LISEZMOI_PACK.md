# Pack de démarrage : escape game BUT3

## Contenu
| Fichier | Lu par | Rôle |
|---|---|---|
| `PROMPT_INIT.md` | toi | Prompt à coller dans Antigravity pour tout installer |
| `AGENTS.md` | Antigravity (toujours actif), Cursor, Codex… | Règles principales du projet |
| `CLAUDE.md` | Claude Code | Importe `AGENTS.md` et les règles (pas de doublon) |
| `.agents/rules/*.md` | Antigravity | Règles thématiques (TypeScript, Anime.js v4, perfs, salles, assets, Git, déploiement) |
| `.agents/workflows/*.md` | Antigravity | Commandes `/nouvelle-salle`, `/verifier`, `/deployer` |
| `.claude/commands/*.md` | Claude Code | Les mêmes commandes pour Claude |
| `.github/workflows/deploy.yml` | GitHub | Test + build + publication sur GitHub Pages à chaque push sur `main` |
| `docs/game-design.md` | tous les agents | GDD complet (*Le Bouffon et le banquet empoisonné*) + points à trancher (§7) |
| `docs/assets-manifest.md` | Web + Mul + agents | Inventaire complet et nommage normalisé des assets par salle |

## Démarrage (10 minutes)
1. Crée un dossier vide `escape-chateau/` et copie-y tout le pack (garde les dossiers cachés `.agents`, `.claude`, `.github`).
2. Colle ton document de game design dans `docs/game-design.md` et tranche les 3 décisions ouvertes.
3. Ouvre le dossier dans Antigravity, mode **Planning**, colle le contenu de `PROMPT_INIT.md` (à partir de « Tu es le lead dev… »).
4. Valide le plan proposé, laisse l'agent exécuter, puis vérifie les critères de fin.
5. Crée le dépôt GitHub (public), pousse `main`, puis Settings → Pages → Source : **GitHub Actions**.
6. Ensuite : une personne = une salle = une branche, avec `/nouvelle-salle N`.

Astuce : dans Antigravity, Customizations → Rules doit lister les 7 règles. Si une règle n'apparaît pas, vérifie que son `trigger:` est bien écrit (une valeur inconnue la fait ignorer).
