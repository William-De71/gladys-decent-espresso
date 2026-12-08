// The real stream client (the WebSocket of Node) against a real WebSocket
// server on 127.0.0.1 (the `ws` package, a development dependency): the six
// streams, the frames, the open / close of the devices stream, the
// reconnection, and nothing written by the client.

import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { WebSocketServer } from 'ws';
import { createLive, STREAMS } from '../src/live.js';

const until = async (check, timeoutMs = 3000) => {
  const end = Date.now() + timeoutMs;
  while (!check()) {
    if (Date.now() > end) throw new Error('timeout');
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
};

const servers = [];
after(() => servers.forEach((wss) => wss.close()));

async function server(port = 0) {
  const wss = new WebSocketServer({ host: '127.0.0.1', port });
  servers.push(wss);
  await once(wss, 'listening');
  const sockets = new Map();
  const received = [];
  wss.on('connection', (socket, request) => {
    sockets.set(request.url, socket);
    socket.on('message', (data) => received.push(String(data)));
  });
  return { wss, sockets, received, port: wss.address().port };
}

test('the six streams open; frames reach their handler; the client never writes', async () => {
  const decaid = await server();
  const seen = [];
  let opened = 0;
  const live = createLive({ reconnectMinMs: 50 });
  const handle = live.open(
    { host: '127.0.0.1', port: decaid.port },
    {
      open: () => (opened += 1),
      snapshot: (frame) => seen.push(['snapshot', frame.state.state]),
      devices: (frame) => seen.push(['devices', frame.devices.length]),
      appEvents: (frame) => seen.push(['appEvents', frame.event]),
    },
  );
  await until(() => decaid.sockets.size === Object.keys(STREAMS).length && opened === 1);
  assert.deepEqual([...decaid.sockets.keys()].sort(), Object.values(STREAMS).sort());
  decaid.sockets.get(STREAMS.snapshot).send(JSON.stringify({ state: { state: 'idle' } }));
  decaid.sockets.get(STREAMS.devices).send(JSON.stringify({ devices: [{}, {}] }));
  decaid.sockets.get(STREAMS.appEvents).send('not json');
  decaid.sockets.get(STREAMS.appEvents).send(JSON.stringify({ event: 'workflow.updated' }));
  await until(() => seen.length === 3);
  // Three sockets: their frames may arrive in any order.
  assert.deepEqual(seen.sort(), [
    ['appEvents', 'workflow.updated'],
    ['devices', 2],
    ['snapshot', 'idle'],
  ]);
  assert.deepEqual(decaid.received, []);
  handle.close();
  decaid.wss.close();
});

test('a closed devices stream reports close, then reconnects and reports open', async () => {
  const decaid = await server();
  const events = [];
  const handle = createLive({ reconnectMinMs: 50 }).open(
    { host: '127.0.0.1', port: decaid.port },
    { open: () => events.push('open'), close: (reason) => events.push(`close ${reason}`) },
  );
  await until(() => events.includes('open'));
  decaid.sockets.get(STREAMS.devices).close(1001, 'going away');
  await until(() => events.filter((e) => e === 'open').length === 2);
  assert.equal(events[1], 'close going away');
  handle.close();
  decaid.wss.close();
});

test('nobody listening: close is reported, and closing the handle stops the retries', async () => {
  const probe = await server();
  const { port } = probe;
  probe.wss.close();
  await once(probe.wss, 'close');
  const events = [];
  const handle = createLive({ reconnectMinMs: 20, reconnectMaxMs: 40 }).open(
    { host: '127.0.0.1', port },
    { close: () => events.push('close') },
  );
  await until(() => events.length >= 2);
  handle.close();
  const count = events.length;
  await new Promise((resolve) => setTimeout(resolve, 150));
  assert.equal(events.length, count);
});
