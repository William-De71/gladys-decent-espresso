import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';

import { TRIGGERS, SCENE_ACTIONS, CONNECTION } from '../src/events.js';
import { ACTIONS } from '../src/app.js';
import { WIDGETS, WIDGET_ACTIONS } from '../src/widgets.js';
import { AUTO_LANGUAGE } from '../src/config.js';
import { LANGUAGES } from '../src/i18n.js';

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const manifest = read('../gladys-assistant-integration.json');
const pkg = read('../package.json');
const byKey = (list) => new Map(list.map((entry) => [entry.key, entry]));
const values = (field) => field.options.map((option) => option.value);
const source = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const REPO = 'William-De71/gladys-decent-espresso';

test('a device integration, in lockstep with package.json, at 0.x until 1.0.0 is decided', () => {
  assert.equal(manifest.type, 'device');
  assert.equal(manifest.name, 'Decent Espresso');
  assert.equal(manifest.version, pkg.version);
  assert.match(pkg.version, /^0\./);
  assert.equal(manifest.docker_image, `ghcr.io/william-de71/gladys-decent-espresso:${pkg.version}`);
  assert.equal(manifest.cover_image, `https://raw.githubusercontent.com/${REPO}/main/cover.jpg`);
  assert.equal(pkg.license, 'Apache-2.0');
  assert.equal(pkg.name, 'gladys-decent-espresso');
  // The WebSocket of Node 22: no other runtime dependency.
  assert.deepEqual(Object.keys(pkg.dependencies), ['@gladysassistant/integration-sdk']);
});

test('local transport; no permission (Decaid announces nothing: its address is typed)', () => {
  assert.deepEqual(manifest.transports, ['local']);
  for (const key of ['location', 'network_wake', 'network_discovery', 'containers', 'webhooks'])
    assert.equal(manifest[key], undefined, key);
  assert.doesNotMatch(source('../src/app.js'), /scanNetwork/);
  assert.doesNotMatch(source('../src/app.js'), /publishTransports|GLADYS_PREFER_LOCAL/);
  // Only the REST client talks HTTP, only live.js opens sockets.
  for (const file of ['app', 'device', 'events', 'widgets', 'machine', 'state', 'config', 'i18n']) {
    assert.doesNotMatch(
      source(`../src/${file}.js`),
      /fetch\(|node:https?|node:net|new WebSocket|socket\.io/,
      file,
    );
  }
});

test('Gladys 5.3.0, the appliances shelf, keywords; no countries', () => {
  assert.equal(manifest.gladys_version, '>=5.3.0');
  assert.deepEqual(manifest.categories, ['appliances']);
  const keywords = manifest.keywords.map((keyword) => keyword.trim().toLowerCase());
  assert.ok(keywords.length >= 1 && keywords.length <= 10);
  keywords.forEach((keyword) => assert.ok(keyword.length >= 2 && keyword.length <= 30, keyword));
  assert.equal(new Set(keywords).size, keywords.length);
  assert.equal(manifest.countries, undefined);
});

test('starting water is off by default, and explained', () => {
  const config = byKey(manifest.config_schema);
  assert.deepEqual(
    [config.get('allow_water').type, config.get('allow_water').default],
    ['boolean', false],
  );
  assert.match(config.get('control_section').description.en, /never start an espresso/);
  assert.match(source('../src/app.js'), /class WaterOffError/);
  const start = byKey(manifest.scene_actions).get('start');
  assert.match(start.description.en, /Allow starting water/);
  const operation = byKey(start.fields).get('operation');
  assert.deepEqual(values(operation), ['espresso', 'hot_water', 'flush', 'steam']);
  assert.ok(!operation.required && operation.default === 'espresso');
});

test('declares exactly the scene triggers, actions and widgets the code handles', () => {
  const app = source('../src/app.js');
  assert.deepEqual(
    manifest.scene_triggers.map((t) => t.key),
    Object.values(TRIGGERS),
  );
  assert.deepEqual(
    manifest.scene_actions.map((a) => a.key),
    Object.values(SCENE_ACTIONS),
  );
  assert.deepEqual(
    manifest.widgets.map((w) => w.key),
    Object.values(WIDGETS),
  );
  for (const key of Object.keys(WIDGETS))
    assert.match(app, new RegExp(`onWidgetGet\\(WIDGETS\\.${key}`), key);
  assert.match(
    app,
    /Object\.values\(WIDGETS\)\.forEach\(\(key\) => gladys\.onWidgetAction\(key, widgetAction\)\)/,
  );
  assert.deepEqual(Object.values(WIDGET_ACTIONS), [
    'wake_up',
    'sleep',
    'tare',
    'load_profile',
    'start',
    'stop',
  ]);
  for (const key of Object.keys(SCENE_ACTIONS))
    assert.match(app, new RegExp(`SCENE_ACTIONS\\.${key}`), key);
  assert.deepEqual(
    manifest.actions.map((a) => a.key),
    Object.values(ACTIONS),
  );
  for (const key of Object.keys(ACTIONS))
    assert.match(app, new RegExp(`onAction\\(ACTIONS\\.${key}`), key);
  for (const trigger of manifest.scene_triggers) {
    const variables = trigger.variables.map((v) => v.key);
    assert.deepEqual(variables.slice(0, 2), ['device', 'machine'], trigger.key);
    for (const field of trigger.fields) {
      assert.ok(variables.includes(field.key), `${trigger.key}.${field.key}`);
      assert.ok(!field.required, `${trigger.key}: empty = every one`);
      if (field.key === 'device') assert.equal(field.source, 'devices');
    }
  }
  const connection = byKey(byKey(manifest.scene_triggers).get('connection_changed').fields).get(
    'state',
  );
  assert.deepEqual(values(connection), Object.values(CONNECTION));
});

test('the scene actions and the configuration mirror the code', () => {
  for (const action of manifest.scene_actions) {
    const device = action.fields[0];
    assert.deepEqual([device.key, device.source, device.required], ['device', 'devices', false]);
  }
  const actions = byKey(manifest.scene_actions);
  assert.deepEqual(
    actions.get('load_profile').fields.map((f) => [f.key, f.required]),
    [
      ['device', false],
      ['profile', true],
    ],
  );
  assert.deepEqual(
    actions.get('load_profile').outputs.map((o) => o.key),
    ['profile_name'],
  );
  assert.deepEqual(
    actions.get('last_shot').outputs.map((o) => o.key),
    [
      'found',
      'profile',
      'weight_g',
      'duration_s',
      'max_pressure_bar',
      'stop_reason',
      'minutes_ago',
      'summary',
    ],
  );
  const config = byKey(manifest.config_schema);
  assert.equal(config.get('gateways').type, 'string');
  assert.equal(config.get('gateways').required, true);
  assert.deepEqual(values(config.get('language')), [AUTO_LANGUAGE, ...LANGUAGES]);
  assert.ok(config.get('intro').links.every((link) => link.url.startsWith('https://')));
  for (const widget of manifest.widgets) {
    assert.deepEqual(
      widget.settings.map((s) => [s.key, s.source, s.required]),
      [['machine', 'devices', false]],
    );
  }
});

test('limits of the store: counts, timeouts, sizes', () => {
  assert.ok(manifest.widgets.length >= 1 && manifest.widgets.length <= 5);
  for (const trigger of manifest.scene_triggers) {
    assert.ok((trigger.fields ?? []).length <= 10 && trigger.variables.length <= 20, trigger.key);
  }
  for (const action of [...manifest.scene_actions, ...manifest.actions]) {
    assert.ok(action.timeout_seconds >= 5 && action.timeout_seconds <= 120, action.key);
  }
  for (const widget of manifest.widgets) assert.ok(widget.action_timeout_seconds <= 120);
  const size = statSync(new URL('../gladys-assistant-integration.json', import.meta.url)).size;
  assert.ok(size < 100 * 1024, `${size} bytes`);
  const cover = readFileSync(new URL('../cover.jpg', import.meta.url));
  assert.ok(cover.length < 150 * 1024, `cover.jpg: ${cover.length} bytes`);
  assert.equal(cover.readUInt16BE(0), 0xffd8, 'cover.jpg is a JPEG');
});
