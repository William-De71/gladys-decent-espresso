// -----------------------------------------------------------------------------
// The live side of a Decaid gateway: its WebSocket streams, on the port of
// the REST API, path /ws/v1/... (the WebSocket of Node 22, no dependency).
// Decaid pushes, without polling:
//   - machine/snapshot     state + substate, pressure, flow, temperatures,
//                          about 10 times a second while a machine is connected;
//   - machine/waterLevels  tank level and refill threshold (mm), on change;
//   - machine/shotState    the shot sequencer: idle, preheating, pouring,
//                          stopping, finished, and why a shot stopped;
//   - scale/snapshot       weight and flow of the scale, or a
//                          `{ status: connected | disconnected }` frame;
//   - devices              the machines and scales, their connection state;
//   - app/events           the workflow (profile) when it changes.
// The payloads are those of assets/api/websocket_v1.yml in Decaid.
//
// The integration only listens: it never writes on a socket (the commands go
// through the REST API). Each stream reconnects by itself after a close.
// -----------------------------------------------------------------------------

import { baseUrl } from './decent-api.js';

const STREAMS = {
  snapshot: '/ws/v1/machine/snapshot',
  waterLevels: '/ws/v1/machine/waterLevels',
  shotState: '/ws/v1/machine/shotState',
  scale: '/ws/v1/scale/snapshot',
  devices: '/ws/v1/devices',
  appEvents: '/ws/v1/app/events',
};

/**
 * @description Create the connector of the live streams.
 * @param {object} [options] - Options.
 * @param {Function} [options.WebSocket] - The WebSocket class (tests).
 * @param {number} [options.reconnectMinMs] - First wait before reconnecting.
 * @param {number} [options.reconnectMaxMs] - Longest wait before reconnecting.
 * @returns {{open: Function}} The connector.
 */
function createLive({
  WebSocket: Socket = globalThis.WebSocket,
  reconnectMinMs = 2000,
  reconnectMaxMs = 30000,
} = {}) {
  return {
    /**
     * @description Open every stream of a gateway; each one reconnects.
     * @param {{host: string, port: number}} address - The gateway.
     * @param {object} handlers - `{ open, close, snapshot, waterLevels,
     *   shotState, scale, devices, appEvents }`, each optional. `open` and
     *   `close` follow the `devices` stream, the liveness signal of Decaid.
     * @returns {{close: Function}} The handle.
     */
    open(address, handlers) {
      let closed = false;
      const sockets = new Map();
      const timers = new Map();

      /**
       * @param {string} name - A key of STREAMS.
       * @param {number} delay - The next wait before reconnecting.
       */
      function connect(name, delay = reconnectMinMs) {
        if (closed) return;
        let socket;
        try {
          socket = new Socket(`${baseUrl(address, 'ws')}${STREAMS[name]}`);
        } catch (err) {
          if (name === 'devices') handlers.close?.(String(err?.message ?? 'error'));
          schedule(name, delay);
          return;
        }
        sockets.set(name, socket);
        let opened = false;
        socket.addEventListener('open', () => {
          opened = true;
          if (name === 'devices') handlers.open?.();
        });
        socket.addEventListener('message', (event) => {
          let payload;
          try {
            payload = JSON.parse(typeof event.data === 'string' ? event.data : String(event.data));
          } catch {
            return;
          }
          if (payload && typeof payload === 'object') handlers[name]?.(payload);
        });
        // A connection that fails fires `error` alone in Node (no `close`);
        // an open one that drops fires `close`. Either ends this attempt, once.
        let ended = false;
        const end = (reason) => {
          if (ended) return;
          ended = true;
          if (sockets.get(name) === socket) sockets.delete(name);
          if (closed) return;
          if (name === 'devices') handlers.close?.(reason);
          // A stream that was open starts over from the shortest wait.
          schedule(name, opened ? reconnectMinMs : Math.min(delay * 2, reconnectMaxMs));
        };
        socket.addEventListener('error', () => {
          if (!opened) end('unreachable');
        });
        socket.addEventListener('close', (event) =>
          end(event?.reason || `closed (${event?.code ?? '?'})`),
        );
      }

      /**
       * @param {string} name - A key of STREAMS.
       * @param {number} delay - The wait.
       */
      function schedule(name, delay) {
        if (closed) return;
        clearTimeout(timers.get(name));
        const timer = setTimeout(() => connect(name, delay), delay);
        timer.unref?.();
        timers.set(name, timer);
      }

      Object.keys(STREAMS).forEach((name) => connect(name));
      return {
        close() {
          closed = true;
          timers.forEach((timer) => clearTimeout(timer));
          timers.clear();
          sockets.forEach((socket) => {
            try {
              socket.close();
            } catch {
              // already closed
            }
          });
          sockets.clear();
        },
      };
    },
  };
}

export { STREAMS, createLive };
