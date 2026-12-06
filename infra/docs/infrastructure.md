# Biplace Booking Infrastructure

## Architecture

![Architecture](archi.png)

## Pré-requis

Pour lancer le projet, il te faut:

- `docker` avec le plugin compose (docker-compose est déprécié)
- `node` 24.22.1 ou une version 24.x plus récente (cf. `.nvmrc` et `package.json`)
- `pnpm` 10.34.9 (cf. `packageManager` dans `package.json`)

Avec nvm, lancer `nvm install` puis `nvm use` à la racine du dépôt.
Le backend Docker utilise également Node 24.22.1 pour le build et la production.

## Comment déployer en staging/prod?

Pour déployer un environnement, tu peux lancer `pnpm deploy:(staging|prod)` depuis ton local. Cette commande va principalement:
- Build une image Docker avec le backend
- L'uploader au bon endroit sur le serveur
- La dézipper
- Relancer les conteneurs qui sont up (caddy+db+backend)

La dernière ligne affiche la durée totale, de la vérification Git locale à la fin du
redémarrage distant. En cas d’échec ou avec `SKIP_SCP=1`, elle indique le temps écoulé
jusqu’à l’arrêt du script. Si `pigz` est installé sur le poste, le script compresse
l’image sur plusieurs cœurs. Sinon, il utilise `gzip`.

### Déployer en partage de connexion

Si le build réussit mais que le transfert reste sur `stalled` puis échoue avec
`ssh_packet_write_poll: ... Result too large`, une seule requête SFTP à la fois ne
suffit pas toujours. Sur macOS, le contournement suivant a permis de transférer une
archive complète de 210 Mo en partage de connexion Wi-Fi :

```bash
DISABLE_TCP_TSO=1 SCP_NREQUESTS=1 pnpm deploy:prod
```

`DISABLE_TCP_TSO=1` désactive temporairement TCP Segmentation Offload pendant les
deux envois, avec `sudo`, puis restaure sa valeur initiale avant la synchronisation
Git et le redémarrage. La restauration est aussi exécutée si le transfert échoue
ou est interrompu. Ce réglage est global au Mac pendant les envois ; il n'est pas
modifié si l'option est absente ou si TSO est déjà désactivé. Cette option nécessite
macOS.

`SCP_NREQUESTS` s'applique aux transferts de l'archive et du fichier d'environnement,
en staging comme en prod. Sans cette variable, `scp` conserve son comportement
habituel. Réduire le nombre de requêtes simultanées peut ralentir les transferts.
L'option nécessite un client `scp` qui accepte `-X nrequests` ; voir la
[documentation OpenSSH](https://man.openbsd.org/scp.1#X).

### Synchronisation du rôle Auth0 `MANAGER`

Le backend utilise le rôle `rol_eIkxiAbUeANNczhn`. Il vérifie les rôles
du responsable à la création d’un pack et ceux des deux utilisateurs lors d’un transfert.
Un pack archivé compte parmi les packs du responsable. Le backend enregistre le pack
après confirmation des rôles par Auth0. En cas d’échec, la requête renvoie une erreur.
Le backend tente de restaurer les rôles déjà modifiés pendant la requête et journalise
tout échec de restauration.

Le client du backend doit disposer des permissions de la Management API Auth0 pour
[lire les rôles d’un utilisateur](https://auth0.com/docs/api/management/v2/users/get-user-roles)
(`read:role_members`), [attribuer un rôle](https://auth0.com/docs/api/management/v2/users/post-user-roles)
(`create:role_members`) et [retirer un rôle](https://auth0.com/docs/api/management/v2/users/delete-user-roles)
(`delete:role_members`). Pour la lecture, Auth0 accepte aussi la combinaison `read:users` et `read:roles`.

Staging et production partagent le tenant Auth0. Un transfert dans l’un des deux
environnements modifie le rôle du compte utilisé dans les deux.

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

## Mail de confirmation de réservation

Le corps du mail est géré dans le modèle Mailgun `reservation_confirmed`. Pour afficher la
cagnotte passager, ajouter ce bloc à la version du modèle utilisée par l'environnement déployé :

```handlebars
{{#if passengerContributionUrl}}
<p>
  Si ton passager souhaite participer aux frais d’entretien du matériel biplace, tu peux
  lui partager le <a href="{{passengerContributionUrl}}">lien de la cagnotte passager</a>.
  La participation est facultative et le montant est libre.
</p>
{{/if}}
```

L'URL est fournie par le backend et partagée avec la page HelloAsso de l'application.
La condition laisse le mail inchangé si l'URL n'est pas encore fournie par le backend.
Vérifier l'aperçu avec puis sans `passengerContributionUrl` avant d'activer la nouvelle version.
