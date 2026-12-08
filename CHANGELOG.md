# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions
follow [Semantic Versioning](https://semver.org/). This file is generated at
each release from the Conventional Commits: do not edit it by hand.

## [0.1.0] - 2026-12-08

### Added

- Decent Espresso machines through Decaid, the open source app of Decent Espresso, on your own network: its address typed in the configuration, followed live over its WebSocket streams, read and driven over its REST API, the machine kept in /data while it is off; a "Test the connection" button.
- One Gladys device per machine: status, an awake switch (wake up / sleep), loaded profile, group and steam temperatures, pressure, scale, water level, last shot (yield, time) and shots made; states sent when the status changes, else every 5 s while water flows and every minute at rest.
- Scene triggers: shot started, shot finished (profile, yield, time, peak pressure, stop reason, summary), water tank empty, machine error, connection lost or back.
- Scene actions: wake up, put to sleep, start an espresso, hot water, a flush or steam, stop, load a profile by title, tare the scale, read the last shot.
- Starting water is off by default: "Allow starting water" in the configuration.
- Dashboard widgets: the Decent machine (tiles, status, water, Wake up or Sleep, Tare, Load a profile, Espresso or Stop), the curve of the last shot, the profiles of Decaid.
- English, French, German and Spanish everywhere: settings, devices, widgets, scenes and documentation.

[0.1.0]: https://github.com/William-De71/gladys-decent-espresso/releases/tag/v0.1.0
