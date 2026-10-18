# Règles de travail

Ces règles s'appliquent à toute session sur ce dépôt et à tout sous-agent. Les inclure dans le brief d'un sous-agent.

## Worktree et pull request

- Toute modification du dépôt se fait dans un worktree dédié, sur une branche de travail. Préfixe des branches : `codex/`.
- Préserver la branche présente à l'ouverture de la session.
- Une session = une PR. Nouveau sujet → nouvelle session.
- Livrer la PR avec des commits unitaires, chacun correspondant à un changement cohérent.

## Aucun son sur ce poste

- Les commandes et les pages ouvertes par l'agent doivent rester silencieuses. Aucun lecteur audio ou vidéo sonore dans le navigateur intégré, y compris les formations SCORM/Storyline.
- Exercer une page sonore avec Chrome headless lancé avec `--mute-audio`, piloté par CDP.
- Contrôle : `pmset -g assertions | grep 'Playing audio'` doit rester vide. Si une ligne nomme Codex, fermer l'onglet du navigateur intégré qui joue avant toute autre action ; le fermer, sans tenter de le remplacer par `about:blank`.

## Repères du dépôt

- Lire les scripts des `package.json` pour les commandes disponibles. Le monorepo utilise pnpm ; installer avec le lockfile figé.
- Les DTO et types d'API communs vivent dans `packages/shared/src`. Lorsqu'ils changent, vérifier ensemble le backend et le frontend.
- Pour le backend, suivre les dépendances autorisées dans `apps/backend/dependency-cruiser.js`. Les échanges entre modules passent par leurs services d'application ou leurs ports.
- Pour un changement Prisma, ajouter une migration SQL dans `apps/backend/src/libs/database/prisma/migrations` et régénérer le client. La commande `prisma:generate` ne modifie pas la base ; les commandes de migration ciblent une base réelle.
- Pour un changement des réservations, vérifier les demandes manuelles, la création par un responsable et l'attribution automatique. Les packs archivés sont exclus des nouvelles réservations et du planning à partir d'aujourd'hui ; leurs réservations passées restent visibles au planning, dans « Mes demandes » et dans le carnet de vol « Infos packs ».

## Vérification avant la PR

1. Exécuter les tests backend concernés puis la suite backend.
2. Vérifier le lint et les dépendances des modules ; distinguer les erreurs existantes des régressions.
3. Compiler les applications concernées. Construire le package partagé avant le frontend si ses DTO ont changé.
4. Dans la PR, indiquer les vérifications exécutées et les limitations restantes.
