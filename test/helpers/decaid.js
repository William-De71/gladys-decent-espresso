// A made-up Decaid gateway for the tests: a fetch answering like its REST API
// and a stream connector the tests drive by hand. The payloads follow
// assets/api/rest_v1.yml and websocket_v1.yml of Decaid; no network.

const ADDRESS = { host: '192.168.1.40', port: 8080 };
const SERIAL = 'DE1-4242';
const PROFILES = [
  {
    id: 'profile:a3f2c8b4d1e6f9a21c7d',
    profile: {
      title: 'Default',
      author: 'Decent',
      beverage_type: 'espresso',
      target_weight: 36,
      target_volume_count_start: 0,
      tank_temperature: 0,
      steps: [{ name: 'preinfusion' }, { name: 'rise and hold' }, { name: 'decline' }],
    },
    visibility: 'visible',
    isDefault: true,
  },
  {
    id: 'profile:0b1c2d3e4f5a6b7c8d9e',
    profile: {
      title: 'Blooming espresso',
      author: 'Scott Rao',
      beverage_type: 'espresso',
      target_weight: 40,
      target_volume_count_start: 0,
      tank_temperature: 0,
      steps: [{ name: 'fill' }, { name: 'bloom' }, { name: 'pour' }],
    },
    visibility: 'visible',
    isDefault: true,
  },
];

/**
 * @description A machine snapshot frame.
 * @param {object} [fields] - What differs from an idle machine.
 * @returns {object} The payload of machine/snapshot.
 */
function snapshot({
  state = 'idle',
  substate = 'idle',
  pressure = 0,
  flow = 0,
  group = 92.4,
  steam = 150,
  at = '2026-12-08T07:00:00.000Z',
} = {}) {
  return {
    timestamp: at,
    state: { state, substate },
    flow,
    pressure,
    targetFlow: 0,
    targetPressure: 0,
    mixTemperature: group - 2,
    groupTemperature: group,
    targetMixTemperature: 90,
    targetGroupTemperature: 93,
    profileFrame: 0,
    steamTemperature: steam,
  };
}

/**
 * @description A saved shot with its measurements, every 250 ms: 3 s of
 * heating, 8 s of preinfusion, then the pour.
 * @param {object} [options] - `{ id, at, seconds, weight, peak }`.
 * @returns {object} A ShotRecord.
 */
function shotRecord({
  id = 'shot-1',
  at = '2026-12-08T06:50:00.000Z',
  seconds = 30,
  weight = 36.4,
  peak = 9.1,
} = {}) {
  const start = Date.parse(at);
  const points = Math.round((seconds + 3) * 4);
  return {
    id,
    timestamp: at,
    createdAt: at,
    updatedAt: at,
    workflow: {
      name: 'Default',
      profile: PROFILES[0].profile,
      context: { targetDoseWeight: 18, targetYield: 36 },
    },
    annotations: { actualYield: weight, enjoyment: 8 },
    stopReason: 'targetWeight',
    measurements: Array.from({ length: points + 1 }, (_, i) => {
      const s = i / 4;
      const substate = s < 3 ? 'preparingForShot' : s < 11 ? 'preinfusion' : 'pouring';
      const ratio = Math.max(0, (s - 11) / (seconds - 8));
      const iso = new Date(start + i * 250).toISOString();
      return {
        machine: snapshot({
          state: 'espresso',
          substate,
          pressure:
            s < 3
              ? 0
              : s < 11
                ? 2
                : s < 14
                  ? Math.round((2 + ((peak - 2) * (s - 11)) / 3) * 100) / 100
                  : Math.round(peak * (1 - (0.3 * (s - 14)) / (seconds - 11)) * 100) / 100,
          flow: s < 3 ? 0 : Math.round((1 + ratio) * 100) / 100,
          at: iso,
        }),
        scale: {
          timestamp: iso,
          weight: Math.round(weight * Math.max(0, (s - 9) / (seconds - 6)) * 10) / 10,
          weightFlow: 1.5,
        },
        volume: null,
      };
    }),
  };
}

/**
 * @description A fake fetch serving one Decaid.
 * @param {object} [options] - Options.
 * @returns {Function & {calls: string[], decaid: object}} The fetch.
 */
function fakeDecaid({ address = ADDRESS, serial = SERIAL } = {}) {
  const decaid = {
    up: true,
    machine: true,
    scale: true,
    serial,
    profiles: [...PROFILES],
    workflow: { profile: PROFILES[0].profile, profileHash: PROFILES[0].id, context: {} },
    shots: [shotRecord()],
    states: [],
    tares: 0,
    refuse: null,
  };
  const calls = [];
  const json = (status, body) =>
    new Response(body === undefined ? '' : JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json' },
    });
  const noMachine = () =>
    json(500, { error: 'DeviceNotConnectedException: machine not connected' });
  const fetch = async (url, options = {}) => {
    const parsed = new URL(url);
    const method = options.method ?? 'GET';
    calls.push(`${method} ${parsed.pathname}${parsed.search}`);
    if (!decaid.up || parsed.hostname !== address.host || Number(parsed.port) !== address.port) {
      throw new TypeError('fetch failed', { cause: { code: 'ECONNREFUSED' } });
    }
    const path = parsed.pathname.replace('/api/v1', '');
    if (path === '/info') {
      return json(200, {
        commit: 'abc1234def',
        commitShort: 'abc1234',
        branch: 'main',
        buildTime: '2026-12-03T07:00:00Z',
        version: '0.9.4-beta.2',
        buildNumber: '940',
        appStore: false,
        fullVersion: '0.9.4-beta.2+940',
        localIp: address.host,
      });
    }
    if (path === '/devices') {
      return json(200, [
        ...(decaid.machine
          ? [{ id: 'AA:BB', name: 'DE1', type: 'machine', state: 'connected', available: true }]
          : []),
        ...(decaid.scale
          ? [{ id: 'CC:DD', name: 'Decent Scale', type: 'scale', state: 'connected' }]
          : []),
      ]);
    }
    if (path === '/machine/info') {
      if (!decaid.machine) return noMachine();
      return json(200, {
        version: '1352',
        model: 'DE1Pro',
        serialNumber: decaid.serial,
        GHC: false,
        extra: { refillKit: false, voltage: 230 },
      });
    }
    if (path.startsWith('/machine/state/') && method === 'PUT') {
      if (!decaid.machine) return noMachine();
      const state = path.split('/').at(-1);
      if (decaid.refuse === state)
        return json(400, { type: 'block_no_scale', details: 'No scale detected' });
      decaid.states.push(state);
      return json(200, null);
    }
    if (path === '/machine/waterLevels') {
      if (!decaid.machine) return noMachine();
      return json(200, { currentLevel: 32, refillLevel: 5 });
    }
    if (path === '/workflow' && method === 'PUT') {
      const patch = JSON.parse(options.body);
      const record = decaid.profiles.find((r) => r.profile.title === patch.profile?.title);
      decaid.workflow = { ...decaid.workflow, ...patch, profileHash: record?.id ?? 'profile:x' };
      return json(200, decaid.workflow);
    }
    if (path === '/workflow') return json(200, decaid.workflow);
    if (path === '/profiles') return json(200, decaid.profiles);
    if (path === '/shots' && parsed.searchParams.get('limit') === '1') {
      return json(200, { items: [], total: 127 + decaid.shots.length, limit: 1, offset: 0 });
    }
    if (path === '/shots/latest') {
      const last = decaid.shots.at(-1);
      if (!last) return json(200, null);
      // eslint-disable-next-line no-unused-vars
      const { measurements, ...summary } = last;
      return json(200, summary);
    }
    if (path.startsWith('/shots/')) {
      const id = decodeURIComponent(path.split('/').at(-1));
      const shot = decaid.shots.find((s) => s.id === id);
      return shot ? json(200, shot) : json(404, { error: 'Shot not found' });
    }
    if (path === '/scale/tare' && method === 'PUT') {
      if (!decaid.scale) {
        return json(500, { error: 'DeviceNotConnectedException: scale not connected' });
      }
      decaid.tares += 1;
      return json(200, null);
    }
    return json(404, { error: 'Route not found' });
  };
  fetch.calls = calls;
  fetch.decaid = decaid;
  return fetch;
}

/**
 * @description A fake stream connector: `gateways` lists what was opened,
 * each with `emit(stream, payload)` to play Decaid and `closed`.
 * @returns {{open: Function, gateways: object[]}} The connector.
 */
function fakeLive() {
  const gateways = [];
  return {
    gateways,
    open(address, handlers) {
      const gateway = {
        address,
        handlers,
        closed: false,
        emit(stream, payload) {
          handlers[stream]?.(payload);
        },
        close() {
          gateway.closed = true;
        },
      };
      gateways.push(gateway);
      return gateway;
    },
  };
}

/**
 * @description A devices frame: machine (and scale) connected or not.
 * @param {object} [options] - `{ machine, scale }`.
 * @returns {object} The payload of the devices stream.
 */
const devicesFrame = ({ machine = true, scale = true } = {}) => ({
  timestamp: '2026-12-08T07:00:00Z',
  scanning: false,
  devices: [
    { id: 'AA:BB', name: 'DE1', type: 'machine', state: machine ? 'connected' : 'disconnected' },
    { id: 'CC:DD', name: 'Scale', type: 'scale', state: scale ? 'connected' : 'disconnected' },
  ],
});

export { ADDRESS, SERIAL, PROFILES, snapshot, shotRecord, fakeDecaid, fakeLive, devicesFrame };
