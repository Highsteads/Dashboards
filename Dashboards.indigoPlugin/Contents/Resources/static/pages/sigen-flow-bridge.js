/*
 * Filename:    sigen-flow-bridge.js
 * Description: A stand-in for Home Assistant's `hass` object, so Jean-Yves
 *              Avenard's Sigenergy Flow Card (sigenergy-flow-card.js, Apache-2.0,
 *              vendored with a few changes marked in it) runs on the Flow page
 *              from Indigo data.
 *
 *              His card reads sensor values from hass.states under the entity
 *              names of the Sigenergy Local Modbus integration, asks
 *              hass.callApi for today's history and hass.callWS for recorder
 *              statistics and the solar forecast. Everything here answers
 *              those from what Dashboards already has:
 *                - SigenEnergyManager's status, half-hourly history and daily
 *                  records (the sigenApi proxy),
 *                - the solarStringHours history (per-string power),
 *                - the Zappi device (the AC charger on his picture),
 *                - the Ecowitt outdoor sensor and weather.json (OpenWeatherMap).
 *              The pure parts are on SigenFlowBridge._t for the node test.
 * Author:      CliveS & Claude Opus 5.5
 * Date:        29-10-2026
 * Version:     1.0
 */
(function (root) {
  'use strict';

  // The entity names his card looks for first (DEFAULT_ENTITIES and the
  // pvString pattern for the sigenergy_local_modbus backend).
  var E = {
    pv: 'sensor.sigen_plant_pv_power',
    home: 'sensor.sigen_plant_consumed_power',
    battery: 'sensor.sigen_plant_battery_power',
    soc: 'sensor.sigen_plant_battery_state_of_charge',
    capacity: 'sensor.sigen_plant_rated_energy_capacity',
    gridImport: 'sensor.sigen_plant_grid_import_power',
    gridExport: 'sensor.sigen_plant_grid_export_power',
    acPower: 'sensor.sigen_ac_charger_charging_power',
    acState: 'sensor.sigen_ac_charger_system_state',
    stringsPower: 'sensor.sigen_plant_sigen_pv_power',
    stringsLifetime: 'sensor.sigen_plant_total_generation_of_self_pv',
    dayPv: 'sensor.sigen_plant_daily_pv_energy',
    dayImport: 'sensor.sigen_plant_daily_grid_import_energy',
    dayExport: 'sensor.sigen_plant_daily_grid_export_energy',
    dayCharge: 'sensor.sigen_plant_daily_battery_charge_energy',
    dayDischarge: 'sensor.sigen_plant_daily_battery_discharge_energy',
    statPv: 'sensor.sigen_plant_total_pv_generation',
    statCharge: 'sensor.sigen_plant_total_charged_energy_of_the_ess',
    statDischarge: 'sensor.sigen_plant_total_discharged_energy_of_the_ess',
    statImport: 'sensor.sigen_plant_total_imported_energy',
    statExport: 'sensor.sigen_plant_total_exported_energy',
    weather: 'weather.forecast_home',
    sun: 'sun.sun',
  };
  var PV_STRING = function (n, key) { return 'sensor.sigen_inverter_pv' + n + '_' + key; };

  var SLOT_MS = 30 * 60 * 1000;           // SigenEnergyManager's history is half-hourly
  var CHARGER_PLUGIN = 'com.clives.indigoplugin.zappi';
  var CHARGER_STALE_MS = 10 * 60 * 1000;  // the energy page holds a Zappi back after ten minutes too

  function num(v) {
    if (v === null || v === undefined || v === '') return null;
    var n = Number(v);
    return isFinite(n) ? n : null;
  }
  function stateTrue(v) { return v === true || String(v).toLowerCase() === 'true'; }

  /* 'YYYY-MM-DD HH:MM:SS' or 'YYYY-MM-DDTHH:MM:SS', the server's local time -> ms. */
  function localStamp(text) {
    var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/.exec(String(text || '').trim());
    if (!m) return null;
    return houseStamp(m[1] + '-' + m[2] + '-' + m[3] + ' ' + m[4] + ':' + m[5] + ':' + (m[6] || '00'));
  }
  /* The server's local time -> ms, or null. In the house's zone where the
     page knows it, else the device's (F-198). */
  function houseStamp(text) {
    var ui = root.DashUI;
    var t = ui && typeof ui.serverTime === 'function' ? ui.serverTime(text)
      : new Date(text.replace(' ', 'T')).getTime();
    return isFinite(t) ? t : null;
  }
  function localDate(text) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(text || '').trim());
    return m ? houseStamp(m[0] + ' 00:00:00') : null;
  }
  /* A time as the house's clock writes it, for the words. */
  function houseText(ms) {
    var ui = root.DashUI, p2 = function (n) { return (n < 10 ? '0' : '') + n; };
    if (ui && typeof ui.serverNow === 'function') {
      var at = ui.serverNow(ms);
      return at.ymd + 'T' + p2(Math.floor(at.min / 60)) + ':' + p2(at.min % 60) + ':00';
    }
    var d = new Date(ms);
    return browserYmd(ms) + 'T' + p2(d.getHours()) + ':' + p2(d.getMinutes()) + ':00';
  }
  /* The house's midnight at or before a time. */
  function midnight(ms) {
    var ui = root.DashUI;
    if (ui && typeof ui.serverNow === 'function') return houseStamp(ui.serverNow(ms).ymd + ' 00:00:00');
    var d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime();
  }

  function entity(id, value, unit, name, extra) {
    var known = value !== null && value !== undefined && value !== '';
    var attributes = { friendly_name: name || id };
    if (unit) attributes.unit_of_measurement = unit;
    if (extra) for (var k in extra) attributes[k] = extra[k];
    return { entity_id: id, state: known ? String(value) : 'unavailable', attributes: attributes };
  }

  /* ---- the Zappi, as the card's AC charger ---------------------------- */
  function chargerReading(devices, nowMs) {
    var dev = (devices || []).filter(function (d) {
      return d && d.pluginId === CHARGER_PLUGIN && d.deviceTypeId === 'zappi' && d.enabled !== false;
    })[0];
    if (!dev) return null;
    var st = dev.states || {};
    var reported = localStamp(st.lastReport);
    var live = !dev.errorState && stateTrue(st.online) && reported !== null && nowMs - reported <= CHARGER_STALE_MS;
    if (!live) return { name: dev.name, watts: null, words: 'Not reachable' };
    var plug = st.plugState;
    var plugged = plug !== undefined && plug !== 'unplugged' && plug !== 'unknown';
    var charging = plugged && (st.chargeState === 'charging' || st.chargeState === 'boosting');
    var watts = charging ? (num(st.chargePowerW) || 0) : 0;
    // The card shows the part before any '-', so no hyphens in these words.
    var words = !plugged ? 'No car' : charging ? (st.chargeState === 'boosting' ? 'Boosting' : 'Charging') : 'Plugged in';
    return { name: dev.name, watts: watts, words: words };
  }

  /* Can a device's readings be believed now? The tiles' own rule
     (DashTile.unknownReason), kept here so this file needs no other: not
     disabled, no errorState, and none of the ways a plugin says it cannot
     reach the device. A state is a last known value, and the HOME list was
     adding up meters that had stopped answering (3.73.8). */
  function believable(d) {
    if (!d || d.enabled === false) return false;
    if (String(d.errorState || '').trim()) return false;
    var s = d.states || {};
    var no = function (v) { return v === false || String(v).toLowerCase() === 'false'; };
    if ('deviceOnline' in s && no(s.deviceOnline)) return false;
    if ('connected' in s && no(s.connected)) return false;
    if ('availability' in s && String(s.availability).toLowerCase() === 'offline') return false;
    return true;
  }

  /* ---- outdoor temperature (Ecowitt), in degrees C --------------------- */
  function outdoorC(devices, wx) {
    var hits = (devices || []).filter(function (d) {
      var s = (d && d.states) || {};
      return believable(d) && s.temperature !== undefined && s.humidity !== undefined && s.dewPoint !== undefined;
    });
    var dev = hits.length > 1 ? (hits.filter(function (d) { return /outdoor/i.test(d.name || ''); })[0] || hits[0]) : hits[0];
    if (!dev) return null;
    var t = num(dev.states.temperature);
    if (t === null) return null;
    return wx ? wx.tempC(t, dev.states) : t;
  }

  /* ---- the HOME breakdown: every metered plug or switch ----------------
     The same power states the Active page reads. Left out: the Sigen and
     Zappi devices (drawn on the picture already), and meters whose name says
     they measure a whole circuit or the house, which would swamp the list. */
  var POWER_KEYS = ['powerWatts', 'power', 'curEnergyLevel', 'activePower'];
  var NOT_A_LOAD = /\b(mains|whole house|house total|grid|solar|inverter|battery|consumer unit)\b/i;
  function homeLoads(devices) {
    var out = [];
    (devices || []).forEach(function (d) {
      if (!believable(d) || d.pluginId === CHARGER_PLUGIN) return;
      if (/sigenergy/i.test(d.pluginId || '') || NOT_A_LOAD.test(d.name || '')) return;
      var s = d.states || {};
      for (var i = 0; i < POWER_KEYS.length; i++) {
        var w = num(s[POWER_KEYS[i]]);
        if (w !== null) { out.push({ entity: 'sensor.indigo_' + d.id + '_power', name: d.name, watts: Math.max(0, w) }); return; }
      }
    });
    return out.sort(function (a, b) { return String(a.name).localeCompare(String(b.name)); });
  }

  /* ---- OpenWeatherMap icon -> Home Assistant condition ----------------- */
  var OWM = { '01': 'sunny', '02': 'partlycloudy', '03': 'cloudy', '04': 'cloudy', '09': 'pouring',
              '10': 'rainy', '11': 'lightning-rainy', '13': 'snowy', '50': 'fog' };
  function condition(icon) {
    var m = /^(\d\d)([dn])?$/.exec(String(icon || ''));
    if (!m || !OWM[m[1]]) return null;
    if (m[1] === '01' && m[2] === 'n') return 'clear-night';
    return OWM[m[1]];
  }

  /* ---- a location from today's sunrise and sunset ----------------------
     Used when the times below are not today's. The card works out sunrise and sunset from hass.config's latitude and
     longitude. Dashboards publishes only the times (weather.json), and a
     house's coordinates do not belong in a public file, so this finds a
     latitude and longitude that give the same two times (NOAA's equations).
     Any answer that reproduces today's times is as good as the real one for
     what the card does with it. */
  function solarDay(ms) {
    var d = new Date(ms);
    var start = Date.UTC(d.getUTCFullYear(), 0, 1);
    var doy = Math.floor((ms - start) / 86400000) + 1;
    var g = 2 * Math.PI / 365 * (doy - 1);
    var eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g)
                       - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
    var dec = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g)
              + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
    return { eq: eq, dec: dec };
  }
  function halfDayDeg(lat, dec) {
    var r = Math.PI / 180;
    var c = Math.cos(90.833 * r) / (Math.cos(lat * r) * Math.cos(dec)) - Math.tan(lat * r) * Math.tan(dec);
    return Math.acos(Math.max(-1, Math.min(1, c))) / r;
  }
  function locate(riseMs, setMs) {
    if (!(riseMs > 0) || !(setMs > riseMs) || setMs - riseMs > 86400000) return null;
    var noon = (riseMs + setMs) / 2;
    var s = solarDay(noon);
    var u = new Date(noon);
    var noonMin = u.getUTCHours() * 60 + u.getUTCMinutes() + u.getUTCSeconds() / 60;
    var lon = (720 - s.eq - noonMin) / 4;
    while (lon > 180) lon -= 360;
    while (lon < -180) lon += 360;
    var half = (setMs - riseMs) / 60000 / 8;    // degrees of hour angle
    // Day length changes one way from pole to pole on any one date, so
    // bisect between the polar circles. Near an equinox every latitude has
    // about the same day, and any of them then gives the same times.
    var lo = -66, hi = 66;
    var rising = halfDayDeg(hi, s.dec) > halfDayDeg(lo, s.dec);
    for (var i = 0; i < 40; i++) {
      var mid = (lo + hi) / 2;
      if ((halfDayDeg(mid, s.dec) < half) === rising) lo = mid; else hi = mid;
    }
    var lat = (lo + hi) / 2;
    return { latitude: Math.round(lat * 100) / 100, longitude: Math.round(lon * 100) / 100 };
  }

  /* ---- hass.states from one snapshot ---------------------------------- */
  function buildStates(input) {
    var status = input.status || {};
    var bat = status.battery || {}, sol = status.solar || {}, grid = status.grid || {};
    var home = status.home || {}, day = status.today_summary || {};
    var nowMs = input.nowMs || Date.now();
    var states = {};
    var put = function (id, v, unit, name, extra) { states[id] = entity(id, v, unit, name, extra); };

    var charger = input.charger;
    var gridW = num(grid.power_w);
    var homeW = num(home.load_w);
    // SigenEnergyManager's house load includes the Zappi. The card draws the
    // charger as a load of its own beside HOME, as Sigenergy's app does.
    if (homeW !== null && charger && charger.watts) homeW = Math.max(0, homeW - charger.watts);

    put(E.pv, num(sol.power_w), 'W', 'Solar');
    put(E.home, homeW, 'W', 'Home');
    put(E.battery, num(bat.power_w), 'W', 'Battery');      // positive while charging, as the card wants
    put(E.soc, num(bat.soc_pct), '%', 'Battery level');
    put(E.capacity, num(bat.capacity_kwh), 'kWh', 'Battery capacity');
    put(E.gridImport, gridW === null ? null : Math.max(0, gridW), 'W', 'Grid import');
    put(E.gridExport, gridW === null ? null : Math.max(0, -gridW), 'W', 'Grid export');
    put(E.dayPv, num(day.pv_kwh), 'kWh', 'Solar produced today');
    put(E.dayImport, num(day.import_kwh), 'kWh', 'Grid imported today');
    put(E.dayExport, num(day.export_kwh), 'kWh', 'Grid exported today');
    put(E.dayCharge, num(day.battery_charge_kwh), 'kWh', 'Battery charged today');
    put(E.dayDischarge, num(day.battery_discharge_kwh), 'kWh', 'Battery discharged today');
    // Lifetime counters: the card only needs them to exist; their energy per
    // period comes from statistics() below.
    put(E.statPv, num(sol.lifetime_kwh), 'kWh', 'Solar lifetime');
    put(E.statCharge, null, 'kWh', 'Battery charged');
    put(E.statDischarge, null, 'kWh', 'Battery discharged');
    put(E.statImport, null, 'kWh', 'Grid imported');
    put(E.statExport, null, 'kWh', 'Grid exported');
    put(E.stringsPower, num(sol.power_w), 'W', 'Sigenergy PV');
    put(E.stringsLifetime, num(sol.lifetime_kwh), 'kWh', 'Sigenergy PV lifetime');

    var strings = sol.strings || [];
    var dayKwh = input.stringDayKwh || [];
    strings.forEach(function (s, i) {
      var n = num(s.n) || (i + 1);
      put(PV_STRING(n, 'voltage'), num(s.v), 'V', s.label + ' voltage');
      put(PV_STRING(n, 'current'), num(s.a), 'A', s.label + ' current');
      put(PV_STRING(n, 'power'), num(s.w), 'W', s.label + ' power');
      put(PV_STRING(n, 'daily_energy'), dayKwh[i] === undefined ? null : dayKwh[i], 'kWh', s.label + ' today');
    });

    (input.loads || []).forEach(function (l) { put(l.entity, l.watts, 'W', l.name); });

    if (charger) {
      put(E.acPower, charger.watts, 'W', charger.name || 'Car charger');
      put(E.acState, charger.words, '', charger.name || 'Car charger');
    }

    var wx = input.weather;
    if (wx) {
      var rise = num(wx.sunrise), set = num(wx.sunset);
      if (rise && set) {
        put(E.sun, nowMs >= rise * 1000 && nowMs < set * 1000 ? 'above_horizon' : 'below_horizon', '', 'Sun');
      }
      var cond = condition(wx.now_icon);
      if (cond || input.outdoorC !== null && input.outdoorC !== undefined) {
        put(E.weather, cond || 'exceptional', '', 'Weather',
            { temperature: input.outdoorC === null || input.outdoorC === undefined ? null : Math.round(input.outdoorC * 10) / 10,
              temperature_unit: '°C' });
      }
    }
    var stamp = new Date(nowMs).toISOString();
    for (var id in states) states[id].last_changed = states[id].last_updated = stamp;
    return states;
  }

  /* ---- half-hourly slots -> per-slot figures ---------------------------
     t is the END of the record (SigenEnergyManager's slot_end, local time)
     and start its beginning. Records are not all half an hour long (a
     restart or midnight cuts one short), so each is divided by its own
     length. With no start, or a silly one, it is taken as half an hour.
     Battery energy is the record's own charge and discharge when both are
     sent. Otherwise it is the balance: what came in (solar, import) less
     what went out (house, export). Positive = charging. */
  function slotFigures(slots) {
    return (slots || []).map(function (s) {
      var end = localStamp(s.t);
      if (end === null) return null;
      var pv = num(s.pv_kwh) || 0, imp = num(s.import_kwh) || 0, exp = num(s.export_kwh) || 0, home = num(s.home_kwh) || 0;
      var net = pv + imp - home - exp;
      var ch = num(s.charge_kwh), dis = num(s.discharge_kwh);
      if (ch === null || dis === null) { ch = Math.max(0, net); dis = Math.max(0, -net); }
      var begin = localStamp(s.start);
      var len = begin === null ? SLOT_MS : end - begin;
      if (len < 60000 || len > 3 * 3600000) len = SLOT_MS;
      return { start: end - len, end: end, t: s.t, pv: pv, imp: imp, exp: exp, home: home,
               charge: ch, discharge: dis, soc: num(s.soc_end) };
    }).filter(Boolean).sort(function (a, b) { return a.start - b.start; });
  }

  /* The times nothing was written for (F-039), as the plugin tells them beside
     the half hours: [{after, until, minutes}], in house times, `until` null
     when nothing has been written since. What was used then is in no line and
     no total of this page. Here cut to the time looked at, so that a stop over
     midnight is told of each of its two days. */
  function gapsIn(missing, from, to, nowMs) {
    return (missing || []).map(function (g) {
      var open = g.until === null, began = localStamp(g.after), ended = open ? nowMs || Date.now() : localStamp(g.until);
      if (began === null || ended === null || ended <= from || began >= to) return null;
      var a = Math.max(began, from), b = Math.min(ended, to);
      return { from: a, to: b, open: open, after: a === began ? g.after : houseText(a),
               minutes: !open && a === began && b === ended ? g.minutes : Math.round((b - a) / 60000) };
    }).filter(Boolean);
  }

  // kWh over a length of time -> mean watts over it
  var W = function (kwh, ms) { return kwh * 1000 * 3600000 / ms; };
  var midOf = function (f) { return (f.start + f.end) / 2; };
  /* The start of the hour of the house's clock that holds `ms`. A zone may be
     half an hour or a quarter away from the whole hours of UTC, as India's is. */
  function hourOf(ms) {
    var ui = root.DashUI;
    var min = ui && typeof ui.serverNow === 'function' ? ui.serverNow(ms).min % 60 : new Date(ms).getMinutes();
    return ms - ms % 60000 - min * 60000;
  }

  /* hass.callApi('GET', 'history/period/<iso>?filter_entity_id=a,b...'):
     one list of {entity_id, state, last_changed} per entity asked for. Where
     nothing was written a line stops: 'unavailable' at the end of the last
     record, and the next record's own figure again from where that began. */
  function historyPeriod(query, figs, stringHours, charger, gaps) {
    var m = /^history\/period\/([^?]+)\?(.*)$/.exec(query || '');
    if (!m) return [];
    var from = Date.parse(decodeURIComponent(m[1]));
    var ids = [];
    m[2].split('&').forEach(function (kv) {
      var p = kv.split('=');
      if (p[0] === 'filter_entity_id') ids = decodeURIComponent(p[1] || '').split(',');
    });
    var today = figs.filter(function (f) { return f.end > from; });
    // Where the record stops, and where it is taken up again. SigenEnergyManager's
    // times are to the second and its gaps are ten minutes and more.
    var stops = (gaps || []).map(function (g) { return [g.from, null]; });
    var resumes = function (f) { return (gaps || []).some(function (g) { return !g.open && Math.abs(g.to - f.start) < 1000; }); };
    var line = function (points) { return points.concat(stops).sort(function (a, b) { return a[0] - b[0]; }); };
    var power = function (kwhOf) {
      var points = [];
      today.forEach(function (f) {
        var w = W(kwhOf(f), f.end - f.start);
        if (resumes(f)) points.push([f.start, w]);
        points.push([midOf(f), w]);
      });
      return line(points);
    };
    var series = {};
    series[E.pv] = power(function (f) { return f.pv; });
    series[E.home] = power(function (f) { return f.home; });
    series[E.battery] = power(function (f) { return f.charge - f.discharge; });
    series[E.gridImport] = power(function (f) { return f.imp; });
    series[E.gridExport] = power(function (f) { return f.exp; });
    series[E.soc] = line(today.filter(function (f) { return f.soc !== null; }).map(function (f) { return [f.end, f.soc]; }));
    if (charger) series[E.acPower] = [];
    // Per-string power: each hour's kWh is its mean kW, placed mid-hour. An
    // hour between two others that nothing is known of is a stop too.
    var hours = (stringHours && stringHours.hours) || [];
    var base = midnight(from + 1);
    for (var n = 1; n <= 4; n++) {
      var points = series[PV_STRING(n, 'power')] = [], last = null;
      for (var h = 0; h < hours.length; h++) {
        var row = hours[h];
        if (!row || row[n - 1] === null || row[n - 1] === undefined) continue;
        var at = base + h * 3600000, mean = row[n - 1] * 1000;
        if (last !== null && h > last + 1) points.push([base + (last + 1) * 3600000, null], [at, mean]);
        points.push([at + 1800000, mean]);
        last = h;
      }
    }
    return ids.filter(function (id) { return series[id]; }).map(function (id) {
      return series[id].map(function (p) {
        return { entity_id: id, state: p[1] === null ? 'unavailable' : String(Math.round(p[1] * 10) / 10), last_changed: new Date(p[0]).toISOString() };
      });
    });
  }

  /* Today as one more daily record: SigenEnergyManager's daily records end
     at yesterday, so Week, Month, Year and Lifetime left today out. Null
     unless all five totals are known and are really today's. */
  function browserYmd(ms) {
    var d = new Date(ms);
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  function todayRow(status, devices, nowMs, ymdOf) {
    var t = status && status.today_summary;
    if (!t) return null;
    ymdOf = ymdOf || browserYmd;
    var day = ymdOf(nowMs - (num(status.snapshot_age_s) || 0) * 1000);
    var inverter = (devices || []).filter(function (d) {
      return d && /sigenergy/i.test(d.pluginId || '') && (d.states || {}).dailyFiguresDate;
    })[0];
    // The inverter says which day its totals are for.
    if (inverter && String(inverter.states.dailyFiguresDate) !== day) return null;
    var row = { date: day, pv_kwh: num(t.pv_kwh), grid_import_kwh: num(t.import_kwh),
                grid_export_kwh: num(t.export_kwh), battery_charge_kwh: num(t.battery_charge_kwh),
                battery_discharge_kwh: num(t.battery_discharge_kwh) };
    // The house on the chart is what is left over, so one missing source
    // would make it wrong.
    for (var k in row) if (row[k] === null) return null;
    row.home_kwh = num(t.home_kwh);
    return row;
  }

  /* hass.callWS({type:'recorder/statistics_during_period', ...}).
     'change' rows feed the Energy statistics panel; 'mean' rows feed the
     forecast's seven-day profile. Spans up to two days are answered from the
     half-hourly slots, longer ones from the daily records. The slots go back
     a week, to this time of day, so the oldest day they reach is only part
     there: a day they do not cover from its start is answered by its daily
     record (callWS below). */
  function reachesBack(figs, from) {
    return !!figs.length && figs[0].start <= from + SLOT_MS;
  }
  var CHANGE = {};
  CHANGE[E.statPv] = 'pv'; CHANGE[E.statImport] = 'imp'; CHANGE[E.statExport] = 'exp';
  CHANGE[E.statCharge] = 'charge'; CHANGE[E.statDischarge] = 'discharge';
  var DAILY = { pv: 'pv_kwh', imp: 'grid_import_kwh', exp: 'grid_export_kwh',
                charge: 'battery_charge_kwh', discharge: 'battery_discharge_kwh', home: 'home_kwh' };
  var MEAN = {};
  MEAN[E.pv] = 'pv'; MEAN[E.home] = 'home';

  /* A day on which the battery's level moved and next to no energy is written
     against it was not recorded (F-050: a summer's worth, written down as
     nought). Its rows are marked, so the card can say its totals are short.
     A battery that stood still, or a house with none, is not such a day. */
  function batteryMissed(r) {
    var hi = num(r.peak_soc), lo = num(r.min_soc);
    return hi !== null && lo !== null && hi - lo >= 5 &&
           (num(r.battery_charge_kwh) || 0) < 0.05 && (num(r.battery_discharge_kwh) || 0) < 0.05;
  }

  function statistics(msg, figs, daily, missing) {
    var from = Date.parse(msg.start_time), to = Date.parse(msg.end_time);
    var types = msg.types || [];
    var out = {};
    var ids = msg.statistic_ids || [];
    if (types.indexOf('mean') >= 0) {
      // Hourly means only: the card treats a 5-minute answer as 5-minute
      // slots, so it is told there are none and asks again by the hour.
      if (msg.period !== 'hour') return {};
      ids.forEach(function (id) {
        var key = MEAN[id];
        if (!key) return;
        var buckets = {};
        figs.forEach(function (f) {
          var mid = midOf(f);
          if (mid < from || mid >= to) return;
          var h = hourOf(mid);
          var b = buckets[h] || (buckets[h] = [0, 0]);
          b[0] += f[key]; b[1] += f.end - f.start;
        });
        out[id] = Object.keys(buckets).map(Number).sort(function (a, b) { return a - b; })
          .map(function (h) { return { start: h, end: h + 3600000, mean: W(buckets[h][0], buckets[h][1]) }; });
      });
      return out;
    }
    var short = msg.period !== 'day' && to - from <= 2 * 86400000;
    ids.forEach(function (id) {
      var key = CHANGE[id];
      if (!key) return;
      if (short) {
        out[id] = figs.filter(function (f) { return midOf(f) >= from && midOf(f) < to; })
          .map(function (f) { return { start: f.start, end: f.end, change: f[key] }; });
      } else {
        out[id] = (daily || []).map(function (r) {
          var d = localDate(r.date);
          if (d === null || d < from || d >= to) return null;
          var v = num(r[DAILY[key]]), row = { start: d, end: d + 86400000, change: v || 0 };
          if ((key === 'charge' || key === 'discharge') && batteryMissed(r)) row.missed = true;
          return v === null && !row.missed ? null : row;
        }).filter(Boolean);
      }
    });
    if (short) out.gaps = gapsIn(missing, from, to);
    return out;
  }

  /* hass.callWS({type:'energy/solar_forecast'}): SigenEnergyManager's
     hourly forecast for today, in kWh per 'HH:00', as Wh per ISO hour. */
  function solarForecast(hourly, nowMs) {
    var base = midnight(nowMs || Date.now());
    var wh = {};
    Object.keys(hourly || {}).forEach(function (k) {
      var m = /^(\d{1,2}):00$/.exec(k), v = num(hourly[k]);
      if (!m || v === null) return;
      wh[new Date(base + Number(m[1]) * 3600000).toISOString()] = v * 1000;
    });
    return Object.keys(wh).length ? { sigenergy_manager: { wh_hours: wh } } : {};
  }

  /* ---- the live object handed to the card ----------------------------- */
  var RECORDS = ['start', 'pv_kwh', 'import_kwh', 'export_kwh', 'home_kwh', 'charge_kwh', 'discharge_kwh', 'soc_end'];
  var DAYS = ['pv_kwh', 'grid_import_kwh', 'grid_export_kwh', 'battery_charge_kwh', 'battery_discharge_kwh', 'home_kwh',
              'peak_soc', 'min_soc'];
  var STALE_MS = 90000;                     // a status older than this is a last reading, not one of now

  function Bridge(opts) {
    this.message = opts.message;            // DashUI.message
    this.feed = opts.feed || root.EnergyFeed.open({ message: opts.message });
    this.wx = opts.wx;                      // DashUI.wx
    this.ymdOf = opts.ymdOf;                // the house's date at a time
    this.gapWords = opts.gapWords;          // what was not recorded, in words
    this.gaps = [];                         // today's
    this.status = null;
    this.statusAt = null;                   // when it was read (ms)
    this.devices = [];
    this.weather = null;
    this._cache = {};
    this.location = null;
  }
  // One answer serves everything the picture asks of it for `minutes`.
  Bridge.prototype._keep = function (key, minutes, ask) {
    var hit = this._cache[key], self = this;
    if (hit && Date.now() - hit.at < minutes * 60000) return hit.p;
    var p = ask().catch(function (e) { delete self._cache[key]; throw e; });
    this._cache[key] = { at: Date.now(), p: p };
    return p;
  };
  // The half hours as slotFigures has them, with what is missing among them.
  Bridge.prototype._slots = function (hours) {
    var asked = Math.min(24 * 400, Math.max(24, Math.ceil(hours))), self = this;
    // Round up so a page left open reuses one fetch for five minutes.
    asked = Math.ceil(asked / 24) * 24;
    return this._keep('history ' + asked, 5, function () { return self.feed.history(asked, RECORDS, { pendingMs: 15000 }); })
      .then(function (r) {
        var figs = slotFigures(r.data && r.data.slots);
        figs.missing = r.missing || [];
        return figs;
      });
  };
  Bridge.prototype._days = function (days) {
    var self = this;
    return this._keep('daily ' + days, 10, function () { return self.feed.daily(DAYS, [[0, days - 1]], { pendingMs: 15000 }); })
      .then(function (r) { return (r.data && r.data.records) || []; });
  };
  Bridge.prototype._stringHours = function () {
    var self = this;
    return this._keep('strings', 5, function () { return self.message('solarStringHours', {}, { pendingMs: 15000 }); })
      .catch(function () { return null; });
  };
  Bridge.prototype.hass = function (strings) {
    var self = this, nowMs = Date.now();
    var charger = chargerReading(this.devices, nowMs);
    var wx = this.weather;
    if (wx && !this.location) this.location = locate(num(wx.sunrise) * 1000, num(wx.sunset) * 1000);
    var config = { time_zone: (root.INDIGO_CONFIG || {}).serverTz || Intl.DateTimeFormat().resolvedOptions().timeZone,
                   unit_system: { temperature: '°C' } };
    if (this.location) { config.latitude = this.location.latitude; config.longitude = this.location.longitude; }
    // The weather file's own two times, so Flow and Home say the same.
    if (wx && num(wx.sunrise) && num(wx.sunset)) config.sun_times = { rise: num(wx.sunrise) * 1000, set: num(wx.sunset) * 1000 };
    return {
      states: buildStates({ status: this.status, charger: charger, weather: wx, nowMs: nowMs,
                            outdoorC: outdoorC(this.devices, this.wx), stringDayKwh: strings,
                            loads: homeLoads(this.devices) }),
      config: config,
      language: 'en-GB',
      locale: { language: 'en-GB' },
      callApi: function (method, query) {
        if (method !== 'GET') return Promise.reject(new Error('read-only'));
        var from = Date.parse(decodeURIComponent((/^history\/period\/([^?]+)/.exec(query) || [])[1] || ''));
        var hours = isFinite(from) ? (Date.now() - from) / 3600000 + 1 : 24;
        return Promise.all([self._slots(hours), self._stringHours()]).then(function (r) {
          self.gaps = gapsIn(r[0].missing, from, Infinity);
          return historyPeriod(query, r[0], r[1], charger, self.gaps);
        });
      },
      callWS: function (msg) {
        var byDay = function (from, ask) {
          var days = Math.ceil((Date.now() - from) / 86400000) + 1;
          return self._days(Math.min(4000, days)).then(function (rows) {
            var today = todayRow(self.status, self.devices, Date.now(), self.ymdOf);
            if (today && !rows.some(function (r) { return r.date === today.date; })) rows = rows.concat([today]);
            return statistics(ask, [], rows);
          });
        };
        if (msg && msg.type === 'energy/solar_forecast') {
          return Promise.resolve(solarForecast(self.status && self.status.hourly_forecast, Date.now()));
        }
        if (msg && msg.type === 'recorder/statistics_during_period') {
          var from = Date.parse(msg.start_time), to = Date.parse(msg.end_time);
          if (!isFinite(from) || !isFinite(to)) return Promise.resolve({});
          if ((msg.period !== 'day' && to - from <= 2 * 86400000) || (msg.types || []).indexOf('mean') >= 0) {
            return self._slots((Date.now() - from) / 3600000 + 1).then(function (figs) {
              var had = statistics(msg, figs, null, figs.missing);
              if ((msg.types || []).indexOf('mean') >= 0 || reachesBack(figs, from)) return had;
              // Only part of this day is there. No answer, if it has a daily
              // record, so that the card asks for that; else what there is.
              return byDay(from, Object.assign({}, msg, { period: 'day' })).then(function (whole) {
                return Object.keys(whole).some(function (id) { return whole[id].length; }) ? {} : had;
              }, function () { return had; });
            });
          }
          return byDay(from, msg);
        }
        return Promise.reject(new Error('Not available in Indigo: ' + (msg && msg.type)));
      },
      callService: function () { return Promise.reject(new Error('read-only')); },
      // Not Home Assistant's: are the readings of now, or the last that came?
      current: function () { return self.statusAt === null || Date.now() - self.statusAt < STALE_MS; },
      // And what of today, or of the gaps given, was never written down.
      unrecorded: function (then, gaps) { return self.gapWords ? self.gapWords(gaps || self.gaps, then) : ''; },
    };
  };

  root.SigenFlowBridge = {
    Bridge: Bridge, E: E,
    _t: { buildStates: buildStates, slotFigures: slotFigures, gapsIn: gapsIn, historyPeriod: historyPeriod,
          statistics: statistics, todayRow: todayRow, solarForecast: solarForecast, chargerReading: chargerReading,
          homeLoads: homeLoads,
          outdoorC: outdoorC, condition: condition, locate: locate, localStamp: localStamp,
          halfDayDeg: halfDayDeg, solarDay: solarDay },
  };
})(typeof window !== 'undefined' ? window : globalThis);
