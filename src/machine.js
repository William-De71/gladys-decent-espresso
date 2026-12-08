// -----------------------------------------------------------------------------
// What the integration knows of one Decaid gateway and the machine connected
// to it, folded from the live frames.
//
// A shot, as the DE1 firmware reports it (the `machine/snapshot` frames):
//   state "espresso", substate "preparingForShot"   the water heats up;
//   substate "preinfusion", then "pouring"           the coffee flows;
//   substate "pouringDone"                           the pour is over;
//   state "idle"                                     done.
// An espresso session left before any preinfusion or pour (stopped while
// heating) is not a shot.
//
// `applySnapshot` returns the transitions the scene triggers fire on:
// `shot_started` (preinfusion or pour begins), `shot_ended` (the machine left
// espresso after a pour, with the live summary: the saved shot is read from
// the history afterwards), `water_low` (the machine entered needsWater) and
// `error` (the machine entered its error state).
// -----------------------------------------------------------------------------

/** The statuses the integration names (feature text, widget). */
const STATUSES = [
  'offline',
  'no_machine',
  'sleeping',
  'idle',
  'heating',
  'espresso',
  'hot_water',
  'flush',
  'steam',
  'cleaning',
  'needs_water',
  'error',
  'busy',
];

// MachineState of Decaid → status of the integration.
const STATE_STATUS = {
  sleeping: 'sleeping',
  idle: 'idle',
  heating: 'heating',
  preheating: 'heating',
  espresso: 'espresso',
  skipStep: 'espresso',
  hotWater: 'hot_water',
  flush: 'flush',
  steamRinse: 'flush',
  steam: 'steam',
  cleaning: 'cleaning',
  descaling: 'cleaning',
  airPurge: 'cleaning',
  needsWater: 'needs_water',
  error: 'error',
  booting: 'busy',
  busy: 'busy',
  calibration: 'busy',
  selfTest: 'busy',
  fwUpgrade: 'busy',
};

// The operations Gladys may start (status → Decaid MachineState).
const OPERATIONS = { espresso: 'espresso', hot_water: 'hotWater', flush: 'flush', steam: 'steam' };
// The statuses during which "Stop" makes sense.
const ACTIVE = ['espresso', 'hot_water', 'flush', 'steam', 'cleaning'];
const POURING = ['preinfusion', 'pouring', 'pouringDone'];

/**
 * @description A reading: a finite number, else null.
 * @param {unknown} value - The reading.
 * @returns {number|null} The number.
 */
const reading = (value) => (typeof value === 'number' && Number.isFinite(value) ? value : null);

/**
 * @description A new gateway model.
 * @param {object} identity - `{ key, id, name, model, serial, host, port }`.
 * @returns {object} The model.
 */
function createModel(identity) {
  return {
    key: null,
    id: null,
    name: null,
    model: null,
    serial: '',
    ...identity,
    firmware: null,
    ghc: null,
    refillKit: null,
    appVersion: null,
    // The gateway (the devices stream) and the machine behind it.
    gatewayConnected: false,
    machineConnected: false,
    everConnected: false,
    disconnectedAt: null,
    error: null,
    // Live values (machine/snapshot).
    state: null,
    substate: null,
    pressure: null,
    flow: null,
    groupTemperature: null,
    steamTemperature: null,
    // Scale (scale/snapshot).
    scaleConnected: false,
    weight: null,
    // Water (machine/waterLevels).
    waterLevel: null,
    refillLevel: null,
    // Workflow (app/events).
    profileName: null,
    profileId: null,
    // Shot sequencer (machine/shotState): why the last shot stopped.
    stopReason: null,
    // The espresso session under way.
    session: null,
    // REST values.
    profiles: [],
    lastShot: null,
    totalShots: null,
  };
}

/**
 * @description The status the integration names, from the live values.
 * @param {object} model - The gateway.
 * @returns {string} One of STATUSES.
 */
function statusOf(model) {
  if (!model.gatewayConnected) return 'offline';
  if (!model.machineConnected || !model.state) return 'no_machine';
  if (String(model.substate ?? '').startsWith('error')) return 'error';
  return STATE_STATUS[model.state] ?? 'busy';
}

/**
 * @description Whether the machine is awake (anything but asleep).
 * @param {object} model - The gateway.
 * @returns {boolean|null} Awake, null when unknown.
 */
function awakeOf(model) {
  const status = statusOf(model);
  if (status === 'offline' || status === 'no_machine') return null;
  return status !== 'sleeping';
}

/**
 * @description Fold a `machine/snapshot` frame into the model.
 * @param {object} model - The gateway (changed in place).
 * @param {object} frame - The snapshot.
 * @param {number} now - The time, in ms.
 * @returns {Array<{type: string, shot?: object, code?: string}>} The transitions.
 */
function applySnapshot(model, frame, now) {
  if (!frame || typeof frame !== 'object' || !frame.state) return [];
  const events = [];
  const before = { state: model.state, substate: model.substate };
  model.machineConnected = true;
  model.state = typeof frame.state.state === 'string' ? frame.state.state : model.state;
  model.substate = typeof frame.state.substate === 'string' ? frame.state.substate : null;
  model.pressure = reading(frame.pressure);
  model.flow = reading(frame.flow);
  model.groupTemperature = reading(frame.groupTemperature) ?? model.groupTemperature;
  model.steamTemperature = reading(frame.steamTemperature) ?? model.steamTemperature;

  const isError = (s) => s.state === 'error' || String(s.substate ?? '').startsWith('error');
  if (isError(model) && !isError(before)) {
    events.push({
      type: 'error',
      code: String(model.substate ?? '').startsWith('error') ? model.substate : 'error',
    });
  }
  if (model.state === 'needsWater' && before.state !== 'needsWater') {
    events.push({ type: 'water_low' });
  }

  const espresso = model.state === 'espresso' || model.state === 'skipStep';
  if (espresso && !model.session) {
    model.session = {
      startedAt: now,
      pouredAt: null,
      profile: model.profileName ?? '',
      maxPressure: 0,
      weight: null,
    };
    model.stopReason = null;
  }
  const session = model.session;
  if (session && espresso) {
    if (POURING.includes(model.substate)) {
      if (session.pouredAt === null) {
        session.pouredAt = now;
        events.push({ type: 'shot_started' });
      }
      if (model.pressure !== null)
        session.maxPressure = Math.max(session.maxPressure, model.pressure);
      if (model.weight !== null) session.weight = model.weight;
    }
  }
  if (session && !espresso) {
    model.session = null;
    if (session.pouredAt !== null) {
      events.push({
        type: 'shot_ended',
        shot: {
          profile: session.profile || model.profileName || '',
          weight: session.weight,
          duration: (now - session.pouredAt) / 1000,
          maxPressure: session.maxPressure,
          stopReason: model.stopReason,
          at: now,
        },
      });
    }
  }
  return events;
}

/**
 * @description Fold a `scale/snapshot` frame: a weight, or a status frame.
 * @param {object} model - The gateway (changed in place).
 * @param {object} frame - The frame.
 */
function applyScale(model, frame) {
  if (frame.status === 'connected') model.scaleConnected = true;
  else if (frame.status === 'disconnected') {
    model.scaleConnected = false;
    model.weight = null;
  } else if (reading(frame.weight) !== null) {
    model.scaleConnected = true;
    model.weight = frame.weight;
    if (model.session?.pouredAt != null) model.session.weight = frame.weight;
  }
}

/**
 * @description Fold a `devices` frame: is a machine connected to Decaid?
 * @param {object} model - The gateway (changed in place).
 * @param {object} frame - `{ devices: [{ id, name, type, state }] }`.
 * @returns {boolean} Whether the machine connection changed.
 */
function applyDevices(model, frame) {
  const devices = Array.isArray(frame?.devices) ? frame.devices : [];
  const machine = devices.find((d) => d?.type === 'machine' && d.state === 'connected');
  const scale = devices.find((d) => d?.type === 'scale' && d.state === 'connected');
  const before = model.machineConnected;
  model.machineConnected = Boolean(machine);
  model.scaleConnected = Boolean(scale);
  if (!scale) model.weight = null;
  if (!machine) {
    model.state = null;
    model.substate = null;
    model.session = null;
  }
  return before !== model.machineConnected;
}

/**
 * @description Fold a `machine/waterLevels` frame.
 * @param {object} model - The gateway (changed in place).
 * @param {object} frame - `{ currentLevel, refillLevel }` (mm).
 */
function applyWaterLevels(model, frame) {
  model.waterLevel = reading(frame?.currentLevel) ?? model.waterLevel;
  model.refillLevel = reading(frame?.refillLevel) ?? model.refillLevel;
}

/**
 * @description Fold a workflow (GET /workflow or an app event).
 * @param {object} model - The gateway (changed in place).
 * @param {object} workflow - The workflow.
 * @returns {boolean} Whether the profile changed.
 */
function applyWorkflow(model, workflow) {
  const title = workflow?.profile?.title;
  if (typeof title !== 'string') return false;
  const changed = title !== model.profileName;
  model.profileName = title;
  model.profileId = typeof workflow.profileHash === 'string' ? workflow.profileHash : null;
  return changed;
}

/**
 * @description Fold a `machine/shotState` frame: keep why a shot stopped.
 * @param {object} model - The gateway (changed in place).
 * @param {object} frame - The frame.
 */
function applyShotState(model, frame) {
  const reason = frame?.decision?.reason;
  if (['stop', 'terminal', 'abort'].includes(frame?.decision?.kind) && typeof reason === 'string') {
    model.stopReason = reason;
  }
}

/**
 * @description A shot of the history (GET /shots/latest or /shots/<id>) as
 * the integration uses it: summary and, with measurements, its curve.
 * @param {object|null} record - The shot record.
 * @returns {object|null} `{ id, profile, at, weight, duration, maxPressure,
 *   targetWeight, rating, stopReason, curve: [{ ms, pressure, flow, weight }] }`.
 */
function parseShot(record) {
  if (!record || typeof record !== 'object' || !record.id) return null;
  const at = Date.parse(record.timestamp ?? record.createdAt ?? '');
  const measurements = Array.isArray(record.measurements) ? record.measurements : [];
  const timed = measurements
    .map((m) => ({ m, time: Date.parse(m?.machine?.timestamp ?? m?.scale?.timestamp ?? '') }))
    .filter(({ time }) => Number.isFinite(time));
  const start = timed.length ? timed[0].time : null;
  const curve = timed.map(({ m, time }) => ({
    ms: time - start,
    pressure: reading(m.machine?.pressure),
    flow: reading(m.machine?.flow),
    weight: reading(m.scale?.weight),
    pouring: POURING.includes(m.machine?.state?.substate),
  }));
  const poured = curve.filter((p) => p.pouring);
  const span = poured.length > 1 ? poured : curve;
  const weights = curve.map((p) => p.weight).filter((w) => w !== null);
  const pressures = curve.map((p) => p.pressure).filter((p) => p !== null);
  const annotations = record.annotations ?? {};
  const workflow = record.workflow ?? {};
  return {
    id: String(record.id),
    profile: String(workflow.profile?.title ?? workflow.name ?? ''),
    at: Number.isFinite(at) ? at : null,
    weight: reading(annotations.actualYield) ?? (weights.length ? weights.at(-1) : null),
    duration: span.length > 1 ? (span.at(-1).ms - span[0].ms) / 1000 : null,
    maxPressure: pressures.length ? Math.max(...pressures) : null,
    targetWeight: reading(workflow.context?.targetYield) || null,
    dose: reading(workflow.context?.targetDoseWeight),
    rating: reading(annotations.enjoyment),
    stopReason: typeof record.stopReason === 'string' ? record.stopReason : null,
    curve: curve.map(({ ms, pressure, flow, weight }) => ({ ms, pressure, flow, weight })),
  };
}

/**
 * @description The identity of a machine, from GET /machine/info.
 * @param {object} info - The answer.
 * @param {{host: string, port: number}} address - Its gateway.
 * @returns {{id: string, name: string, model: string, serial: string}} Its identity.
 */
function identityOf(info, address) {
  const serial = String(info?.serialNumber ?? '').trim();
  const model = String(info?.model ?? '').trim() || 'DE1';
  // The serial number never changes; a machine that reports none falls back
  // to the address of its gateway.
  const id = (serial || `${address.host}-${address.port}`)
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return { id, name: `Decent ${model}`, model, serial };
}

export {
  STATUSES,
  OPERATIONS,
  ACTIVE,
  reading,
  createModel,
  statusOf,
  awakeOf,
  applySnapshot,
  applyScale,
  applyDevices,
  applyWaterLevels,
  applyWorkflow,
  applyShotState,
  parseShot,
  identityOf,
};
