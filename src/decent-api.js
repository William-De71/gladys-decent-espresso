// -----------------------------------------------------------------------------
// The HTTP side of a Decent Espresso gateway: the REST API of Decaid (the
// open source app of Decent Espresso, formerly REA / Streamline Bridge), on
// port 8080 of the tablet or computer that runs it. No authentication for
// these routes on the local network.
//
// Only the routes the integration needs, as Decaid documents them
// (assets/api/rest_v1.yml of decentespresso/reaprime):
//   GET /api/v1/info                   build of the app (version, LAN address)
//   GET /api/v1/devices                machines and scales seen, their state
//   GET /api/v1/machine/info           model, firmware, serial number, GHC
//   GET /api/v1/machine/state          the last snapshot (state, temperatures)
//   PUT /api/v1/machine/state/<state>  idle, sleeping, espresso, hotWater…
//   GET /api/v1/machine/waterLevels    tank level and refill threshold (mm)
//   GET /api/v1/workflow               the profile and the shot context
//   PUT /api/v1/workflow               change them (deep merge)
//   GET /api/v1/profiles               the visible profiles
//   GET /api/v1/shots?limit=1          the number of shots saved
//   GET /api/v1/shots/latest           the last shot, without its curve (null: none)
//   GET /api/v1/shots/<id>             a shot with its measurements
//   PUT /api/v1/scale/tare             tare the connected scale
//
// Every request has a timeout; an answer that is not JSON is an error.
// -----------------------------------------------------------------------------

const DEFAULT_PORT = 8080;
const TIMEOUT_MS = 8000;
// The states Gladys may request (MachineState of Decaid).
const MACHINE_STATES = ['idle', 'sleeping', 'espresso', 'hotWater', 'flush', 'steam'];

const ERRORS = {
  UNREACHABLE: 'unreachable',
  TIMEOUT: 'timeout',
  REFUSED: 'refused',
  NO_MACHINE: 'no_machine',
  NO_SCALE: 'no_scale',
  HTTP: 'http',
  INVALID: 'invalid',
};

class DecentError extends Error {
  /**
   * @param {string} kind - One of ERRORS.
   * @param {string} message - What happened.
   * @param {number} [status] - The HTTP status.
   */
  constructor(kind, message, status) {
    super(message);
    this.name = 'DecentError';
    this.kind = kind;
    this.status = status ?? null;
  }
}

/**
 * @description The gateways typed in the configuration: "192.168.1.40,
 * tablet.local:8080, [fd00::40]". Port 8080 when absent; duplicates removed.
 * @param {unknown} text - The configuration value.
 * @returns {Array<{host: string, port: number}>} The addresses.
 * @example
 * parseAddresses('192.168.1.40, tablet.local:9090');
 * // -> [{ host: '192.168.1.40', port: 8080 }, { host: 'tablet.local', port: 9090 }]
 */
function parseAddresses(text) {
  const found = new Map();
  for (const raw of String(text ?? '').split(/[,;\s]+/)) {
    let entry = raw.trim().replace(/^https?:\/\//i, '');
    entry = entry.replace(/\/.*$/, '');
    if (!entry) continue;
    let host = entry;
    let port = DEFAULT_PORT;
    const bracketed = entry.match(/^\[([^\]]+)\](?::(\d+))?$/);
    if (bracketed) {
      host = bracketed[1];
      if (bracketed[2]) port = Number(bracketed[2]);
    } else if ((entry.match(/:/g) ?? []).length === 1) {
      const [name, number] = entry.split(':');
      host = name;
      port = Number(number);
    }
    if (!host || !Number.isInteger(port) || port < 1 || port > 65535) continue;
    if (!/^[a-z0-9.:_-]+$/i.test(host)) continue;
    found.set(`${host.toLowerCase()}:${port}`, { host: host.toLowerCase(), port });
  }
  return [...found.values()];
}

/**
 * @description The root URL of a gateway.
 * @param {{host: string, port: number}} address - The gateway.
 * @param {string} [scheme] - http or ws.
 * @returns {string} "http://host:port".
 */
function baseUrl({ host, port }, scheme = 'http') {
  const name = host.includes(':') ? `[${host}]` : host;
  return `${scheme}://${name}:${port ?? DEFAULT_PORT}`;
}

/**
 * @description Create the HTTP client.
 * @param {object} [options] - Options.
 * @param {typeof fetch} [options.fetch] - fetch (tests).
 * @param {number} [options.timeoutMs] - Timeout of a request.
 * @param {string} [options.userAgent] - The User-Agent sent.
 * @returns {object} The client.
 */
function createDecentApi({
  fetch: fetchImpl = globalThis.fetch,
  timeoutMs = TIMEOUT_MS,
  userAgent = 'gladys-decent-espresso',
} = {}) {
  /**
   * @description One request, its JSON answer.
   * @param {{host: string, port: number}} address - The gateway.
   * @param {string} path - The path under /api/v1.
   * @param {object} [options] - `{ method, body }`.
   * @returns {Promise<unknown>} The answer (null for an empty one).
   */
  async function request(address, path, { method = 'GET', body } = {}) {
    const url = `${baseUrl(address)}/api/v1${path}`;
    let response;
    try {
      response = await fetchImpl(url, {
        method,
        headers: {
          Accept: 'application/json',
          'User-Agent': userAgent,
          ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
        throw new DecentError(ERRORS.TIMEOUT, `No answer from ${address.host} in time`);
      }
      throw new DecentError(
        ERRORS.UNREACHABLE,
        `${address.host} unreachable (${err?.cause?.code ?? err?.message ?? 'network'})`,
      );
    }
    const text = await response.text().catch(() => '');
    let answer = null;
    if (text.trim()) {
      try {
        answer = JSON.parse(text);
      } catch {
        if (response.ok) {
          throw new DecentError(ERRORS.INVALID, `Not a Decaid answer from ${address.host}`);
        }
      }
    }
    if (response.ok) return answer;
    const reason = String(answer?.details ?? answer?.error ?? answer?.message ?? '').slice(0, 200);
    // Decaid answers 500 "DeviceNotConnectedException: <kind> not connected".
    if (response.status === 500 && /scale not connected/i.test(reason)) {
      throw new DecentError(ERRORS.NO_SCALE, 'No scale connected to Decaid', 500);
    }
    if (response.status === 500 && /not connected|no machine/i.test(reason)) {
      throw new DecentError(ERRORS.NO_MACHINE, 'No machine connected to Decaid', 500);
    }
    if ([400, 409, 429, 503].includes(response.status)) {
      throw new DecentError(
        ERRORS.REFUSED,
        `Decaid refused (${response.status})${reason ? `: ${reason}` : ''}`,
        response.status,
      );
    }
    throw new DecentError(
      ERRORS.HTTP,
      `HTTP ${response.status}${reason ? `: ${reason}` : ''}`,
      response.status,
    );
  }

  const get = (address, path) => request(address, path);

  return {
    /**
     * @description The build of Decaid; proves the address is a gateway.
     * @param {{host: string, port: number}} address - The gateway.
     * @returns {Promise<object>} `{ version, fullVersion, localIp, ... }`.
     */
    async info(address) {
      const info = await get(address, '/info');
      if (!info || typeof info !== 'object' || !('version' in info) || !('commit' in info)) {
        throw new DecentError(ERRORS.INVALID, `Not a Decaid gateway at ${address.host}`);
      }
      return info;
    },
    /**
     * @param {{host: string, port: number}} address - The gateway.
     * @returns {Promise<object[]>} The machines and scales, `{ id, name, type, state }`.
     */
    async devices(address) {
      const list = await get(address, '/devices');
      return Array.isArray(list) ? list.filter((d) => d && typeof d === 'object') : [];
    },
    /**
     * @param {{host: string, port: number}} address - The gateway.
     * @returns {Promise<object>} `{ model, version, serialNumber, GHC, extra }`.
     */
    async machineInfo(address) {
      const info = await get(address, '/machine/info');
      if (!info || typeof info !== 'object') {
        throw new DecentError(ERRORS.NO_MACHINE, 'No machine connected to Decaid');
      }
      return info;
    },
    /**
     * @param {{host: string, port: number}} address - The gateway.
     * @returns {Promise<object>} The machine snapshot.
     */
    machineState: (address) => get(address, '/machine/state'),
    /**
     * @param {{host: string, port: number}} address - The gateway.
     * @param {string} state - One of MACHINE_STATES.
     * @returns {Promise<void>} Done.
     */
    async setMachineState(address, state) {
      if (!MACHINE_STATES.includes(state)) {
        throw new DecentError(ERRORS.INVALID, `Unknown machine state: ${state}`);
      }
      await request(address, `/machine/state/${state}`, { method: 'PUT' });
    },
    /**
     * @param {{host: string, port: number}} address - The gateway.
     * @returns {Promise<{currentLevel: number, refillLevel: number}>} The levels (mm).
     */
    waterLevels: (address) => get(address, '/machine/waterLevels'),
    /**
     * @param {{host: string, port: number}} address - The gateway.
     * @returns {Promise<object>} The current workflow.
     */
    workflow: (address) => get(address, '/workflow'),
    /**
     * @param {{host: string, port: number}} address - The gateway.
     * @param {object} patch - The fields to change.
     * @returns {Promise<object>} The resulting workflow.
     */
    setWorkflow: (address, patch) => request(address, '/workflow', { method: 'PUT', body: patch }),
    /**
     * @param {{host: string, port: number}} address - The gateway.
     * @returns {Promise<object[]>} The visible profile records `{ id, profile }`.
     */
    async profiles(address) {
      const list = await get(address, '/profiles?visibility=visible');
      return Array.isArray(list)
        ? list.filter((r) => r && typeof r.id === 'string' && r.profile?.title)
        : [];
    },
    /**
     * @param {{host: string, port: number}} address - The gateway.
     * @returns {Promise<number|null>} The number of shots saved.
     */
    async shotCount(address) {
      const page = await get(address, '/shots?limit=1');
      return Number.isFinite(page?.total) ? page.total : null;
    },
    /**
     * @param {{host: string, port: number}} address - The gateway.
     * @returns {Promise<object|null>} The last shot (no measurements), null when none.
     */
    async latestShot(address) {
      const shot = await get(address, '/shots/latest');
      return shot && typeof shot === 'object' && !Array.isArray(shot) ? shot : null;
    },
    /**
     * @param {{host: string, port: number}} address - The gateway.
     * @param {string} id - The shot id.
     * @returns {Promise<object|null>} The shot with its measurements.
     */
    async shot(address, id) {
      const shot = await get(address, `/shots/${encodeURIComponent(id)}`);
      return shot && typeof shot === 'object' ? shot : null;
    },
    /**
     * @param {{host: string, port: number}} address - The gateway.
     * @returns {Promise<void>} Done.
     */
    async tare(address) {
      await request(address, '/scale/tare', { method: 'PUT' });
    },
  };
}

export {
  DEFAULT_PORT,
  MACHINE_STATES,
  ERRORS,
  DecentError,
  parseAddresses,
  baseUrl,
  createDecentApi,
};
