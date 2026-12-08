// The device Gladys receives: the rules of the core the fake Gladys does not
// check (min / max / read_only / has_feedback everywhere, known category /
// type / unit, poll), and its states.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
} from '@gladysassistant/integration-sdk';
import { buildDevice, buildStates, FEATURE_KEYS } from '../src/device.js';
import {
  createModel,
  applySnapshot,
  applyScale,
  applyDevices,
  applyWaterLevels,
  applyWorkflow,
  parseShot,
  identityOf,
} from '../src/machine.js';
import { snapshot, shotRecord, devicesFrame, PROFILES } from './helpers/decaid.js';

const gladys = {
  externalIds: (type, id) => ({
    device: `ext:t:${type}:${id}`,
    feature: (key) => `ext:t:${type}:${id}:${key}`,
  }),
};
const model = () => {
  const m = createModel({
    key: 'ext:t:machine:de1-4242',
    id: 'de1-4242',
    name: 'Decent DE1Pro',
    model: 'DE1Pro',
    host: 'h',
    port: 8080,
  });
  m.gatewayConnected = true;
  return m;
};
const statesOf = (m, language) =>
  Object.fromEntries(
    buildStates(gladys, m, language).map((s) => [
      s.device_feature_external_id.split(':').at(-1),
      s.text ?? s.state,
    ]),
  );

test('every feature: known category, type and unit, bounds and flags; only awake writable', () => {
  const device = buildDevice(gladys, model(), 'fr');
  assert.equal(device.should_poll, false);
  assert.equal(device.poll_frequency, undefined);
  const categories = Object.values(DEVICE_FEATURE_CATEGORIES);
  const types = Object.values(DEVICE_FEATURE_TYPES).flatMap((group) => Object.values(group));
  const units = Object.values(DEVICE_FEATURE_UNITS);
  assert.deepEqual(
    device.features.map((f) => f.external_id.split(':').at(-1)),
    FEATURE_KEYS,
  );
  for (const feature of device.features) {
    assert.ok(categories.includes(feature.category), feature.category);
    assert.ok(types.includes(feature.type), feature.type);
    if (feature.unit) assert.ok(units.includes(feature.unit), feature.unit);
    for (const key of ['min', 'max', 'read_only', 'has_feedback'])
      assert.notEqual(feature[key], undefined, `${feature.external_id}.${key}`);
    assert.ok(feature.min <= feature.max, feature.external_id);
    assert.equal(feature.read_only, !feature.external_id.endsWith(':awake'), feature.external_id);
    assert.ok(feature.name.startsWith('Decent DE1Pro – '), feature.name);
    // Gladys accepts no unit on a counter sensor: the name says grams or mm.
    if (feature.category === 'counter-sensor') assert.equal(feature.unit, undefined);
  }
  const named = (key) => device.features.find((f) => f.external_id.endsWith(`:${key}`)).name;
  assert.equal(named('weight'), 'Decent DE1Pro – Balance (g)');
  assert.equal(named('water_level'), 'Decent DE1Pro – Niveau d’eau (mm)');
  const awake = device.features.find((f) => f.external_id.endsWith(':awake'));
  assert.deepEqual([awake.category, awake.type, awake.has_feedback], ['switch', 'binary', true]);
});

test('states: texts as text, numbers rounded, nothing for unknown values', () => {
  const m = model();
  assert.deepEqual(statesOf(m, 'en'), { status: 'Machine not connected' });
  applySnapshot(m, snapshot({ pressure: 9.04, group: 92.36, steam: 149.6 }), 0);
  applyScale(m, { weight: 36.46 });
  applyWaterLevels(m, { currentLevel: 31.6, refillLevel: 5 });
  applyWorkflow(m, { profile: PROFILES[0].profile, profileHash: PROFILES[0].id });
  m.lastShot = parseShot(shotRecord({ weight: 36.24, seconds: 27.4 }));
  m.totalShots = 12;
  assert.deepEqual(statesOf(m, 'de'), {
    status: 'Bereit',
    awake: 1,
    profile: 'Default',
    group_temperature: 92.4,
    steam_temperature: 150,
    pressure: 9,
    weight: 36,
    water_level: 32,
    last_shot_weight: 36.2,
    last_shot_duration: 27.5,
    total_shots: 12,
  });
  m.gatewayConnected = false;
  assert.equal(statesOf(m, 'fr').status, 'Hors ligne');
  assert.equal(statesOf(m, 'fr').awake, undefined);
});

test('statuses from the machine states and substates', () => {
  const m = model();
  const status = (state, substate = 'idle') => {
    applySnapshot(m, snapshot({ state, substate }), 0);
    return statesOf(m, 'en').status;
  };
  assert.equal(status('sleeping'), 'Asleep');
  assert.equal(status('heating'), 'Heating');
  assert.equal(status('hotWater'), 'Hot water');
  assert.equal(status('steamRinse'), 'Flushing');
  assert.equal(status('descaling'), 'Cleaning');
  assert.equal(status('idle', 'errorWLevel'), 'Error');
  assert.equal(status('fwUpgrade'), 'Busy');
  assert.equal(status('somethingNew'), 'Busy');
  applyDevices(m, devicesFrame({ machine: false }));
  assert.equal(statesOf(m, 'en').status, 'Machine not connected');
  assert.equal(m.weight, null);
});

test('a saved shot: duration from preinfusion, yield, peak, target, stop reason, curve', () => {
  const shot = parseShot(shotRecord({ seconds: 30, weight: 36.4, peak: 9.1 }));
  assert.equal(shot.id, 'shot-1');
  assert.equal(shot.profile, 'Default');
  assert.equal(shot.at, Date.parse('2026-12-08T06:50:00.000Z'));
  assert.equal(shot.duration, 30);
  assert.equal(shot.weight, 36.4);
  assert.equal(shot.maxPressure, 9.1);
  assert.equal(shot.targetWeight, 36);
  assert.equal(shot.stopReason, 'targetWeight');
  assert.equal(shot.curve.length, 133);
  assert.deepEqual(Object.keys(shot.curve[0]), ['ms', 'pressure', 'flow', 'weight']);
  // The summary of /shots/latest has no curve.
  // eslint-disable-next-line no-unused-vars
  const { measurements, ...summary } = shotRecord();
  const light = parseShot(summary);
  assert.deepEqual([light.duration, light.weight, light.curve], [null, 36.4, []]);
  assert.equal(parseShot(null), null);
});

test('identity: the serial number, else the address of the gateway', () => {
  assert.deepEqual(
    identityOf({ model: 'DE1XL', serialNumber: 'DE1-77 A' }, { host: 'h', port: 1 }),
    {
      id: 'de1-77-a',
      name: 'Decent DE1XL',
      model: 'DE1XL',
      serial: 'DE1-77 A',
    },
  );
  assert.equal(identityOf({}, { host: '10.0.0.5', port: 8080 }).id, '10-0-0-5-8080');
});
