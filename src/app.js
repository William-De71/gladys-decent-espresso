// -----------------------------------------------------------------------------
// The Decent Espresso integration: every handler, registered on a Gladys
// client.
//
//   - gateways: the addresses typed in the configuration (Decaid announces
//     nothing on the network). Each one is a Decaid app, with at most one
//     machine connected to it; the machine is keyed by its serial number
//     (GET /machine/info) and kept in /data, so its device stays offered
//     while it is off;
//   - live: the WebSocket streams of each gateway (live.js), which reconnect
//     by themselves; the snapshots arrive about 10 times a second, the states
//     are published when the status changes, else every 5 s while water flows
//     and every 60 s at rest (publishChangedStates drops the unchanged ones);
//   - REST: identity, water levels, workflow, profiles, last shot and shot
//     count, read when the gateway or the machine connects and after a shot;
//   - scene triggers on the transitions seen live (events.js);
//   - water flows only with "Allow starting water" (off by default). Waking
//     up, sleep, stop, tare and loading a profile are always allowed.
//
// Transport: local. index.js only creates the SDK client; the tests drive
// this module with the fake Gladys of the SDK, a fake REST gateway and fake
// streams.
// -----------------------------------------------------------------------------

import { logger as sdkLogger } from '@gladysassistant/integration-sdk';
import {
  normalizeConfig,
  readLanguage,
  guessLanguage,
  resolveTimezone,
  INTERNAL_KEYS,
  AUTO_LANGUAGE,
} from './config.js';
import { createDecentApi, ERRORS } from './decent-api.js';
import { createLive } from './live.js';
import {
  ACTIVE,
  OPERATIONS,
  createModel,
  statusOf,
  applySnapshot,
  applyScale,
  applyDevices,
  applyWaterLevels,
  applyWorkflow,
  applyShotState,
  parseShot,
  identityOf,
} from './machine.js';
import { buildDevice, buildStates, idsOf, machineName, FEATURE_KEYS } from './device.js';
import { TRIGGERS, SCENE_ACTIONS, CONNECTION, shotData, common, clip } from './events.js';
import {
  WIDGETS,
  WIDGET_ACTIONS,
  buildMachineWidget,
  buildLastShotWidget,
  buildProfilesWidget,
} from './widgets.js';
import { createState, DEFAULT_PATH } from './state.js';
import { t, all, isLanguage } from './i18n.js';

const ACTIONS = { TEST: 'test_connection' };
const TICK_MS = 5000;
// The states of a machine: at most this often while water flows, and at rest.
const ACTIVE_PUBLISH_MS = 5000;
const IDLE_PUBLISH_MS = 60 * 1000;
// A gateway silent this long is "lost" (Wi-Fi blips, the tablet restarting).
const LOST_GRACE_MS = 90 * 1000;
// Decaid saves the shot once the machine settles after the pour.
const SHOT_SAVE_WAIT_MS = 3000;
const SHOT_READ_TRIES = 3;
// requestWidgetRefresh: at most once every 10 s per widget.
const WIDGET_REFRESH_GAP_MS = 10 * 1000;
// publishChangedStates also re-sends an unchanged value this old.
const HEARTBEAT_MS = 30 * 60 * 1000;

const addressKey = (address) => `${address.host}:${address.port}`;
const normalize = (text) =>
  String(text ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toLowerCase();

/**
 * @description An error a user reads: refused because of the configuration.
 */
class WaterOffError extends Error {
  constructor() {
    super('Starting water from Gladys is off ("Allow starting water")');
    this.name = 'WaterOffError';
  }
}

/**
 * @description Register every handler of the integration on a Gladys client.
 * @param {object} gladys - A GladysIntegration (or the fake Gladys of the SDK).
 * @param {object} [options] - Options.
 * @param {object} [options.api] - A REST client (tests).
 * @param {object} [options.live] - A stream connector (tests).
 * @param {Function} [options.now] - `() => ms` (tests).
 * @param {Function} [options.sleep] - `(ms) => Promise` (tests).
 * @param {string|null} [options.statePath] - File of the state (null: memory).
 * @param {number} [options.tickMs] - Clock period, 0 for none (tests).
 * @param {string} [options.timezone] - IANA timezone (language guess).
 * @param {object} [options.logger] - Logger.
 * @returns {object} Handles for the tests.
 */
function createApp(
  gladys,
  {
    api = createDecentApi(),
    live = createLive(),
    now = () => Date.now(),
    sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    statePath = DEFAULT_PATH,
    tickMs = TICK_MS,
    timezone = resolveTimezone(),
    logger = sdkLogger,
  } = {},
) {
  const state = createState({ path: statePath, logger });
  let config = normalizeConfig({});
  let language = null;
  // gateway address ("host:port") -> model (machine.js)
  const gateways = new Map();
  // gateway address -> stream handle
  const streams = new Map();
  let lastDiscovery = null;
  let lastStatus = null;
  let timer = null;
  const pending = new Set();
  const widgetRefreshedAt = new Map();

  const textLanguage = () =>
    config.language !== AUTO_LANGUAGE ? config.language : (language ?? guessLanguage(timezone));
  const createdIds = () => new Set((gladys.devices ?? []).map((device) => device.external_id));
  const list = () => [...gateways.values()];
  const machines = () => list().filter((model) => model.key);
  const address = (model) => ({ host: model.host, port: model.port });

  /**
   * @description Keep a promise for `idle()` (tests), and log its failure.
   * @param {Promise<unknown>} promise - The work.
   * @param {string} what - What it does.
   */
  function track(promise, what) {
    const tracked = Promise.resolve(promise)
      .catch((err) => logger.warn(`${what} failed: ${err?.message ?? err}`))
      .finally(() => pending.delete(tracked));
    pending.add(tracked);
  }

  // --- Publishing ---------------------------------------------------------------

  /** @description Offer every machine on the Discovery screen. */
  async function publishDiscovery({ force = false } = {}) {
    if (!gladys.connected) return;
    const devices = machines().map((model) => buildDevice(gladys, model, textLanguage()));
    const signature = JSON.stringify(devices);
    if (!force && signature === lastDiscovery) return;
    try {
      await gladys.publishDiscoveredDevices(devices);
      lastDiscovery = signature;
    } catch (err) {
      logger.error('Unable to publish the discovered devices', err);
    }
  }

  /**
   * @description Publish the changed states of a machine the user created.
   * @param {object} model - The machine.
   */
  async function publishStates(model) {
    model.publishedAt = now();
    model.statusPublished = statusOf(model);
    model.dirty = false;
    if (!model.key || !gladys.connected || !createdIds().has(model.key)) return;
    const states = buildStates(gladys, model, textLanguage(), FEATURE_KEYS);
    if (states.length === 0) return;
    try {
      await gladys.publishChangedStates(states, { heartbeat: HEARTBEAT_MS });
    } catch (err) {
      logger.error('Unable to publish the states', err);
    }
  }

  /**
   * @param {object} model - The machine.
   * @returns {number} The gap between two publications of its states.
   */
  const gapOf = (model) => (ACTIVE.includes(statusOf(model)) ? ACTIVE_PUBLISH_MS : IDLE_PUBLISH_MS);

  /**
   * @description Publish now when the status changed, else when due.
   * @param {object} model - The machine.
   */
  function maybePublish(model) {
    model.dirty = true;
    const status = statusOf(model);
    if (status !== model.statusPublished || now() - (model.publishedAt ?? 0) >= gapOf(model)) {
      track(publishStates(model), 'Publishing the states');
      if (status !== model.statusPublished) refreshWidgets();
    }
  }

  /** @description Ask Gladys to fetch the widgets again (10 s apart at least). */
  function refreshWidgets() {
    if (!gladys.connected) return;
    Object.values(WIDGETS).forEach((key) => {
      const last = widgetRefreshedAt.get(key) ?? -Infinity;
      if (now() - last < WIDGET_REFRESH_GAP_MS) return;
      widgetRefreshedAt.set(key, now());
      try {
        gladys.requestWidgetRefresh(key);
      } catch (err) {
        logger.warn(`Unable to refresh the widget ${key}: ${err.message}`);
      }
    });
  }

  /** @description Show the state in the Configuration screen. */
  async function reportStatus() {
    const reached = list().filter((model) => model.gatewayConnected);
    const connected = reached.filter((model) => model.machineConnected).length;
    const status =
      gateways.size === 0
        ? { connected: false, message: all('statusNoGateway') }
        : reached.length === 0
          ? { connected: false, message: all('statusNoneConnected') }
          : {
              connected: true,
              message: all('statusOk', { connected, machines: reached.length }),
            };
    const signature = JSON.stringify(status);
    if (!gladys.connected || signature === lastStatus) return;
    lastStatus = signature;
    try {
      await gladys.setConnectionStatus(status.connected, status.message);
    } catch (err) {
      lastStatus = null;
      logger.error('Unable to report the status', err);
    }
  }

  /**
   * @description Fire a scene event for a created machine; a refusal is logged.
   * @param {object} model - The machine.
   * @param {string} key - The trigger.
   * @param {object} data - Its data (device and machine added).
   */
  async function fire(model, key, data = {}) {
    if (!model.key || !gladys.connected || !createdIds().has(model.key)) return;
    try {
      await gladys.publishSceneEvent(key, { ...common(model.key, model), ...data });
    } catch (err) {
      logger.warn(`Scene event ${key} refused: ${err.message}`);
    }
  }

  // --- REST readings ------------------------------------------------------------

  /**
   * @description Who the machine behind a gateway is; its device appears.
   * @param {object} model - The gateway.
   */
  async function readMachine(model) {
    const info = await api.machineInfo(address(model));
    const identity = identityOf(info, address(model));
    Object.assign(model, identity, {
      key: idsOf(gladys, identity.id).device,
      firmware: info.version ?? null,
      ghc: typeof info.GHC === 'boolean' ? info.GHC : null,
      refillKit: typeof info.extra?.refillKit === 'boolean' ? info.extra.refillKit : null,
    });
    state.setMachine(model.key, {
      id: identity.id,
      name: identity.name,
      model: identity.model,
      host: model.host,
      port: model.port,
      serial: identity.serial,
      seenAt: now(),
    });
    state.save();
    await publishDiscovery();
  }

  /** @description The visible profiles of Decaid. */
  async function readProfiles(model) {
    model.profiles = await api.profiles(address(model));
  }

  /**
   * @description The last shot (with its curve when it is new) and the count.
   * @param {object} model - The gateway.
   */
  async function readHistory(model) {
    const latest = await api.latestShot(address(model));
    if (latest && latest.id !== model.lastShot?.id) {
      const full = await api.shot(address(model), latest.id).catch(() => null);
      model.lastShot = parseShot(full ?? latest);
    }
    const count = await api.shotCount(address(model)).catch(() => null);
    if (Number.isFinite(count)) model.totalShots = count;
  }

  /**
   * @description Everything REST knows, when the gateway connects.
   * @param {object} model - The gateway.
   */
  async function readAll(model) {
    // Is a machine connected? The devices stream says so too, a little later.
    await api
      .devices(address(model))
      .then((devices) => applyDevices(model, { devices }))
      .catch((err) => logger.warn(`Devices of ${addressKey(model)}: ${err.message}`));
    const steps = [
      ['Build', async () => (model.appVersion = (await api.info(address(model))).version)],
      ['Workflow', async () => applyWorkflow(model, await api.workflow(address(model)))],
      ['Profiles', () => readProfiles(model)],
      ['History', () => readHistory(model)],
    ];
    if (model.machineConnected) {
      steps.unshift(['Machine', () => readMachine(model)]);
      steps.push([
        'Water levels',
        async () => applyWaterLevels(model, await api.waterLevels(address(model))),
      ]);
    }
    for (const [what, step] of steps) {
      await step().catch((err) => logger.warn(`${what} of ${addressKey(model)}: ${err.message}`));
    }
    await publishStates(model);
    refreshWidgets();
  }

  /**
   * @description After a shot: wait for Decaid to save it, read it, fire
   * shot_finished with the saved values (the live ones when it never shows).
   * @param {object} model - The machine.
   * @param {object} liveShot - The summary of the live frames.
   */
  async function finishShot(model, liveShot) {
    const previous = model.lastShot?.id ?? null;
    let saved = null;
    for (let attempt = 0; attempt < SHOT_READ_TRIES && !saved; attempt += 1) {
      await sleep(SHOT_SAVE_WAIT_MS);
      const latest = await api.latestShot(address(model)).catch(() => null);
      if (latest && latest.id !== previous) {
        const full = await api.shot(address(model), latest.id).catch(() => null);
        saved = parseShot(full ?? latest);
      }
    }
    if (saved) {
      model.lastShot = { ...saved, stopReason: saved.stopReason ?? liveShot.stopReason };
    } else {
      logger.warn(`The shot of ${model.name} is not in Decaid's history: using the live values`);
      model.lastShot = { id: null, targetWeight: null, rating: null, curve: [], ...liveShot };
    }
    const count = await api.shotCount(address(model)).catch(() => null);
    if (Number.isFinite(count)) model.totalShots = count;
    logger.info(
      `Shot on ${model.name}: ${model.lastShot.weight ?? '?'} g, ${model.lastShot.duration ?? '?'} s`,
    );
    await fire(model, TRIGGERS.SHOT_FINISHED, shotData(model.lastShot, textLanguage()));
    await publishStates(model);
    refreshWidgets();
  }

  // --- Live ---------------------------------------------------------------------

  /**
   * @description The handlers of the streams of a gateway.
   * @param {object} model - The gateway.
   * @returns {object} The handlers.
   */
  function handlersOf(model) {
    return {
      open() {
        const wasLost = model.lostFired;
        model.gatewayConnected = true;
        model.everConnected = true;
        model.disconnectedAt = null;
        model.lostFired = false;
        logger.info(`Connected to Decaid at ${addressKey(model)}`);
        if (wasLost)
          track(fire(model, TRIGGERS.CONNECTION_CHANGED, { state: CONNECTION.BACK }), 'Event');
        track(readAll(model), `Reading ${addressKey(model)}`);
        track(reportStatus(), 'Status');
      },
      close(reason) {
        if (!model.gatewayConnected && model.disconnectedAt !== null) return;
        model.gatewayConnected = false;
        model.machineConnected = false;
        model.scaleConnected = false;
        model.weight = null;
        model.disconnectedAt = model.disconnectedAt ?? now();
        model.error = reason;
        model.session = null;
        logger.info(`Disconnected from Decaid at ${addressKey(model)}: ${reason}`);
        maybePublish(model);
        refreshWidgets();
        track(reportStatus(), 'Status');
      },
      devices(frame) {
        if (!applyDevices(model, frame)) return;
        if (model.machineConnected) {
          logger.info(`A machine is connected to Decaid at ${addressKey(model)}`);
          track(
            readMachine(model).then(async () =>
              applyWaterLevels(model, await api.waterLevels(address(model))),
            ),
            `Machine of ${addressKey(model)}`,
          );
        }
        maybePublish(model);
        refreshWidgets();
        track(reportStatus(), 'Status');
      },
      snapshot(frame) {
        for (const event of applySnapshot(model, frame, now())) {
          if (event.type === 'shot_started') {
            track(
              fire(model, TRIGGERS.SHOT_STARTED, { profile: clip(model.profileName, 200) }),
              'Event',
            );
          } else if (event.type === 'shot_ended') {
            track(finishShot(model, event.shot), `The shot of ${model.name}`);
          } else if (event.type === 'water_low') {
            track(
              fire(model, TRIGGERS.WATER_LOW, {
                water_level_mm: Number.isFinite(model.waterLevel)
                  ? Math.round(model.waterLevel)
                  : null,
              }),
              'Event',
            );
          } else if (event.type === 'error') {
            track(fire(model, TRIGGERS.ERROR, { code: clip(event.code, 50) }), 'Event');
          }
        }
        // The identity is read once the machine is connected; a snapshot
        // before the devices stream said so still deserves it.
        if (!model.key && !model.readingMachine) {
          model.readingMachine = true;
          track(
            readMachine(model).finally(() => (model.readingMachine = false)),
            `Machine of ${addressKey(model)}`,
          );
        }
        maybePublish(model);
      },
      scale(frame) {
        applyScale(model, frame);
        maybePublish(model);
      },
      waterLevels(frame) {
        applyWaterLevels(model, frame);
        maybePublish(model);
      },
      shotState(frame) {
        applyShotState(model, frame);
      },
      appEvents(frame) {
        if (!['workflow.snapshot', 'workflow.updated'].includes(frame.event)) return;
        if (applyWorkflow(model, frame.data?.workflow)) {
          maybePublish(model);
          refreshWidgets();
        }
      },
    };
  }

  /**
   * @description The model of a gateway, restored from /data when known.
   * @param {{host: string, port: number}} where - The gateway.
   * @returns {object} The model.
   */
  function modelOf(where) {
    const key = addressKey(where);
    if (gateways.has(key)) return gateways.get(key);
    const kept = state
      .machines()
      .filter((m) => m.host === where.host && Number(m.port) === where.port)
      .sort((a, b) => (b.seenAt ?? 0) - (a.seenAt ?? 0))[0];
    const model = createModel({
      host: where.host,
      port: where.port,
      ...(kept
        ? { key: kept.key, id: kept.id, name: kept.name, model: kept.model, serial: kept.serial }
        : {}),
    });
    gateways.set(key, model);
    return model;
  }

  /**
   * @description Follow the gateways of the configuration: open the streams
   * of the new ones, close those removed.
   * @returns {Promise<void>} Done.
   */
  async function connectGateways() {
    const wanted = new Set(config.gateways.map(addressKey));
    for (const [key, handle] of streams) {
      if (wanted.has(key)) continue;
      handle.close();
      streams.delete(key);
      gateways.delete(key);
    }
    for (const where of config.gateways) {
      const model = modelOf(where);
      if (!streams.has(addressKey(where))) {
        streams.set(addressKey(where), live.open(where, handlersOf(model)));
      }
    }
    await publishDiscovery();
    await reportStatus();
  }

  /** @description The 5 s clock: due states, lost gateways. */
  async function tick() {
    for (const model of list()) {
      if (model.dirty && now() - (model.publishedAt ?? 0) >= gapOf(model)) {
        await publishStates(model);
      }
      if (
        !model.gatewayConnected &&
        model.everConnected &&
        !model.lostFired &&
        model.disconnectedAt !== null &&
        now() - model.disconnectedAt >= LOST_GRACE_MS
      ) {
        model.lostFired = true;
        await fire(model, TRIGGERS.CONNECTION_CHANGED, {
          state: CONNECTION.LOST,
          error: clip(model.error, 300),
        });
      }
    }
  }

  // --- Commands -----------------------------------------------------------------

  /**
   * @description The machine of a scene action or a widget.
   * @param {string} [key] - A device external id (empty: the first machine).
   * @returns {object} The machine.
   */
  function machineOf(key) {
    if (key) {
      const model = machines().find((m) => m.key === String(key));
      if (!model) throw new Error(`Unknown Decent machine: ${key}`);
      return model;
    }
    const model = machines().find((m) => m.machineConnected) ?? machines()[0];
    if (!model) throw new Error('No Decent machine known yet');
    return model;
  }

  /**
   * @description Request a machine state; water needs "Allow starting water".
   * @param {object} model - The machine.
   * @param {string} target - idle, sleeping, espresso, hotWater, flush, steam.
   */
  async function setState(model, target) {
    if (Object.values(OPERATIONS).includes(target) && !config.allowWater) {
      throw new WaterOffError();
    }
    logger.info(`${target} requested on ${model.name}`);
    await api.setMachineState(address(model), target);
  }

  /**
   * @description Stop what the machine does (nothing to stop: nothing sent,
   * an idle request would wake a sleeping machine up).
   * @param {object} model - The machine.
   * @returns {Promise<boolean>} Whether something was stopped.
   */
  async function stop(model) {
    if (!ACTIVE.includes(statusOf(model))) return false;
    await setState(model, 'idle');
    return true;
  }

  /**
   * @description Load a profile by id or title.
   * @param {object} model - The machine.
   * @param {string} wanted - The id, the title, or the beginning of a title.
   * @returns {Promise<object>} The profile record loaded.
   */
  async function loadProfile(model, wanted) {
    if (model.profiles.length === 0) await readProfiles(model);
    const query = normalize(wanted);
    const title = (record) => normalize(record.profile.title);
    const record =
      model.profiles.find((r) => r.id === String(wanted).trim()) ??
      model.profiles.find((r) => title(r) === query) ??
      model.profiles.find((r) => query && title(r).startsWith(query)) ??
      model.profiles.find((r) => query && title(r).includes(query));
    if (!record) {
      const error = new Error(`No profile "${wanted}" in Decaid`);
      error.unknownProfile = true;
      throw error;
    }
    logger.info(`Loading "${record.profile.title}" on ${model.name}`);
    const workflow = await api.setWorkflow(address(model), { profile: record.profile });
    if (!applyWorkflow(model, workflow)) {
      model.profileName = record.profile.title;
      model.profileId = record.id;
    }
    await publishStates(model);
    refreshWidgets();
    return record;
  }

  // --- Scene actions ------------------------------------------------------------

  gladys.onSceneAction(SCENE_ACTIONS.WAKE, async (fields = {}) => {
    await setState(machineOf(fields.device), 'idle');
  });
  gladys.onSceneAction(SCENE_ACTIONS.SLEEP, async (fields = {}) => {
    await setState(machineOf(fields.device), 'sleeping');
  });
  gladys.onSceneAction(SCENE_ACTIONS.START, async (fields = {}) => {
    const target = OPERATIONS[fields.operation ?? 'espresso'];
    if (!target) throw new Error(`Unknown operation: ${fields.operation}`);
    await setState(machineOf(fields.device), target);
  });
  gladys.onSceneAction(SCENE_ACTIONS.STOP, async (fields = {}) => {
    return { stopped: await stop(machineOf(fields.device)) };
  });
  gladys.onSceneAction(SCENE_ACTIONS.TARE, async (fields = {}) => {
    await api.tare(address(machineOf(fields.device)));
  });
  gladys.onSceneAction(SCENE_ACTIONS.LOAD_PROFILE, async (fields = {}) => {
    const record = await loadProfile(machineOf(fields.device), String(fields.profile ?? ''));
    return { profile_name: clip(record.profile.title, 200) };
  });
  gladys.onSceneAction(SCENE_ACTIONS.LAST_SHOT, async (fields = {}) => {
    const model = machineOf(fields.device);
    if (model.gatewayConnected) await readHistory(model).catch(() => {});
    const shot = model.lastShot;
    if (!shot) {
      return {
        found: false,
        profile: '',
        weight_g: null,
        duration_s: null,
        max_pressure_bar: null,
        stop_reason: '',
        minutes_ago: null,
        summary: t('noShot', textLanguage()),
      };
    }
    return {
      found: true,
      ...shotData(shot, textLanguage()),
      minutes_ago: shot.at ? Math.max(0, Math.round((now() - shot.at) / 60000)) : null,
    };
  });

  // --- Configuration button -----------------------------------------------------

  gladys.onAction(ACTIONS.TEST, async () => {
    if (config.gateways.length === 0) return all('statusNoGateway');
    const lines = [];
    for (const where of config.gateways) {
      const model = modelOf(where);
      const build = await api.info(where).then(
        (info) => info,
        (err) => err,
      );
      if (build instanceof Error) {
        lines.push((lang) =>
          t('testUnreachable', lang, {
            address: addressKey(where),
            error: build.message.slice(0, 120),
          }),
        );
        continue;
      }
      model.appVersion = build.version;
      await api
        .machineInfo(where)
        .then(() => readMachine(model))
        .catch(() => {});
      await readProfiles(model).catch(() => {});
      await readHistory(model).catch(() => {});
      lines.push((lang) =>
        t('testLine', lang, {
          machine: model.key ? machineName(model) : '—',
          version: String(build.version ?? '?').slice(0, 30),
          address: addressKey(where),
          status: t(`status_${statusOf(model)}`, lang),
          profiles: model.profiles.length,
          shots: model.totalShots ?? '—',
        }),
      );
    }
    return all((lang) => lines.map((line) => line(lang)).join('\n'));
  });

  // --- Widgets ------------------------------------------------------------------

  /**
   * @description Remember the language of a widget request.
   * @param {string} lang - The language.
   */
  function rememberLanguage(lang) {
    if (!isLanguage(lang) || lang === language) return;
    const before = textLanguage();
    language = lang;
    gladys
      .setConfig({ [INTERNAL_KEYS.language]: lang })
      .catch((err) => logger.warn(`Unable to store the language: ${err.message}`));
    if (textLanguage() !== before) {
      track(publishDiscovery(), 'Discovery');
      list().forEach((model) => track(publishStates(model), 'States'));
    }
  }

  /**
   * @description The machine of a widget (its setting, else the first).
   * @param {object} [settings] - The widget settings.
   * @returns {object|null} The machine.
   */
  function widgetMachine(settings) {
    const key = settings?.machine;
    const found = key ? machines().find((m) => m.key === key) : null;
    return found ?? machines().find((m) => m.machineConnected) ?? machines()[0] ?? null;
  }

  gladys.onWidgetGet(WIDGETS.MACHINE, async ({ language: lang, units, settings } = {}) => {
    rememberLanguage(lang);
    return buildMachineWidget({
      model: widgetMachine(settings),
      allowWater: config.allowWater,
      language: isLanguage(lang) ? lang : textLanguage(),
      units,
      now: now(),
    });
  });

  gladys.onWidgetGet(WIDGETS.LAST_SHOT, async ({ language: lang, settings } = {}) => {
    rememberLanguage(lang);
    return buildLastShotWidget({
      model: widgetMachine(settings),
      language: isLanguage(lang) ? lang : textLanguage(),
      now: now(),
    });
  });

  gladys.onWidgetGet(WIDGETS.PROFILES, async ({ language: lang, settings } = {}) => {
    rememberLanguage(lang);
    return buildProfilesWidget({
      model: widgetMachine(settings),
      language: isLanguage(lang) ? lang : textLanguage(),
    });
  });

  /**
   * @description The buttons of the widgets.
   * @param {string} actionKey - The button.
   * @param {object} [params] - `{ machine }`, as the content declared it.
   * @param {object} [context] - `{ settings, values }`.
   * @returns {Promise<object>} The toast.
   */
  async function widgetAction(actionKey, params = {}, context = {}) {
    let model;
    try {
      model = machineOf(params.machine ?? context.settings?.machine);
      const values = { machine: machineName(model) };
      switch (actionKey) {
        case WIDGET_ACTIONS.WAKE:
          await setState(model, 'idle');
          return all('toastWake', values);
        case WIDGET_ACTIONS.SLEEP:
          await setState(model, 'sleeping');
          return all('toastSleep', values);
        case WIDGET_ACTIONS.TARE:
          await api.tare(address(model));
          return all('toastTare', values);
        case WIDGET_ACTIONS.START:
          await setState(model, OPERATIONS.espresso);
          return all('toastStart', values);
        case WIDGET_ACTIONS.STOP:
          await stop(model);
          return all('toastStop', values);
        case WIDGET_ACTIONS.LOAD_PROFILE: {
          const wanted = context.values?.profile;
          if (!wanted) throw new Error('No profile chosen');
          const record = await loadProfile(model, wanted);
          return all('toastLoaded', { ...values, profile: record.profile.title.slice(0, 60) });
        }
        default:
          throw new Error(`Unknown button ${actionKey}`);
      }
    } catch (err) {
      if (String(err.message).startsWith('Unknown button')) throw err;
      logger.warn(`Widget action ${actionKey} failed: ${err.message}`);
      if (err instanceof WaterOffError) return all('toastBrewingOff');
      if (err.kind === ERRORS.NO_SCALE) return all('toastNoScale');
      if (err.unknownProfile) {
        return all('toastUnknownProfile', {
          profile: String(context.values?.profile ?? '').slice(0, 60),
        });
      }
      return all((lang) => t('toastFailed', lang, { error: err.message.slice(0, 120) }));
    }
  }
  Object.values(WIDGETS).forEach((key) => gladys.onWidgetAction(key, widgetAction));

  // --- Devices and configuration --------------------------------------------------

  gladys.onSetValue(async (device, feature, value) => {
    const id = String(feature?.external_id ?? '');
    if (id !== idsOf(gladys, machineOf(device.external_id).id).feature('awake')) {
      throw new Error(`Read-only feature: ${id}`);
    }
    await setState(machineOf(device.external_id), Number(value) >= 1 ? 'idle' : 'sleeping');
  });

  gladys.onScanRequest(async () => {
    for (const model of list()) {
      if (model.machineConnected) await readMachine(model).catch(() => {});
    }
    await publishDiscovery({ force: true });
  });

  gladys.onDeviceCreated(async (device) => {
    const model = machines().find((m) => m.key === device.external_id);
    if (!model) return;
    // States sent before the device existed were dropped by Gladys.
    await publishStates(model);
    refreshWidgets();
  });

  gladys.onDeviceUpdated(async (device) => {
    const model = machines().find((m) => m.key === device.external_id);
    if (model) await publishStates(model);
  });

  gladys.onConfigUpdated(async (raw) => {
    const previous = { ...config, language: textLanguage() };
    config = normalizeConfig(raw);
    language = readLanguage(raw, language);
    if (textLanguage() !== previous.language) {
      await publishDiscovery();
      for (const model of list()) await publishStates(model);
    }
    if (JSON.stringify(config.gateways) !== JSON.stringify(previous.gateways)) {
      await connectGateways();
    }
    refreshWidgets();
  });

  gladys.on('connected', async () => {
    const raw = gladys.config ?? {};
    config = normalizeConfig(raw);
    language = readLanguage(raw, language);
    lastStatus = null;
    lastDiscovery = null;
    await connectGateways();
    if (tickMs > 0 && timer === null) {
      timer = setInterval(() => track(tick(), 'Tick'), tickMs);
      timer.unref?.();
    }
  });

  const shutdown = () => {
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
    for (const handle of streams.values()) handle.close();
    streams.clear();
  };

  gladys.handleShutdown(async (signal) => {
    logger.info(`Received ${signal} -> graceful shutdown`);
    shutdown();
    state.save();
  });

  return {
    tick,
    stop: shutdown,
    state,
    connectGateways,
    gateways: () => list(),
    machines: () => machines(),
    gateway: (key) => gateways.get(key) ?? null,
    idle: async () => {
      while (pending.size > 0) {
        await Promise.all([...pending]);
      }
    },
  };
}

export {
  ACTIONS,
  TICK_MS,
  ACTIVE_PUBLISH_MS,
  IDLE_PUBLISH_MS,
  LOST_GRACE_MS,
  SHOT_SAVE_WAIT_MS,
  TRIGGERS,
  createApp,
};
