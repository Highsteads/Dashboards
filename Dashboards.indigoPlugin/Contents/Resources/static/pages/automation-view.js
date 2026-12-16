/*
 * Filename:    automation-view.js
 * Description: The Automation page's reading of the lists (3.102.0): which
 *              rows a search keeps, grouping by folder, the words for when a
 *              schedule runs next, and a variable's value as shown. Pure, so
 *              the tests drive the same code the page runs.
 * Author:      CliveS & Claude Opus 5.5
 * Date:        15-12-2026
 * Version:     1.2 (3.103.0: the words for the Run now and Switch buttons)
 *              1.1 (the review: midnight tonight, the year 1 is no time)
 */
(function (root) {
  'use strict';

  var KINDS = ['variables', 'schedules', 'triggers'];
  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
                'August', 'September', 'October', 'November', 'December'];

  /* What a search looks at, per kind. */
  var FIELDS = {
    variables: ['name', 'folder', 'value', 'description'],
    schedules: ['name', 'folder', 'when', 'description'],
    triggers:  ['name', 'folder', 'when', 'description'],
  };

  /* Every word typed must appear somewhere in the row, in any order. */
  function matches(row, kind, query) {
    var words = String(query || '').toLowerCase().split(/\s+/).filter(Boolean);
    if (!words.length) return true;
    var hay = (FIELDS[kind] || ['name']).map(function (f) { return String(row[f] == null ? '' : row[f]); })
      .join(' \u0001 ').toLowerCase();
    return words.every(function (w) { return hay.indexOf(w) >= 0; });
  }

  function filter(rows, kind, query) {
    return (rows || []).filter(function (r) { return matches(r, kind, query); });
  }

  /* [{folder, rows}] in the order the rows came, "" (no folder) last. */
  function groups(rows) {
    var order = [], by = {};
    (rows || []).forEach(function (r) {
      var f = r.folder || '';
      if (!(f in by)) { by[f] = []; order.push(f); }
      by[f].push(r);
    });
    order.sort(function (a, b) {
      if (!a !== !b) return a ? -1 : 1;
      return 0;
    });
    return order.map(function (f) { return { folder: f, rows: by[f] }; });
  }

  function clock(h, m) {
    if (h === 0 && m === 0) return 'midnight';
    if (h === 12 && m === 0) return 'noon';
    return ((h % 12) || 12) + (m ? ':' + (m < 10 ? '0' : '') + m : '') + (h < 12 ? 'am' : 'pm');
  }

  /* "today at 11:47pm", "tomorrow at 12:30am", "Sunday 21 December at 8am",
     or "none planned". iso is the server's wall clock with no zone
     (YYYY-MM-DDTHH:MM:SS); today is the house's date as YYYY-MM-DD. */
  function nextWords(iso, today) {
    var m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(String(iso || ''));
    if (!m) return 'none planned';
    var y = +m[1], mo = +m[2], d = +m[3], h = +m[4], mi = +m[5];
    if (y < 1000) return 'none planned';   // Indigo's unset time reads as the year 1
    var midnight = h === 0 && mi === 0;
    var at = ' at ' + clock(h, mi);
    var t = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(today || ''));
    var dateAt = new Date(Date.UTC(2000, 0, 1));
    dateAt.setUTCFullYear(y, mo - 1, d);   // Date.UTC would read a two-digit year as 19xx
    if (t) {
      var base = new Date(Date.UTC(2000, 0, 1));
      base.setUTCFullYear(+t[1], +t[2] - 1, +t[3]);
      var diff = Math.round((dateAt - base) / 86400000);
      // "tomorrow at midnight" reads as the end of tomorrow: say tonight.
      if (midnight && diff === 1) return 'at midnight tonight';
      if (diff === 0) return 'today' + at;
      if (diff === 1) return 'tomorrow' + at;
      if (diff === -1) return 'yesterday' + at;
    }
    var name = DAYS[dateAt.getUTCDay()] + ' ' + d + ' ' + MONTHS[mo - 1] + (t && +t[1] !== y ? ' ' + y : '');
    return midnight ? 'at midnight, as ' + name + ' begins' : name + at;
  }

  /* A variable's value as shown: empty says so; a cut one says so. */
  function valueWords(row) {
    var v = String(row && row.value != null ? row.value : '');
    if (!v) return { text: '(empty)', empty: true };
    return { text: v + (row.cut ? '…' : ''), empty: false, cut: Boolean(row.cut) };
  }

  /* "82 variables", "1 trigger", "3 of 32 schedules". */
  function countWords(shown, total, kind) {
    var one = kind.slice(0, -1);
    var noun = function (n) { return n === 1 ? one : kind; };
    return shown === total ? total + ' ' + noun(total) : shown + ' of ' + total + ' ' + noun(total);
  }

  /* The buttons (3.103.0). kind is 'schedules' or 'triggers', op 'run',
     'on' or 'off'. The question asked before anything is sent. */
  function askWords(kind, op, name, autoDelete) {
    var one = kind === 'schedules' ? 'schedule' : 'trigger';
    var n = '\u201c' + String(name == null ? '' : name) + '\u201d';
    if (op === 'run') {
      return (kind === 'schedules'
        ? 'Run the schedule ' + n + ' now?'
        : 'Run the trigger ' + n + ' now, as if its event had happened?')
        + ' Its conditions still apply.'
        + (autoDelete && kind === 'schedules' ? ' It is set to delete itself after it runs.' : '');
    }
    if (op === 'off') return 'Switch off the ' + one + ' ' + n + '? It will do nothing until it is switched on again.';
    return 'Switch on the ' + one + ' ' + n + '?';
  }

  /* What the row says after the plugin answers. at is "10:52am" or "". */
  function doneWords(op, reply, at) {
    var r = reply || {};
    var when = at ? ' at ' + at : '';
    if (r.unsure) return { text: 'No answer in time. It may still have happened: look in the event log before pressing again.', bad: true };
    if (r.ok !== true) return { text: String(r.error || 'No answer from the house.'), bad: true };
    if (op === 'run') return { text: 'Sent' + when + '. Its conditions decide whether its actions ran.', bad: false };
    if (r.unchanged) return { text: 'It was already ' + op + '.', bad: false };
    return { text: 'Switched ' + op + when + '.', bad: false };
  }

  /* "10:52am", "12:05pm", for the line under a row. */
  function clockWords(d) {
    var h = d.getHours(), m = d.getMinutes();
    var h12 = h % 12 === 0 ? 12 : h % 12;
    return h12 + ':' + (m < 10 ? '0' : '') + m + (h < 12 ? 'am' : 'pm');
  }

  var API = { KINDS: KINDS, matches: matches, filter: filter, groups: groups,
              nextWords: nextWords, valueWords: valueWords, countWords: countWords,
              askWords: askWords, doneWords: doneWords, clockWords: clockWords };
  root.AutomationView = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
