/*
 * Filename:    eventlog-view.js
 * Description: The Event log page's words and sums (3.117.0): the sentence at
 *              the top, lines put together by minute and by who wrote them,
 *              and new or older lines added to those in hand. Pure, so the
 *              tests drive the same code the page runs. The plugin reads the
 *              log (event_log.py) and masks any door code.
 * Author:      CliveS & Claude Opus 5.6
 * Date:        26-12-2026
 * Version:     1.0
 */
(function (root) {
  'use strict';

  var KEPT_MOST = 1500;                 // lines a page holds; the oldest go, and can be asked for again

  /* "21:11:19" as "9:11pm". */
  function clock(t) {
    var h = Number(String(t).slice(0, 2)), m = String(t).slice(3, 5);
    return (h % 12 || 12) + ':' + m + (h < 12 ? 'am' : 'pm');
  }
  function count(n, one, many) { return (n === 1 ? 'one' : n.toLocaleString('en-GB')) + ' ' + (n === 1 ? one : many); }
  function capital(t) { return t.charAt(0).toUpperCase() + t.slice(1); }

  /* The sentence at the top and the line under it. */
  function answer(r) {
    if (!r) return { h1: 'Reading the log.', line: '' };
    if (!r.lines) return { h1: 'Nothing has been logged today yet.', line: '' };
    var all = capital(count(r.lines, 'line', 'lines')) + ' since midnight.';
    if (!r.whole) return { h1: 'Counting today\u2019s lines.', line: 'It is a long log. ' + capital(count(r.lines, 'line', 'lines')) + ' so far.' };
    var e = r.errors, w = r.warnings;
    if (!e && !w) return { h1: 'No errors or warnings today.', line: all };
    var said = [e ? count(e, 'error', 'errors') : '', w ? count(w, 'warning', 'warnings') : ''].filter(Boolean).join(' and ');
    return { h1: capital(said) + ' today.',
             line: (r.last ? (e + w === 1 ? 'It came at ' : 'The last was at ') + clock(r.last.time) + ', from ' + r.last.source + '. ' : '') + all };
  }

  /* Newest first: [{time, parts: [{source, level, lines}]}]. Lines of one minute
     stand together, and those in a row from one source under one name. */
  function minutes(rows) {
    var out = [];
    rows.forEach(function (r) {
      var t = r.time.slice(0, 5), m = out[out.length - 1];
      if (!m || m.at !== t) out.push(m = { at: t, time: clock(r.time), parts: [] });
      var p = m.parts[m.parts.length - 1];
      if (!p || p.source !== r.source || p.level !== r.level) m.parts.push(p = { source: r.source, level: r.level, lines: [] });
      p.lines.push(r);
    });
    return out;
  }

  /* What the page holds after a reply. `was` is {day, rows, oldest, more}. */
  function added(was, r, older) {
    if (r.fresh || !was) return { day: r.day, rows: r.rows, oldest: r.oldest, more: r.more };
    if (older) return { day: was.day, rows: was.rows.concat(r.rows), oldest: r.oldest, more: r.more };
    var rows = r.rows.concat(was.rows);
    if (rows.length <= KEPT_MOST) return { day: was.day, rows: rows, oldest: was.oldest, more: was.more };
    rows = rows.slice(0, KEPT_MOST);
    return { day: was.day, rows: rows, oldest: rows[KEPT_MOST - 1].at, more: true };
  }

  /* Who wrote today, for the switches: [{name, n}]. The order they were first
     seen in is kept, the busiest first, so that no switch moves under a finger.
     One that is hidden stays in the list on a day it has said nothing. */
  function sources(counts, hidden, order) {
    var c = counts || {}, had = order.filter(function (n) { return n in c || hidden.indexOf(n) >= 0; });
    var more = Object.keys(c).concat(hidden).filter(function (n, i, l) { return had.indexOf(n) < 0 && l.indexOf(n) === i; });
    more.sort(function (a, b) { return (c[b] || 0) - (c[a] || 0) || (a < b ? -1 : 1); });
    return had.concat(more).map(function (n) { return { name: n, n: c[n] || 0 }; });
  }
  function hiddenWords(list, hidden) {
    var off = list.filter(function (s) { return hidden.indexOf(s.name) >= 0; });
    if (!off.length) return 'Showing every source';
    return off.length === 1 ? off[0].name + ' is hidden' : off.length + ' of ' + list.length + ' are hidden';
  }

  /* What stands where there are no lines. */
  function noneWords(o) {
    if (o.words && o.bad) return 'No error or warning today has those words.';
    if (o.words) return 'Nothing today has those words.' + (o.hidden ? ' Lines from hidden sources are not looked in.' : '');
    if (o.bad) return 'There are no errors or warnings today.';
    return o.hidden ? 'Everything logged today is from a source that is hidden here.' : 'Nothing has been logged today yet.';
  }

  var API = { KEPT_MOST: KEPT_MOST, clock: clock, answer: answer, minutes: minutes, added: added,
              sources: sources, hiddenWords: hiddenWords, noneWords: noneWords, count: count };
  root.EventLogView = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
