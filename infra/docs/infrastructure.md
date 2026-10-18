# Biplace Booking Infrastructure

## Architecture

![Architecture](archi.png)

## Pré-requis

Pour lancer le projet, il te faut:

- `docker` avec le plugin compose (docker-compose est déprécié)
- `node` >=20.10.0 (cf. package.json)

## Comment déployer en staging/prod?

Pour déployer un environnement, tu peux lancer `pnpm deploy:(staging|prod)` depuis ton local. Cette commande va principalement:
- Build une image Docker avec le backend
- L'uploader au bon endroit sur le serveur
- La dézipper
- Relancer les conteneurs qui sont up (caddy+db+backend)

### Déployer en partage de connexion

Si le build réussit mais que le transfert reste sur `stalled` puis échoue avec
`ssh_packet_write_poll: ... Result too large`, teste l'envoi avec une seule requête
SFTP à la fois :

```bash
scp -X nrequests=1 .tmp/prod-biplace.tar.gz duck-tower:/srv/
```

Si ce transfert réussit, utilise le même réglage pour le déploiement complet :

```bash
SCP_NREQUESTS=1 pnpm deploy:prod
```

`SCP_NREQUESTS` s'applique aux transferts de l'archive et du fichier d'environnement,
en staging comme en prod. Sans cette variable, `scp` conserve son comportement
habituel. Réduire le nombre de requêtes simultanées peut ralentir les transferts.
L'option nécessite un client `scp` qui accepte `-X nrequests` ; voir la
[documentation OpenSSH](https://man.openbsd.org/scp.1#X).

## Crons spécifiques au projet

### Attribution automatique des packs

Tous les jours, toutes les 30mn, l'attribution automatique des packs est exécutée via `pnpm attribute`. Avant 20h, l'algo n'attribue des packs que pour J+0 à J+5. Après 20h, il regarde de J+1 à J+6.

Voici la config du cron:

```
    0,30 * * * * docker exec bb-staging-backend sh -c "cd apps/backend && pnpm attribute" >> /var/log/attribute.log 2>&1
    0,30 * * * * docker exec bb-prod-backend sh -c "cd apps/backend && pnpm attribute" >> /var/log/attribute.log 2>&1
```

**Comportement**:
- Avant 20h: attribue des packs pour J+0 à J+5
- Après 20h: attribue des packs pour J+1 à J+6


---

**Pour plus de détails sur l'infrastructure serveur, l'accès SSH, les backups et les autres crons, voir la [documentation infrastructure du serveur](https://github.com/Duck-Parapente/server-entrypoint/blob/main/docs/infrastructure.md).**

