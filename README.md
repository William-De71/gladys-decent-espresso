# Gladys Decent Espresso

**English** · [Français](README.fr.md) · [Deutsch](README.de.md) · [Español](README.es.md)

[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)
[![Latest release](https://img.shields.io/github/v/release/William-De71/gladys-decent-espresso?sort=semver)](https://github.com/William-De71/gladys-decent-espresso/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/William-De71/gladys-decent-espresso/release.yml?branch=main&label=CI)](https://github.com/William-De71/gladys-decent-espresso/actions/workflows/release.yml)
[![Gladys](https://img.shields.io/badge/Gladys-%E2%89%A5%205.3.0-2f6fb5)](https://gladysassistant.com)

![Decent Espresso for Gladys Assistant](cover.jpg)

[Gladys Assistant](https://gladysassistant.com) external integration for **Decent Espresso machines** (DE1 family), through **Decaid**, the open source app of Decent Espresso: the status, temperatures, pressure, scale and water tank live, every shot with its curve, the profiles, and scenes that wake the machine up in the morning, put it to sleep, tell you when the tank is empty and log your shots.

User documentation: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

Not affiliated with Decent Espresso. Written after the published API of Decaid ([decentespresso/reaprime](https://github.com/decentespresso/reaprime): `assets/api/rest_v1.yml` and `websocket_v1.yml`) and tested against a made-up Decaid and a real WebSocket server; not yet against a real machine nor the simulated machine of Decaid.

## Features

- **The machine behind Decaid**: type the address of the tablet or computer running Decaid; the machine connected to it becomes one Gladys device, keyed by its serial number.
- **One Gladys device per machine**: status, awake switch (wake up / sleep), loaded profile, group and steam temperatures, pressure, scale, water level, last shot (yield, time), shots made.
- **Live, without polling**: the integration listens to the WebSocket streams of Decaid; states are sent when the status changes, else every 5 s while water flows and every minute at rest.
- **Water is off by default**: waking up, sleep, stop, tare and loading a profile are always allowed; espresso, hot water, flush and steam need a switch.
- **5 scene triggers**, **7 scene actions** and **3 dashboard widgets** (below), a **Test the connection** button.
- No runtime dependency but the Gladys SDK (the WebSocket of Node 22).
- Four languages everywhere: English, French, German, Spanish.

## How it works

![Architecture: the integration container follows Decaid over WebSocket and drives it over its REST API; Decaid talks to the machine over Bluetooth or USB (illustration)](docs/assets/architecture.svg)

```mermaid
flowchart LR
  G[(Gladys)] -- "REST /api/integration/v1/* + WebSocket" --> I[gladys-decent-espresso container]
  I -- "devices, changed states, scene events, widgets" --> G
  I -- "WebSocket /ws/v1: machine/snapshot, waterLevels, shotState, scale, devices, app/events" --> D[Decaid, port 8080]
  I -- "REST /api/v1: machine/info, machine/state, workflow, profiles, shots, scale/tare" --> D
  D -- "Bluetooth or USB" --> M[Decent DE1]
  S[(/data/state.json)] -- "machine seen behind each Decaid" --> I
```

From the alarm clock to a logged shot:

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

Local only: Decaid on port 8080 of your network, its REST API and its WebSocket streams. Decaid announces nothing on the network: its address is typed in the configuration. No data leaves your network.

## Devices and features

| Feature                  | Category / type                | Unit    |
| ------------------------ | ------------------------------ | ------- |
| Status                   | `text` / `text`                | —       |
| Awake                    | `switch` / binary (writable)   | —       |
| Loaded profile           | `text` / `text`                | —       |
| Group temperature        | `temperature-sensor` / decimal | °C      |
| Steam heater temperature | `temperature-sensor` / decimal | °C      |
| Pressure                 | `pressure-sensor` / decimal    | bar     |
| Scale (g)                | `counter-sensor` / decimal     | — (g)   |
| Water level (mm)         | `counter-sensor` / integer     | — (mm)  |
| Last shot (g)            | `counter-sensor` / decimal     | — (g)   |
| Last shot duration       | `duration` / decimal           | seconds |
| Shots made               | `counter-sensor` / integer     | —       |

Only **Awake** is writable (it wakes the machine up or puts it to sleep; no water flows). Gladys has no unit for grams nor millimetres: those are counter sensors whose names say "(g)" or "(mm)".

## Scene triggers, actions and widgets

![Generated illustration of the three widgets: the Decent machine with its tiles, status and buttons, the curve of the last shot, and the profiles of Decaid — not a screenshot](docs/assets/widgets.en.png)

| Kind    | Key                  | Use                                                                 |
| ------- | -------------------- | ------------------------------------------------------------------- |
| Trigger | `shot_started`       | Preinfusion or pour begins                                          |
| Trigger | `shot_finished`      | Profile, yield, time, peak pressure, stop reason, summary           |
| Trigger | `water_low`          | The machine stops and asks for water                                |
| Trigger | `machine_error`      | An error of the machine, with its code                              |
| Trigger | `connection_changed` | Decaid silent for 90 s (lost) or back                               |
| Action  | `wake_up`, `sleep`   | Wake the machine up; put it to sleep                                |
| Action  | `start`              | Espresso, hot water, flush or steam (needs "Allow starting water")  |
| Action  | `stop`               | Stop what flows (nothing at rest)                                   |
| Action  | `load_profile`       | By title or the beginning of it                                     |
| Action  | `tare`               | Tare the scale connected to Decaid                                  |
| Action  | `last_shot`          | The last shot, for a message or a spoken answer                     |
| Widget  | `machine`            | Tiles, status, water, Wake up or Sleep, Tare, Load a profile, Start |
| Widget  | `last_shot`          | The curve of the last shot, its yield, time and peak                |
| Widget  | `profiles`           | The profiles of Decaid, the loaded one first, Load a profile        |

Examples: weekdays at 6:30 → Wake up → Load a profile "Default"; when the house becomes empty → Put to sleep; when the water tank is empty → a message on your phone; when a shot is finished → send `{{triggerEvent.data.summary}}` to your phone.

## Requirements

- Gladys Assistant **5.3.0** or later (older instances cannot install it).
- A Decent Espresso machine connected to [Decaid](https://github.com/decentespresso/reaprime) (on its tablet or a computer), open, on the same network as Gladys.

## Installation

- **From the store**: Integrations → Decent Espresso → Install.
- **From the repository URL**: Integrations → external integration → `https://github.com/William-De71/gladys-decent-espresso`.
- **Developer mode**: run `npm start` with the variables given by Gladys (see Development).

## Configuration

| Field or button       | Default   | Meaning                                                             |
| --------------------- | --------- | ------------------------------------------------------------------- |
| Address of Decaid     | —         | `192.168.1.40` (port 8080 by default); several: separated by commas |
| Allow starting water  | no        | Espresso, hot water, flush and steam from scenes and widgets        |
| Language of the texts | automatic | Feature names and the texts given to scenes                         |
| Test the connection   | —         | Asks each Decaid what it sees and shows the answer                  |

## Usage

1. Open Decaid with the machine connected, type its address, then press **Test the connection** (Integrations → Decent Espresso → Configuration).
2. **Discover**, then add the machine.
3. Add the **Decent machine**, **Last shot** and **Espresso profiles** widgets to a dashboard.
4. Write your scenes: wake it up in the morning, sleep when you leave, a message when the tank is empty, a log of your shots.

## Development

```bash
npm install
npm test                       # node --test, never touches the network
npm run lint                   # ESLint
npm run format:check           # Prettier
npx github:GladysAssistant/integration-store . --skip-image-check
scripts/build-cover.sh         # cover.jpg from docs/assets/cover.svg
docs/illustrations/render.sh   # docs/assets/widgets.<lang>.png
```

Locally, the SDK reads `GLADYS_HOST_API_URL`, `GLADYS_INTEGRATION_TOKEN` and `GLADYS_INTEGRATION_SELECTOR` (given by Gladys in developer mode), and the integration reads `TZ` (first guess of the language). `DEBUG=gladys-integration-sdk` shows the SDK logs. Without a machine, Decaid can simulate one (and a scale): its setting `simulatedDevices` (`POST /api/v1/settings` with `{"simulatedDevices": ["machine", "scale"]}`) on a desktop build of Decaid (Linux, macOS or Windows), then type the address of that computer in "Address of Decaid".

The tests cover the REST client (addresses, errors, no machine, no scale, refusals, timeouts), the model of a machine (statuses, a full shot, an espresso left while heating, the saved shot), the devices (fields Discovery requires, category / type pairs, units, states), the real WebSocket client against a real WebSocket server on 127.0.0.1 (six streams, frames, reconnection, a gateway down at start-up), the widgets (`validateWidgetContent`), the manifest, the four languages, the release script, and the whole integration against the fake Gladys of the SDK, a made-up Decaid and fake streams (device, states, triggers, actions, the water switch, the awake switch, buttons, a lost gateway, restart). `test/structure.test.js` freezes every key users store.

## Release process

![Release pipeline (illustration)](docs/assets/release-pipeline.svg)

Every merge on `main` runs the CI, then computes the version from the [Conventional Commits](https://www.conventionalcommits.org/) since the last tag: `feat` → minor, `fix` / `perf` → patch, `!` or `BREAKING CHANGE` → major (a minor below 1.0.0); `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build` alone publish nothing. The changelog section is generated, the tag pushed, the multi-architecture image built, then `main` receives the release commit, the GitHub Release is created and a last job checks the public image, the store validator and the topic.

- The pull request title becomes the squash commit, then the changelog line: write it in English, for the user (`pr-title.yml` checks it). Never edit `CHANGELOG.md` by hand.
- 1.0.0 is a decision: Actions → Release → Run workflow with `release-as: 1.0.0`. `dry-run` shows the version and the notes without publishing.
- **Protected branch**: rulesets require a pull request on `main` and lock the `v*` tags; only the maintainer and deploy keys get through. The release pushes with the deploy key of the `release` environment (secret `RELEASE_DEPLOY_KEY`, `main` only): a run from another branch never gets it. `build.yml` and `github-release.yml` do not start on a tag: the release calls them, or run them by hand (Actions → Run workflow, with `version` for the image) to finish a release.
- After the first release, make the `ghcr.io` package public (Package settings → Change visibility), or Gladys cannot pull it.

## Troubleshooting

See [docs/en.md](docs/en.md#troubleshooting). Report issues with the versions of Gladys, of Decaid and of the integration, the model of the machine, the result of "Test the connection" and the logs of the integration.

## Contributing

Issues and pull requests are welcome. Run `npm run format:check && npm run lint && npm test` before opening a pull request, and keep every external id and stored key unchanged (see [CLAUDE.md](CLAUDE.md)).

## Security

See [SECURITY.md](SECURITY.md): report vulnerabilities privately. The API of Decaid has no password: anyone on your network can drive the machine, with or without Gladys. Keep Decaid on your local network and never open its port to the Internet. Starting water from Gladys is off by default.

## Screenshots to come

The images above are illustrations, not screenshots. Real screenshots will go in `docs/assets/screenshots/` (PNG, 1280 × 800): `configuration.png` (the address of Decaid, the water switch and "Test the connection"), `discovery.png` (the machine found), `device.png` (its features during a shot), `scene.png` (wake up in the morning).

## License

[Apache License 2.0](LICENSE) — see also [NOTICE](NOTICE). The protocol facts come from the published API of Decaid (GPL-3.0 repository); no code was copied. Decent Espresso is a trademark of its owner, named here only to say which machines the integration works with. Thanks to the Gladys documentation and SDK.
