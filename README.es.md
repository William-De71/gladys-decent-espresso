# Gladys Decent Espresso

[English](README.md) · [Français](README.fr.md) · [Deutsch](README.de.md) · **Español**

[![Licencia: Apache-2.0](https://img.shields.io/badge/licencia-Apache--2.0-blue.svg)](LICENSE)
[![Última versión](https://img.shields.io/github/v/release/William-De71/gladys-decent-espresso?sort=semver)](https://github.com/William-De71/gladys-decent-espresso/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/William-De71/gladys-decent-espresso/release.yml?branch=main&label=CI)](https://github.com/William-De71/gladys-decent-espresso/actions/workflows/release.yml)
[![Gladys](https://img.shields.io/badge/Gladys-%E2%89%A5%205.3.0-2f6fb5)](https://gladysassistant.com)

![Decent Espresso para Gladys Assistant](cover.jpg)

Integración externa de [Gladys Assistant](https://gladysassistant.com) para las **cafeteras Decent Espresso** (familia DE1), a través de **Decaid**, la app de código abierto de Decent Espresso: el estado, las temperaturas, la presión, la báscula y el depósito en directo, cada shot con su curva, los perfiles, y escenas que despiertan la máquina por la mañana, la ponen en reposo, le avisan cuando el depósito está vacío y registran sus shots.

Documentación de usuario: [English](docs/en.md) · [Français](docs/fr.md) · [Deutsch](docs/de.md) · [Español](docs/es.md).

Sin afiliación con Decent Espresso. Escrita a partir de la API publicada de Decaid ([decentespresso/reaprime](https://github.com/decentespresso/reaprime): `assets/api/rest_v1.yml` y `websocket_v1.yml`) y probada contra un Decaid ficticio y un servidor WebSocket real; todavía no contra una máquina real ni contra la máquina simulada de Decaid.

## Funciones

- **La máquina detrás de Decaid**: escriba la dirección de la tableta u ordenador que ejecuta Decaid; la máquina conectada se convierte en un dispositivo de Gladys, identificado por su número de serie.
- **Un dispositivo de Gladys por máquina**: estado, interruptor «Despierta» (despertar / reposo), perfil cargado, temperaturas del grupo y del vapor, presión, báscula, nivel de agua, último shot (rendimiento, tiempo), shots realizados.
- **En directo, sin consultas**: la integración escucha los flujos WebSocket de Decaid; los estados se envían en cada cambio de estado, si no cada 5 s mientras sale agua y cada minuto en reposo.
- **El agua está desactivada por defecto**: despertar, reposo, detener, tarar y cargar un perfil siempre están permitidos; espresso, agua caliente, enjuague y vapor necesitan un ajuste.
- **5 disparadores**, **7 acciones de escena** y **3 widgets** (abajo), un botón **Probar la conexión**.
- Ninguna dependencia de ejecución salvo el SDK de Gladys (el WebSocket de Node 22).
- Cuatro idiomas en todas partes: inglés, francés, alemán, español.

## Funcionamiento

![Arquitectura: el contenedor de la integración sigue Decaid por WebSocket y la controla por su API REST; Decaid habla con la máquina por Bluetooth o USB (ilustración)](docs/assets/architecture.svg)

```mermaid
flowchart LR
  G[(Gladys)] -- "REST /api/integration/v1/* + WebSocket" --> I[gladys-decent-espresso container]
  I -- "devices, changed states, scene events, widgets" --> G
  I -- "WebSocket /ws/v1: machine/snapshot, waterLevels, shotState, scale, devices, app/events" --> D[Decaid, port 8080]
  I -- "REST /api/v1: machine/info, machine/state, workflow, profiles, shots, scale/tare" --> D
  D -- "Bluetooth or USB" --> M[Decent DE1]
  S[(/data/state.json)] -- "machine seen behind each Decaid" --> I
```

Del despertador al shot registrado:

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

### Transporte

Solo local: Decaid en el puerto 8080 de su red, su API REST y sus flujos WebSocket. Decaid no se anuncia en la red: su dirección se escribe en la configuración. Ningún dato sale de su red.

## Dispositivos y funciones

| Función                  | Categoría / tipo                | Unidad   |
| ------------------------ | ------------------------------- | -------- |
| Estado                   | `text` / `text`                 | —        |
| Despierta                | `switch` / binary (modificable) | —        |
| Perfil cargado           | `text` / `text`                 | —        |
| Temperatura del grupo    | `temperature-sensor` / decimal  | °C       |
| Temperatura del vapor    | `temperature-sensor` / decimal  | °C       |
| Presión                  | `pressure-sensor` / decimal     | bar      |
| Báscula (g)              | `counter-sensor` / decimal      | — (g)    |
| Nivel de agua (mm)       | `counter-sensor` / integer      | — (mm)   |
| Último shot (g)          | `counter-sensor` / decimal      | — (g)    |
| Duración del último shot | `duration` / decimal            | segundos |
| Shots realizados         | `counter-sensor` / integer      | —        |

Solo **Despierta** es modificable (despierta la máquina o la pone en reposo; no sale agua). Gladys no tiene unidad para gramos ni milímetros: son contadores cuyo nombre indica «(g)» o «(mm)».

## Disparadores, acciones de escena y widgets

![Ilustración generada de los tres widgets: la máquina Decent con sus mosaicos, estado y botones, la curva del último shot y los perfiles de Decaid — no es una captura de pantalla](docs/assets/widgets.es.png)

| Tipo       | Clave                | Uso                                                                    |
| ---------- | -------------------- | ---------------------------------------------------------------------- |
| Disparador | `shot_started`       | Empieza la preinfusión o la extracción                                 |
| Disparador | `shot_finished`      | Perfil, rendimiento, tiempo, presión máxima, motivo de parada, resumen |
| Disparador | `water_low`          | La máquina se detiene y pide agua                                      |
| Disparador | `machine_error`      | Un error de la máquina, con su código                                  |
| Disparador | `connection_changed` | Decaid callada durante 90 s (perdida) o de vuelta                      |
| Acción     | `wake_up`, `sleep`   | Despertar la máquina; ponerla en reposo                                |
| Acción     | `start`              | Espresso, agua caliente, enjuague o vapor («Permitir que salga agua»)  |
| Acción     | `stop`               | Detener lo que sale (nada en reposo)                                   |
| Acción     | `load_profile`       | Por su título o su comienzo                                            |
| Acción     | `tare`               | Tarar la báscula conectada a Decaid                                    |
| Acción     | `last_shot`          | El último shot, para un mensaje o una respuesta de voz                 |
| Widget     | `machine`            | Mosaicos, estado, agua, Despertar o Dormir, Tarar, Perfil, Iniciar     |
| Widget     | `last_shot`          | La curva del último shot, su rendimiento, tiempo y pico                |
| Widget     | `profiles`           | Los perfiles de Decaid, el cargado primero, Cargar perfil              |

Ejemplos: entre semana a las 6:30 → Despertar → Cargar el perfil «Default»; cuando la casa se queda vacía → Poner en reposo; cuando el depósito está vacío → un mensaje en su teléfono; cuando termina un shot → enviar `{{triggerEvent.data.summary}}` a su teléfono.

## Requisitos

- Gladys Assistant **5.3.0** o posterior (las instancias más antiguas no pueden instalarla).
- Una cafetera Decent Espresso conectada a [Decaid](https://github.com/decentespresso/reaprime) (en su tableta o en un ordenador), abierta, en la misma red que Gladys.

## Instalación

- **Desde la tienda**: Integraciones → Decent Espresso → Instalar.
- **Desde la URL del repositorio**: Integraciones → integración externa → `https://github.com/William-De71/gladys-decent-espresso`.
- **Modo desarrollador**: ejecute `npm start` con las variables que da Gladys (ver Desarrollo).

## Configuración

| Campo o botón           | Por defecto | Significado                                                           |
| ----------------------- | ----------- | --------------------------------------------------------------------- |
| Dirección de Decaid     | —           | `192.168.1.40` (puerto 8080 por defecto); varias: separadas por comas |
| Permitir que salga agua | no          | Espresso, agua caliente, enjuague y vapor desde escenas y widgets     |
| Idioma de los textos    | automático  | Nombres de las funciones y textos pasados a las escenas               |
| Probar la conexión      | —           | Consulta cada Decaid y muestra lo que ve                              |

## Uso

1. Abra Decaid con la máquina conectada, escriba su dirección y pulse **Probar la conexión** (Integraciones → Decent Espresso → Configuración).
2. **Descubrir** y añada la máquina.
3. Añada los widgets **Máquina Decent**, **Último shot** y **Perfiles de espresso** a un panel.
4. Escriba sus escenas: despertar por la mañana, reposo al salir, un mensaje cuando el depósito está vacío, un registro de sus shots.

## Desarrollo

```bash
npm install
npm test                       # node --test, never touches the network
npm run lint                   # ESLint
npm run format:check           # Prettier
npx github:GladysAssistant/integration-store . --skip-image-check
scripts/build-cover.sh         # cover.jpg from docs/assets/cover.svg
docs/illustrations/render.sh   # docs/assets/widgets.<lang>.png
```

En local, el SDK lee `GLADYS_HOST_API_URL`, `GLADYS_INTEGRATION_TOKEN` y `GLADYS_INTEGRATION_SELECTOR` (que da Gladys en modo desarrollador), y la integración lee `TZ` (primera estimación del idioma). `DEBUG=gladys-integration-sdk` muestra los registros del SDK. Sin máquina, Decaid puede simular una (y una báscula): su ajuste `simulatedDevices` (`POST /api/v1/settings` con `{"simulatedDevices": ["machine", "scale"]}`) en una versión de escritorio de Decaid (Linux, macOS o Windows), y escriba la dirección de ese ordenador en «Dirección de Decaid».

Las pruebas cubren el cliente REST (direcciones, errores, sin máquina, sin báscula, rechazos, tiempos de espera), el modelo de una máquina (estados, un shot completo, un espresso abandonado durante el calentamiento, el shot guardado), los dispositivos (campos que exige el descubrimiento, pares categoría / tipo, unidades, estados), el cliente WebSocket real contra un servidor WebSocket real en 127.0.0.1 (seis flujos, tramas, reconexión, una pasarela apagada al arrancar), los widgets (`validateWidgetContent`), el manifiesto, los cuatro idiomas, el script de release y toda la integración contra el Gladys falso del SDK, un Decaid ficticio y flujos falsos (dispositivo, estados, disparadores, acciones, ajuste del agua, interruptor de despertar, botones, pasarela perdida, reinicio). `test/structure.test.js` congela todas las claves que guardan los usuarios.

## Proceso de release

![Pipeline de release (ilustración)](docs/assets/release-pipeline.svg)

Cada fusión en `main` lanza la CI y después calcula la versión a partir de los [Conventional Commits](https://www.conventionalcommits.org/es/) desde la última etiqueta: `feat` → menor, `fix` / `perf` → parche, `!` o `BREAKING CHANGE` → mayor (una menor por debajo de 1.0.0); `docs`, `chore`, `ci`, `test`, `style`, `refactor`, `build` solos no publican nada. Se genera la sección del changelog, se sube la etiqueta, se construye la imagen multiarquitectura, luego `main` recibe el commit de release, se crea la GitHub Release y un último job comprueba la imagen pública, el validador de la tienda y el topic.

- El título de la pull request se convierte en el commit squash y luego en la línea del changelog: escríbalo en inglés, para el usuario (`pr-title.yml` lo comprueba). No edite nunca `CHANGELOG.md` a mano.
- La 1.0.0 es una decisión: Actions → Release → Run workflow con `release-as: 1.0.0`. `dry-run` muestra la versión y las notas sin publicar nada.
- **Rama protegida**: unos rulesets exigen una pull request en `main` y bloquean las etiquetas `v*`; solo pasan el mantenedor y las deploy keys. La release sube con la deploy key del entorno `release` (secreto `RELEASE_DEPLOY_KEY`, solo `main`): una ejecución desde otra rama nunca la obtiene. `build.yml` y `github-release.yml` no arrancan con una etiqueta: la release los llama, o láncelos a mano (Actions → Run workflow, con `version` para la imagen) para terminar una release.
- Tras la primera release, haga público el paquete `ghcr.io` (Package settings → Change visibility), o Gladys no podrá descargarlo.

## Solución de problemas

Vea [docs/es.md](docs/es.md#solución-de-problemas). Informe de los problemas con las versiones de Gladys, de Decaid y de la integración, el modelo de la máquina, el resultado de «Probar la conexión» y los registros de la integración.

## Contribuir

Issues y pull requests bienvenidas. Ejecute `npm run format:check && npm run lint && npm test` antes de abrir una pull request y mantenga sin cambios los identificadores externos y las claves guardadas (ver [CLAUDE.md](CLAUDE.md)).

## Seguridad

Vea [SECURITY.md](SECURITY.md): informe de las vulnerabilidades en privado. La API de Decaid no tiene contraseña: cualquier persona de su red puede controlar la máquina, con o sin Gladys. Mantenga Decaid en su red local y no abra nunca su puerto a Internet. Que salga agua desde Gladys está desactivado por defecto.

## Próximas capturas

Las imágenes anteriores son ilustraciones, no capturas de pantalla. Las capturas reales irán en `docs/assets/screenshots/` (PNG, 1280 × 800): `configuration.png` (la dirección de Decaid, el ajuste del agua y «Probar la conexión»), `discovery.png` (la máquina encontrada), `device.png` (sus funciones durante un shot), `scene.png` (despertar por la mañana).

## Licencia

[Licencia Apache 2.0](LICENSE) — vea también [NOTICE](NOTICE). Los datos del protocolo proceden de la API publicada de Decaid (repositorio GPL-3.0); no se ha copiado código. Decent Espresso es una marca de su propietario, citada aquí solo para indicar con qué máquinas funciona la integración. Gracias a la documentación y al SDK de Gladys.
