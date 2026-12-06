import type { NewsEntry } from 'shared';

export const NEWS: NewsEntry[] = [
  {
    version: 7,
    date: '2026-12-06',
    title: 'Partager un biplace dans la journée',
    content:
      'Vous avez partagé un biplace ? Dans le planning ou dans « Infos packs », cliquez sur <strong>« Déclarer ma participation »</strong> pour la journée concernée. Vous verrez votre part de Coins avant de confirmer. Vous pouvez vous déclarer dès le jour du vol, même après la clôture de la réservation.<br><br>Les Coins sont répartis à parts égales entre les pilotes déclarés, jusqu’à trois en comptant le titulaire. Pour une journée à 48 Coins, cela fait 24 Coins par pilote à deux, ou 16 à trois.<br><br>Dans « Mes demandes », ouvrez « Carnet de la journée » pour ajouter ou corriger vos propres saisies. Une fois votre participation confirmée, le bouton « Ajouter une saisie » est aussi disponible dans le planning et dans « Infos packs ». Le titulaire clôture la réservation après les vérifications du matériel.',
  },
  {
    version: 5,
    date: '2026-10-22',
    title: 'Contacter un pilote depuis le carnet de vol',
    content:
      'Dans « Infos packs », cliquez sur le nom d’un pilote ou de l’auteur d’une note dans le carnet de vol pour afficher ses coordonnées.<br><br>Les liens téléphone et email permettent de le contacter directement, comme dans la liste des contacts.',
  },
  {
    version: 4,
    date: '2026-06-24',
    title: 'Accessoires partagés',
    content:
      "Une nouvelle page « Accessoires » (menu Réservations) permet de suivre le matériel qu'on se prête, comme la sellette Kinder.<br><br>Vous pouvez aussi laisser des notes datées et signées (ex. « chez moi à Corenc ») pour que tout le monde sache où elle se trouve.",
  },
  {
    version: 3,
    date: '2026-04-27',
    title: 'Notes sur les packs',
    content:
      "Vous pouvez désormais ajouter des notes sur les packs (bouton ✏️ en bas à droite). Ces notes apparaissent dans le carnet de vol du pack, avec la date et l'auteur.<br><br>Les commentaires à la clôture d'une réservation sont désormais aussi affichés comme des notes dans le carnet de vol.",
  },
  {
    version: 2,
    date: '2025-04-23',
    title: 'Lien cliquable depuis le planning',
    content:
      "Vous pouvez désormais faire une demande de réservation directement depuis le planning en cliquant sur un biplace.<br><br>Un formulaire pré-rempli avec la date et le biplace sélectionnés s'ouvrira pour faciliter votre réservation. Il vous faudra rajouter les autres biplaces désirés le cas échéant.",
  },
  {
    version: 1,
    date: '2025-03-01',
    title: 'Lancement de la plateforme',
    content: 'Bienvenue sur la plateforme de réservation de biplaces !',
  },
];
