# Claquette — site de montage (frontend)

Site statique : aucun serveur à installer, aucune étape de compilation. Il envoie les vidéos au **serveur de montage**
(le projet `claquette-films` sur Render) et affiche le film terminé.

## Fichiers (tous à la racine)
| Fichier | Rôle |
|---|---|
| `index.html` | **page d'accueil** (présentation, styles, questions) |
| `editeur.html` | l'éditeur de films |
| `tokens.css` | couleurs, formes, polices (communs aux deux pages) |
| `site.css` | styles de la page d'accueil |
| `styles.css` | styles de l'éditeur (voir `DESIGN.md`) |
| `app.js` | l'éditeur : médias, aperçu, timeline, export |
| `core.js` | règles de durée, **identiques à celles du serveur** (la durée affichée = la durée du film) |
| `config.js` | **adresse du serveur de montage** : à modifier si elle change |
| `favicon.svg`, `DESIGN.md` | icône et choix de design |

## Mettre le site en ligne (Render, gratuit, sans mise en veille)
1. Créez un nouveau dépôt GitHub, par exemple `claquette-site`, et envoyez-y ces fichiers (Add file, Upload files).
2. Sur Render : **New**, **Static Site**, choisissez ce dépôt. Laissez « Build Command » vide et mettez `.` dans « Publish Directory ».
3. Quand le site est en ligne, copiez son adresse (par exemple `https://claquette-site.onrender.com`).
4. Sur le **service du serveur** (`claquette-films`), onglet **Environment**, ajoutez `ORIGINES` avec cette adresse
   (ou `*` pour accepter toutes les adresses). Sans cela, le navigateur bloque la communication entre le site et le serveur.
5. Hébergeurs possibles : Render (Static Site), Netlify, Cloudflare Pages, Vercel ou GitHub Pages. Le choix n'a pas d'importance, seule l'adresse compte pour `ORIGINES`.
6. Ouvrez le site : le voyant en haut doit passer à « Serveur prêt » (la première fois, le serveur gratuit peut mettre une minute).

## Utilisation
Ajouter des vidéos, cliquer un clip pour le couper (poignées jaunes), **Diviser** à l'endroit de la tête de lecture, réorganiser
(glisser à la souris, ou Reculer / Avancer), régler titre, générique, style, format, musique, puis **Exporter**.
Raccourcis : Espace = lecture, S = diviser, Suppr = supprimer le clip.

## Limites connues
- L'aperçu n'a ni transitions ni musique : ils sont ajoutés par le serveur.
- Le projet n'est pas enregistré : si vous fermez la page, il faut recommencer (les vidéos restent sur votre téléphone).
- Le navigateur doit pouvoir lire la vidéo pour la couper : les vidéos MP4 (H.264) fonctionnent partout ; certaines vidéos HEVC
  d'iPhone ne s'ouvrent pas sous Windows.
- 12 clips maximum et 500 Mo par vidéo (réglables côté serveur).
