# Mails de remise du pack

## Confirmation existante

Dans `reservation_confirmed`, ajouter ce bouton à la confirmation. Le lien ouvre la réservation dans « Infos packs », y compris après connexion.

```html
<a href="{{packInfoUrl}}">Organiser la récupération</a>
```

## Nouveau template Mailgun

Créer le template `pack_handover` avec l’objet **Du nouveau pour la remise de ton pack biplace**.

```html
<h2>{{heading}}</h2>
<p>Pack <strong>{{selectedPackLabel}}</strong> · Réservation du {{startingDateLabel}}</p>
<p>{{message}}</p>
{{#if contactPhone}}
<p>Téléphone : {{contactPhone}}</p>
{{/if}} {{#if contactEmail}}
<p>E-mail : <a href="mailto:{{contactEmail}}">{{contactEmail}}</a></p>
{{/if}}
<p><a href="{{packInfoUrl}}">Voir la remise dans Infos packs</a></p>
```

Pour une réservation de Camille avec remise par Alex, l’application fournit un texte adapté à chaque destinataire.

| Destinataire   | Exemple de `message`                                                          |
| -------------- | ----------------------------------------------------------------------------- |
| Camille        | Contacte Alex pour convenir du lieu et de l’heure de récupération.            |
| Alex           | Camille a réservé le pack. Contacte ce pilote pour organiser la remise.       |
| Ancien contact | La remise annoncée pour cette réservation n’est plus à organiser de ton côté. |

`heading` vaut « Organiser la remise du pack » ou « Changement de remise ». Les coordonnées sont celles de l’autre pilote. Le téléphone apparaît quand il est renseigné. Un retrait de remise ne contient aucune coordonnée.

Le backend construit `packInfoUrl` avec le `FRONTEND_URL` de l’environnement. Créer le template et ajouter le bouton dans le domaine Mailgun concerné avant la mise en service.
