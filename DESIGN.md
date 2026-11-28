# Claquette — direction visuelle

Éditeur de films en ligne pour des amis qui montent leurs vidéos de téléphone. Usage principal : téléphone, puis ordinateur.
Direction choisie sans comparaison avec des sites réels (aucune base de références n'était connectée) : elle part des habitudes
des éditeurs vidéo (médiathèque à gauche, aperçu au centre, réglages à droite, timeline en bas) et du vocabulaire du cinéma.

## Idée
Une salle de montage. Le fond est un noir-bleu d'écran de cinéma, la seule couleur vive est le **jaune clap**, réservé
à ce qui est sélectionné et à l'action principale (Exporter). Le motif de la claquette (bandes obliques) ne sert que pour le logo
et les cartes « Titre » et « Générique » de la timeline.

## Couleurs (sombre par défaut, clair automatique selon le téléphone)
| Rôle | Sombre | Clair |
|---|---|---|
| Fond de l'application | #0E1116 | #EDEEF1 |
| Panneaux | #161A21 | #FFFFFF |
| Surfaces secondaires, champs | #1D222B | #F4F5F7 |
| Traits | #2A303A | #D9DCE2 |
| Texte | #EDEFF3 | #14171C |
| Texte discret | #9AA3B2 | #5B6472 |
| Accent (sélection, action principale) | #FFC933 | #FFC933 |
| Texte sur accent | #17130A | #17130A |
| Texte accent sur fond clair | — | #7A5A00 |
| Enregistrement / erreur | #F0505A | #C93440 |
| Succès | #3DBE8B | #17805A |

## Typographie
- Titres, logo, boutons : Bricolage Grotesque 600–700 (repli : system-ui).
- Interface : Instrument Sans 400–600 (repli : system-ui).
- Chiffres du temps : `font-variant-numeric: tabular-nums`.
- Échelle : 12 / 13 / 14 / 16 / 20 / 28 px. Corps 14 px dans l'éditeur, 16 px dans les champs sur téléphone.

## Espacement, formes
- Échelle de 4 px (4, 8, 12, 16, 24).
- Rayons : 6 (blocs de timeline), 8 (boutons, champs), 12 (panneaux, fenêtres).
- Ombre : seulement sur les éléments flottants (fenêtre d'export, messages).

## Composants
- Bouton principal : fond jaune, texte sombre, un seul par écran. Secondaire : fond de surface avec trait. Discret : sans fond.
- Focus clavier : anneau jaune de 2 px, toujours visible.
- Onglets : soulignement jaune. Cartes de style : trait jaune quand choisi.
- Timeline : bloc = images extraites de la vidéo ; sélection = contour jaune de 2 px ; tête de lecture = trait jaune.

## Mouvement
Aucun effet d'entrée. Seuls les retours à une action bougent (barre de progression, sélection). Désactivé si `prefers-reduced-motion`.

## Textes
Phrases courtes, verbes d'action (« Exporter le film », « Diviser ici »), même mot du début à la fin d'une action. Les erreurs disent quoi faire.
