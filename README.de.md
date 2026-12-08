# Gladys Decent Espresso

[English](README.md) · [Français](README.fr.md) · **Deutsch** · [Español](README.es.md)

[![Lizenz: Apache-2.0](https://img.shields.io/badge/Lizenz-Apache--2.0-blue.svg)](LICENSE)
[![Neueste Version](https://img.shields.io/github/v/release/William-De71/gladys-decent-espresso?sort=semver)](https://github.com/William-De71/gladys-decent-espresso/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/William-De71/gladys-decent-espresso/release.yml?branch=main&label=CI)](https://github.com/William-De71/gladys-decent-espresso/actions/workflows/release.yml)
[![Gladys](https://img.shields.io/badge/Gladys-%E2%89%A5%205.3.0-2f6fb5)](https://gladysassistant.com)

![Decent Espresso für Gladys Assistant](cover.jpg)

Externe Integration für [Gladys Assistant](https://gladysassistant.com) für **Decent-Espresso-Maschinen** (DE1-Familie), über **Decaid**, die Open-Source-App von Decent Espresso: Status, Temperaturen, Druck, Waage und Wassertank live, jeder Bezug mit seiner Kurve, die Profile, und Szenen, die die Maschine morgens wecken, schlafen legen, dir sagen, wenn der Tank leer ist, und deine Bezüge protokollieren.

Benutzerdokumentation: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

Nicht mit Decent Espresso verbunden. Geschrieben nach der veröffentlichten API von Decaid ([decentespresso/reaprime](https://github.com/decentespresso/reaprime): `assets/api/rest_v1.yml` und `websocket_v1.yml`) und getestet gegen ein erfundenes Decaid und einen echten WebSocket-Server; noch nicht gegen eine echte Maschine oder die simulierte Maschine von Decaid.

## Funktionen

- **Die Maschine hinter Decaid**: Gib die Adresse des Tablets oder Computers ein, auf dem Decaid läuft; die damit verbundene Maschine wird zu einem Gladys-Gerät, erkannt an ihrer Seriennummer.
- **Ein Gladys-Gerät pro Maschine**: Status, Schalter „Wach“ (wecken / schlafen), geladenes Profil, Brühgruppen- und Dampftemperatur, Druck, Waage, Wasserstand, letzter Bezug (Ertrag, Zeit), Bezüge gesamt.
- **Live, ohne Abfragen**: Die Integration hört auf die WebSocket-Streams von Decaid; Zustände gehen bei jedem Statuswechsel raus, sonst alle 5 s, während Wasser fließt, und jede Minute in Ruhe.
- **Wasser ist standardmäßig aus**: Wecken, Schlafen, Stoppen, Tarieren und Profil laden sind immer erlaubt; Espresso, Heißwasser, Spülen und Dampf brauchen einen Schalter.
- **5 Szenenauslöser**, **7 Szenenaktionen** und **3 Dashboard-Widgets** (unten), eine Taste **Verbindung testen**.
- Keine Laufzeitabhängigkeit außer dem Gladys-SDK (der WebSocket von Node 22).
- Vier Sprachen überall: Englisch, Französisch, Deutsch, Spanisch.

## Funktionsweise

![Architektur: Der Container der Integration verfolgt Decaid per WebSocket und steuert es über seine REST-API; Decaid spricht per Bluetooth oder USB mit der Maschine (Illustration)](docs/assets/architecture.svg)

```mermaid
flowchart LR
  G[(Gladys)] -- "REST /api/integration/v1/* + WebSocket" --> I[gladys-decent-espresso container]
  I -- "devices, changed states, scene events, widgets" --> G
  I -- "WebSocket /ws/v1: machine/snapshot, waterLevels, shotState, scale, devices, app/events" --> D[Decaid, port 8080]
  I -- "REST /api/v1: machine/info, machine/state, workflow, profiles, shots, scale/tare" --> D
  D -- "Bluetooth or USB" --> M[Decent DE1]
  S[(/data/state.json)] -- "machine seen behind each Decaid" --> I
```

Vom Wecker bis zum protokollierten Bezug:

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

Nur lokal: Decaid auf Port 8080 deines Netzwerks, seine REST-API und seine WebSocket-Streams. Decaid kündigt sich im Netzwerk nicht an: Seine Adresse wird in der Konfiguration eingegeben. Keine Daten verlassen dein Netzwerk.

## Geräte und Funktionen

| Funktion                 | Kategorie / Typ                | Einheit  |
| ------------------------ | ------------------------------ | -------- |
| Status                   | `text` / `text`                | —        |
| Wach                     | `switch` / binary (schreibbar) | —        |
| Geladenes Profil         | `text` / `text`                | —        |
| Brühgruppentemperatur    | `temperature-sensor` / decimal | °C       |
| Dampftemperatur          | `temperature-sensor` / decimal | °C       |
| Druck                    | `pressure-sensor` / decimal    | bar      |
| Waage (g)                | `counter-sensor` / decimal     | — (g)    |
| Wasserstand (mm)         | `counter-sensor` / integer     | — (mm)   |
| Letzter Bezug (g)        | `counter-sensor` / decimal     | — (g)    |
| Dauer des letzten Bezugs | `duration` / decimal           | Sekunden |
| Bezüge gesamt            | `counter-sensor` / integer     | —        |

Nur **Wach** ist schreibbar (weckt die Maschine oder legt sie schlafen; es fließt kein Wasser). Gladys hat keine Einheit für Gramm oder Millimeter: Das sind Zähler, deren Name „(g)“ oder „(mm)“ sagt.

## Szenenauslöser, Aktionen und Widgets

![Generierte Illustration der drei Widgets: die Decent-Maschine mit Kacheln, Status und Tasten, die Kurve des letzten Bezugs und die Profile von Decaid — kein Screenshot](docs/assets/widgets.de.png)

| Art      | Schlüssel            | Verwendung                                                                |
| -------- | -------------------- | ------------------------------------------------------------------------- |
| Auslöser | `shot_started`       | Präinfusion oder Bezug beginnt                                            |
| Auslöser | `shot_finished`      | Profil, Ertrag, Zeit, Spitzendruck, Stoppgrund, Zusammenfassung           |
| Auslöser | `water_low`          | Die Maschine stoppt und verlangt Wasser                                   |
| Auslöser | `machine_error`      | Ein Fehler der Maschine, mit seinem Code                                  |
| Auslöser | `connection_changed` | Decaid seit 90 s stumm (verloren) oder zurück                             |
| Aktion   | `wake_up`, `sleep`   | Die Maschine wecken; schlafen legen                                       |
| Aktion   | `start`              | Espresso, Heißwasser, Spülen oder Dampf („Wasserfluss erlauben“)          |
| Aktion   | `stop`               | Stoppen, was fließt (in Ruhe nichts)                                      |
| Aktion   | `load_profile`       | Nach Titel oder dessen Anfang                                             |
| Aktion   | `tare`               | Die mit Decaid verbundene Waage tarieren                                  |
| Aktion   | `last_shot`          | Der letzte Bezug, für eine Nachricht oder eine Sprachantwort              |
| Widget   | `machine`            | Kacheln, Status, Wasser, Aufwecken oder Schlafen, Tarieren, Profil, Start |
| Widget   | `last_shot`          | Die Kurve des letzten Bezugs, Ertrag, Zeit und Spitze                     |
| Widget   | `profiles`           | Die Profile von Decaid, das geladene zuerst, Profil laden                 |

Beispiele: werktags um 6:30 → Aufwecken → Profil „Default“ laden; wenn das Haus leer wird → Schlafen legen; wenn der Wassertank leer ist → eine Nachricht aufs Handy; wenn ein Bezug beendet ist → `{{triggerEvent.data.summary}}` aufs Handy senden.

## Voraussetzungen

- Gladys Assistant **5.3.0** oder neuer (ältere Instanzen können sie nicht installieren).
- Eine Decent-Espresso-Maschine, verbunden mit [Decaid](https://github.com/decentespresso/reaprime) (auf ihrem Tablet oder einem Computer), geöffnet, im selben Netzwerk wie Gladys.

## Installation

- **Aus dem Store**: Integrationen → Decent Espresso → Installieren.
- **Über die URL des Repositorys**: Integrationen → externe Integration → `https://github.com/William-De71/gladys-decent-espresso`.
- **Entwicklermodus**: `npm start` mit den von Gladys gelieferten Variablen starten (siehe Entwicklung).

## Konfiguration

| Feld oder Taste      | Standard    | Bedeutung                                                                |
| -------------------- | ----------- | ------------------------------------------------------------------------ |
| Adresse von Decaid   | —           | `192.168.1.40` (standardmäßig Port 8080); mehrere: durch Kommas getrennt |
| Wasserfluss erlauben | nein        | Espresso, Heißwasser, Spülen und Dampf aus Szenen und Widgets            |
| Sprache der Texte    | automatisch | Funktionsnamen und an Szenen übergebene Texte                            |
| Verbindung testen    | —           | Fragt jedes Decaid ab und zeigt, was es sieht                            |

## Verwendung

1. Öffne Decaid mit verbundener Maschine, gib seine Adresse ein und drücke **Verbindung testen** (Integrationen → Decent Espresso → Konfiguration).
2. **Entdecken**, dann die Maschine hinzufügen.
3. Die Widgets **Decent-Maschine**, **Letzter Bezug** und **Espresso-Profile** zu einem Dashboard hinzufügen.
4. Schreibe deine Szenen: morgens wecken, beim Gehen schlafen legen, eine Nachricht bei leerem Tank, ein Protokoll deiner Bezüge.

## Entwicklung

```bash
npm install
npm test                       # node --test, never touches the network
npm run lint                   # ESLint
npm run format:check           # Prettier
npx github:GladysAssistant/integration-store . --skip-image-check
scripts/build-cover.sh         # cover.jpg from docs/assets/cover.svg
docs/illustrations/render.sh   # docs/assets/widgets.<lang>.png
```

Lokal liest das SDK `GLADYS_HOST_API_URL`, `GLADYS_INTEGRATION_TOKEN` und `GLADYS_INTEGRATION_SELECTOR` (von Gladys im Entwicklermodus geliefert), und die Integration liest `TZ` (erste Schätzung der Sprache). `DEBUG=gladys-integration-sdk` zeigt die Logs des SDK. Ohne Maschine kann Decaid eine simulieren (und eine Waage): seine Einstellung `simulatedDevices` (`POST /api/v1/settings` mit `{"simulatedDevices": ["machine", "scale"]}`) in einer Desktop-Version von Decaid (Linux, macOS oder Windows), dann die Adresse dieses Computers in „Adresse von Decaid“ eingeben.

Die Tests decken den REST-Client ab (Adressen, Fehler, keine Maschine, keine Waage, Ablehnungen, Zeitüberschreitungen), das Modell einer Maschine (Status, ein ganzer Bezug, ein beim Aufheizen abgebrochener Espresso, der gespeicherte Bezug), die Geräte (von der Erkennung verlangte Felder, Kategorie-/Typ-Paare, Einheiten, Zustände), den echten WebSocket-Client gegen einen echten WebSocket-Server auf 127.0.0.1 (sechs Streams, Frames, Wiederverbindung, ein beim Start ausgeschaltetes Gateway), die Widgets (`validateWidgetContent`), das Manifest, die vier Sprachen, das Release-Skript und die ganze Integration gegen das falsche Gladys des SDK, ein erfundenes Decaid und falsche Streams (Gerät, Zustände, Auslöser, Aktionen, Wasserschalter, Wach-Schalter, Tasten, verlorenes Gateway, Neustart). `test/structure.test.js` friert alle bei Benutzern gespeicherten Schlüssel ein.

## Release-Prozess

![Release-Pipeline (Illustration)](docs/assets/release-pipeline.svg)

Jeder Merge auf `main` startet die CI und berechnet dann die Version aus den [Conventional Commits](https://www.conventionalcommits.org/de/) seit dem letzten Tag: `feat` → Minor, `fix` / `perf` → Patch, `!` oder `BREAKING CHANGE` → Major (ein Minor unter 1.0.0); `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build` allein veröffentlichen nichts. Der Changelog-Abschnitt wird erzeugt, der Tag gepusht, das Multi-Architektur-Image gebaut, dann erhält `main` den Release-Commit, das GitHub-Release wird erstellt und ein letzter Job prüft das öffentliche Image, den Store-Validator und das Topic.

- Der Titel des Pull Requests wird zum Squash-Commit und dann zur Changelog-Zeile: Schreibe ihn auf Englisch, für den Benutzer (`pr-title.yml` prüft ihn). Bearbeite `CHANGELOG.md` nie von Hand.
- 1.0.0 ist eine Entscheidung: Actions → Release → Run workflow mit `release-as: 1.0.0`. `dry-run` zeigt Version und Notizen, ohne etwas zu veröffentlichen.
- **Geschützter Branch**: Rulesets verlangen einen Pull Request auf `main` und sperren die Tags `v*`; nur der Maintainer und Deploy Keys kommen durch. Das Release pusht mit dem Deploy Key der Umgebung `release` (Secret `RELEASE_DEPLOY_KEY`, nur `main`): Ein Lauf von einem anderen Branch bekommt ihn nie. `build.yml` und `github-release.yml` starten nicht bei einem Tag: Das Release ruft sie auf, oder starte sie von Hand (Actions → Run workflow, mit `version` für das Image), um ein Release abzuschließen.
- Nach dem ersten Release das Paket `ghcr.io` öffentlich machen (Package settings → Change visibility), sonst kann Gladys es nicht laden.

## Fehlerbehebung

Siehe [docs/de.md](docs/de.md#fehlerbehebung). Melde Probleme mit den Versionen von Gladys, Decaid und der Integration, dem Modell der Maschine, dem Ergebnis von „Verbindung testen“ und den Logs der Integration.

## Mitwirken

Issues und Pull Requests sind willkommen. Führe `npm run format:check && npm run lint && npm test` aus, bevor du einen Pull Request öffnest, und lass alle externen IDs und gespeicherten Schlüssel unverändert (siehe [CLAUDE.md](CLAUDE.md)).

## Sicherheit

Siehe [SECURITY.md](SECURITY.md): Melde Schwachstellen privat. Die API von Decaid hat kein Passwort: Jeder in deinem Netzwerk kann die Maschine steuern, mit oder ohne Gladys. Lass Decaid in deinem lokalen Netzwerk und öffne seinen Port nie ins Internet. Wasserfluss aus Gladys ist standardmäßig aus.

## Kommende Screenshots

Die Bilder oben sind Illustrationen, keine Screenshots. Echte Screenshots kommen nach `docs/assets/screenshots/` (PNG, 1280 × 800): `configuration.png` (Adresse von Decaid, Wasserschalter und „Verbindung testen“), `discovery.png` (die gefundene Maschine), `device.png` (ihre Funktionen während eines Bezugs), `scene.png` (morgens wecken).

## Lizenz

[Apache-Lizenz 2.0](LICENSE) — siehe auch [NOTICE](NOTICE). Die Protokollfakten stammen aus der veröffentlichten API von Decaid (GPL-3.0-Repository); es wurde kein Code kopiert. Decent Espresso ist eine Marke ihres Inhabers und wird hier nur genannt, um zu sagen, mit welchen Maschinen die Integration funktioniert. Danke an die Dokumentation und das SDK von Gladys.
