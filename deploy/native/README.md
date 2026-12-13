# Exploitation FinBât

Depuis le projet local :

```bash
./deploy.sh
./rollback.sh
```

Le déploiement utilise `finbatadmin@189.105.39.197` et la clé locale
`~/.ssh/hostinger_kvm1` (modifiable avec `FINBAT_SSH_KEY`). Le dépôt n'est jamais
poussé automatiquement. Les modifications locales sont synchronisées en excluant
les secrets, Git, les dépendances locales et les compilations locales.

Architecture : HTTPS Traefik existant → Nginx privé `172.16.0.1:8088` →
Node.js/PM2 `127.0.0.1:3101` ou `3102`. Les autres domaines restent sur leurs
routes existantes. PostgreSQL reste dans `deploy-db-1`, sans port publié.

La base effective est `finbat_production`, issue de la configuration de
l'application existante. Le nom `archibat_treso` du fichier Compose ne correspond
pas à la base effective : ne pas l'utiliser pour une sauvegarde ou une migration
de production. Les scripts vérifient la cible avant toute opération.

Les versions sont préparées dans `/var/www/finbat/releases/`; `current` désigne
la version active et `previous` la précédente. Trois versions opérationnelles
sont conservées à mesure des déploiements. Une première migration ne crée pas
artificiellement trois versions historiques.

`finbatbuild` compile sans sudo ni accès Docker. `finbat` exécute PM2 sans sudo,
sans Docker, sans droit d'écriture sur le code. Les deux caches Next.js autorisés
sont `.next/cache` et `.next/server/route-cache`. Les journaux applicatifs sont
dans `shared/logs`. Le cache de compilation est `/var/cache/finbat-build`.

`shared/runtime.env` est lisible uniquement par root et le groupe finbat.
Le compte PostgreSQL d'exécution a les droits DML nécessaires, sans droits DDL,
sans privilèges de création de base ou de rôle. La migration utilise le compte
administrateur du conteneur via les scripts privilégiés, séparément du runtime.

Une dépendance est réutilisée seulement si le verrouillage npm et Node.js sont
identiques. Les migrations automatiques sont limitées au SQL additif revu et à
son empreinte. Une nouvelle migration ou une dérive de schéma arrête le processus
pour une revue de compatibilité ; aucun reset, seed ou `db push` n'est exécuté.

Le retour arrière ne restaure jamais la base. Il réactive la précédente version
compatible, ou l'ancien conteneur conservé si aucune précédente version PM2
n'existe encore. `./rollback.sh --docker` force ce dernier choix. Les images
Docker existantes sont conservées.

Les sauvegardes compressées et leurs SHA256 sont sous `shared/backups`, protégées
par root : 7 jours distincts, 4 semaines, 3 mois et 10 instantanés de déploiement.
La rétention se constitue progressivement. Les copies prises avant correction de
la cible sont identifiées séparément et ne servent pas aux sauvegardes actives.
Aucun export de la base locale n'est utilisé.

Les timers `finbat-backup.timer` et `finbat-health.timer` assurent sauvegardes et
contrôles de disque, de service et de fraîcheur des sauvegardes. Les échecs sont
visibles avec `systemctl --failed` et dans le journal système ; aucune alerte
externe ni destination distante FinBât n'est configurée par ces scripts.

Administration par clé :

```bash
ssh -i ~/.ssh/hostinger_kvm1 finbatadmin@189.105.39.197
sudo systemctl status finbat-pm2 nginx finbat-backup.timer finbat-health.timer
sudo journalctl -u finbat-pm2 -u finbat-backup.service -u finbat-health.service
sudo ls /var/log/finbat-deploy
```

SSH root et les mots de passe sont désactivés. Le compte administrateur par clé a
été testé avant cette modification. Le port Easypanel 3000 reste accessible comme
avant afin de préserver son accès. UFW ne remplace pas le filtrage des ports
publiés par Docker ; FinBât et PostgreSQL ne publient aucun port applicatif public.

Les tests de lecture signent une session de cinq minutes sans l'afficher ni la
stocker. Ils ne remplacent pas un essai manuel de connexion par mot de passe ou
une vérification visuelle des interactions PWA dans un navigateur.
