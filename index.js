// -----------------------------------------------------------------------------
// Entry point of the Decent Espresso external integration.
//
// Brings the Decent Espresso machines into Gladys, through Decaid (the open
// source app of Decent Espresso that connects to the machine): its REST API
// and its WebSocket streams, on the local network:
//   - devices: one per machine (status, awake switch, loaded profile, group
//     and steam temperatures, pressure, scale, water level, last shot,
//     shots made);
//   - scene triggers: shot started, shot finished, water tank empty, machine
//     error, connection lost or back;
//   - scene actions: wake up, sleep, start (espresso, hot water, flush,
//     steam), stop, load a profile, tare, read the last shot;
//   - dashboard widgets: machine, last shot, profiles.
//
// This file only wires the SDK client: the handlers are in src/app.js.
//
// Environment variables provided by the Gladys supervisor:
//   GLADYS_HOST_API_URL / GLADYS_INTEGRATION_TOKEN / GLADYS_INTEGRATION_SELECTOR
// The SDK reads them automatically: `new GladysIntegration()` is enough.
// -----------------------------------------------------------------------------

import { readFileSync } from 'node:fs';
import { GladysIntegration, logger } from '@gladysassistant/integration-sdk';
import { createApp } from './src/app.js';
import { createDecentApi } from './src/decent-api.js';

const { version, homepage } = JSON.parse(
  readFileSync(new URL('./package.json', import.meta.url), 'utf8'),
);

const gladys = new GladysIntegration();
createApp(gladys, {
  api: createDecentApi({ userAgent: `gladys-decent-espresso/${version} (+${homepage})` }),
});

// --- Startup -----------------------------------------------------------------------
logger.info(`Starting the Decent Espresso integration ${version}...`);
gladys.connect().catch((err) => {
  logger.error('Initial connection failed', err);
  process.exit(1);
});
