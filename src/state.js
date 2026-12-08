// -----------------------------------------------------------------------------
// What the integration remembers across restarts, in /data/state.json (mode
// 0600, the only writable place of the container): the machine seen behind
// each gateway (device key → { id, name, model, host, port, serial, seenAt }),
// so a restart offers it even while the machine is off. A missing or unreadable file is an
// empty state.
// -----------------------------------------------------------------------------

import { readFileSync, writeFileSync, renameSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const DEFAULT_PATH = '/data/state.json';

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/**
 * @description Create the store.
 * @param {object} [options] - Options.
 * @param {string|null} [options.path] - The file (null: memory only, tests).
 * @param {object} [options.logger] - Logger.
 * @returns {object} The store.
 */
function createState({ path = DEFAULT_PATH, logger = null } = {}) {
  let machines = {};
  let dirty = false;

  if (path) {
    try {
      const parsed = JSON.parse(readFileSync(path, 'utf8'));
      machines = isObject(parsed?.machines) ? parsed.machines : {};
    } catch (err) {
      if (err.code !== 'ENOENT') logger?.warn(`Unreadable ${path}, starting afresh`);
    }
  }

  return {
    /** @returns {Array<object>} The machines known, with their key. */
    machines: () => Object.entries(machines).map(([key, machine]) => ({ key, ...machine })),
    /**
     * @param {string} key - The device external id.
     * @param {object} machine - `{ id, name, model, host, port, serial, seenAt }`.
     */
    setMachine(key, machine) {
      if (JSON.stringify(machines[key]) === JSON.stringify(machine)) return;
      machines[key] = machine;
      dirty = true;
    },
    /** @description Write the file when something changed (atomically). */
    save() {
      if (!dirty || !path) return;
      try {
        mkdirSync(dirname(path), { recursive: true });
        const temporary = `${path}.tmp`;
        writeFileSync(temporary, JSON.stringify({ machines }), { mode: 0o600 });
        renameSync(temporary, path);
        dirty = false;
      } catch (err) {
        logger?.warn(`Unable to write ${path}: ${err.message}`);
      }
    },
  };
}

export { DEFAULT_PATH, createState };
