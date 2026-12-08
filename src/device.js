// -----------------------------------------------------------------------------
// One Gladys device per Decent Espresso machine, and its states.
//
// Only `awake` is writable (wake the machine up or put it to sleep: no water
// flows). The other operations are scene actions and widget buttons.
//
// The feature keys, categories, types, units and bounds are forever
// (test/structure.test.js). Gladys has no unit for grams nor millimetres: the
// weights and the water level are counter sensors without unit, their names
// say "(g)" and "(mm)".
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES as CATEGORIES,
  DEVICE_FEATURE_TYPES as TYPES,
  DEVICE_FEATURE_UNITS as UNITS,
} from '@gladysassistant/integration-sdk';
import { statusOf, awakeOf } from './machine.js';
import { t } from './i18n.js';

const DEVICE_TYPE = 'machine';
const readOnly = { read_only: true, has_feedback: false };
const text = { category: CATEGORIES.TEXT, type: TYPES.TEXT.TEXT, min: 0, max: 0, ...readOnly };
const decimal = (category, type, unit, min, max) => ({
  category,
  type,
  ...(unit ? { unit } : {}),
  min,
  max,
  ...readOnly,
});
const round = (value, digits = 1) =>
  value === null || value === undefined ? null : Math.round(value * 10 ** digits) / 10 ** digits;

// key → fields and the value read from the model.
const FEATURES = [
  { key: 'status', ...text, value: (m, lang) => t(`status_${statusOf(m)}`, lang) },
  {
    key: 'awake',
    category: CATEGORIES.SWITCH,
    type: TYPES.SWITCH.BINARY,
    min: 0,
    max: 1,
    read_only: false,
    has_feedback: true,
    value: (m) => {
      const awake = awakeOf(m);
      return awake === null ? null : awake ? 1 : 0;
    },
  },
  { key: 'profile', ...text, value: (m) => m.profileName || null },
  {
    key: 'group_temperature',
    ...decimal(CATEGORIES.TEMPERATURE_SENSOR, TYPES.SENSOR.DECIMAL, UNITS.CELSIUS, 0, 120),
    value: (m) => round(m.groupTemperature),
  },
  {
    key: 'steam_temperature',
    ...decimal(CATEGORIES.TEMPERATURE_SENSOR, TYPES.SENSOR.DECIMAL, UNITS.CELSIUS, 0, 200),
    value: (m) => round(m.steamTemperature, 0),
  },
  {
    key: 'pressure',
    ...decimal(CATEGORIES.PRESSURE_SENSOR, TYPES.SENSOR.DECIMAL, UNITS.BAR, 0, 16),
    value: (m) => (m.machineConnected ? round(Math.max(0, m.pressure ?? 0)) : null),
  },
  {
    key: 'weight',
    ...decimal(CATEGORIES.COUNTER_SENSOR, TYPES.SENSOR.DECIMAL, null, -100, 3000),
    // The scale wavers by a few tenths: to the gram, or the states never stop.
    value: (m) => (m.weight === null ? null : Math.round(m.weight)),
  },
  {
    key: 'water_level',
    ...decimal(CATEGORIES.COUNTER_SENSOR, TYPES.SENSOR.INTEGER, null, 0, 100),
    value: (m) => (m.waterLevel === null ? null : Math.round(m.waterLevel)),
  },
  {
    key: 'last_shot_weight',
    ...decimal(CATEGORIES.COUNTER_SENSOR, TYPES.SENSOR.DECIMAL, null, 0, 2000),
    value: (m) => round(m.lastShot?.weight),
  },
  {
    key: 'last_shot_duration',
    ...decimal(CATEGORIES.DURATION, TYPES.DURATION.DECIMAL, UNITS.SECONDS, 0, 3600),
    value: (m) => round(m.lastShot?.duration),
  },
  {
    key: 'total_shots',
    ...decimal(CATEGORIES.COUNTER_SENSOR, TYPES.SENSOR.INTEGER, null, 0, 1000000),
    value: (m) => (Number.isFinite(m.totalShots) ? m.totalShots : null),
  },
];
const FEATURE_KEYS = FEATURES.map((feature) => feature.key);

/**
 * @description The external ids of a machine.
 * @param {object} gladys - The SDK client (externalIds).
 * @param {string} id - The machine id (serial).
 * @returns {{device: string, feature: Function}} The ids.
 */
const idsOf = (gladys, id) => gladys.externalIds(DEVICE_TYPE, id);

/**
 * @description The name of a machine as Gladys shows it.
 * @param {object} model - The machine.
 * @returns {string} The name.
 */
const machineName = (model) => String(model.name || 'Decent DE1').slice(0, 80);

/**
 * @description The device offered on the Discovery screen.
 * @param {object} gladys - The SDK client.
 * @param {object} model - The machine (with its id).
 * @param {string} [language] - The language of the names.
 * @returns {object} The device.
 */
function buildDevice(gladys, model, language = 'en') {
  const ids = idsOf(gladys, model.id);
  return {
    name: machineName(model),
    external_id: ids.device,
    model: `Decent Espresso ${model.model || 'DE1'}`.slice(0, 80),
    should_poll: false,
    params: [
      { name: 'DECAID_HOST', value: model.host },
      { name: 'DECAID_PORT', value: String(model.port) },
      { name: 'DECENT_SERIAL', value: model.serial || '' },
    ],
    features: FEATURES.map((feature) => {
      // eslint-disable-next-line no-unused-vars
      const { key, value, ...fields } = feature;
      return {
        ...fields,
        name: `${machineName(model)} – ${t(`feature_${key}`, language)}`.slice(0, 100),
        external_id: ids.feature(key),
      };
    }),
  };
}

/**
 * @description The states of a machine (null values left out).
 * @param {object} gladys - The SDK client.
 * @param {object} model - The machine.
 * @param {string} [language] - The language of the texts.
 * @param {string[]} [only] - The feature keys to build (all by default).
 * @returns {Array<{device_feature_external_id: string, state?: number, text?: string}>} The states.
 */
function buildStates(gladys, model, language = 'en', only = FEATURE_KEYS) {
  const ids = idsOf(gladys, model.id);
  const states = [];
  for (const feature of FEATURES) {
    if (!only.includes(feature.key)) continue;
    const value = feature.value(model, language);
    if (value === null || value === undefined) continue;
    const id = ids.feature(feature.key);
    states.push(
      feature.category === CATEGORIES.TEXT
        ? { device_feature_external_id: id, text: String(value).slice(0, 200) }
        : { device_feature_external_id: id, state: value },
    );
  }
  return states;
}

export { DEVICE_TYPE, FEATURES, FEATURE_KEYS, idsOf, machineName, buildDevice, buildStates };
