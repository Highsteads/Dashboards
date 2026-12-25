/* Filename:    energy-words.js
 * Description: Times, dates and a reading that did not come, as a person says
 *              them, for the energy pages (Energy, Battery plan, Power flow,
 *              Plugs, one meter, Money and The whole bill). The server and the
 *              battery manager write "18:35" and "2026-12-22"; a person says
 *              6:35pm and 22 Dec. Only words: no figure is worked out here.
 *              After them, a table fitted to a phone, and the keyboard's
 *              place kept when a card is drawn again. Run under Node by
 *              tests/test_energy_words.mjs.
 * Author:      CliveS & Claude Opus 5.6
 * Date:        22-12-2026
 * Version:     1.0
 */
(function (root) {
  'use strict';

  var SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var DASH = '\u2014', MINUS = '\u2212';

  /* One poll that Axle did not answer is ordinary, and all that the status says:
     not that the feed is failing. */
  var FEED_UNREAD = "Axle's feed of grid events could not be read when it was last tried, so a new event could come without a word here.";

  /* Minutes after midnight: "2am", "6:35pm", "noon", "midnight". */
  function at(mins) {
    var m = mins === null || mins === '' ? NaN : Math.round(Number(mins));
    if (!isFinite(m)) return DASH;
    m = ((m % 1440) + 1440) % 1440;
    if (m === 0) return 'midnight';
    if (m === 720) return 'noon';
    var h = Math.floor(m / 60), n = m % 60;
    return ((h % 12) || 12) + (n ? ':' + (n < 10 ? '0' : '') + n : '') + (h < 12 ? 'am' : 'pm');
  }

  /* "18:35" or "18:35:12", and only that. Anything else comes back as it is. */
  function clock(text) {
    var m = /^\s*(\d{1,2}):(\d\d)(?::\d\d(?:\.\d+)?)?\s*$/.exec(String(text));
    if (!m || Number(m[1]) > 24 || Number(m[2]) > 59) return String(text === null || text === undefined ? '' : text);
    return at(Number(m[1]) * 60 + Number(m[2]));
  }

  /* Every time inside a sentence: "Fri 08:00-09:00" -> "Fri 8am to 9am". One
     already written as "05:00 PM" keeps its half of the day. */
  function times(text) {
    return String(text === null || text === undefined ? '' : text)
      .replace(/(\d{1,2}:\d\d(?:\s*[ap]m\b)?)\s*[-\u2013]\s*(?=\d{1,2}:\d\d)/gi, '$1 to ')
      .replace(/(^|[^\d:.])((?:[01]?\d|2[0-4]):[0-5]\d(?::[0-5]\d)?)(?:\s*([ap])m\b)?(?![\d:])/gi,
               function (all, before, t, half) {
                 if (!half) return before + clock(t);
                 var p = t.split(':');
                 return before + at((Number(p[0]) % 12 + (/p/i.test(half) ? 12 : 0)) * 60 + Number(p[1]));
               });
  }

  /* ' 2025' when that year is not the house's current one, as DashUI says it. */
  function yearTail(year, nowMs) {
    var ui = root.DashUI;
    if (ui && ui.yearTail) return ui.yearTail(year, nowMs);
    return Number(year) === new Date(nowMs == null ? Date.now() : nowMs).getFullYear() ? '' : ' ' + year;
  }

  function parts(iso) { return /^(\d{4})-(\d\d)-(\d\d)/.exec(String(iso)); }

  /* "2026-12-22" -> "22 Dec". */
  function day(iso, nowMs) {
    var p = parts(iso);
    if (!p || !SHORT[Number(p[2]) - 1]) return String(iso === null || iso === undefined ? '' : iso);
    return Number(p[3]) + ' ' + SHORT[Number(p[2]) - 1] + yearTail(p[1], nowMs);
  }

  /* The day a thing was worked out, for one that may be old: "" within twelve
     hours, else "yesterday", "on Tuesday" or "on 2 Dec" by the house's clock.
     sec: epoch seconds. */
  function oldDay(sec, nowMs) {
    var ms = Number(sec) * 1000;
    if (!(ms > 0) || nowMs - ms <= 12 * 3600000) return '';
    var ymd = root.DashUI.serverNow(ms).ymd, on = Date.parse(ymd), ago = Math.round((Date.parse(root.DashUI.serverNow(nowMs).ymd) - on) / 86400000);
    if (ago < 1) return 'earlier today';
    if (ago === 1) return 'yesterday';
    return 'on ' + (ago < 7 ? ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][new Date(on).getUTCDay()] : day(ymd, nowMs));
  }
  /* "2026-12-22 18:38:54" -> "6:38pm" on the day itself (todayIso), else
     "6:38pm on 21 Dec". */
  function stamp(text, todayIso, nowMs) {
    var p = parts(text), t = /[ T](\d\d:\d\d)/.exec(String(text));
    if (!p || !t) return String(text === null || text === undefined ? '' : text);
    return clock(t[1]) + (String(text).slice(0, 10) === todayIso ? '' : ' on ' + day(text, nowMs));
  }

  /* An hour the manager names: "05 Dec 2026 19:30" and "20:30" ->
     "5 Dec, 7:30pm to 8:30pm", the year only when it is not this one. The end
     may be missing. Words in another shape come back as they are. */
  function span(start, end, nowMs) {
    var m = /^\s*0?(\d{1,2}) ([A-Z][a-z]{2})[a-z]*(?: (\d{4}))?,? (\d\d:\d\d)\s*$/.exec(String(start));
    var from = m ? m[1] + ' ' + m[2] + (m[3] ? yearTail(m[3], nowMs) : '') + ', ' + clock(m[4])
                 : times(start);
    return from + (end ? ' to ' + clock(end) : '');
  }

  /* How long until something: "in 25 minutes", "in 1 hour 30 minutes",
     "in 2 days". */
  function wait(seconds) {
    var mins = Math.max(1, Math.round(Number(seconds) / 60)), n = function (v, unit) { return v + ' ' + unit + (v === 1 ? '' : 's'); };
    if (!isFinite(mins)) return '';
    if (mins >= 2880) return 'in ' + n(Math.round(mins / 1440), 'day');
    var h = Math.floor(mins / 60), rest = mins % 60;
    return 'in ' + (h ? n(h, 'hour') + (rest ? ' ' + n(rest, 'minute') : '') : n(mins, 'minute'));
  }

  /* F-039: how much of a chart's time has no record, and what that does to it.
     `then` ends the sentence: the bars on Energy are empty there, the lines on
     Power flow run level. */
  function gapWords(gaps, todayIso, then) {
    if (!gaps || !gaps.length) return '';
    var mins = gaps.reduce(function (a, g) { return a + g.minutes; }, 0);
    return 'Nothing was recorded for ' + wait(mins * 60).slice(3) +
      (gaps.length === 1 ? ' after ' + stamp(gaps[0].after, todayIso) : ' in all, in ' + gaps.length + ' places') +
      (then || '. The chart is empty there, and what was used then is in none of its bars.');
  }

  /* A figure with its sign, a true minus and its unit: "+1.31 V". */
  function signed(value, dp, unit) {
    var n = value === null || value === '' ? NaN : Number(value);
    if (!isFinite(n)) return DASH;
    var a = Math.abs(n).toFixed(dp);
    return (Number(a) === 0 ? '' : n < 0 ? MINUS : '+') + a + (unit ? ' ' + unit : '');
  }

  /* A true minus in place of the hyphen a computer writes before a figure. */
  function minus(text) {
    return String(text === null || text === undefined ? '' : text).replace(/(^|[\s(])-(?=[\d.\u00a3])/g, '$1' + MINUS);
  }

  /* Why a reading did not come, to follow a colon. The browser's and the web
     server's own words ("HTTP 503", "Failed to fetch") tell a reader nothing;
     a sentence the house wrote is kept. */
  function why(e) {
    var status = Number(e && e.status) || 0, body = (e && e.body) || {};
    var text = String((e && e.message) || (typeof e === 'string' ? e : '')).trim().replace(/\.+$/, '');
    if (body.reason === 'sigen_pending' || /still being fetched|still not ready/i.test(text)) return 'the figures are still being fetched';
    if (status === 401 || status === 403) return "the house refused this device's key";
    if (status === 502 || /data API unavailable/i.test(text)) return 'SigenEnergyManager is not answering';
    // The plugin's own fault: the text is the program's, and the plugin has logged it.
    if (status === 500 && body.error) return 'the Dashboards plugin met a fault, and its log says what';
    if (!text || /^HTTP \d|^network error|failed to fetch|load failed|networkerror|timed out|abort|unexpected (?:token|end)|not valid json/i.test(text)) {
      // The gate has asked the web server itself: that answers, and the plugin does not.
      var gate = root.DashGate;
      return gate && typeof gate.reason === 'function' && gate.reason() === 'stopped' ? 'the Dashboards plugin is not answering' : 'the house is not answering';
    }
    return text;
  }

  /* The same as a sentence of its own. */
  function whySentence(e) {
    var t = why(e);
    return t.charAt(0).toUpperCase() + t.slice(1) + '.';
  }

  /* The battery manager's own reason, as a sentence. The words above it already
     say what it is doing, so its name for that ("supply house: ") goes, and
     "cheap window - buying" reads "Cheap window: buying". What it says for
     most of the day is about which part of the program does what, so the page
     has its own sentence for that: known by how it starts, as the rest may be
     worded anew. */
  function reason(text) {
    if (/^\W*(?:[a-z ]+: )?outside the flux windows/i.test(String(text == null ? '' : text))) return 'Outside the cheap hours and the peak, the battery and any sun run the house.';
    var t = times(text).trim().replace(/^(?:charge|export|hold|supply house): /, '')
      .replace(/^([a-z][a-z ]{2,40}) - /i, '$1: ').replace(/\bholding (\d+(?:\.\d+)?%) back\b/g, 'keeping $1 in the battery');
    return t && t.charAt(0).toUpperCase() + t.slice(1) + (/[.!?\u2026]$/.test(t) ? '' : '.');
  }

  /* A table's head and body. A cell is markup, or {html, attrs} with the
     attributes its <td> carries. With stack each cell also says which column
     it is in, for a style that writes a row out as a short list on a phone
     (.d-rows); the roles keep it a table for a screen reader when it does. */
  function table(heads, rows, stack) {
    var role = function (name) { return stack ? ' role="' + name + '"' : ''; };
    var plain = function (t) { return String(t).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().replace(/"/g, '&quot;'); };
    return '<thead' + role('rowgroup') + '><tr' + role('row') + '>' + heads.map(function (h) {
      return '<th scope="col"' + role('columnheader') + '>' + h + '</th>';
    }).join('') + '</tr></thead><tbody' + role('rowgroup') + '>' + rows.map(function (row) {
      return '<tr' + role('row') + '>' + row.map(function (c, i) {
        var cell = c && typeof c === 'object' ? c : { html: c };
        // {html, row: true} is the heading of its row: a screen reader says it with each figure beside it.
        return (cell.row ? '<th scope="row"' + role('rowheader') : '<td' + role('cell') + (stack && i ? ' data-l="' + plain(heads[i]) + '"' : '')) + (cell.attrs || '') + '>' + cell.html + (cell.row ? '</th>' : '</td>');
      }).join('') + '</tr>';
    }).join('') + '</tbody>';
  }

  /* Draw a box again without losing the keyboard's place: the press that asked
     for it also swept away what was pressed, so the focus goes to the control
     that now carries the same data-... value. */
  function keepFocus(box, draw) {
    var el = root.document && root.document.activeElement;
    var held = el && box.contains(el) && [].filter.call(el.attributes, function (a) { return /^data-/.test(a.name); })[0];
    draw();
    if (!held) return;
    var again = [].filter.call(box.querySelectorAll('[' + held.name + ']'), function (x) { return x.getAttribute(held.name) === held.value; })[0];
    if (again && again !== root.document.activeElement) again.focus({ preventScroll: true });
  }

  root.EnergyWords = {
    at: at, clock: clock, times: times, day: day, oldDay: oldDay, stamp: stamp, span: span, wait: wait, gapWords: gapWords, signed: signed, minus: minus,
    why: why, whySentence: whySentence, reason: reason, table: table,
    keepFocus: keepFocus, FEED_UNREAD: FEED_UNREAD
  };
}(typeof window !== 'undefined' ? window : globalThis));
