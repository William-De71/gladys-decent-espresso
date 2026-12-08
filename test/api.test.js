// The REST client of Decaid against a made-up gateway (no network): the
// addresses typed, the routes, the errors (unreachable, no machine, no
// scale, refused), and what is not Decaid.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDecentApi, parseAddresses, baseUrl, ERRORS } from '../src/decent-api.js';
import { ADDRESS, fakeDecaid } from './helpers/decaid.js';

test('addresses: port 8080 by default, IPv6 in brackets, duplicates and junk removed', () => {
  assert.deepEqual(
    parseAddresses(
      '192.168.1.40, http://Tablet.lan:9090/ ;[fd00::40] 192.168.1.40:8080 bad/host x:99999',
    ),
    [
      { host: '192.168.1.40', port: 8080 },
      { host: 'tablet.lan', port: 9090 },
      { host: 'fd00::40', port: 8080 },
      { host: 'bad', port: 8080 },
    ],
  );
  assert.deepEqual(parseAddresses(undefined), []);
  assert.equal(baseUrl({ host: 'fd00::40', port: 8080 }, 'ws'), 'ws://[fd00::40]:8080');
});

test('the routes the integration uses', async () => {
  const fetch = fakeDecaid();
  const api = createDecentApi({ fetch });
  assert.equal((await api.info(ADDRESS)).version, '0.9.4-beta.2');
  assert.equal((await api.machineInfo(ADDRESS)).serialNumber, 'DE1-4242');
  assert.equal((await api.devices(ADDRESS)).length, 2);
  assert.deepEqual(await api.waterLevels(ADDRESS), { currentLevel: 32, refillLevel: 5 });
  assert.equal((await api.profiles(ADDRESS)).length, 2);
  assert.equal(await api.shotCount(ADDRESS), 128);
  assert.equal((await api.latestShot(ADDRESS)).measurements, undefined);
  assert.equal((await api.shot(ADDRESS, 'shot-1')).measurements.length, 133);
  await api.setMachineState(ADDRESS, 'sleeping');
  await api.tare(ADDRESS);
  const workflow = await api.setWorkflow(ADDRESS, { profile: { title: 'Blooming espresso' } });
  assert.equal(workflow.profileHash, 'profile:0b1c2d3e4f5a6b7c8d9e');
  assert.deepEqual(fetch.calls.slice(-3), [
    'PUT /api/v1/machine/state/sleeping',
    'PUT /api/v1/scale/tare',
    'PUT /api/v1/workflow',
  ]);
  await assert.rejects(api.setMachineState(ADDRESS, 'descaling'), { kind: ERRORS.INVALID });
});

test('errors: unreachable, no machine, no scale, refused, not Decaid', async () => {
  const fetch = fakeDecaid();
  const api = createDecentApi({ fetch });
  await assert.rejects(api.info({ host: '10.0.0.9', port: 8080 }), { kind: ERRORS.UNREACHABLE });
  fetch.decaid.machine = false;
  fetch.decaid.scale = false;
  await assert.rejects(api.machineInfo(ADDRESS), { kind: ERRORS.NO_MACHINE });
  await assert.rejects(api.tare(ADDRESS), { kind: ERRORS.NO_SCALE });
  fetch.decaid.machine = true;
  fetch.decaid.refuse = 'espresso';
  await assert.rejects(api.setMachineState(ADDRESS, 'espresso'), {
    kind: ERRORS.REFUSED,
    message: /No scale detected/,
  });
  const html = async () => new Response('<html>router</html>', { status: 200 });
  await assert.rejects(createDecentApi({ fetch: html }).info(ADDRESS), { kind: ERRORS.INVALID });
  const other = async () => new Response('{"hello":1}', { status: 200 });
  await assert.rejects(createDecentApi({ fetch: other }).info(ADDRESS), { kind: ERRORS.INVALID });
  const slow = async () => {
    throw Object.assign(new Error('The operation was aborted due to timeout'), {
      name: 'TimeoutError',
    });
  };
  await assert.rejects(createDecentApi({ fetch: slow }).info(ADDRESS), { kind: ERRORS.TIMEOUT });
});
