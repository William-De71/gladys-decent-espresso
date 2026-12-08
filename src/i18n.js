// -----------------------------------------------------------------------------
// Texts of the integration, in English, French, German and Spanish (English
// fallback).
//
// The manifest carries its own labels; these are the texts the code writes at
// runtime: feature names, statuses, widget contents, toasts, scene texts,
// messages of the Configuration screen. Vocabulary of the Gladys interface
// (appareil / Gerät / dispositivo) and of espresso lovers (shot, groupe,
// rinçage, tarer / tarieren / tarar).
// -----------------------------------------------------------------------------

const LANGUAGES = ['en', 'fr', 'de', 'es'];

const TEXTS = {
  // Statuses (machine.js STATUSES).
  status_offline: { en: 'Offline', fr: 'Hors ligne', de: 'Offline', es: 'Sin conexión' },
  status_no_machine: {
    en: 'Machine not connected',
    fr: 'Machine non connectée',
    de: 'Maschine nicht verbunden',
    es: 'Máquina no conectada',
  },
  status_sleeping: { en: 'Asleep', fr: 'En veille', de: 'Schlafmodus', es: 'En reposo' },
  status_idle: { en: 'Ready', fr: 'Prête', de: 'Bereit', es: 'Lista' },
  status_heating: { en: 'Heating', fr: 'Chauffe', de: 'Heizt auf', es: 'Calentando' },
  status_espresso: { en: 'Espresso', fr: 'Espresso', de: 'Espresso', es: 'Espresso' },
  status_hot_water: { en: 'Hot water', fr: 'Eau chaude', de: 'Heißwasser', es: 'Agua caliente' },
  status_flush: { en: 'Flushing', fr: 'Rinçage', de: 'Spülen', es: 'Enjuague' },
  status_steam: { en: 'Steaming', fr: 'Vapeur', de: 'Dampf', es: 'Vapor' },
  status_cleaning: { en: 'Cleaning', fr: 'Nettoyage', de: 'Reinigung', es: 'Limpieza' },
  status_needs_water: {
    en: 'Needs water',
    fr: 'Manque d’eau',
    de: 'Wasser fehlt',
    es: 'Falta agua',
  },
  status_error: { en: 'Error', fr: 'Erreur', de: 'Fehler', es: 'Error' },
  status_busy: { en: 'Busy', fr: 'Occupée', de: 'Beschäftigt', es: 'Ocupada' },

  // Feature names (the machine name comes first: "Decent DE1Pro – Pressure").
  feature_status: { en: 'Status', fr: 'État', de: 'Status', es: 'Estado' },
  feature_awake: { en: 'Awake', fr: 'Réveillée', de: 'Wach', es: 'Despierta' },
  feature_profile: {
    en: 'Loaded profile',
    fr: 'Profil chargé',
    de: 'Geladenes Profil',
    es: 'Perfil cargado',
  },
  feature_group_temperature: {
    en: 'Group temperature',
    fr: 'Température du groupe',
    de: 'Brühgruppentemperatur',
    es: 'Temperatura del grupo',
  },
  feature_steam_temperature: {
    en: 'Steam heater temperature',
    fr: 'Température vapeur',
    de: 'Dampftemperatur',
    es: 'Temperatura del vapor',
  },
  feature_pressure: { en: 'Pressure', fr: 'Pression', de: 'Druck', es: 'Presión' },
  feature_weight: {
    en: 'Scale (g)',
    fr: 'Balance (g)',
    de: 'Waage (g)',
    es: 'Báscula (g)',
  },
  feature_water_level: {
    en: 'Water level (mm)',
    fr: 'Niveau d’eau (mm)',
    de: 'Wasserstand (mm)',
    es: 'Nivel de agua (mm)',
  },
  feature_last_shot_weight: {
    en: 'Last shot (g)',
    fr: 'Dernier shot (g)',
    de: 'Letzter Bezug (g)',
    es: 'Último shot (g)',
  },
  feature_last_shot_duration: {
    en: 'Last shot duration',
    fr: 'Durée du dernier shot',
    de: 'Dauer des letzten Bezugs',
    es: 'Duración del último shot',
  },
  feature_total_shots: {
    en: 'Shots made',
    fr: 'Shots réalisés',
    de: 'Bezüge gesamt',
    es: 'Shots realizados',
  },

  // Widgets.
  rowStatus: { en: 'Status', fr: 'État', de: 'Status', es: 'Estado' },
  rowProfile: { en: 'Profile', fr: 'Profil', de: 'Profil', es: 'Perfil' },
  rowWater: { en: 'Water tank', fr: 'Réservoir', de: 'Wassertank', es: 'Depósito' },
  rowLastShot: { en: 'Last shot', fr: 'Dernier shot', de: 'Letzter Bezug', es: 'Último shot' },
  waterOk: { en: '{level} mm', fr: '{level} mm', de: '{level} mm', es: '{level} mm' },
  waterLow: {
    en: '{level} mm · refill',
    fr: '{level} mm · à remplir',
    de: '{level} mm · nachfüllen',
    es: '{level} mm · rellenar',
  },
  tileGroup: { en: 'Group', fr: 'Groupe', de: 'Gruppe', es: 'Grupo' },
  tileSteam: { en: 'Steam', fr: 'Vapeur', de: 'Dampf', es: 'Vapor' },
  tilePressure: { en: 'Pressure', fr: 'Pression', de: 'Druck', es: 'Presión' },
  tileWeight: { en: 'Scale', fr: 'Balance', de: 'Waage', es: 'Báscula' },
  tileYield: { en: 'Yield', fr: 'Rendement', de: 'Ertrag', es: 'Rendimiento' },
  tileTime: { en: 'Time', fr: 'Durée', de: 'Zeit', es: 'Tiempo' },
  tilePeak: { en: 'Peak', fr: 'Pic', de: 'Spitze', es: 'Pico' },
  seriesPressure: {
    en: 'Pressure (bar)',
    fr: 'Pression (bar)',
    de: 'Druck (bar)',
    es: 'Presión (bar)',
  },
  seriesFlow: { en: 'Flow (ml/s)', fr: 'Débit (ml/s)', de: 'Fluss (ml/s)', es: 'Caudal (ml/s)' },
  seriesWeight: {
    en: 'Weight (g ÷ 10)',
    fr: 'Poids (g ÷ 10)',
    de: 'Gewicht (g ÷ 10)',
    es: 'Peso (g ÷ 10)',
  },
  buttonWake: { en: 'Wake up', fr: 'Réveiller', de: 'Aufwecken', es: 'Despertar' },
  buttonSleep: { en: 'Sleep', fr: 'Mettre en veille', de: 'Schlafen', es: 'Dormir' },
  buttonTare: { en: 'Tare', fr: 'Tarer', de: 'Tarieren', es: 'Tarar' },
  buttonStart: { en: 'Espresso', fr: 'Espresso', de: 'Espresso', es: 'Espresso' },
  buttonStop: { en: 'Stop', fr: 'Arrêter', de: 'Stoppen', es: 'Detener' },
  buttonLoad: {
    en: 'Load a profile',
    fr: 'Charger un profil',
    de: 'Profil laden',
    es: 'Cargar perfil',
  },
  fieldProfile: { en: 'Profile', fr: 'Profil', de: 'Profil', es: 'Perfil' },
  noMachine: {
    en: 'No Decent machine yet: type the address of Decaid in the configuration of the integration.',
    fr: 'Aucune machine Decent pour l’instant : saisissez l’adresse de Decaid dans la configuration de l’intégration.',
    de: 'Noch keine Decent-Maschine: Gib die Adresse von Decaid in der Konfiguration der Integration ein.',
    es: 'Todavía no hay ninguna máquina Decent: escriba la dirección de Decaid en la configuración de la integración.',
  },
  noShot: {
    en: 'No shot yet on this machine.',
    fr: 'Aucun shot sur cette machine pour l’instant.',
    de: 'Noch kein Bezug auf dieser Maschine.',
    es: 'Todavía no hay ningún shot en esta máquina.',
  },
  noProfile: {
    en: 'No profile in Decaid.',
    fr: 'Aucun profil dans Decaid.',
    de: 'Kein Profil in Decaid.',
    es: 'No hay ningún perfil en Decaid.',
  },
  offlineBody: {
    en: 'Decaid does not answer at {address}: is the app open?',
    fr: 'Decaid ne répond pas à {address} : l’appli est-elle ouverte ?',
    de: 'Decaid antwortet nicht unter {address}: Ist die App offen?',
    es: 'Decaid no responde en {address}: ¿está abierta la app?',
  },
  noMachineBody: {
    en: 'Decaid is running, but the machine is not connected to it (switched off?).',
    fr: 'Decaid fonctionne, mais la machine n’y est pas connectée (éteinte ?).',
    de: 'Decaid läuft, aber die Maschine ist nicht verbunden (ausgeschaltet?).',
    es: 'Decaid funciona, pero la máquina no está conectada (¿apagada?).',
  },
  shotCaption: {
    en: '{profile} · {when}',
    fr: '{profile} · {when}',
    de: '{profile} · {when}',
    es: '{profile} · {when}',
  },
  profileBy: { en: 'By {author}', fr: 'Par {author}', de: 'Von {author}', es: 'Por {author}' },
  stepOne: { en: '1 step', fr: '1 étape', de: '1 Schritt', es: '1 paso' },
  stepMany: { en: '{n} steps', fr: '{n} étapes', de: '{n} Schritte', es: '{n} pasos' },
  badgeLoaded: { en: 'Loaded', fr: 'Chargé', de: 'Geladen', es: 'Cargado' },

  // Toasts and action results.
  toastWake: {
    en: '{machine} is waking up.',
    fr: '{machine} se réveille.',
    de: '{machine} wacht auf.',
    es: '{machine} se está despertando.',
  },
  toastSleep: {
    en: '{machine} goes to sleep.',
    fr: '{machine} passe en veille.',
    de: '{machine} geht in den Schlafmodus.',
    es: '{machine} entra en reposo.',
  },
  toastTare: {
    en: 'Scale tared.',
    fr: 'Balance tarée.',
    de: 'Waage tariert.',
    es: 'Báscula tarada.',
  },
  toastStart: {
    en: 'Espresso started on {machine}.',
    fr: 'Espresso lancé sur {machine}.',
    de: 'Espresso auf {machine} gestartet.',
    es: 'Espresso iniciado en {machine}.',
  },
  toastStop: {
    en: '{machine} stopped.',
    fr: '{machine} arrêtée.',
    de: '{machine} gestoppt.',
    es: '{machine} detenida.',
  },
  toastLoaded: {
    en: '“{profile}” loaded on {machine}.',
    fr: '« {profile} » chargé sur {machine}.',
    de: '„{profile}“ auf {machine} geladen.',
    es: '«{profile}» cargado en {machine}.',
  },
  toastBrewingOff: {
    en: 'Starting from Gladys is off: turn on “Allow starting water” in the configuration.',
    fr: 'Démarrage depuis Gladys désactivé : activez « Autoriser l’écoulement d’eau » dans la configuration.',
    de: 'Start aus Gladys ist aus: aktiviere „Wasserfluss erlauben“ in der Konfiguration.',
    es: 'El inicio desde Gladys está desactivado: active «Permitir que salga agua» en la configuración.',
  },
  toastNoScale: {
    en: 'No scale connected to Decaid.',
    fr: 'Aucune balance connectée à Decaid.',
    de: 'Keine Waage mit Decaid verbunden.',
    es: 'No hay ninguna báscula conectada a Decaid.',
  },
  toastFailed: {
    en: 'Decaid refused: {error}',
    fr: 'Decaid a refusé : {error}',
    de: 'Decaid hat abgelehnt: {error}',
    es: 'Decaid lo rechazó: {error}',
  },
  toastUnknownProfile: {
    en: 'No profile “{profile}” in Decaid.',
    fr: 'Aucun profil « {profile} » dans Decaid.',
    de: 'Kein Profil „{profile}“ in Decaid.',
    es: 'No hay ningún perfil «{profile}» en Decaid.',
  },

  // Scene texts.
  shotSummary: {
    en: '{profile}: {weight} g in {duration} s, up to {pressure} bar.',
    fr: '{profile} : {weight} g en {duration} s, jusqu’à {pressure} bar.',
    de: '{profile}: {weight} g in {duration} s, bis {pressure} bar.',
    es: '{profile}: {weight} g en {duration} s, hasta {pressure} bar.',
  },

  // Configuration screen.
  statusNoGateway: {
    en: 'Type the address of the tablet or computer running Decaid (its IP address; port 8080 by default).',
    fr: 'Saisissez l’adresse de la tablette ou de l’ordinateur qui fait tourner Decaid (son adresse IP ; port 8080 par défaut).',
    de: 'Gib die Adresse des Tablets oder Computers ein, auf dem Decaid läuft (seine IP-Adresse; standardmäßig Port 8080).',
    es: 'Escriba la dirección de la tableta o del ordenador que ejecuta Decaid (su dirección IP; puerto 8080 por defecto).',
  },
  statusOk: {
    en: 'Decaid answers; {connected} of {machines} machine(s) connected.',
    fr: 'Decaid répond ; {connected} machine(s) connectée(s) sur {machines}.',
    de: 'Decaid antwortet; {connected} von {machines} Maschine(n) verbunden.',
    es: 'Decaid responde; {connected} de {machines} máquina(s) conectada(s).',
  },
  statusNoneConnected: {
    en: 'Decaid does not answer right now (app closed, tablet asleep?).',
    fr: 'Decaid ne répond pas pour l’instant (appli fermée, tablette en veille ?).',
    de: 'Decaid antwortet gerade nicht (App geschlossen, Tablet im Ruhezustand?).',
    es: 'Decaid no responde ahora (¿app cerrada, tableta en reposo?).',
  },
  testLine: {
    en: '{machine} via Decaid {version} ({address}): {status}, {profiles} profile(s), {shots} shot(s).',
    fr: '{machine} via Decaid {version} ({address}) : {status}, {profiles} profil(s), {shots} shot(s).',
    de: '{machine} über Decaid {version} ({address}): {status}, {profiles} Profil(e), {shots} Bezug/Bezüge.',
    es: '{machine} vía Decaid {version} ({address}): {status}, {profiles} perfil(es), {shots} shot(s).',
  },
  testUnreachable: {
    en: '{address}: no answer ({error}).',
    fr: '{address} : pas de réponse ({error}).',
    de: '{address}: keine Antwort ({error}).',
    es: '{address}: sin respuesta ({error}).',
  },

  never: { en: 'never', fr: 'jamais', de: 'nie', es: 'nunca' },
  justNow: { en: 'just now', fr: "à l'instant", de: 'gerade eben', es: 'ahora mismo' },
  minutesAgo: { en: '{n} min ago', fr: 'il y a {n} min', de: 'vor {n} Min.', es: 'hace {n} min' },
  hoursAgo: { en: '{n} h ago', fr: 'il y a {n} h', de: 'vor {n} Std.', es: 'hace {n} h' },
  daysAgo: { en: '{n} d ago', fr: 'il y a {n} j', de: 'vor {n} T.', es: 'hace {n} d' },
};

/**
 * @description Whether a value is one of the languages of the integration.
 * @param {unknown} language - The value.
 * @returns {boolean} A language.
 */
const isLanguage = (language) => LANGUAGES.includes(language);

/**
 * @description A text in a language (English fallback), with its
 * substitutions.
 * @param {string} key - The TEXTS key.
 * @param {string} language - The language.
 * @param {object} [values] - The substitutions.
 * @returns {string} The text.
 * @example
 * t('minutesAgo', 'fr', { n: 3 }); // -> 'il y a 3 min'
 */
function t(key, language, values = {}) {
  const entry = TEXTS[key];
  if (!entry) return key;
  const template = entry[language] ?? entry.en;
  return template.replace(/\{(\w+)\}/g, (_, name) => String(values[name] ?? ''));
}

/**
 * @description The text in every language, for a multi-language message.
 * @param {string|Function} key - The TEXTS key, or `(language) => string`.
 * @param {object} [values] - The substitutions.
 * @returns {{ en: string, fr: string, de: string, es: string }} The message.
 */
function all(key, values = {}) {
  return Object.fromEntries(
    LANGUAGES.map((language) => [
      language,
      typeof key === 'function' ? key(language) : t(key, language, values),
    ]),
  );
}

const locale = (language) => (isLanguage(language) ? language : 'en');

/**
 * @description A number written in a language ("20,5", "20.5").
 * @param {number} n - The number.
 * @param {string} language - The language.
 * @param {number} [digits] - The fraction digits at most.
 * @returns {string} The text.
 */
const formatNumber = (n, language, digits = 1) =>
  new Intl.NumberFormat(locale(language), { maximumFractionDigits: digits }).format(n);

/**
 * @description How long ago an instant was: "just now", "12 min ago".
 * @param {number|null} at - The instant, in ms (null: never).
 * @param {number} now - Now, in ms.
 * @param {string} language - The language.
 * @returns {string} The text.
 */
function ago(at, now, language) {
  if (!at) return t('never', language);
  const minutes = Math.floor((now - at) / 60000);
  if (minutes < 1) return t('justNow', language);
  if (minutes < 60) return t('minutesAgo', language, { n: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return t('hoursAgo', language, { n: hours });
  return t('daysAgo', language, { n: Math.floor(hours / 24) });
}

export { LANGUAGES, TEXTS, isLanguage, t, all, formatNumber, ago };
