# FindTwins

FindTwins est un jeu de mémoire Web réalisé dans le cadre du cours INF-1011 à l’Université du Québec à Trois-Rivières.

Le jeu propose trois niveaux de difficulté, un mode solo chronométré et un duel à deux sur le même appareil. Le serveur gère l’authentification, les profils, les paramètres et le classement solo.

[Ouvrir la démo en ligne](https://findtwins-demo.onrender.com/)

[Architecture client-serveur et mise à jour du cahier des charges](docs/architecture.md)

[Ressources du jeu et crédits](docs/ressources.md)

## Utiliser cette archive

Extraire le ZIP et ouvrir le dossier contenant ce README. Démarrer PostgreSQL avec `docker compose up -d --wait`, puis suivre les étapes 2 et 3 ci-dessous. Les instructions de clonage concernent le dépôt initial.

## Prérequis

- Pour un clonage du dépôt initial : **Git** et un compte GitHub autorisé à cloner le dépôt privé. [Installer Git](https://git-scm.com/install/)
- **Node.js 24.x LTS**, avec npm. Après installation, ouvrez un nouveau terminal. [Télécharger Node.js](https://nodejs.org/fr/download)
- **Docker Compose**. Sur Windows et macOS, installez et ouvrez Docker Desktop. Sur Linux, installez Docker Engine avec le plugin Compose. [Docker Desktop](https://docs.docker.com/desktop/) · [Docker Engine](https://docs.docker.com/engine/install/) · [Plugin Compose](https://docs.docker.com/compose/install/linux/)

Vérifiez les outils dans le terminal. `docker version` doit afficher une section `Server`. Dans PowerShell sous Windows, utilisez `npm.cmd -v` pour vérifier npm.

```sh
git --version
node -v
npm -v
docker version
docker compose version
```

## Démarrage depuis un clone neuf

### 1. Cloner le dépôt et démarrer PostgreSQL

```sh
git clone https://github.com/Pauulloo10/findtwinss.git
cd findtwinss
docker compose up -d --wait
```

Le conteneur PostgreSQL doit passer à l’état **Healthy**. La base écoute sur `127.0.0.1:5432` et conserve ses données dans un volume Docker.

### 2. Préparer et démarrer le serveur

Depuis la racine du dépôt, créez `server/.env` à partir du modèle au premier démarrage. Gardez le terminal ouvert pendant que le serveur tourne.

**Windows PowerShell**

```powershell
cd server
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm.cmd ci
npm.cmd run dev
```

**macOS et Linux**

```sh
cd server
[ -f .env ] || cp .env.example .env
npm ci
npm run dev
```

Ouvrez [la route `/health`](http://localhost:3000/health). La réponse `{"status":"ok","database":"connected"}` confirme que le serveur répond et qu’il atteint PostgreSQL.

### 3. Installer et démarrer le client

Ouvrez un **deuxième terminal** à la racine du dépôt pour laisser le serveur tourner.

**Windows PowerShell**

```powershell
cd client
npm.cmd ci
npm.cmd run dev
```

**macOS et Linux**

```sh
cd client
npm ci
npm run dev
```

Ouvrez l’URL affichée par Vite, généralement `http://localhost:5173`. La page d’accueil doit afficher **FindTwins**.

Le lien **Connexion** permet de créer un compte puis de se connecter. Vite relaie `/api` au serveur Express sur le port 3000. Si vous changez ce port, définissez `API_PROXY_TARGET` dans l’environnement du terminal Vite, avec l’adresse du serveur.

**Mon profil** permet de modifier le pseudonyme du compte. **Paramètres** permet de choisir le mode et la difficulté proposés au début des parties et d’activer les effets sonores. Les préférences des comptes sont enregistrées dans PostgreSQL. En mode invité, elles s’appliquent jusqu’au rechargement de la page.

Après une victoire solo avec un compte, la partie est enregistrée automatiquement dans le classement. En cas d’erreur, le bouton **Réessayer** relance la sauvegarde depuis l’écran de victoire. Le top 10 par difficulté est public. Depuis **Paramètres**, un joueur connecté peut retirer ses résultats enregistrés.

### Arrêter ou redémarrer l’environnement

Appuyez sur `Ctrl+C` dans les terminaux du client et du serveur. Depuis la racine, `docker compose down` arrête PostgreSQL en conservant le volume. Pour reprendre, lancez `docker compose up -d --wait` puis relancez les commandes `run dev` dans `server/` et `client/`.

## Variables du serveur

Le serveur charge `server/.env` en développement. Les valeurs fournies dans `server/.env.example` correspondent à `compose.yaml` et sont réservées au développement local. Git ignore le fichier `.env`.

| Variable | Rôle |
| --- | --- |
| `DATABASE_URL` | Chaîne de connexion requise, qui contient le compte, le mot de passe, l’hôte, le port et le nom de la base PostgreSQL. |
| `PORT` | Port HTTP du serveur. Si vous modifiez la valeur par défaut `3000`, utilisez le nouveau port pour accéder à `/health`. |
| `APP_ORIGIN` | Origine du site utilisée par les formulaires de compte. Facultative en local, elle prend la valeur de `RENDER_EXTERNAL_URL` sur Render. |

## Dépannage

| Symptôme | Vérification |
| --- | --- |
| PowerShell bloque `npm.ps1` | Utilisez `npm.cmd` dans les commandes npm sous PowerShell. |
| Vite signale un import introuvable après un `git pull` | Arrêtez Vite avec `Ctrl+C`. À la racine du dépôt, lancez `npm.cmd ci --prefix client` dans PowerShell ou `npm ci --prefix client` dans un terminal macOS/Linux, puis redémarrez le client. |
| Docker ne trouve pas le moteur | Démarrez Docker Desktop ou le service Docker, puis vérifiez la section `Server` de `docker version`. |
| `/health` renvoie `503` | Depuis la racine, vérifiez l’état du conteneur avec `docker compose ps` et consultez `docker compose logs postgres`. Comparez `DATABASE_URL` dans `server/.env` aux paramètres de `compose.yaml`. |
| Le port `5432` est déjà utilisé | Libérez le port ou modifiez le port hôte dans `compose.yaml` et dans `DATABASE_URL` avant de relancer PostgreSQL. |

## Compiler pour la production

- Dans `client/`, `npm run build` génère `client/dist/`. `npm run preview` sert cette version en local.
- Dans `server/`, `npm run build` génère `server/dist/`. `npm start` applique les migrations SQL puis lance le serveur avec les variables de l’environnement. `npm run dev` applique aussi les migrations lors du démarrage local.
- Dans PowerShell sous Windows, utilisez `npm.cmd` pour les commandes npm.

## Vérifier le code

Installez les dépendances d’outillage à la racine. Les tests HTTP de `/health` simulent la disponibilité de PostgreSQL. Les tests d’intégration de l’authentification sont exécutés en CI avec PostgreSQL. Pour les exécuter en local, définissez `TEST_DATABASE_URL` avec la connexion à une base de développement avant `npm test`.

```sh
npm ci
npm ci --prefix server
npm run lint
npm run format:check
npm test
```

Si `server/` a déjà été installé lors du démarrage local, cette installation peut être réutilisée. `npm run format` applique le formatage de Prettier aux fichiers de code et de configuration. Sous PowerShell, utilisez `npm.cmd`.

## Branches et pull requests

1. Créez les branches de travail à partir de `dev` et ouvrez les pull requests vers `dev`.
2. Vérifiez **CI / Vérifications** dans **Checks**, faites relire les changements, puis testez la version intégrée sur `dev`.
3. Quand la version est prête à être publiée, ouvrez une pull request de `dev` vers `main`. Utilisez **Create a merge commit** pour conserver l’historique des commits de `dev` dans `main`.

GitHub Actions vérifie les pull requests vers `dev` et `main` ainsi que les commits poussés sur ces deux branches. Il lance ESLint, Prettier, Vitest et les compilations TypeScript du client et du serveur.

Sur un dépôt privé personnel, GitHub Pro est nécessaire pour imposer cette règle. Dans **Settings → Branches**, ajoutez une règle pour `main` qui exige une pull request, une approbation et le contrôle de statut **Vérifications** provenant de GitHub Actions.

## Déploiement de démonstration sur Render

Le fichier [`render.yaml`](render.yaml) décrit un service Web Node.js 24 et une base PostgreSQL 17. Express sert le client compilé et l’API sur la même adresse HTTPS. Render injecte `DATABASE_URL` depuis la base et fournit `PORT`. Les ressources utilisent l’offre gratuite. La base gratuite expire 30 jours après sa création. [Limites de l’offre gratuite](https://render.com/docs/free#free-postgres)

1. Après fusion sur `main`, connectez le dépôt privé `Pauulloo10/findtwinss` dans Render avec **New → Blueprint**. Sélectionnez `main`, puis appliquez le fichier `render.yaml`. [Guide Render Blueprints](https://render.com/docs/infrastructure-as-code)
2. Une fois le déploiement prêt, ouvrez l’URL HTTPS indiquée par Render. L’accueil doit afficher **FindTwins**.
3. Ajoutez `/health` à cette même URL et vérifiez la réponse `{"status":"ok","database":"connected"}`. En cas d’échec, consultez les logs du service et vérifiez que la base est disponible dans Render.

Render déploie automatiquement les versions de `main` après la réussite des contrôles GitHub Actions. Les changements intégrés sur `dev` peuvent être testés localement avant cette publication.

## Vérifier la navigation en solo

Après les installations npm à la racine et dans le client, exécutez `npx playwright install chromium` puis `npm run test:e2e` à la racine. Le test démarre un client local isolé et simule une session invitée. Le rapport et le conducteur de démonstration sont dans `docs/`.
