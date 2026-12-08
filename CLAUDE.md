# CLAUDE.md

Project rules for coding assistants (Claude Code reads this file) and for human
contributors.

## What this is

A Gladys Assistant **external integration** for **Decent Espresso machines**
(DE1 family): a Node.js service (Node 22+, ESM, no build step) that runs in
its own sandboxed Docker container and talks to Gladys through
[`@gladysassistant/integration-sdk`](https://github.com/GladysAssistant/integration-sdk-js).
It has no other runtime dependency: the WebSocket client is the one of Node.
A Decent machine talks Bluetooth or USB to its tablet; the integration reaches
it through **Decaid**, the open source app of Decent Espresso (formerly REA /
Streamline Bridge), which serves a REST API (`/api/v1`) and WebSocket streams
(`/ws/v1`) on port 8080, without authentication. The protocol facts come from
its published API,
[decentespresso/reaprime](https://github.com/decentespresso/reaprime)
(`assets/api/rest_v1.yml`, `assets/api/websocket_v1.yml`, `doc/Api.md`;
GPL-3.0: protocol facts only, never its code). Transport: local. Decaid
announces nothing on the network: its address is typed in the configuration.

## Commands

```bash
npm install
npm test                                  # node --test, the built-in runner
node --test test/app.test.js              # one file
DEBUG=gladys-integration-sdk npm test     # with the SDK debug logs
npm run coverage                          # tests with the coverage of node --test
npm run lint                              # ESLint
npm run format:check                      # Prettier, as the CI runs it
npm run format                            # Prettier, fix in place
npx github:GladysAssistant/integration-store . --skip-image-check   # store checks
scripts/build-cover.sh                    # cover.jpg from docs/assets/cover.svg
docs/illustrations/render.sh              # docs/assets/widgets.<lang>.png
node .github/scripts/release.mjs next     # the version the next release would get
```

Without a machine, a desktop build of Decaid (Linux, macOS, Windows) simulates
one and a scale: `POST /api/v1/settings` with
`{"simulatedDevices": ["machine", "scale"]}`.

## Architecture

```
index.js                SDK wiring only (new GladysIntegration + createApp)
src/app.js              every handler, registered before connect(); the
                        gateways of the configuration, their streams, the
                        machine behind each (GET /machine/info, kept in
                        /data), throttled states, triggers, commands behind
                        "Allow starting water", the awake switch, widgets,
                        the 5 s clock (due states, lost gateways)
src/decent-api.js       the REST client: addresses typed, timeouts, errors
                        (no machine, no scale, refused), info, devices,
                        machine info and state, water levels, workflow,
                        profiles, shots, tare
src/live.js             the WebSocket client: six streams per gateway
                        (machine/snapshot, waterLevels, shotState,
                        scale/snapshot, devices, app/events), reconnects
                        after a close or a failed connection
src/machine.js          the model of a gateway and its machine: statuses from
                        the snapshots, shot detection (started, ended), water
                        low, errors, the saved shot
src/device.js           one Gladys device per machine, its features and states
src/events.js           scene trigger and action keys, shot data
src/widgets.js          machine, last shot and profiles widgets
src/state.js            /data/state.json: the machine seen behind each gateway
src/config.js           configuration (gateways, water, language)
src/i18n.js             runtime texts, en / fr / de / es
gladys-assistant-integration.json   manifest
docs/{en,fr,de,es}.md   user documentation, re-hosted by the store
docs/illustrations/     generated widget images (render.sh, gen.mjs, render.js)
test/helpers/decaid.js  a made-up Decaid (REST) and fake streams
test/live.test.js       the real client against a real WebSocket server on 127.0.0.1
.github/scripts/release.mjs   version, changelog, bump (tested in test/)
```

## Rules

- **Water flows only when allowed.** "Allow starting water" is off by default;
  `espresso`, `hotWater`, `flush` and `steam` go through `setState()`, which
  refuses them without it. Waking up (`idle`), sleep (`sleeping`), stop,
  tare and loading a profile are always allowed. Stop sends nothing at rest:
  `idle` would wake a sleeping machine up.
- **Only `awake` is writable** (`onSetValue`: `idle` or `sleeping`); every
  other feature is read-only.
- **Listen, never write on a socket.** The streams are only listened to;
  commands go through REST.
- **Node's WebSocket fires `error` alone when a connection fails** (no
  `close`): live.js ends an attempt on either, once.
- **External ids are forever**, and so is every key users store: the device
  external id `ext:<selector>:machine:<serial lower-case>` (else the address
  of the gateway), the feature keys (`status`, `awake`, `profile`,
  `group_temperature`, `steam_temperature`, `pressure`, `weight`,
  `water_level`, `last_shot_weight`, `last_shot_duration`, `total_shots`),
  feature `category` / `type` / `unit` / `min` / `max` / `step`, the keys of
  `config_schema`, the select values, `actions`, the widgets and their
  `machine` setting, the widget button actions (`wake_up`, `sleep`, `tare`,
  `load_profile`, `start`, `stop`), the scene triggers (fields, options,
  variables) and scene actions (fields, options, outputs).
  `test/structure.test.js` compares them to
  `test/fixtures/discovery.baseline.json`: never update the baseline to make a
  test pass without a documented migration.
- **Category / type pairs**: `text` / `text` published as `{ text }`; Gladys
  has no gram nor millimetre unit and accepts no unit on a counter sensor:
  the weights and the water level are `counter-sensor` without unit, their
  names say "(g)" and "(mm)".
- **`should_poll` stays false**: Decaid pushes its frames; the states are
  published at a status change, else every 5 s while water flows and every
  60 s at rest (`publishChangedStates` drops the unchanged ones).
- **Scene events**: one per transition seen live, only for created devices;
  `shot_finished` waits for the shot saved by Decaid (3 tries, 3 s apart) and
  falls back to the live values; `connection_changed` lost after 90 s of
  silence of the devices stream.
- **Gladys does not pass DEBUG / LOG_LEVEL to the container**: never tell a
  store user to set them; "Test the connection" is the diagnostic button.
- **The container rootfs is read-only.** Write only under `/data`.
- **Four languages.** Every user-facing text (manifest, runtime messages in
  `src/i18n.js`, `docs/*.md`, README) exists in English, French, German and
  Spanish. `test/i18n.test.js` checks it.
- **Widget budget**: 8 components, 4 buttons; the machine widget shows the
  buttons that fit the status.
- **Widget images.** After any change to the content of a widget, run
  `docs/illustrations/render.sh` again and look at the four PNG files.
- **No copied code.** The protocol facts come from the API documents of Decaid.
- **Versions belong to the Release workflow**: never edit `version` in
  `package.json`, the lockfile or the manifest, nor the `docker_image` tag.
  The version stays below 1.0.0 until the maintainer runs the Release workflow
  with `release-as: 1.0.0`.
- **Changelog.** Never edit CHANGELOG.md by hand, it is generated at the
  release. Write the PR title as the line the user will read.
- **Commits and PR titles** follow Conventional Commits, in English: `feat` ->
  minor, `fix` / `perf` -> patch, `!` or `BREAKING CHANGE:` -> major (minor
  below 1.0.0); `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build`
  release nothing.
- **Manifest.** Texts are objects `{ "en", "fr", "de", "es" }`; the catalog
  `description` holds 10 to 100 characters per language; the file stays under
  100 KB. `>=5.3.0`; no `countries`; no permission. Transport: `["local"]`.
- **CI smoke test.** `ci.yml` counts the features (11) and the states of an
  idle machine (5) in the Docker image: update it with the features.
- **Forum drafts** (`.github/forum-*.md`) are never committed.
- **Style.** Prettier formats, ESLint catches mistakes. Comments explain why,
  in English. Tests never touch the network (live.test.js stays on 127.0.0.1).
