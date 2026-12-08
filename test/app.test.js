// The whole integration against the fake Gladys of the SDK, a made-up Decaid
// (REST) and fake streams (test/helpers/decaid.js): the gateway, the device,
// the states, a full shot, the triggers, the commands and the water switch,
// the widgets and their buttons, a lost gateway.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';

import { createApp, LOST_GRACE_MS, IDLE_PUBLISH_MS } from '../src/app.js';
import { createDecentApi } from '../src/decent-api.js';
import {
  ADDRESS,
  PROFILES,
  snapshot,
  shotRecord,
  fakeDecaid,
  fakeLive,
  devicesFrame,
} from './helpers/decaid.js';

const T0 = Date.parse('2026-12-08T07:00:00Z');
const EXT = 'ext:test-integration:machine:de1-4242';
const GATEWAY = `${ADDRESS.host}:${ADDRESS.port}`;

async function start({
  config = { language: 'en', gateways: ADDRESS.host },
  fetch = fakeDecaid(),
  statePath = null,
  created = true,
  connect = true,
} = {}) {
  const clock = { now: T0 };
  const live = fakeLive();
  const gladys = createFakeGladys({ config: { ...config } });
  const app = createApp(gladys, {
    api: createDecentApi({ fetch }),
    live,
    now: () => clock.now,
    sleep: async (ms) => {
      clock.now += ms;
    },
    statePath,
    tickMs: 0,
    timezone: 'Europe/Paris',
  });
  await gladys.connect();
  await app.idle();
  const gateway = () => live.gateways.at(-1);
  const emit = async (stream, payload) => {
    gateway().emit(stream, payload);
    await app.idle();
  };
  if (connect && live.gateways.length > 0) await emit('open');
  if (created) {
    for (const device of gladys.fake.discoveredDevices) await gladys.fake.deviceCreated(device);
    await app.idle();
  }
  const advance = async (ms) => {
    clock.now += ms;
    await app.tick();
    await app.idle();
  };
  const state = (key) => gladys.fake.lastState(`${EXT}:${key}`);
  const events = (key) => gladys.fake.sceneEvents.filter((e) => e.key === key).map((e) => e.data);
  return { gladys, app, fetch, live, clock, emit, advance, state, events, gateway };
}

test('the typed gateway: its streams open, the machine behind it becomes one device', async () => {
  const { gladys, live, fetch } = await start({ created: false });
  assert.deepEqual(
    live.gateways.map((g) => g.address),
    [ADDRESS],
  );
  const [device] = gladys.fake.discoveredDevices;
  assert.equal(device.external_id, EXT);
  assert.equal(device.name, 'Decent DE1Pro');
  assert.equal(device.model, 'Decent Espresso DE1Pro');
  assert.equal(device.should_poll, false);
  assert.deepEqual(
    device.params.map((p) => [p.name, p.value]),
    [
      ['DECAID_HOST', ADDRESS.host],
      ['DECAID_PORT', '8080'],
      ['DECENT_SERIAL', 'DE1-4242'],
    ],
  );
  assert.ok(fetch.calls.includes('GET /api/v1/machine/info'));
  assert.equal(gladys.fake.connectionStatus.connected, true);
});

test('without a gateway: nothing opened, the configuration says what to type', async () => {
  const { gladys, live } = await start({ config: { language: 'en' }, connect: false });
  assert.equal(live.gateways.length, 0);
  assert.equal(gladys.fake.connectionStatus.connected, false);
  assert.match(gladys.fake.connectionStatus.message.en, /address of the tablet/);
});

test('Decaid without a machine: no device until the machine connects', async () => {
  const fetch = fakeDecaid();
  fetch.decaid.machine = false;
  const { gladys, emit } = await start({ fetch, created: false });
  assert.deepEqual(gladys.fake.discoveredDevices, []);
  fetch.decaid.machine = true;
  await emit('devices', devicesFrame());
  assert.deepEqual(
    gladys.fake.discoveredDevices.map((d) => d.external_id),
    [EXT],
  );
});

test('on open: profiles, workflow, water, last shot and count read, states published', async () => {
  const { state, app } = await start();
  const model = app.gateway(GATEWAY);
  assert.deepEqual(
    model.profiles.map((p) => p.profile.title),
    ['Default', 'Blooming espresso'],
  );
  assert.equal(state('profile'), 'Default');
  assert.equal(state('total_shots'), 128);
  assert.equal(state('last_shot_weight'), 36.4);
  assert.equal(state('last_shot_duration'), 30);
  assert.equal(state('water_level'), 32);
  // No snapshot yet: "Machine not connected" until the firmware speaks.
  assert.equal(state('status'), 'Machine not connected');
});

test('the snapshots: status at once, numbers throttled at rest; awake follows sleep', async () => {
  const { gladys, emit, state, advance } = await start();
  await emit('snapshot', snapshot());
  assert.equal(state('status'), 'Ready');
  assert.equal(state('awake'), 1);
  assert.equal(state('group_temperature'), 92.4);
  assert.equal(state('steam_temperature'), 150);
  const before = gladys.fake.states.length;
  await emit('snapshot', snapshot({ group: 93.1 }));
  assert.equal(gladys.fake.states.length, before, 'nothing new within the idle gap');
  await advance(IDLE_PUBLISH_MS);
  assert.equal(state('group_temperature'), 93.1);
  await emit('snapshot', snapshot({ state: 'sleeping', substate: 'idle' }));
  assert.equal(state('status'), 'Asleep');
  assert.equal(state('awake'), 0);
  await emit('scale', { weight: 12.6, weightFlow: 0 });
  await emit('waterLevels', { currentLevel: 4, refillLevel: 5 });
  await advance(IDLE_PUBLISH_MS);
  assert.equal(state('weight'), 13);
  assert.equal(state('water_level'), 4);
});

test('a full shot: started, finished with the saved shot; states and triggers', async () => {
  const fetch = fakeDecaid();
  const { emit, events, state } = await start({ fetch });
  await emit('snapshot', snapshot());
  await emit('snapshot', snapshot({ state: 'espresso', substate: 'preparingForShot' }));
  assert.equal(state('status'), 'Espresso');
  assert.deepEqual(events('shot_started'), []);
  fetch.decaid.shots.push(shotRecord({ id: 'shot-2', seconds: 28, weight: 38.2, peak: 9.4 }));
  await emit('snapshot', snapshot({ state: 'espresso', substate: 'preinfusion', pressure: 2 }));
  await emit('snapshot', snapshot({ state: 'espresso', substate: 'pouring', pressure: 9.4 }));
  assert.deepEqual(events('shot_started'), [
    { device: EXT, machine: 'Decent DE1Pro', profile: 'Default' },
  ]);
  await emit('shotState', {
    event: 'decision',
    state: 'stopping',
    decision: { kind: 'stop', reason: 'targetWeight' },
  });
  await emit('snapshot', snapshot({ state: 'espresso', substate: 'pouringDone' }));
  await emit('snapshot', snapshot());
  const [finished] = events('shot_finished');
  assert.deepEqual(
    { ...finished, summary: undefined },
    {
      device: EXT,
      machine: 'Decent DE1Pro',
      profile: 'Default',
      weight_g: 38.2,
      duration_s: 28,
      max_pressure_bar: 9.4,
      stop_reason: 'targetWeight',
      summary: undefined,
    },
  );
  assert.equal(finished.summary, 'Default: 38.2 g in 28 s, up to 9.4 bar.');
  assert.equal(state('last_shot_weight'), 38.2);
  assert.equal(state('total_shots'), 129);
  assert.equal(events('shot_started').length, 1, 'once per shot');
});

test('an espresso left while heating is not a shot; the live values when none is saved', async () => {
  const { emit, events, clock } = await start();
  await emit('snapshot', snapshot());
  await emit('snapshot', snapshot({ state: 'espresso', substate: 'preparingForShot' }));
  await emit('snapshot', snapshot());
  assert.deepEqual(events('shot_finished'), []);
  await emit('snapshot', snapshot({ state: 'espresso', substate: 'pouring', pressure: 8.8 }));
  await emit('scale', { weight: 30.04 });
  clock.now += 25000;
  await emit('snapshot', snapshot());
  const [finished] = events('shot_finished');
  assert.deepEqual(
    [finished.weight_g, finished.duration_s, finished.max_pressure_bar],
    [30, 25, 8.8],
  );
});

test('water tank empty and machine errors fire once per transition', async () => {
  const { emit, events, state } = await start();
  await emit('snapshot', snapshot());
  await emit('snapshot', snapshot({ state: 'needsWater', substate: 'idle' }));
  await emit('snapshot', snapshot({ state: 'needsWater', substate: 'idle' }));
  assert.deepEqual(events('water_low'), [
    { device: EXT, machine: 'Decent DE1Pro', water_level_mm: 32 },
  ]);
  assert.equal(state('status'), 'Needs water');
  await emit('snapshot', snapshot({ state: 'error', substate: 'errorTSensor' }));
  await emit('snapshot', snapshot({ state: 'error', substate: 'errorTSensor' }));
  assert.deepEqual(events('machine_error'), [
    { device: EXT, machine: 'Decent DE1Pro', code: 'errorTSensor' },
  ]);
  assert.equal(state('status'), 'Error');
});

test('a gateway silent for the grace delay is lost, then back', async () => {
  const { emit, events, advance, state } = await start();
  await emit('snapshot', snapshot());
  await emit('close', 'closed (1006)');
  assert.equal(state('status'), 'Offline');
  await advance(LOST_GRACE_MS - 1000);
  assert.deepEqual(events('connection_changed'), []);
  await advance(2000);
  assert.deepEqual(events('connection_changed'), [
    { device: EXT, machine: 'Decent DE1Pro', state: 'lost', error: 'closed (1006)' },
  ]);
  await emit('open');
  assert.equal(events('connection_changed').at(-1).state, 'back');
});

test('scene actions: wake, sleep, tare, stop, load a profile by title, last shot', async () => {
  const fetch = fakeDecaid();
  const { gladys, emit, state } = await start({ fetch });
  await emit('snapshot', snapshot());
  for (const key of ['wake_up', 'sleep', 'tare']) {
    assert.equal((await gladys.fake.sceneAction(key, {})).success, true, key);
  }
  assert.deepEqual(fetch.decaid.states, ['idle', 'sleeping']);
  assert.equal(fetch.decaid.tares, 1);
  // Nothing to stop at rest: no request (it would wake a sleeping machine).
  const idle = await gladys.fake.sceneAction('stop', {});
  assert.deepEqual(idle.data.outputs, { stopped: false });
  await emit('snapshot', snapshot({ state: 'steam', substate: 'pouring' }));
  const stopped = await gladys.fake.sceneAction('stop', { device: EXT });
  assert.deepEqual(stopped.data.outputs, { stopped: true });
  assert.deepEqual(fetch.decaid.states, ['idle', 'sleeping', 'idle']);
  const loaded = await gladys.fake.sceneAction('load_profile', { profile: 'bloom' });
  assert.deepEqual(loaded.data.outputs, { profile_name: 'Blooming espresso' });
  assert.equal(fetch.decaid.workflow.profile.title, 'Blooming espresso');
  assert.equal(state('profile'), 'Blooming espresso');
  assert.equal(
    (await gladys.fake.sceneAction('load_profile', { profile: 'Lungo' })).success,
    false,
  );
  const last = await gladys.fake.sceneAction('last_shot', {});
  assert.equal(last.data.outputs.found, true);
  assert.equal(last.data.outputs.weight_g, 36.4);
  assert.equal(last.data.outputs.stop_reason, 'targetWeight');
});

test('water needs "Allow starting water"; then espresso, hot water, flush and steam', async () => {
  const fetch = fakeDecaid();
  const { gladys, emit } = await start({ fetch });
  await emit('snapshot', snapshot());
  const refused = await gladys.fake.sceneAction('start', { operation: 'espresso' });
  assert.equal(refused.success, false);
  assert.deepEqual(fetch.decaid.states, []);
  await gladys.fake.configUpdated({ language: 'en', gateways: ADDRESS.host, allow_water: true });
  await gladys.fake.sceneAction('start', {});
  for (const operation of ['hot_water', 'flush', 'steam']) {
    await gladys.fake.sceneAction('start', { operation });
  }
  assert.deepEqual(fetch.decaid.states, ['espresso', 'hotWater', 'flush', 'steam']);
});

test('a refusal of Decaid fails the action with its reason', async () => {
  const fetch = fakeDecaid();
  fetch.decaid.refuse = 'espresso';
  const { gladys } = await start({
    fetch,
    config: { language: 'en', gateways: ADDRESS.host, allow_water: true },
  });
  const answer = await gladys.fake.sceneAction('start', {});
  assert.equal(answer.success, false);
  assert.match(answer.error, /No scale detected/);
});

test('the awake switch wakes the machine up or puts it to sleep; the rest is read-only', async () => {
  const fetch = fakeDecaid();
  const { gladys } = await start({ fetch });
  const device = gladys.fake.discoveredDevices[0];
  const awake = device.features.find((f) => f.external_id.endsWith(':awake'));
  assert.equal((await gladys.fake.setValue(device, awake, 0)).success, true);
  assert.equal((await gladys.fake.setValue(device, awake, 1)).success, true);
  assert.deepEqual(fetch.decaid.states, ['sleeping', 'idle']);
  const status = device.features.find((f) => f.external_id.endsWith(':status'));
  assert.equal((await gladys.fake.setValue(device, status, 1)).success, false);
});

test('widgets: valid contents in every language, buttons by status', async () => {
  const { gladys, emit } = await start({
    config: { language: 'en', gateways: ADDRESS.host, allow_water: true },
  });
  await emit('snapshot', snapshot());
  await emit('scale', { weight: 0.2 });
  for (const language of ['en', 'fr', 'de', 'es']) {
    for (const key of ['machine', 'last_shot', 'profiles']) {
      const content = (await gladys.fake.widgetGet(key, { language })).data.content;
      assert.deepEqual(validateWidgetContent(content), [], `${key} ${language}`);
    }
  }
  const buttons = async () =>
    (await gladys.fake.widgetGet('machine', { language: 'en' })).data.content.components
      .filter((c) => c.type === 'button')
      .map((c) => c.action.key);
  const shot = (await gladys.fake.widgetGet('last_shot', { language: 'fr' })).data.content;
  const chart = shot.components.find((c) => c.type === 'chart');
  assert.equal(chart.series.length, 3);
  assert.ok(chart.series.every((s) => s.points.length <= 300));
  assert.deepEqual(await buttons(), ['sleep', 'tare', 'load_profile', 'start']);
  await emit('snapshot', snapshot({ state: 'espresso', substate: 'pouring', pressure: 9 }));
  assert.deepEqual(await buttons(), ['tare', 'stop']);
  await emit('snapshot', snapshot({ state: 'sleeping' }));
  assert.deepEqual(await buttons(), ['wake_up', 'tare', 'load_profile']);
  await emit('close', 'closed');
  const offline = (await gladys.fake.widgetGet('machine', { language: 'en' })).data.content;
  assert.deepEqual(validateWidgetContent(offline), []);
  assert.match(offline.components[1].text, /Decaid does not answer/);
});

test('widget buttons: toasts, the profile chosen in the form, the water switch', async () => {
  const fetch = fakeDecaid();
  const { gladys, emit } = await start({ fetch });
  await emit('snapshot', snapshot());
  const sleep = await gladys.fake.widgetAction('machine', 'sleep', { machine: EXT });
  assert.equal(sleep.data.message.en, 'Decent DE1Pro goes to sleep.');
  const load = await gladys.fake.widgetAction(
    'profiles',
    'load_profile',
    { machine: EXT },
    { values: { profile: PROFILES[1].id } },
  );
  assert.equal(load.data.message.fr, '« Blooming espresso » chargé sur Decent DE1Pro.');
  const start2 = await gladys.fake.widgetAction('machine', 'start', { machine: EXT });
  assert.match(start2.data.message.en, /Allow starting water/);
  fetch.decaid.scale = false;
  const tare = await gladys.fake.widgetAction('machine', 'tare', { machine: EXT });
  assert.equal(tare.data.message.en, 'No scale connected to Decaid.');
  assert.deepEqual(fetch.decaid.states, ['sleeping']);
});

test('the machine is kept in /data (0600) and offered at the next start, even off', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'decent-'));
  const statePath = join(dir, 'state.json');
  const first = await start({ statePath });
  first.app.stop();
  assert.equal(statSync(statePath).mode & 0o777, 0o600);
  const fetch = fakeDecaid();
  fetch.decaid.up = false;
  const second = await start({ statePath, fetch, connect: false, created: false });
  assert.deepEqual(
    second.gladys.fake.discoveredDevices.map((d) => d.external_id),
    [EXT],
  );
  assert.equal(second.live.gateways.length, 1);
  assert.equal(second.gladys.fake.connectionStatus.connected, false);
});

test('Test the connection: one line per gateway, the unreachable ones too', async () => {
  const { gladys } = await start({
    config: { language: 'en', gateways: `${ADDRESS.host}, 10.0.0.9` },
  });
  const answer = await gladys.fake.action('test_connection');
  assert.equal(answer.success, true);
  const [ok, ko] = answer.data.message.en.split('\n');
  assert.match(ok, /^Decent DE1Pro via Decaid 0\.9\.4-beta\.2 \(192\.168\.1\.40:8080\)/);
  assert.match(ok, /2 profile\(s\), 128 shot\(s\)/);
  assert.match(ko, /^10\.0\.0\.9:8080: no answer/);
});
