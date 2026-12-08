// -----------------------------------------------------------------------------
// Dashboard widgets, built from what the integration already knows (no
// request to Decaid while building):
//
//   - machine:   the status and the loaded profile, the live tiles (group
//                temperature, pressure or steam, scale), the water tank and
//                the last shot; buttons Wake up or Sleep, Tare, Load a
//                profile (a list behind a tap), Espresso (when allowed) or
//                Stop;
//   - last_shot: the curve of the last shot (pressure, flow, weight), its
//                yield, time and peak pressure;
//   - profiles:  the profiles of Decaid, the loaded one first, with their
//                target weight and author.
//
// Each widget may be tied to one machine (setting `machine`); empty, it shows
// the first one. The content stays within the budget of the core (8
// components, 1 focal, 6 tiles, 2 texts, 1 status, 4 buttons) and every text
// exists in the four languages (test/widgets.test.js runs
// validateWidgetContent on them).
// -----------------------------------------------------------------------------

import { WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { statusOf, ACTIVE } from './machine.js';
import { machineName } from './device.js';
import { t, all, ago, formatNumber } from './i18n.js';

const WIDGETS = { MACHINE: 'machine', LAST_SHOT: 'last_shot', PROFILES: 'profiles' };
const WIDGET_ACTIONS = {
  WAKE: 'wake_up',
  SLEEP: 'sleep',
  TARE: 'tare',
  LOAD_PROFILE: 'load_profile',
  START: 'start',
  STOP: 'stop',
};
const TTL = { MACHINE: 10, LAST_SHOT: 300, PROFILES: 600 };
const MAX_POINTS = 300;
const MAX_CARDS = 8;
const MAX_OPTIONS = 50;

const STATUS_COLOR = {
  offline: WIDGET_COLORS.DANGER,
  no_machine: WIDGET_COLORS.WARNING,
  sleeping: WIDGET_COLORS.NEUTRAL,
  idle: WIDGET_COLORS.SUCCESS,
  heating: WIDGET_COLORS.WARNING,
  espresso: WIDGET_COLORS.PRIMARY,
  hot_water: WIDGET_COLORS.INFO,
  flush: WIDGET_COLORS.INFO,
  steam: WIDGET_COLORS.INFO,
  cleaning: WIDGET_COLORS.INFO,
  needs_water: WIDGET_COLORS.DANGER,
  error: WIDGET_COLORS.DANGER,
  busy: WIDGET_COLORS.NEUTRAL,
};
// The statuses during which a profile may be loaded.
const AT_REST = ['sleeping', 'idle', 'heating'];

const isFahrenheit = (units) => units === 'us' || units === 'imperial';
const round1 = (value) => Math.round(value * 10) / 10;

/**
 * @description A text-only content.
 * @param {string} text - The text.
 * @param {number} [ttl] - Its lifetime, in seconds.
 * @returns {object} The content.
 */
const messageContent = (text, ttl = 30) => ({
  ttl_seconds: ttl,
  components: [{ type: 'text', variant: 'body', text }],
});

/**
 * @description The button that loads a profile, with the list behind a tap.
 * @param {object} model - The machine.
 * @param {string} language - The language.
 * @returns {object|null} The button, null without profiles.
 */
function loadButton(model, language) {
  const options = model.profiles.slice(0, MAX_OPTIONS).map((record) => ({
    value: record.id,
    label: all(() => String(record.profile.title).slice(0, 60)),
  }));
  if (options.length === 0) return null;
  return {
    type: 'button',
    label: t('buttonLoad', language),
    icon: 'list',
    style: 'secondary',
    action: {
      key: WIDGET_ACTIONS.LOAD_PROFILE,
      params: { machine: model.key },
      fields: [
        {
          key: 'profile',
          type: 'select',
          required: true,
          label: all('fieldProfile'),
          options,
          default: options.find((o) => o.value === model.profileId)?.value ?? options[0].value,
        },
      ],
    },
  };
}

/**
 * @description A status row and a caption, for a machine Gladys cannot use.
 * @param {object} model - The machine.
 * @param {string} status - offline or no_machine.
 * @param {string} language - The language.
 * @returns {object} The content.
 */
function unavailableContent(model, status, language) {
  const caption =
    status === 'offline'
      ? t('offlineBody', language, { address: `${model.host}:${model.port}` })
      : t('noMachineBody', language);
  return {
    ttl_seconds: TTL.MACHINE,
    components: [
      {
        type: 'status',
        items: [
          {
            label: machineName(model).slice(0, 40),
            value: t(`status_${status}`, language),
            color: STATUS_COLOR[status],
          },
        ],
      },
      { type: 'text', variant: 'caption', text: caption.slice(0, 80) },
    ],
  };
}

/**
 * @description The machine widget.
 * @param {object} options - Options.
 * @param {object|null} options.model - The machine.
 * @param {boolean} options.allowWater - Starting water is allowed.
 * @param {string} options.language - The language.
 * @param {string} [options.units] - metric or us.
 * @param {number} options.now - Now, in ms.
 * @returns {object} The content.
 */
function buildMachineWidget({ model, allowWater, language, units = 'metric', now }) {
  if (!model) return messageContent(t('noMachine', language), TTL.MACHINE);
  const status = statusOf(model);
  if (status === 'offline' || status === 'no_machine') {
    return unavailableContent(model, status, language);
  }
  const temperature = (celsius) => round1(isFahrenheit(units) ? (celsius * 9) / 5 + 32 : celsius);
  const degrees = isFahrenheit(units) ? '°F' : '°C';
  const components = [];
  if (status === 'steam' && Number.isFinite(model.steamTemperature)) {
    components.push({
      type: 'value',
      value: temperature(model.steamTemperature),
      unit: degrees,
      label: t('tileSteam', language),
      icon: 'wind',
    });
  } else if (Number.isFinite(model.groupTemperature)) {
    components.push({
      type: 'value',
      value: temperature(model.groupTemperature),
      unit: degrees,
      label: t('tileGroup', language),
      icon: 'thermometer',
    });
  }
  components.push({
    type: 'value',
    value: round1(Math.max(0, model.pressure ?? 0)),
    unit: 'bar',
    label: t('tilePressure', language),
    icon: 'activity',
    color: status === 'espresso' ? WIDGET_COLORS.PRIMARY : WIDGET_COLORS.NEUTRAL,
  });
  if (model.scaleConnected && Number.isFinite(model.weight)) {
    components.push({
      type: 'value',
      value: round1(model.weight),
      unit: 'g',
      label: t('tileWeight', language),
      icon: 'disc',
    });
  }
  const rows = [
    {
      label: t('rowStatus', language),
      value: t(`status_${status}`, language),
      color: STATUS_COLOR[status],
    },
  ];
  if (model.profileName) {
    rows.push({
      label: t('rowProfile', language),
      value: model.profileName.slice(0, 40),
      icon: 'coffee',
    });
  }
  if (Number.isFinite(model.waterLevel)) {
    const low =
      status === 'needs_water' ||
      (Number.isFinite(model.refillLevel) && model.waterLevel <= model.refillLevel);
    rows.push({
      label: t('rowWater', language),
      value: t(low ? 'waterLow' : 'waterOk', language, { level: Math.round(model.waterLevel) }),
      icon: 'droplet',
      color: low ? WIDGET_COLORS.DANGER : WIDGET_COLORS.NEUTRAL,
    });
  }
  if (model.lastShot) {
    const weight = Number.isFinite(model.lastShot.weight)
      ? `${formatNumber(model.lastShot.weight, language)} g · `
      : '';
    rows.push({
      label: t('rowLastShot', language),
      value: `${weight}${ago(model.lastShot.at, now, language)}`.slice(0, 40),
      icon: 'coffee',
    });
  }
  components.push({ type: 'status', items: rows });

  const button = (key, label, icon, style, extra = {}) => ({
    type: 'button',
    label: t(label, language),
    icon,
    style,
    action: { key, params: { machine: model.key }, ...extra },
  });
  const buttons = [];
  if (status === 'sleeping') {
    buttons.push(button(WIDGET_ACTIONS.WAKE, 'buttonWake', 'sun', 'primary'));
  } else if (AT_REST.includes(status)) {
    buttons.push(button(WIDGET_ACTIONS.SLEEP, 'buttonSleep', 'moon', 'secondary'));
  }
  if (model.scaleConnected) {
    buttons.push(button(WIDGET_ACTIONS.TARE, 'buttonTare', 'disc', 'secondary'));
  }
  if (AT_REST.includes(status)) {
    const load = loadButton(model, language);
    if (load) buttons.push(load);
  }
  if (ACTIVE.includes(status)) {
    buttons.push(button(WIDGET_ACTIONS.STOP, 'buttonStop', 'square', 'danger'));
  } else if (allowWater && ['idle', 'heating'].includes(status)) {
    buttons.push(button(WIDGET_ACTIONS.START, 'buttonStart', 'play', 'primary', { confirm: true }));
  }
  components.push(...buttons.slice(0, 4));
  return { ttl_seconds: TTL.MACHINE, components };
}

/**
 * @description At most `max` points, evenly picked, the last one kept.
 * @param {object[]} points - The points.
 * @param {number} max - The limit.
 * @returns {object[]} The points.
 */
function thin(points, max) {
  if (points.length <= max) return points;
  const step = (points.length - 1) / (max - 1);
  return Array.from({ length: max }, (_, i) => points[Math.round(i * step)]);
}

/**
 * @description The last shot widget.
 * @param {object} options - Options.
 * @param {object|null} options.model - The machine.
 * @param {string} options.language - The language.
 * @param {number} options.now - Now, in ms.
 * @returns {object} The content.
 */
function buildLastShotWidget({ model, language, now }) {
  if (!model) return messageContent(t('noMachine', language), TTL.LAST_SHOT);
  const shot = model.lastShot;
  if (!shot) return messageContent(t('noShot', language), TTL.LAST_SHOT);
  const components = [
    {
      type: 'text',
      variant: 'caption',
      text: t('shotCaption', language, {
        profile: shot.profile || machineName(model),
        when: ago(shot.at, now, language),
      }).slice(0, 80),
    },
  ];
  if (Number.isFinite(shot.weight)) {
    components.push({
      type: 'value',
      value: round1(shot.weight),
      unit: 'g',
      label: t('tileYield', language),
      icon: 'coffee',
      color:
        Number.isFinite(shot.targetWeight) && Math.abs(shot.weight - shot.targetWeight) > 3
          ? WIDGET_COLORS.WARNING
          : WIDGET_COLORS.NEUTRAL,
    });
  }
  if (Number.isFinite(shot.duration)) {
    components.push({
      type: 'value',
      value: round1(shot.duration),
      unit: 's',
      label: t('tileTime', language),
      icon: 'clock',
    });
  }
  if (Number.isFinite(shot.maxPressure)) {
    components.push({
      type: 'value',
      value: round1(shot.maxPressure),
      unit: 'bar',
      label: t('tilePeak', language),
      icon: 'activity',
    });
  }
  // The curve is placed at the time of the shot: the core wants dates.
  const start = shot.at ?? now;
  const points = thin(shot.curve, MAX_POINTS);
  const series = [
    ['seriesPressure', (p) => p.pressure],
    ['seriesFlow', (p) => p.flow],
    // Grams divided by ten share the axis of the bars and ml/s.
    ['seriesWeight', (p) => (p.weight === null ? null : p.weight / 10)],
  ]
    .map(([name, pick]) => ({
      name: t(name, language),
      points: points
        .filter((p) => Number.isFinite(pick(p)))
        .map((p) => ({ t: new Date(start + p.ms).toISOString(), v: round1(Math.max(0, pick(p))) })),
    }))
    .filter((serie) => serie.points.length > 1);
  if (series.length > 0) components.push({ type: 'chart', chart_type: 'line', series });
  return { ttl_seconds: TTL.LAST_SHOT, components };
}

/**
 * @description The profiles widget.
 * @param {object} options - Options.
 * @param {object|null} options.model - The machine.
 * @param {string} options.language - The language.
 * @returns {object} The content.
 */
function buildProfilesWidget({ model, language }) {
  if (!model) return messageContent(t('noMachine', language), TTL.PROFILES);
  if (model.profiles.length === 0) return messageContent(t('noProfile', language), TTL.PROFILES);
  const loaded = (record) =>
    model.profileId ? record.id === model.profileId : record.profile.title === model.profileName;
  const ordered = [
    ...model.profiles.filter((record) => loaded(record)),
    ...model.profiles.filter((record) => !loaded(record)),
  ].slice(0, MAX_CARDS);
  const items = ordered.map((record) => {
    const profile = record.profile;
    const subtitle = [
      Number.isFinite(profile.target_weight) && profile.target_weight > 0
        ? `${formatNumber(profile.target_weight, language)} g`
        : '',
      Array.isArray(profile.steps)
        ? profile.steps.length === 1
          ? t('stepOne', language)
          : t('stepMany', language, { n: profile.steps.length })
        : '',
    ]
      .filter(Boolean)
      .join(' · ');
    return {
      title: String(profile.title).slice(0, 60),
      ...(subtitle ? { subtitle } : {}),
      ...(loaded(record)
        ? { badge: { text: t('badgeLoaded', language).slice(0, 16), color: WIDGET_COLORS.SUCCESS } }
        : {}),
      ...(profile.author
        ? { description: t('profileBy', language, { author: profile.author }).slice(0, 2000) }
        : {}),
    };
  });
  const components = [{ type: 'card-list', display: 'list', items }];
  if (AT_REST.includes(statusOf(model))) {
    const load = loadButton(model, language);
    if (load) components.push(load);
  }
  return { ttl_seconds: TTL.PROFILES, components };
}

export {
  WIDGETS,
  WIDGET_ACTIONS,
  TTL,
  messageContent,
  buildMachineWidget,
  buildLastShotWidget,
  buildProfilesWidget,
};
