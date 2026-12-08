// -----------------------------------------------------------------------------
// Scene triggers and actions of the Decent Espresso integration.
//
// Triggers (one event per transition seen live on the streams of Decaid;
// nothing is fired for what happened while the integration was not
// connected):
//   - shot_started        preinfusion or pour begins;
//   - shot_finished       the machine left espresso after a pour, with the
//                         shot saved by Decaid (weight, time, peak pressure,
//                         why it stopped);
//   - water_low           the machine stops for lack of water (needsWater);
//   - machine_error       the machine reports an error;
//   - connection_changed  Decaid stops answering (lost, after a grace delay)
//                         or answers again (back).
// The status, temperatures, pressure, weight and water level are states: the
// device features already trigger the scenes ("when the group is above 90 °C").
//
// Actions: wake up, put to sleep, start an operation (espresso, hot water,
// flush, steam), stop, load a profile, tare, read the last shot. The keys,
// fields, options, variables and outputs are forever.
// -----------------------------------------------------------------------------

import { t, formatNumber } from './i18n.js';

const TRIGGERS = {
  SHOT_STARTED: 'shot_started',
  SHOT_FINISHED: 'shot_finished',
  WATER_LOW: 'water_low',
  ERROR: 'machine_error',
  CONNECTION_CHANGED: 'connection_changed',
};
const SCENE_ACTIONS = {
  WAKE: 'wake_up',
  SLEEP: 'sleep',
  START: 'start',
  STOP: 'stop',
  LOAD_PROFILE: 'load_profile',
  TARE: 'tare',
  LAST_SHOT: 'last_shot',
};
const CONNECTION = { LOST: 'lost', BACK: 'back' };

const clip = (value, max) => String(value ?? '').slice(0, max);
const round1 = (value) => (Number.isFinite(value) ? Math.round(value * 10) / 10 : null);

/**
 * @description The summary of a shot, in a language.
 * @param {object} shot - `{ profile, weight, duration, maxPressure }`.
 * @param {string} language - The language.
 * @returns {string} "Default: 36 g in 28 s, up to 9 bar."
 */
function shotSummary(shot, language) {
  const number = (value) => (Number.isFinite(value) ? formatNumber(value, language) : '—');
  return t('shotSummary', language, {
    profile: shot.profile || 'Decent',
    weight: number(shot.weight),
    duration: number(shot.duration),
    pressure: number(shot.maxPressure),
  });
}

/**
 * @description The data of a shot for a trigger or an action output.
 * @param {object} shot - `{ profile, weight, duration, maxPressure, stopReason }`.
 * @param {string} language - The language of the summary.
 * @returns {object} Flat scalar data.
 */
function shotData(shot, language) {
  return {
    profile: clip(shot.profile, 200),
    weight_g: round1(shot.weight),
    duration_s: round1(shot.duration),
    max_pressure_bar: round1(shot.maxPressure),
    stop_reason: clip(shot.stopReason, 50),
    summary: clip(shotSummary(shot, language), 300),
  };
}

/**
 * @description The common part of every event of a machine.
 * @param {string} device - The device external id.
 * @param {object} model - The machine.
 * @returns {{device: string, machine: string}} The data.
 */
const common = (device, model) => ({ device, machine: clip(model.name, 100) });

export { TRIGGERS, SCENE_ACTIONS, CONNECTION, shotSummary, shotData, common, clip };
