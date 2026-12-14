# CLAUDE.md

Ce projet partage ses consignes entre Antigravity et Claude Code.
La source de vérité est `AGENTS.md` et les règles de `.agents/rules/` : elles sont importées ci-dessous, ne les recopie pas ici.

@AGENTS.md
@.agents/rules/01-typescript-architecture.md
@.agents/rules/02-animejs-v4.md
@.agents/rules/03-performance-accessibilite.md
@.agents/rules/04-salles-et-enigmes.md
@.agents/rules/05-assets.md
@.agents/rules/06-git-equipe.md
@.agents/rules/07-deploiement.md

## Spécifique à Claude Code
- Commandes disponibles : `/nouvelle-salle`, `/verifier`, `/deployer` (dans `.claude/commands/`).
- Pour une tâche de plus de 3 fichiers, propose d'abord un plan court, puis exécute.
- Lis `docs/game-design.md` (section de la salle concernée) avant de coder une salle.
