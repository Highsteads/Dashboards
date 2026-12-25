/*
 * Filename:    automation-view.js
 * Description: The Automation page's reading of the lists (3.102.0): which
 *              rows a search keeps, grouping by folder, the words for when a
 *              schedule runs next, and a variable's value as shown. Pure, so
 *              the tests drive the same code the page runs.
 * Author:      CliveS & Claude Opus 5.5; Claude Opus 5.6 (from 1.4)
 * Date:        25-12-2026
 * Version:     1.5 (3.115.0: the sentence at the top, which schedule is next,
 *              one whose only date has gone, and what a list leaves out)
 *              1.4 (F-180: a moment stored as a bare number is said as a time)
 *              1.3 (review 16-12-2026: a next run already past says so; a press that
 *              never left this device says why; the time of a press on the house's clock)
 *              1.2 (3.103.0: the words for the Run now and Switch buttons)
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
     (YYYY-MM-DDTHH:MM:SS); today is the house's date as YYYY-MM-DD, and
     nowMin (optional) the house's minute of the day. A moment already past
     is not a coming run (review 16-12-2026): it reads "none planned (it was
     due ...)". A minute's grace covers a schedule caught just as it runs.
     The hour before the clocks go back comes twice, and a bare time does not
     say which of the two it is: `at`, the same moment in seconds since 1970,
     does. With it and nowMs, the moment now, those two are compared. */
  function nextWords(iso, today, nowMin, at, nowMs) {
    var w = nextWordsRaw(iso, today);
    var m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(String(iso || ''));
    var t = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(today || ''));
    if (!m || !t || +m[1] < 1000) return w;
    var day = m[1] + m[2] + m[3], now = t[1] + t[2] + t[3];
    var past = typeof at === 'number' && typeof nowMs === 'number' ? at * 1000 < nowMs - 60000 : day < now ||
      (day === now && typeof nowMin === 'number' && isFinite(nowMin) && (+m[4]) * 60 + (+m[5]) < nowMin - 1);
    return past ? 'none planned (it was due ' + w + ')' : w;
  }
  function nextWordsRaw(iso, today) {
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

  /* A moment a script stored as seconds since 1970 (F-180): its milliseconds,
     else null. An id is a whole number of the same length, so a whole number
     counts only in a variable named for a time, and either only within two
     years behind now and one ahead. */
  function storedTime(row, nowMs) {
    var m = /^\d{10}(\.\d+)?$/.exec(String(row && row.value != null ? row.value : ''));
    if (!m || (!m[1] && !/time|stamp|epoch/i.test(String(row.name)))) return null;
    var ms = Number(m[0]) * 1000, year = 365 * 86400000;
    return ms > nowMs - 2 * year && ms < nowMs + year ? ms : null;
  }

  /* "yesterday at 9:21pm". at is a moment on the house's clock, its date and
     its minute of the day as DashUI.serverNow gives them; today a date. */
  function momentWords(at, today) {
    var two = function (n) { return (n < 10 ? '0' : '') + n; };
    return nextWordsRaw(at.ymd + 'T' + two(Math.floor(at.min / 60)) + ':' + two(at.min % 60), today);
  }

  /* "82 variables", "1 trigger", "3 of 32 schedules". */
  function countWords(shown, total, kind) {
    var one = kind.slice(0, -1);
    var noun = function (n) { return n === 1 ? one : kind; };
    return shown === total ? total + ' ' + noun(total) : shown + ' of ' + total + ' ' + noun(total);
  }

  /* The schedule that runs next, of those that are on: {name, when} or null.
     Two are compared as moments (nextAt) where both have one, else as they are
     written, on the house's own clock. */
  function nextOf(schedules, today, nowMin, nowMs) {
    var best = null, say = function (r) { return nextWords(r.next, today, nowMin, r.nextAt, nowMs); };
    var before = function (a, b) { return a.nextAt && b.nextAt ? a.nextAt < b.nextAt : String(a.next) < String(b.next); };
    (schedules || []).forEach(function (r) {
      if (r.enabled && !/^none planned/.test(say(r)) && (!best || before(r, best))) best = r;
    });
    return best && { name: best.name, when: say(best) };
  }

  /* "66 triggers, 3 switched off", "All 66 triggers are on". */
  function onWords(rows, kind) {
    var n = rows.length, off = rows.filter(function (r) { return !r.enabled; }).length;
    if (!n) return 'There are no ' + kind;
    if (!off) return n === 1 ? countWords(1, 1, kind) + ', and it is on' : 'All ' + countWords(n, n, kind) + ' are on';
    if (off === n) return n === 1 ? countWords(1, 1, kind) + ', switched off' : 'All ' + countWords(n, n, kind) + ' are switched off';
    return countWords(n, n, kind) + ', ' + off + ' switched off';
  }

  /* The page's answer about the list in view: {h1, line}. lists is the last
     reply that came, or null; why is "" when the last question was answered: else
     the reason, or beside an earlier reply DashUI.oldWords' sentence about it. */
  function answer(kind, lists, why, day) {
    if (!lists) {
      return why ? { h1: 'The lists could not be read.', line: why.charAt(0).toUpperCase() + why.slice(1) + '. This page asks again every 30 seconds.' }
        : { h1: 'Reading the lists.', line: '' };
    }
    var rows = lists[kind] || [], h1, line = '';
    if (kind === 'schedules') {
      var next = nextOf(rows, day.ymd, day.min, day.ms);
      var m = next && /^(?:(today|tomorrow)|(.+?\d.*?)) at (.+)$/.exec(next.when);
      h1 = !rows.length ? onWords(rows, kind) + '.' : !next ? 'Nothing is due to run.'
        : 'Next, ' + (m ? 'at ' + m[3] + ' ' + (m[1] || 'on ' + m[2]) : next.when) + ': ' + next.name + '.';
      if (rows.length) line = onWords(rows, kind) + '.';
    } else if (kind === 'triggers') h1 = onWords(rows, kind) + '.';
    else {
      h1 = rows.length ? countWords(rows.length, rows.length, kind) + '.' : 'There are no variables.';
      line = 'They can be read here, not changed.';
    }
    if (why) line += (line ? ' ' : '') + why;
    return { h1: h1, line: line };
  }

  /* What the lists leave out, in a sentence each. */
  function leftOut(lists) {
    var n = lists.hidden || 0, u = lists.unread || 0;
    return (n ? n + (n === 1 ? ' item is' : ' items are') + ' set not to show in remote clients and left out.' : '')
      + (n && u ? ' ' : '')
      + (u ? u + (u === 1 ? ' item' : ' items') + ' could not be read and ' + (u === 1 ? 'is' : 'are') + ' left out.' : '');
  }

  /* Has the one date of a schedule gone by? once is "2026-06-06T13:00", or
     the date alone, which has gone once its day has. */
  function gone(once, today, nowMin) {
    var m = /^(\d{4}-\d\d-\d\d)(?:T(\d\d):(\d\d))?$/.exec(String(once || ''));
    if (!m || !today) return false;
    return m[1] < today || (m[1] === today && !!m[2] && m[2] * 60 + +m[3] < nowMin - 1);
  }
  /* When a schedule runs, under its name: "Next: tomorrow at 7am." */
  function dueWords(row, today, nowMin, nowMs) {
    if (!row.enabled) return 'It will not run.';
    var w = nextWords(row.next, today, nowMin, row.nextAt, nowMs), late = /^none planned(?: \((.*)\))?$/.exec(w);
    if (!late) return 'Next: ' + w + '.';
    if (gone(row.once, today, nowMin)) return 'That has passed.';
    if (row.autoDelete) return 'It has no time to run and will delete itself after it does.';
    return 'No time planned' + (late[1] ? ': ' + late[1] : '') + '.';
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

  /* True when a DashUI.message error was thrown before the request left
     this device (review 16-12-2026): no API key, or the gate saying the
     plugin is restarting or the house cannot be reached. Nothing can have
     happened then, so the page says the real reason, never "it may still
     have happened". downWords is DashGate.downWords() when there is one. */
  function notSent(err, downWords) {
    if (!err) return false;
    if (err.sent === false) return true;
    if (err.status !== 0) return false;
    var msg = String(err.message || '');
    return msg === 'this device has no API key' || msg === 'the Dashboards plugin is restarting' ||
      (!!downWords && msg === String(downWords));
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
    return minuteWords(h * 60 + m);
  }
  /* The same from a minute of the day (the house's, from DashUI.serverNow). */
  function minuteWords(min) {
    var h = Math.floor(min / 60) % 24, m = min % 60;
    var h12 = h % 12 === 0 ? 12 : h % 12;
    return h12 + ':' + (m < 10 ? '0' : '') + m + (h < 12 ? 'am' : 'pm');
  }

  var API = { KINDS: KINDS, matches: matches, filter: filter, groups: groups,
              nextWords: nextWords, valueWords: valueWords, countWords: countWords,
              storedTime: storedTime, momentWords: momentWords, nextOf: nextOf, onWords: onWords,
              answer: answer, leftOut: leftOut, dueWords: dueWords,
              askWords: askWords, doneWords: doneWords, clockWords: clockWords,
              minuteWords: minuteWords, notSent: notSent };
  root.AutomationView = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
