# Gladys Decent Espresso

[English](README.md) · **Français** · [Deutsch](README.de.md) · [Español](README.es.md)

[![Licence : Apache-2.0](https://img.shields.io/badge/licence-Apache--2.0-blue.svg)](LICENSE)
[![Dernière version](https://img.shields.io/github/v/release/William-De71/gladys-decent-espresso?sort=semver)](https://github.com/William-De71/gladys-decent-espresso/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/William-De71/gladys-decent-espresso/release.yml?branch=main&label=CI)](https://github.com/William-De71/gladys-decent-espresso/actions/workflows/release.yml)
[![Gladys](https://img.shields.io/badge/Gladys-%E2%89%A5%205.3.0-2f6fb5)](https://gladysassistant.com)

![Decent Espresso pour Gladys Assistant](cover.jpg)

Intégration externe [Gladys Assistant](https://gladysassistant.com) pour les **machines Decent Espresso** (famille DE1), par **Decaid**, l’appli open source de Decent Espresso : l’état, les températures, la pression, la balance et le réservoir en direct, chaque shot avec sa courbe, les profils, et des scènes qui réveillent la machine le matin, la mettent en veille, vous préviennent quand le réservoir est vide et gardent une trace de vos shots.

Documentation utilisateur : [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

Non affiliée à Decent Espresso. Écrite d’après l’API publiée de Decaid ([decentespresso/reaprime](https://github.com/decentespresso/reaprime) : `assets/api/rest_v1.yml` et `websocket_v1.yml`) et testée contre une Decaid fictive et un vrai serveur WebSocket ; pas encore contre une vraie machine ni contre la machine simulée de Decaid.

## Fonctionnalités

- **La machine derrière Decaid** : saisissez l’adresse de la tablette ou de l’ordinateur qui fait tourner Decaid ; la machine qui y est connectée devient un appareil Gladys, identifié par son numéro de série.
- **Un appareil Gladys par machine** : état, interrupteur « Réveillée » (réveil / veille), profil chargé, températures du groupe et de la vapeur, pression, balance, niveau d’eau, dernier shot (rendement, durée), shots réalisés.
- **En direct, sans interrogation** : l’intégration écoute les flux WebSocket de Decaid ; les états partent à chaque changement d’état, sinon toutes les 5 s quand l’eau coule et toutes les minutes au repos.
- **L’eau est désactivée par défaut** : réveil, veille, arrêt, tare et chargement d’un profil sont toujours permis ; espresso, eau chaude, rinçage et vapeur demandent un réglage.
- **5 déclencheurs**, **7 actions de scène** et **3 widgets** (ci-dessous), un bouton **Tester la connexion**.
- Aucune dépendance d’exécution hormis le SDK de Gladys (le WebSocket de Node 22).
- Quatre langues partout : anglais, français, allemand, espagnol.

## Fonctionnement

![Architecture : le conteneur de l’intégration suit Decaid par WebSocket et la pilote par son API REST ; Decaid parle à la machine en Bluetooth ou USB (illustration)](docs/assets/architecture.svg)

```mermaid
flowchart LR
  G[(Gladys)] -- "REST /api/integration/v1/* + WebSocket" --> I[gladys-decent-espresso container]
  I -- "devices, changed states, scene events, widgets" --> G
  I -- "WebSocket /ws/v1: machine/snapshot, waterLevels, shotState, scale, devices, app/events" --> D[Decaid, port 8080]
  I -- "REST /api/v1: machine/info, machine/state, workflow, profiles, shots, scale/tare" --> D
  D -- "Bluetooth or USB" --> M[Decent DE1]
  S[(/data/state.json)] -- "machine seen behind each Decaid" --> I
```

Du réveil au shot enregistré :

```mermaid
sequenceDiagram
  participant U as User
  participant G as Gladys
  participant I as Integration
  participant D as Decaid
  I->>D: open the streams, GET /api/v1/devices, machine/info (serial)
  I->>G: discovered device
  U->>G: Discover, add the machine
  G->>I: scene action wake_up (6:30)
  I->>D: PUT /api/v1/machine/state/idle
  D-->>I: snapshot heating, then idle
  I->>G: state Ready
  D-->>I: snapshot espresso preinfusion
  I->>G: event shot_started
  D-->>I: shotState stop (targetWeight), snapshot idle
  I->>D: GET /api/v1/shots/latest, shots/<id>
  I->>G: event shot_finished (yield, time, peak)
```

### Transport

Local uniquement : Decaid sur le port 8080 de votre réseau, son API REST et ses flux WebSocket. Decaid ne s’annonce pas sur le réseau : son adresse est saisie dans la configuration. Aucune donnée ne quitte votre réseau.

## Appareils et fonctionnalités

| Fonctionnalité        | Catégorie / type               | Unité    |
| --------------------- | ------------------------------ | -------- |
| État                  | `text` / `text`                | —        |
| Réveillée             | `switch` / binary (modifiable) | —        |
| Profil chargé         | `text` / `text`                | —        |
| Température du groupe | `temperature-sensor` / decimal | °C       |
| Température vapeur    | `temperature-sensor` / decimal | °C       |
| Pression              | `pressure-sensor` / decimal    | bar      |
| Balance (g)           | `counter-sensor` / decimal     | — (g)    |
| Niveau d’eau (mm)     | `counter-sensor` / integer     | — (mm)   |
| Dernier shot (g)      | `counter-sensor` / decimal     | — (g)    |
| Durée du dernier shot | `duration` / decimal           | secondes |
| Shots réalisés        | `counter-sensor` / integer     | —        |

Seule **Réveillée** est modifiable (elle réveille la machine ou la met en veille ; aucune eau ne coule). Gladys n’a pas d’unité pour les grammes ni les millimètres : ce sont des compteurs dont le nom indique « (g) » ou « (mm) ».

## Déclencheurs, actions de scène et widgets

![Illustration générée des trois widgets : la machine Decent avec ses tuiles, son état et ses boutons, la courbe du dernier shot et les profils de Decaid — pas une capture d’écran](docs/assets/widgets.fr.png)

| Type        | Clé                  | Usage                                                                      |
| ----------- | -------------------- | -------------------------------------------------------------------------- |
| Déclencheur | `shot_started`       | La préinfusion ou l’extraction commence                                    |
| Déclencheur | `shot_finished`      | Profil, rendement, durée, pression maximale, raison de l’arrêt, résumé     |
| Déclencheur | `water_low`          | La machine s’arrête et réclame de l’eau                                    |
| Déclencheur | `machine_error`      | Une erreur de la machine, avec son code                                    |
| Déclencheur | `connection_changed` | Decaid muette depuis 90 s (perdue) ou de retour                            |
| Action      | `wake_up`, `sleep`   | Réveiller la machine ; la mettre en veille                                 |
| Action      | `start`              | Espresso, eau chaude, rinçage ou vapeur (« Autoriser l’écoulement d’eau ») |
| Action      | `stop`               | Arrêter ce qui coule (rien au repos)                                       |
| Action      | `load_profile`       | Par son titre ou son début                                                 |
| Action      | `tare`               | Tarer la balance connectée à Decaid                                        |
| Action      | `last_shot`          | Le dernier shot, pour un message ou une réponse vocale                     |
| Widget      | `machine`            | Tuiles, état, eau, Réveiller ou Veille, Tarer, Charger un profil, Lancer   |
| Widget      | `last_shot`          | La courbe du dernier shot, son rendement, sa durée et son pic              |
| Widget      | `profiles`           | Les profils de Decaid, le chargé en premier, Charger un profil             |

Exemples : en semaine à 6 h 30 → Réveiller → Charger le profil « Default » ; quand la maison devient vide → Mettre en veille ; quand le réservoir est vide → un message sur votre téléphone ; quand un shot est terminé → envoyer `{{triggerEvent.data.summary}}` sur votre téléphone.

## Prérequis

- Gladys Assistant **5.3.0** ou plus récent (les instances plus anciennes ne peuvent pas l’installer).
- Une machine Decent Espresso connectée à [Decaid](https://github.com/decentespresso/reaprime) (sur sa tablette ou un ordinateur), ouverte, sur le même réseau que Gladys.

## Installation

- **Depuis le store** : Intégrations → Decent Espresso → Installer.
- **Depuis l’URL du dépôt** : Intégrations → intégration externe → `https://github.com/William-De71/gladys-decent-espresso`.
- **Mode développeur** : lancez `npm start` avec les variables fournies par Gladys (voir Développement).

## Configuration

| Champ ou bouton              | Défaut      | Signification                                                                 |
| ---------------------------- | ----------- | ----------------------------------------------------------------------------- |
| Adresse de Decaid            | —           | `192.168.1.40` (port 8080 par défaut) ; plusieurs : séparées par des virgules |
| Autoriser l’écoulement d’eau | non         | Espresso, eau chaude, rinçage et vapeur depuis les scènes et les widgets      |
| Langue des textes            | automatique | Noms des fonctionnalités et textes transmis aux scènes                        |
| Tester la connexion          | —           | Interroge chaque Decaid et affiche ce qu’elle voit                            |

## Utilisation

1. Ouvrez Decaid avec la machine connectée, saisissez son adresse, puis appuyez sur **Tester la connexion** (Intégrations → Decent Espresso → Configuration).
2. **Découvrir**, puis ajoutez la machine.
3. Ajoutez les widgets **Machine Decent**, **Dernier shot** et **Profils d’espresso** à un tableau de bord.
4. Écrivez vos scènes : réveil le matin, veille en partant, un message quand le réservoir est vide, une trace de vos shots.

## Développement

```bash
npm install
npm test                       # node --test, never touches the network
npm run lint                   # ESLint
npm run format:check           # Prettier
npx github:GladysAssistant/integration-store . --skip-image-check
scripts/build-cover.sh         # cover.jpg from docs/assets/cover.svg
docs/illustrations/render.sh   # docs/assets/widgets.<lang>.png
```

En local, le SDK lit `GLADYS_HOST_API_URL`, `GLADYS_INTEGRATION_TOKEN` et `GLADYS_INTEGRATION_SELECTOR` (fournis par Gladys en mode développeur), et l’intégration lit `TZ` (première estimation de la langue). `DEBUG=gladys-integration-sdk` affiche les journaux du SDK. Sans machine, Decaid peut en simuler une (et une balance) : son réglage `simulatedDevices` (`POST /api/v1/settings` avec `{"simulatedDevices": ["machine", "scale"]}`) sur une version de bureau de Decaid (Linux, macOS ou Windows), puis saisissez l’adresse de cet ordinateur dans « Adresse de Decaid ».

Les tests couvrent le client REST (adresses, erreurs, machine absente, balance absente, refus, délais), le modèle d’une machine (états, un shot complet, un espresso abandonné pendant la chauffe, le shot enregistré), les appareils (champs exigés par la découverte, couples catégorie / type, unités, états), le vrai client WebSocket contre un vrai serveur WebSocket sur 127.0.0.1 (six flux, trames, reconnexion, passerelle éteinte au démarrage), les widgets (`validateWidgetContent`), le manifeste, les quatre langues, le script de release, et toute l’intégration contre le faux Gladys du SDK, une Decaid fictive et de faux flux (appareil, états, déclencheurs, actions, réglage de l’eau, interrupteur de réveil, boutons, passerelle perdue, redémarrage). `test/structure.test.js` fige toutes les clés stockées chez les utilisateurs.

## Processus de release

![Pipeline de release (illustration)](docs/assets/release-pipeline.svg)

Chaque fusion sur `main` lance la CI, puis calcule la version d’après les [Conventional Commits](https://www.conventionalcommits.org/fr/) depuis le dernier tag : `feat` → mineure, `fix` / `perf` → correctif, `!` ou `BREAKING CHANGE` → majeure (une mineure sous 1.0.0) ; `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build` seuls ne publient rien. La section du changelog est générée, le tag poussé, l’image multi-architecture construite, puis `main` reçoit le commit de release, la GitHub Release est créée et un dernier job vérifie l’image publique, le validateur du store et le topic.

- Le titre de la pull request devient le commit squash, puis la ligne du changelog : écrivez-le en anglais, pour l’utilisateur (`pr-title.yml` le vérifie). N’éditez jamais `CHANGELOG.md` à la main.
- La 1.0.0 est une décision : Actions → Release → Run workflow avec `release-as: 1.0.0`. `dry-run` affiche la version et les notes sans rien publier.
- **Branche protégée** : des rulesets imposent une pull request sur `main` et verrouillent les tags `v*` ; seuls le mainteneur et les deploy keys passent. La release pousse avec la deploy key de l’environnement `release` (secret `RELEASE_DEPLOY_KEY`, `main` seulement) : un run lancé depuis une autre branche ne l’obtient jamais. `build.yml` et `github-release.yml` ne démarrent pas sur un tag : la release les appelle, ou lancez-les à la main (Actions → Run workflow, avec `version` pour l’image) pour finir une release.
- Après la première release, rendez public le package `ghcr.io` (Package settings → Change visibility), sinon Gladys ne peut pas le télécharger.

## Dépannage

Voir [docs/fr.md](docs/fr.md#dépannage). Signalez les problèmes avec les versions de Gladys, de Decaid et de l’intégration, le modèle de la machine, le résultat de « Tester la connexion » et les journaux de l’intégration.

## Contribuer

Issues et pull requests bienvenues. Lancez `npm run format:check && npm run lint && npm test` avant d’ouvrir une pull request, et gardez inchangés les identifiants externes et les clés stockées (voir [CLAUDE.md](CLAUDE.md)).

## Sécurité

Voir [SECURITY.md](SECURITY.md) : signalez les failles en privé. L’API de Decaid n’a pas de mot de passe : toute personne sur votre réseau peut piloter la machine, avec ou sans Gladys. Gardez Decaid sur votre réseau local et n’ouvrez jamais son port sur Internet. L’écoulement d’eau depuis Gladys est désactivé par défaut.

## Captures à venir

Les images ci-dessus sont des illustrations, pas des captures d’écran. Les vraies captures iront dans `docs/assets/screenshots/` (PNG, 1280 × 800) : `configuration.png` (l’adresse de Decaid, le réglage de l’eau et « Tester la connexion »), `discovery.png` (la machine trouvée), `device.png` (ses fonctionnalités pendant un shot), `scene.png` (réveil le matin).

## Licence

[Licence Apache 2.0](LICENSE) — voir aussi [NOTICE](NOTICE). Les faits du protocole viennent de l’API publiée de Decaid (dépôt GPL-3.0) ; aucun code n’a été copié. Decent Espresso est une marque de son propriétaire, citée ici seulement pour dire avec quelles machines l’intégration fonctionne. Merci à la documentation et au SDK de Gladys.
