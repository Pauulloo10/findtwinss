# Architecture client-serveur de FindTwins

Cet addendum met à jour le cahier des charges de la phase 1 à la suite du retour du professeur. Il révise les écrans et les résultats (§ 3), les fonctionnalités et le stockage (§ 4), l’architecture (§ 5) ainsi que les livrables et la portée (§ 7). Les règles du solo chronométré, du duel sur le même appareil et du calcul du score d’origine s’appliquent.

## Choix techniques

| Composant | Choix et rôle |
| --- | --- |
| Client | React, TypeScript, Vite et React Router pour les écrans et la logique de partie dans le navigateur. |
| Serveur | Node.js 24 LTS, TypeScript et Express pour l’API JSON, l’authentification et la distribution du client compilé. |
| Données | PostgreSQL, pilote `pg` et migrations SQL versionnées. Les contraintes de la base protègent l’unicité des comptes et des résultats. |
| Développement local | Client Vite, serveur Express et PostgreSQL sous Docker Compose. Vite relaie `/api` au serveur pour garder une origine unique pour le navigateur. |
| Démonstration | Un service Web Render sert le client et l’API sur la même origine HTTPS. Une instance Render Postgres conserve les données. Le déploiement applique les migrations avant de mettre en ligne la nouvelle version. |

Le dépôt héberge `client/` et `server/`. Le client gère le mélange des cartes, les tours, la pause, le chronomètre et l’affichage du score. Le serveur gère les comptes, les sessions, la validation des entrées et les opérations sur PostgreSQL. Render fournit `DATABASE_URL`, `PORT` et l’origine publique du service.

## Parcours et exigences révisés

- **Compte et profil.** Ajouter les écrans d’inscription et de connexion. Un compte utilise une adresse courriel unique pour se connecter et un pseudonyme pour l’affichage. La page de profil permet de modifier le pseudonyme et de se déconnecter.
- **Configuration.** Un joueur connecté peut retrouver son mode et sa difficulté préférés, ainsi que son choix de sons si les sons sont réalisés. Les paramètres sont chargés après connexion et sauvegardés dans son profil côté serveur. Les pseudonymes du duel sont saisis pour la partie.
- **Partie et résultats.** Les deux modes sont accessibles en invité. La victoire solo d’un joueur connecté est enregistrée automatiquement. Une défaillance de sauvegarde laisse le résultat affiché et permet de réessayer pendant que l’écran reste ouvert.
- **Classement.** Remplacer l’écran « Classement local » par un classement partagé qui affiche les dix meilleures victoires solo par difficulté, avec le pseudonyme actuel du joueur, le score, la durée et la date. Il est consultable en invité. Le tri se fait par score décroissant, puis par durée croissante, puis par date d’enregistrement croissante. Une action confirmée dans les paramètres permet au joueur connecté de retirer ses propres résultats du classement.

## Données et API

| Données | Champs principaux |
| --- | --- |
| `users` | Identifiant, courriel normalisé et unique, empreinte du mot de passe, pseudonyme. |
| `preferences` | Identifiant de compte unique, mode préféré, difficulté préférée, préférence sonore. |
| `sessions` | Empreinte du jeton de session, identifiant de compte et expiration. |
| `solo_results` | Identifiant de compte, identifiant de partie unique par compte, difficulté, score final, durée de jeu hors pause et date d’enregistrement fixée par le serveur. |

| Opération | Route prévue |
| --- | --- |
| Vérifier le serveur | `GET /health` |
| S’inscrire, se connecter, se déconnecter | `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout` |
| Consulter ou modifier son profil | `GET /api/me`, `PATCH /api/me` |
| Consulter ou modifier ses préférences | `GET /api/me/preferences`, `PATCH /api/me/preferences` |
| Enregistrer une victoire ou retirer ses résultats | `POST /api/me/solo-results`, `DELETE /api/me/solo-results` |
| Consulter le classement d’un niveau | `GET /api/leaderboard?difficulty=facile` avec `facile`, `moyen` ou `difficile`. |

Les mots de passe sont hachés avec Argon2id. Le navigateur reçoit un jeton aléatoire dans un cookie de session `HttpOnly`, `SameSite=Lax` et `Secure` en production. PostgreSQL conserve uniquement l’empreinte SHA-256 du jeton, associée à son compte et à sa date d’expiration. Le serveur associe les écritures au compte de la session, vérifie l’origine des requêtes qui modifient les données et limite les tentatives de connexion. La déconnexion détruit la session serveur et efface le cookie. Les opérations de modification et de déconnexion incluent aussi un identifiant de version renvoyé par le serveur. Si le cookie partagé entre les onglets change de session, le serveur refuse une opération issue d’une ancienne interface.

Le client déclenche automatiquement la sauvegarde à la victoire et transmet l’identifiant de partie, le niveau, la durée en millisecondes hors pause et le score final. Le serveur valide les champs, les bornes du score et de la durée selon le niveau. Toute nouvelle tentative d’enregistrer la même partie pour le même compte conserve l’entrée d’origine. Pour cette version, le classement repose sur les victoires déclarées par le client et vérifiées dans ces limites.

## Validation et livrables

| Vérification | Résultat attendu |
| --- | --- |
| Parcours de jeu | En invité, terminer une partie solo et un duel local et vérifier le chronomètre, le score et la pause conformément au cahier des charges. |
| Authentification | Créer un compte, se connecter, modifier son pseudonyme, puis se déconnecter. Vérifier le refus des écritures après déconnexion. |
| Persistance et séparation des comptes | Modifier ses préférences, ouvrir une nouvelle session dans un autre navigateur et retrouver ses réglages. Vérifier que l’autre compte conserve ses propres données. |
| Résultats et classement | Enregistrer une victoire, répéter la requête et vérifier la présence d’une seule entrée. Vérifier l’affichage des dix meilleurs résultats par niveau, les règles de départage et la portée de la suppression. |
| Démonstration | Ouvrir le client déployé, créer un compte et enregistrer une victoire. Vérifier que les données restent disponibles après le redémarrage du service. |

L’initialisation du serveur livre `/health` et une connexion vérifiée à PostgreSQL. La version complète ajoute les parcours de compte, les préférences et le classement. La remise finale inclut leur validation sur le déploiement de démonstration.
