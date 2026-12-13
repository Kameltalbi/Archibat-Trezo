# Archibat Treso

Application web interne de pilotage commercial et financier.

## Phase 1 livrée

- Nouvelle application Next.js indépendante.
- Architecture App Router, TypeScript strict et Tailwind CSS.
- Cinq écrans accessibles localement.
- Navigation latérale, barre supérieure et palette demandée.
- Schéma Prisma PostgreSQL pour les ventes, créances, dépenses, trésorerie et audit.
- RBAC serveur et configuration Auth.js.
- Calculs financiers préparés en millimes entiers.
- Tests Vitest des millimes et permissions.

## Prérequis

- Node.js 22 ou compatible.
- Docker Desktop.

## Lancement local

```bash
cd '/Volumes/Projets/Archibat Trezo/archibat-treso'
cp .env.example .env
docker compose up -d
npm install
npm run db:generate
npm run db:push
npm run dev
```

Ouvrir <http://localhost:3000>.

## Authentification locale de démonstration

- Email: `kameltalbi.tn@gmail.com`
- Mot de passe : défini sur le compte, il n’est pas stocké dans ce dépôt.

Ce compte est destiné uniquement au développement local.

L’initialisation du premier superadmin n’est acceptée que pour l’adresse placée dans la variable serveur `FINBAT_SUPERADMIN_EMAIL`. Cette variable n’est pas versionnée. Le rôle d’administrateur de l’entreprise reste indépendant du rôle superadmin.

## Scripts

```bash
npm run dev
npm run build
npm run lint
npm test
npm run db:generate
npm run db:push
npm run db:studio
```

## Architecture

- `src/app`: routes Next.js et API.
- `src/components`: shell, en-têtes et composants visuels.
- `src/lib`: permissions, moteur millimes et accès aux données.
- `prisma/schema.prisma`: modèle relationnel PostgreSQL.
- `src/auth.ts`: authentification et données de session.

## Sauvegarde locale

PostgreSQL est isolé dans Docker Compose et ses données sont conservées dans le volume `archibat_treso_postgres`. Ne pas exposer le port PostgreSQL sur Internet.
