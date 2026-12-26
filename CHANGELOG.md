# Changelog

Format : [semver](https://semver.org/) — MAJEUR.MINEUR.CORRECTIF

## [2.6.2]
### Corrigé
- **Masquer le Gage suprême ne redimensionne plus la grille.** La grille garde toujours la même taille, que cette carte soit affichée ou non (la dernière rangée reste réservée, simplement vide quand elle est masquée) — elle ne chevauche donc plus le bandeau de Gestion au-dessus.

### Modifié
- **Le toupet suprême est déplacé** : il n'est plus collé à gauche de la grille. Vue admin : il est maintenant posé **à droite de la légende OBS** (en dessous d'elle sur mobile). Vue joueur : il forme sa propre carte, distincte de la grille. Dans les deux cas, sa taille ne dépend plus de celle des cases et n'influence plus la taille de la grille.

### Mise à jour
- Frontend seulement (aucun changement de base ni de backend) : redéployer le frontend.

## [2.6.1]
### Ajouté
- **Gestion → Bingo : « Afficher le Gage suprême »** — une case à cocher qui masque ou affiche cette carte **pour tout le monde** (joueurs et admins), au besoin. Son contenu n'est jamais effacé : le masquer puis le réafficher le retrouve tel quel. La place qu'elle occupait est reprise par la grille pendant qu'elle est masquée.

### Mise à jour
- Aucune mise à jour de base : le réglage utilise la table `delice_settings` existante.
- Redéployer le backend et le frontend.

## [2.6.0]
### Ajouté
- **Toupet suprême** : une nouvelle carte, à droite de l'encadré OBS (donc à gauche de la grille), **indépendante du Bingo** — pas de ligne à compléter, elle ne compte dans aucune case révélée.
  - Les admins écrivent son contenu (texte et/ou image), puis la **déverrouillent** au moment opportun : elle se met alors **en surbrillance** chez tout le monde. Aucun texte ni étiquette n'apparaît dessus avant ce moment : la surprise est gardée.
  - Le **streamer la dévoile** en cliquant dessus (comme un gage). Les admins peuvent la remettre face cachée.
  - Visible seulement quand la grille est ouverte, avec son propre dos de carte réglable dans Gestion → Bingo.
  - Aucun lien avec le sondage.

### Modifié (renommage)
- L'ancienne grande carte du bas (la « carte pleine », qui exigeait toutes les cases révélées) s'appelle maintenant **« Gage suprême »**. Son fonctionnement ne change pas.
- Dans Gestion → Bingo : l'emplacement d'image existant devient **« Dos du gage suprême »** (ton image est conservée) ; un nouvel emplacement **« Dos du toupet suprême »** est ajouté pour la nouvelle carte.
- Le sondage garde son nom (« Sondage du toupet suprême ») — il ne désigne pas cette nouvelle carte et n'a aucun lien avec elle.

### Mise à jour — à faire une seule fois
1. Exécuter la fin de **`supabase_bingo.sql`** (tables `bingo_toupet`, `bingo_toupet_public`) — sans danger si relancé en entier.
2. Redéployer le backend et le frontend.
3. Dans Gestion → Bingo, régler le dos du toupet suprême si tu veux une image différente du dos des gages.

## [2.5.0]
### Ajouté
- **Sondage du toupet suprême** (onglet « 🗳️ Sondage ») : quatre gages choisis par la modération, que les votants départagent.
  - **Modération** : écrit les 4 gages (texte et/ou image) et la question, **ouvre** puis **ferme** le vote au bon moment, peut le **rouvrir** (les votes sont gardés) ou le **remettre à zéro** (les votes sont effacés, les gages gardés). Elle voit les résultats **en direct**, sans jamais savoir qui a voté quoi.
  - **Votants** : un vote par personne, modifiable tant que le vote est ouvert. Ils ne voient **rien** tant que le sondage est en préparation, et **pas les résultats** pendant le vote ; une fois fermé, ils voient les résultats et le gagnant (égalité signalée).
  - Le changement d'état (ouverture, fermeture, remise à zéro) s'affiche **en direct**, sans recharger la page.
- **Deux nouveaux droits de groupe**, dans un bloc « Sondage du toupet suprême » : **Sondage — Voter** et **Sondage — Gérer**. Ils suivent les mêmes règles de délégation que les autres : on ne peut accorder que les droits qu'on possède.

### Sécurité
- Les gages et les votes ne sortent que par le serveur ; seule une ligne d'état sans contenu est lisible en temps réel.
- Les gages ne se modifient qu'en préparation : on ne change pas les choix sous les yeux des votants.
- Un vote ne peut viser qu'un des 4 choix (le serveur refuse tout autre : vide, texte, nombre hors limite…). Anti-spam : 60 votes par minute et par adresse IP.
- Un compte supprimé voit son vote supprimé avec lui.
- Le droit « Admin du Bingo » ne donne PAS accès au sondage : il faut un droit « Sondage ».

### Mise à jour — à faire une seule fois
- Dans Supabase, exécuter la fin de **`supabase_delice.sql`** (tables `delice_poll`, `delice_poll_options`, `delice_poll_votes`) — ou le fichier entier, sans danger.
- Redéployer le backend et le frontend.
- Donner « Sondage — Gérer » au groupe de la modération et « Sondage — Voter » aux groupes concernés (Gestion → Groupes).

## [2.4.0]
### Retiré
- **La section « Streamer » de Gestion** et son droit « Paramètres du streamer ». Les réglages d'OBS restent dans l'onglet Twitch.
- Dans l'onglet Twitch, le bloc « Compte Twitch (bientôt) » : il ne reste que la connexion à OBS.

### Ajouté
- **Deux nouveaux droits sous « Accès aux paramètres »** :
  - **Modifier les groupes des autres** : ajouter ou retirer des personnes dans les groupes (onglet Gestion → Usagers).
  - **Modifier les groupes** : créer, renommer, recolorer et supprimer des groupes, et choisir leurs droits (onglet Gestion → Groupes).
- Cocher l'un d'eux coche aussi « Accès aux paramètres ». Avant, tout cela était réservé au super admin.

### Sécurité — on ne peut jamais s'élever (vérifié par le serveur)
- On n'accorde que des **droits qu'on possède soi-même** ; les cases des autres droits sont grisées.
- On ne modifie que les groupes qui **ne donnent pas plus de droits que soi** (les autres sont en lecture seule et ne peuvent ni être renommés, ni vidés, ni supprimés).
- On ne modifie **pas ses propres groupes** ni ceux d'un super admin.
- On ne peut ajouter ou retirer une personne que dans des groupes qui ne donnent pas plus de droits que soi.
- La suppression de comptes reste réservée au super admin.

### Modifié
- L'onglet « Profils des joueurs » s'appelle « Usagers » : il s'affiche avec « Profils des joueurs » (mots de passe) et/ou « Modifier les groupes des autres » (groupes).

### Mise à jour
- Optionnel, si des groupes avaient le droit « Paramètres du streamer » : `delete from delice_group_modules where module_key = 'settings.streamer';` (il est de toute façon ignoré).
- Redéployer le backend et le frontend.

## [2.3.0]
### Modifié
- **Les réglages OBS sont dans l'onglet Twitch**, sans passer par les paramètres. Le droit « Twitch » suffit (plus besoin d'« Accès aux paramètres » ni de « Paramètres du streamer »). La section « Paramètres du streamer » reste, vide pour l'instant.
- **Vue admin du Bingo : légende OBS à gauche** : un voyant d'état de la connexion du streamer (OBS en ligne / connecté mais son non choisi / hors ligne), **rafraîchissable à la demande avec ↻ sans jamais afficher de message d'erreur**, et un **bouton à image personnalisée** qui déclenche le son. Le bouton réagit par une animation (doré = envoyé, rouge = échec, détail dans l'infobulle), jamais par un message.
- Le streamer annonce maintenant s'il a choisi une source de son : « OBS connecté (son non choisi) » apparaît en ambre pour les admins.
- `ObsSoundButton` gagne la variante `variant="tile"`, la propriété `image` et l'option `quiet` (toujours réutilisable partout).

### Ajouté
- **Section « Aspect visuel »** dans Gestion, avec son propre droit (case « Aspect visuel » sous « Accès aux paramètres », comme les autres) :
  - nom du site (barre du haut, écran de connexion, onglet du navigateur) ;
  - icône du site (favicon), logo (barre du haut et connexion) ;
  - image d'arrière-plan du site et image d'arrière-plan de l'écran de connexion, avec réglage « Assombrir le fond » ;
  - image du bouton « Son OBS ».
- Ces réglages sont visibles par tout le monde, même avant la connexion (l'écran de connexion les utilise).

### Mise à jour
- Aucune mise à jour de base : tout passe par la table `delice_settings` existante.
- Redéployer le backend et le frontend.
- Le groupe du streamer doit avoir le droit **Twitch** (déjà le cas du groupe « Streamer » créé au départ).

## [2.2.0]
### Ajouté
- **Connexion à OBS** (Gestion → Streamer) : le streamer relie son OBS (protocole WebSocket d'OBS 28+), choisit dans une liste la source de son à jouer (une « Source Média » de SON OBS) et la teste.
- **Bouton de test** dans l'espace Streamer : « Tester le son (dans mon OBS) » et « Tester le trajet complet (via le site) ».
- **Bouton réutilisable** `ObsSoundButton` (`mode="local"`, `"remote"` ou `"auto"`), utilisable n'importe où sur le site. Il est déjà placé dans la barre du Bingo admin (« 🔊 Son OBS ») : un admin déclenche le son, il se joue dans l'OBS du streamer.
- L'admin voit si le streamer est connecté à OBS (« ● OBS en ligne / hors ligne »). Une pastille « OBS » dans la barre du haut montre l'état au streamer.
- La connexion se refait toute seule à l'ouverture du site et après une coupure d'OBS.
- Protection anti-spam : 15 sons par minute et par adresse IP.

### Sécurité
- Le **mot de passe d'OBS reste dans le navigateur du streamer** : il n'est jamais envoyé au site ni au serveur. OBS n'est pas ouvert sur Internet : c'est le navigateur du streamer qui lui parle, en local.
- Déclencher un son demande d'être admin du Bingo (ou streamer pour son propre test).

### À savoir
- Le streamer doit **garder Delice_TV ouvert** pendant son live (n'importe quelle page) : c'est son navigateur qui transmet les sons à OBS.
- Chrome demande l'autorisation « accéder au réseau local » à la première connexion : il faut l'accepter. Chrome ou Edge recommandés.

### ⚠️ Mise à jour — à faire une seule fois
- Dans Supabase, exécuter la fin de **`supabase_delice.sql`** (table `obs_events`) — ou le fichier entier, sans danger.
- Redéployer le backend et le frontend.
- Donner au groupe du streamer les droits « Accès aux paramètres » + « Paramètres du streamer ».

## [2.1.1]
### Modifié
- **Les images des dos de cartes ne sont plus coupées** : le casse-tête, le dos des gages et le dos du toupet suprême s'affichent **en entier, centrés, sans déformation** (avant : l'image était recadrée pour remplir). Si ses proportions diffèrent de celles de la grille, du velours rouge complète les bords. Gestion → Bingo indique le format idéal (ex. 5:5, carré).
- Aucune mise à jour de base ni de backend : seul le frontend change.

## [2.1.0]
### Ajouté
- **Image du casse-tête** : une image découpée en autant de morceaux que la grille a de cases ; chaque case encore cachée en montre un. Elle se redécoupe toute seule si la taille de la grille change.
- **Dos des gages** : une image unique, répétée sur toutes les cartes gage (lignes, colonnes, diagonale).
- **Dos du toupet suprême** : une image distincte pour la dernière carte (l'ancienne « carte pleine », renommée **Toupet suprême**).
- Ces trois images se règlent dans Gestion → Bingo (envoi, remplacement, retrait). Sans image, le style rouge et or reste.
- **Droits de groupe détaillés** : les cases à cocher sont rangées en *Rôles dans le Bingo* (Admin / Streamer / Spectateur), *Écrans* et *Paramètres*.
- **Accès aux paramètres** (la porte d'entrée de l'onglet Gestion) + une case distincte par section : **Profils des joueurs** (voir les profils, réinitialiser les mots de passe), **Paramètres du Bingo**, **Paramètres du streamer** (vide pour l'instant). Cocher une section coche aussi la porte.
- L'onglet Gestion n'affiche que les sections auxquelles la personne a droit. Exemple : Samba (profils + Bingo, sans streamer) et Drity (Bingo + streamer, sans mots de passe).
- Sécurité : on ne peut réinitialiser le mot de passe que d'un compte qui n'a **pas plus de droits que soi** (sinon on pourrait prendre sa place). Le compte d'un super admin est protégé.

### Modifié
- **Le profil est ouvert à toute personne connectée, même sans groupe** : un nouvel inscrit arrive sur son profil (nom affiché, avatar) et rien d'autre. Ce n'est plus un droit de groupe.
- Les groupes, leurs droits, l'ajout de personnes à un groupe et la suppression de comptes restent réservés au super admin.

### Mise à jour
- Rien d'obligatoire côté base. Si `supabase_delice.sql` 2.0.0 a déjà été exécuté, le relancer retire simplement l'ancien droit « profile » (ou exécuter : `delete from delice_group_modules where module_key = 'profile';`).
- Redéployer le backend et le frontend.

## [2.0.0]
Delice_TV a maintenant **ses propres comptes**, des **groupes modulables** et un contrôle de ce que chaque groupe voit.

### Ajouté
- **Table `delice_users`** : les inscrits de Delice, séparés de ceux de Pool Olympique. Les 3 comptes existants sont copiés par le script SQL (mêmes identifiants et mots de passe).
- **Super admin** (toi) : voit tout et gère tout. Désigné dans la base (`is_superadmin`), jamais modifiable depuis le site.
- **Inscription** depuis la page de connexion. Un inscrit n'est dans aucun groupe : il arrive sur un écran vide.
- **Groupes modulables** (onglet Gestion) : on en crée au besoin, on y met des gens, une personne peut être dans plusieurs groupes. Groupes de départ : Admins, Streamer, Joueurs.
- **Modules** : chaque groupe choisit ce que ses membres voient — Bingo (spectateur / streamer / admin), Profil, Twitch (page « bientôt »). Les droits s'appliquent immédiatement, sans reconnexion.
- **Profil** repris de Pool Olympique : nom affiché, avatar lettre colorée, photo recadrée ou lien d'image.
- **Gestion** : usagers (groupes, mot de passe temporaire, suppression), groupes, taille de la grille du Bingo.
- **Carte pleine** : une case supplémentaire tout en bas du Bingo, que le streamer ne peut dévoiler que lorsque TOUTES les cases sont révélées.
- Protection contre les abus : 5 comptes créés par heure et 10 échecs de connexion par 15 minutes, par adresse IP.

### Modifié
- **Le Bingo tient sur l'écran, sans défilement** : la grille s'adapte à la place disponible (ordinateur et téléphone).
- Les droits du Bingo passent par les modules des groupes (plus de liste d'admins / joueurs).
- Le streamer dévoile un gage avec le droit « Bingo — streamer ». L'aperçu d'un admin reste en lecture seule (sauf s'il a aussi ce droit).
- Les canaux temps réel sont séparés par table : une table manquante ne casse plus les autres.
- Messages d'erreur clairs si la base n'est pas à jour.
- La carte d'un gage qui « brillait sans réagir » : elle ne brille plus en aperçu lecture seule, et toute erreur du serveur s'affiche.

### ⚠️ Mise à jour — à faire une seule fois
1. Dans Supabase (SQL Editor), exécuter **`supabase_delice.sql`** (nouvelle table des inscrits + copie des 3 comptes + super admin). Puis `supabase_bingo.sql` s'il n'a jamais été exécuté depuis la 1.1.0 (tables des gages). Les deux sont sans danger si relancés.
2. Redéployer le backend et le frontend.
3. Te connecter avec ton compte habituel, ouvrir **Gestion** et ajouter les gens aux groupes.

## [1.1.0]
### Ajouté
- **Gages** : une carte au bout de chaque ligne, sous chaque colonne et dans le coin bas-droit pour la diagonale haut-gauche → bas-droite (grille carrée seulement).
- Les admins définissent chaque gage (texte et/ou image). Il reste caché : le serveur ne l'envoie jamais au joueur avant qu'il le dévoile.
- Le joueur (le streamer) dévoile lui-même un gage en cliquant sur le dos de la carte, **seulement quand la ligne est réalisée** (toutes ses cases révélées). La règle est vérifiée côté serveur. Pas d'œil ni de cadenas côté joueur.
- Le dévoilement se voit en direct chez tous, avec retournement de la carte.
- Vue admin : badges « Réalisée » / « Dévoilé » / « Gage manquant ! », bouton « Remettre face cachée ».
- L'aperçu « Vue joueur » d'un admin est en lecture seule (il ne peut pas dévoiler un gage).

### ⚠️ Mise à jour — à faire une seule fois
1. **Ré-exécuter `supabase_bingo.sql`** dans Supabase (sans danger : il ne recrée pas ce qui existe). Il ajoute `bingo_gages` et `bingo_gages_public`.
2. Redéployer le backend et le frontend.

## [1.0.1]
### Modifié
- Le projet s'appelle maintenant **Delice_TV** (onglet du navigateur, connexion, barre du haut, paquets, service Render).
- Réglages : le champ « Titre » est retiré (le titre de la barre du haut est fixe ; ce réglage était partagé avec l'app principale).

## [1.0.0]
Projet autonome extrait du Pool Olympique (version 1.4.1), avec sa propre connexion.

### Ajouté
- Page de **connexion** (mêmes comptes et mots de passe que l'app principale) et changement de mot de passe obligatoire après une réinitialisation.
- **Thème magique rouge et or** (velours rouge, parchemin, bordures dorées, étoiles scintillantes).
- Backend et frontend dédiés au Bingo (grille ouverte/fermée, cases texte/image, révélation en temps réel, animations Lottie).
- Réglages superadmin intégrés : titre, taille de la grille, rôle (Aucun / Joueur / Admin) de chaque usager.
- Écran « serveur en réveil » pour l'hébergement gratuit Render.
- `render.yaml` (Render) et `netlify.toml` (Netlify).
