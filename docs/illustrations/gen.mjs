// Widget contents for the generated illustrations, built by the real code of
// the integration: the app itself (src/app.js) and the real REST client,
// wired to the fake Gladys of the SDK, the made-up Decaid and the fake
// streams of the tests (test/helpers/decaid.js), on a made-up Tuesday
// morning, 8 December 2026 at 8:00 in Paris: a shot pulled at 7:50, the
// machine hot again, a cup on the scale. Never real data.
// Written as JSON for render.js: node gen.mjs <repo> <out.json>

import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const [repo, out] = process.argv.slice(2);
const load = (file) => import(pathToFileURL(join(repo, file)).href);
const { createApp } = await load('src/app.js');
const { createDecentApi } = await load('src/decent-api.js');
const { LANGUAGES } = await load('src/i18n.js');
const { fakeDecaid, fakeLive, snapshot, shotRecord, ADDRESS } =
  await load('test/helpers/decaid.js');
const { createFakeGladys } = await import(
  pathToFileURL(join(repo, 'node_modules/@gladysassistant/integration-sdk/lib/testing.js')).href
);

const manifest = JSON.parse(readFileSync(join(repo, 'gladys-assistant-integration.json'), 'utf8'));
const WIDGET_KEYS = ['machine', 'last_shot', 'profiles'];
const T0 = Date.parse('2026-12-08T07:00:00Z');

/**
 * @description One language: the three widgets.
 * @param {string} language - Language.
 * @returns {Promise<object>} The widget contents.
 */
async function contents(language) {
  const fetch = fakeDecaid();
  fetch.decaid.shots = [
    shotRecord({
      id: 'shot-129',
      at: new Date(T0 - 10 * 60 * 1000).toISOString(),
      seconds: 31,
      weight: 37.8,
      peak: 8.9,
    }),
  ];
  const step = (name) => ({ name });
  fetch.decaid.profiles.push(
    {
      id: 'profile:1111aaaa2222bbbb3333',
      profile: {
        title: 'Adaptive v2',
        author: 'Jonathan Gagné',
        target_weight: 42,
        steps: [step('fill'), step('infuse'), step('pressure'), step('flow')],
      },
    },
    {
      id: 'profile:4444cccc5555dddd6666',
      profile: {
        title: 'Turbo shot',
        author: 'Decent',
        target_weight: 50,
        steps: [step('pour')],
      },
    },
  );
  const clock = { now: T0 };
  const live = fakeLive();
  const gladys = createFakeGladys({
    config: { allow_water: true, language, gateways: ADDRESS.host },
  });
  const app = createApp(gladys, {
    api: createDecentApi({ fetch }),
    live,
    now: () => clock.now,
    sleep: async () => {},
    statePath: null,
    tickMs: 0,
    timezone: 'Europe/Paris',
  });
  await gladys.connect();
  await app.idle();
  const gateway = live.gateways.at(-1);
  gateway.emit('open');
  await app.idle();
  gateway.emit('snapshot', snapshot({ group: 92.6 }));
  gateway.emit('scale', { weight: 0.4 });
  gateway.emit('waterLevels', { currentLevel: 27, refillLevel: 5 });
  await app.idle();
  const result = {};
  for (const key of WIDGET_KEYS) {
    result[key] = (await gladys.fake.widgetGet(key, { language, settings: {} })).data.content;
  }
  await gladys.fake.shutdown();
  return result;
}

const all = {};
for (const language of LANGUAGES) {
  all[language] = await contents(language);
}

const card = (key) => {
  const widget = manifest.widgets.find((item) => item.key === key);
  return { icon: widget.icon, label: widget.label };
};
writeFileSync(
  out,
  JSON.stringify({
    contents: all,
    images: {},
    cards: Object.fromEntries(WIDGET_KEYS.map((key) => [key, card(key)])),
  }),
);
