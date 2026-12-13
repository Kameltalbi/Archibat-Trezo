# Migration FinBât — 13 décembre 2026

Migration terminée le 13 décembre 2026 à 08:49, heure de Tunis.
Site public : https://finbat.archibat.info — HTTPS 200, HTTP redirigé en 308.

- Architecture : Traefik HTTPS existant → Nginx privé `172.16.0.1:8088` →
  Next.js sous PM2 sur `127.0.0.1:3101`, utilisateur `finbat`.
- Version : `20261213T072104Z-f4b0194bb385`, Next.js 16.5.1, Node.js 22.24.0,
  PM2 7.1.4. Build Next.js : `nzBtvH2nmhbe6_nz-BayO`.
- Source locale incluse : corrections de lint dans trois composants, index
  Prisma aligné sur le SQL additif existant, scripts de déploiement et exploitation.
  Aucune règle financière modifiée, aucune nouvelle fonctionnalité, aucun push Git.
- Services Nginx, PM2 et Fail2ban actifs ; démarrage automatique configuré.
  L'ancien conteneur `deploy-app-1` est arrêté et conservé, avec ses images.
  Le conteneur PostgreSQL `deploy-db-1` est resté en service et sain, sans port publié.

## Données et sauvegardes

La base réelle est **`finbat_production`**, contrairement au nom `archibat_treso`
dans Compose. Cet écart a été corrigé avant la bascule. Les premières copies de
l'autre base sont conservées à part ; les sauvegardes actives visent désormais
la base effective, vérifiée automatiquement contre la configuration d'origine.

La sauvegarde réelle a été restaurée avec succès dans une base temporaire isolée
(25 tables). Aucun écrasement, reset, seed ou import de base locale n'a été effectué.
Le volume PostgreSQL existant est conservé.

Après migration, les effectifs et sommes numériques de toutes les tables
préexistantes correspondent aux relevés avant migration. L'empreinte du résumé
financier est identique avant/après :
`695617bfde756307efe25a933474c0d9e6e6cec37d0d3c2ac553d735011228fc`.

Sauvegarde réelle initiale :
`/opt/finbat-backups/actual-production-20261213T073739Z/database.dump`.
Sauvegardes actives : `/var/www/finbat/shared/backups/`, compressées, protégées
et vérifiées par SHA256. Rétention configurée : 7 jours distincts, 4 semaines,
3 mois ; l'historique se constituera progressivement. Sauvegarde quotidienne et
surveillance horaire du disque, des services et de la fraîcheur des sauvegardes
activées. Aucune destination distante FinBât ni alerte externe configurée.

## Sécurité et contrôles

SSH root et mots de passe désactivés après vérification du second accès
administrateur par clé ; UFW et Fail2ban actifs. Les ports des services existants
sont préservés, dont Easypanel 3000. Traefik et ses certificats existants sont
conservés ; aucune route d'un autre domaine n'a été modifiée.

L'application n'a ni sudo ni accès Docker. Le code et Node.js appartiennent à
root ; seuls les caches, journaux et répertoires persistants autorisés sont
inscriptibles par l'application. Le compte PostgreSQL d'exécution est distinct
du compte de migration et n'a pas de privilèges DDL.

Résultats : 46 tests réussis en environnement isolé lors de la préparation ;
lint sans erreur, 7 avertissements ; compilation et TypeScript réussis.
Nginx validé avant rechargement. Contrôles HTTPS des pages, sessions authentifiées,
API financières, permissions d'accès anonyme, manifeste, service worker et icône
réussis. Cookies CSRF Secure/HttpOnly/SameSite vérifiés. Les essais visuels PWA et
une connexion manuelle par mot de passe n'ont pas été réalisés.

L'audit npm initial signale 12 vulnérabilités transitives, dont 6 élevées, dans
les chaînes Prisma/ExcelJS notamment. Aucune mise à niveau majeure forcée.
Des mises à jour système, notamment Docker, restent à planifier en maintenance.
La charge du VPS reste élevée ; les journaux disponibles montrent surtout des
exports Docker longs et des OOM WordPress, sans prouver la cause de l'interruption
Docker évoquée. Aucune nouvelle construction Docker n'a été lancée dans cette mission.

## Durée et ressources

Finalisation après correction de la cible : **8 min 11 s** ; compilation complète
Next.js : environ 6 min 14 s. Préparation et diagnostic compris : environ 36 min,
sans arrêt de PostgreSQL ni arrêt programmé de l'application pendant la préparation.

| Ressource VPS | Avant, 07:13 UTC | Après, 07:49 UTC |
|---|---:|---:|
| CPU | 1 vCPU | 1 vCPU |
| Charge à 1 minute | 12,91 | 14,31 |
| RAM utilisée / 3915 MiB | 2361 MiB | 2223 MiB |
| RAM disponible | 1553 MiB | 1692 MiB |
| Swap utilisée / 2047 MiB | 1486 MiB | 1552 MiB |
| Disque utilisé | 36 GiB, 76 % | 38 GiB, 80 % |
| Disque disponible | 12 GiB | 9,7 GiB |

PM2 et l'application consomment ensemble environ 158 MiB au relevé final.
Ces mesures concernent un serveur partagé ; les variations globales ne sont pas
attribuables à FinBât seul.

## Commandes

Depuis le projet local :

```bash
./deploy.sh
./rollback.sh
```

Le retour arrière réactive une version PM2 précédente si disponible, sinon le
conteneur Docker conservé. Il ne restaure jamais la base. Les prochains
déploiements réutilisent les dépendances compatibles et le cache de compilation,
sans construction, export ou transfert d'image Docker applicative.

Voir [les consignes d'exploitation](native/README.md).
