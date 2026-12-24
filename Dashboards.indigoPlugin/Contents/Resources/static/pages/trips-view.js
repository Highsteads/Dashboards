/* Filename:    trips-view.js
 * Description: The Trips page's words and its list (3.111.0). A trip is a map
 *              that something else has saved in the Trip Maps folder, with a
 *              file of words beside it. Any of the words may be missing or not
 *              what it should be: then less is said, and nothing breaks.
 *                - every time is the words' own, by the clock of the place.
 *                  The house's date is used for "today", "yesterday", the week
 *                  and the year, and never for a time;
 *                - a map with no words is called by the date and the times in
 *                  its name, or by its name;
 *                - a jump is a long way with nothing heard between, as in the
 *                  air. It has two ends, and its miles are counted with no
 *                  others;
 *                - the maps of one journey, home to home, are one row.
 *              Nothing here draws and nothing here asks: trips.html does both,
 *              and puts every word in as text.
 * Author:      CliveS & Claude Opus 5.6
 * Date:        24-12-2026
 * Version:     1.0
 */
(function (root) {
  'use strict';

  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
  var WEEK = 6;              // today and the six days before it
  var LONG = 300;            // minutes: out for as long as this is out for the day, not for its morning
  var NAMED = 3;             // more places than this are counted, and only the longest stop is named
  var KEEP_MS = 4 * 3600000; // an address lasts six hours, so a kept one is changed well before

  function text(v) { return typeof v === 'string' ? v.trim() : ''; }
  function number(v) { return typeof v === 'number' && isFinite(v) && v > 0 ? v : 0; }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function count(n) { return NUMBERS[n] || String(n); }
  function many(n, one) { return n + ' ' + one + (n === 1 ? '' : 's'); }
  function miles(n) { return String(n).replace(/\B(?=(\d{3})+$)/g, ',') + (n === 1 ? ' mile' : ' miles'); }

  /* ---- dates, as "2027-02-05" ----------------------------------------- */
  function parts(ymd) {
    var m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(ymd || ''), d = m && new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return d && d.getUTCMonth() === +m[2] - 1 ? d : null;
  }
  function daysAgo(ymd, today) {
    var a = parts(ymd), b = parts(today);
    return a && b ? Math.round((b - a) / 86400000) : null;
  }
  function year(d, today) { return d.getUTCFullYear() === Number(String(today).slice(0, 4)) ? '' : ' ' + d.getUTCFullYear(); }
  function dayMonth(ymd, today) {
    var d = parts(ymd);
    return d ? d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()] + year(d, today) : '';
  }
  /* brief: for the list, where a day with its year would not keep to one line. */
  function dayWords(ymd, today, brief) {
    var d = parts(ymd);
    return d ? DAYS[d.getUTCDay()].slice(0, brief && year(d, today) ? 3 : 9) + ' ' + dayMonth(ymd, today) : '';
  }

  /* ---- a time as it is written: "by 10:06am" -> minutes of the day ----- */
  function minutes(s) {
    var m = /(\d{1,2}):(\d\d)(am|pm)/.exec(s);
    return m ? (m[1] % 12) * 60 + Number(m[2]) + (m[3] === 'pm' ? 720 : 0) : null;
  }
  function between(from, to) {
    var a = minutes(from), b = minutes(to);
    return a === null || b === null ? 0 : (b - a + 1440) % 1440;
  }
  function clock(hhmm) {
    var h = Number(hhmm.slice(0, 2));
    return ((h % 12) || 12) + ':' + hhmm.slice(3) + (h < 12 ? 'am' : 'pm');
  }

  /* How long, as a person says it. */
  function lasts(m) {
    m = Math.round(m);
    if (m < 53) return m === 1 ? 'a minute' : m + ' minutes';
    var quarters = Math.round(m / 15);
    if (quarters < 8) return ['an hour', 'an hour and a quarter', 'an hour and a half', 'an hour and three quarters'][quarters - 4];
    var halves = Math.round(m / 30), whole = count(Math.floor(halves / 2));
    return whole + (halves % 2 ? ' and a half' : '') + ' hours';
  }

  /* ---- one map, as the plugin sends it, made safe to read --------------- */
  function readOne(row) {
    var r = row || {}, w = r.words && typeof r.words === 'object' && !Array.isArray(r.words) ? r.words : null;
    var id = String(r.id == null ? '' : r.id), named = /^(\d{4}-\d\d-\d\d)(?: (\d\d\.\d\d) to (\d\d\.\d\d))?/.exec(id);
    var t = {
      id: id, when: number(r.when), known: !!w, jump: !!w && w.kind === 'jump',
      big: text(r.big), phone: text(r.phone), small: text(r.small),
      ymd: named && parts(named[1]) ? named[1] : '', from: '', to: '', zone: '', title: '', miles: 0, mins: 0, journey: 0, lines: []
    };
    if (w) {
      var day = /(\d{1,2}) ([A-Z][a-z]+) (\d{4})$/.exec(text(w.day)), month = day ? MONTHS.indexOf(day[2]) + 1 : 0;
      if (!t.ymd && month) t.ymd = day[3] + '-' + ('0' + month).slice(-2) + '-' + ('0' + day[1]).slice(-2);
      t.from = text(w.from); t.to = text(w.to); t.zone = text(w.zone); t.title = text(w.title);
      t.miles = Math.round(number(w.miles)); t.journey = number(w.journey);
      t.mins = number(w.left) && number(w.back) > w.left ? (w.back - w.left) / 60 : between(t.from, t.to);
      t.lines = (Array.isArray(w.lines) ? w.lines : []).filter(function (l) { return l && text(l.text); })
        .map(function (l) { return { mark: text(l.mark), text: text(l.text), time: text(l.time) }; });
    }
    if (!t.to && !t.from && named && named[2]) { t.from = clock(named[2]); t.to = clock(named[3]); }
    return t;
  }
  function read(rows) { return (Array.isArray(rows) ? rows : []).map(readOne).filter(function (t) { return t.id; }); }

  /* From when to when, as the heading of a map has it: "by" is in the lines
     under the map, and would not read as the start or the end of a pair. */
  function times(t) {
    var a = t.from.replace(/^by /, ''), b = t.to.replace(/^by /, ''), late = b !== t.to;
    var s = !a ? t.to : !b ? t.from : a === b ? a : a + ' to ' + b + (late ? ' at the latest' : '');
    return s && s + (t.zone ? ', ' + zoneOf(t) : '');
  }
  /* "local times" are two: a long way that was heard at one end has one. */
  function zoneOf(t) { return t.zone === 'local times' && (!t.from || !t.to) ? 'local time' : t.zone; }
  function dayOf(t, today, brief) { return dayWords(t.ymd, today, brief) || t.id; }

  /* "this morning", "on Wednesday morning", "on Wednesday 16 December". A trip
     by another clock than the house's is never "today". */
  function whenWords(t, today) {
    var ago = daysAgo(t.ymd, today), at = minutes(t.from || t.to);
    if (ago === null) return '';
    if (t.zone || ago < 0 || ago > WEEK) return 'on ' + dayWords(t.ymd, today);
    var day = ago === 0 ? 'today' : ago === 1 ? 'yesterday' : 'on ' + DAYS[parts(t.ymd).getUTCDay()];
    if (at === null || t.mins >= LONG) return day;
    return (at < 300 ? 'early ' : '') + (ago ? day : 'this') + ' ' + (at < 720 ? 'morning' : at < 1020 ? 'afternoon' : 'evening');
  }

  /* ---- the stops ------------------------------------------------------- */
  function stopsOf(t) { return t.lines.filter(function (l) { return /^\d+$/.test(l.mark); }); }
  /* [{t: "Stopped "}, {t: "in "}, {t: "Fernley", b: true}, ...]: b is bold. */
  function stopWords(t) {
    var places = [], all = stopsOf(t);
    all.forEach(function (l) {
      var ends = l.time.split(' to '), m = between(ends[0], ends[1] || ''), name = l.text === 'Stopped' ? '' : l.text;
      var same = name && places.filter(function (p) { return p.name === name; })[0];
      if (same) same.mins += m;
      else places.push({ name: name, mins: m });
    });
    if (!places.length) return t.lines.length && !t.jump ? [{ t: 'No stops on the way.' }] : [];
    if (places.length > 1 && places.length <= NAMED && places.every(function (p) { return !p.name; })) {
      var each = places.every(function (p) { return p.mins; }) ? places.map(function (p) { return 'for ' + lasts(p.mins); }) : [];
      return [{ t: 'Stopped ' + (places.length === 2 ? 'twice' : count(places.length) + ' times') + ' on the way' +
                   (each.length ? ', ' + each.slice(0, -1).join(', ') + ' and ' + each[each.length - 1] : '') + '.' }];
    }
    // An airport is a place to be at, a town one to be in.
    function where(p) {
      return !p.name ? [{ t: 'somewhere on the way' }]
        : [{ t: /\b(airport|station|services|hospital|terminal|port)$/i.test(p.name) ? 'at ' : 'in ' }, { t: p.name, b: true }];
    }
    if (places.length > NAMED) {
      var most = places.reduce(function (a, b) { return b.mins > a.mins ? b : a; });
      if (!most.name && !most.mins) return [{ t: cap(count(all.length)) + ' stops.' }];
      return [{ t: cap(count(all.length)) + ' stops, the longest' + (most.name ? ' ' : '') }].concat(most.name ? where(most) : [], { t: (most.mins ? ' for ' + lasts(most.mins) : '') + '.' });
    }
    var out = [{ t: 'Stopped ' }], short = false;
    places.forEach(function (p, i) {
      var long = p.mins ? lasts(p.mins) : '', mins = / minutes$/.test(long);
      if (i) out.push({ t: i === places.length - 1 ? ' and ' : ', ' });
      out = out.concat(where(p));
      if (long) out.push({ t: ' for ' + (short && mins ? long.replace(' minutes', '') : long) });
      short = mins;
    });
    return out.concat({ t: '.' });
  }

  /* A jump's two ends: "Last heard at 10:58am, next heard at 1:24am on Thursday, local times." */
  function endWords(t) {
    var said = t.lines.filter(function (l) { return l.time; }).map(function (l) {
      var what = /last heard/i.test(l.text) ? 'last heard' : /next heard/i.test(l.text) ? 'next heard' : l.text.charAt(0).toLowerCase() + l.text.slice(1);
      return what + (/^by /.test(l.time) ? ' ' : ' at ') + l.time.replace(/, (\w+)$/, ' on $1');
    });
    return said.length ? cap(said.join(', ')) + (t.zone ? ', ' + zoneOf(t) : '') + '.' : '';
  }

  /* ---- the sentence at the top, and the one under it ------------------- */
  function headline(t, today) {
    var far = t.miles ? ', about ' + miles(t.miles) : '', when = whenWords(t, today);
    if (!t.known) return dayOf(t, today);
    if (t.jump) return (t.title || 'A long journey' + (when && ' ' + when)) + far + '.';
    var home = t.lines.length && t.lines[0].text === 'Left home' && t.lines[t.lines.length - 1].text === 'Back home';
    if (t.title && !home) return t.title + (when && ' ' + when) + far + '.';
    // "by" at either end: that end was not heard, so the length is not known to the minute.
    var long = t.mins ? ' for ' + (/^by /.test(t.from) || /^by /.test(t.to) ? 'about ' : '') + lasts(t.mins) : '';
    return 'Out' + long + (when && ' ' + when) + far + '.';
  }
  /* wide: a phone has the same in its list under the map, so it is not said there. */
  function under(t, today) {
    if (!t.known) return t.ymd && times(t) ? [{ t: cap(times(t)) + '.' }] : [];
    if (!t.jump) return stopWords(t).map(function (p) { return { t: p.t, b: p.b, wide: true }; });
    // With no names the headline is the day, and it is not said twice.
    var ends = endWords(t), day = t.title || !whenWords(t, today) ? dayOf(t, today) + '. ' : '';
    return (day ? [{ t: day }] : []).concat(ends ? { t: ends, wide: true } : []);
  }
  /* Whose clock the times are by: a phone has it under the stops, since its map
     has no heading. */
  function clockWords(t) { return t.zone ? cap(zoneOf(t)) + '.' : ''; }
  /* What the picture shows, for whoever cannot see it. */
  function pictured(t, today) {
    var says = t.lines.map(function (l) { return (/^\d/.test(l.mark) ? l.mark + ', ' : '') + l.text + (l.time ? ', ' + l.time : ''); });
    return 'Map, ' + dayOf(t, today) + (says.length ? ': ' + says.join('; ') : times(t) && t.ymd ? ', ' + times(t) : '') + '.';
  }

  /* ---- the line above the sentence ------------------------------------- */
  /* On the far side of the world it may be tomorrow already. */
  function inWeek(t, today) { var n = daysAgo(t.ymd, today); return n !== null && n >= -1 && n <= WEEK; }
  /* {all, short}: a phone has the short one. The miles of a jump would drown
     the others, so they are left out, and that is said. A long way with nothing
     heard is a flight when it went from or to an airport. A week of nothing
     else is counted as what it was, never as none. */
  function weekWords(trips, today) {
    var week = trips.filter(function (t) { return inWeek(t, today); }), out = week.filter(function (t) { return !t.jump; });
    var jumps = week.filter(function (t) { return t.jump; }), far = out.reduce(function (n, t) { return n + t.miles; }, 0);
    var air = jumps.every(function (t) { return /airport/i.test(t.title); }) ? 'flight' : 'long journey';
    if (jumps.length && !out.length) {
      var only = many(jumps.length, air) + ' in the last week.';
      return { all: only, short: only };
    }
    var short = (out.length || 'None') + ' in the last week';
    return { all: short + (far ? ', about ' + miles(far) : '') + (jumps.length ? ', not counting ' + many(jumps.length, air) : '') + '.', short: short + '.' };
  }

  /* ---- the list -------------------------------------------------------- */
  function rowOf(t, today) {
    // A long way that was heard at one end: that one time is not when it was.
    var heard = !t.jump || (t.from && t.to) ? '' : t.to ? 'next heard ' : 'last heard ';
    var first = stopsOf(t)[0], place = t.title || (first && first.text !== 'Stopped' ? first.text : '');
    return { id: t.id, small: t.small, day: dayOf(t, today, true), times: t.ymd && times(t) ? cap(heard + times(t)) : '',
             more: [t.miles && miles(t.miles), place].filter(Boolean).join(', ') };
  }
  function commonest(names) {
    var n = {}, best = '';
    names.forEach(function (x) { if (x) n['_' + x] = (n['_' + x] || 0) + 1; });
    names.forEach(function (x) { if (x && (!best || n['_' + x] > n['_' + best])) best = x; });
    return best;
  }
  /* Where a journey went: the city whose clock most of its maps keep, if they
     name it at all. A week in Benidorm is by Madrid's clock and was never in
     Madrid: then the place that most of their titles name. An airport is on the
     way there, and names a journey only when nothing else does. */
  function whither(maps) {
    var city = commonest(maps.map(function (t) { var m = /^(.+) time$/.exec(t.zone); return m ? m[1] : ''; }));
    var been = city && maps.some(function (t) { return t.title.indexOf(city) >= 0; });
    if (been) return city;
    var names = [].concat.apply([], maps.map(function (t) { return t.title.split(/ and | to /); })).filter(function (x) { return !/^home$/i.test(x); });
    return commonest(names.filter(function (x) { return !/\bairport\b/i.test(x); })) || commonest(names);
  }
  /* The small picture of a journey: the newest one of the place it is called
     after, else of a day by that place's clock. Not a drive to or from an
     airport, which the last maps are, unless there is no other. */
  function smallOf(maps, place) {
    var have = maps.filter(function (t) { return t.small && !t.jump; });
    var off = have.filter(function (t) { return !/\bairport\b/i.test(t.title); });
    function first(is) { return place && off.filter(is)[0]; }
    return (first(function (t) { return t.title.indexOf(place) >= 0; }) || first(function (t) { return t.zone === place + ' time'; }) ||
            off[0] || have[0] || maps[0]).small;
  }
  function journeyRow(maps, today, more) {
    var last = maps[0], first = maps[maps.length - 1], place = whither(maps);
    var a = first.ymd, b = last.ymd, one = a.slice(0, 4) === b.slice(0, 4);
    var from = one ? dayMonth(a, b) : dayMonth(a, today), to = dayMonth(b, today);
    if (a.slice(0, 7) === b.slice(0, 7) && a) from = String(Number(a.slice(8)));                // "3 to 5 July"
    // Not all of it has been asked for yet: when it began is not known here.
    var days = !b ? '' : more ? 'to ' + to : a === b || !a ? to : from + ' to ' + to;
    return { key: String(last.journey), small: smallOf(maps, place),
             name: place || cap(days) || last.id, days: place ? cap(days) : '', count: maps.length + ' maps' + (more ? ' so far' : ''),
             maps: maps.map(function (t) { return rowOf(t, today); }) };
  }
  /* [{title, rows: [one map, or one journey with its maps]}], newest first.
     more: there are older maps that have not been asked for. */
  function list(trips, today, more) {
    var of = {}, done = {}, out = [];
    trips.forEach(function (t) { if (t.journey) (of[t.journey] = of[t.journey] || []).push(t); });
    trips.forEach(function (t) {
      var maps = t.journey && of[t.journey].length > 1 ? of[t.journey] : null;
      if (maps && done[t.journey]) return;
      if (maps) done[t.journey] = true;
      var d = parts(t.ymd), title = inWeek(t, today) ? 'This week' : d ? MONTHS[d.getUTCMonth()] + year(d, today) : 'No date';
      var group = out[out.length - 1];
      if (!group || group.title !== title) out.push(group = { title: title, rows: [] });
      group.rows.push(maps ? journeyRow(maps, today, !!more && maps[maps.length - 1] === trips[trips.length - 1]) : rowOf(t, today));
    });
    return out;
  }

  /* ---- what the plugin sent, laid over what the page has ---------------- */
  /* The newest maps are asked for again and again, the older ones once. What
     came takes the place of everything as new as its last map; what is older
     stays. {rows, more} */
  function merge(have, got) {
    var rows = Array.isArray(got && got.trips) ? got.trips : [], last = rows[rows.length - 1], more = !!(got && got.more);
    if (!more || !last) return { rows: rows, more: false };
    var ids = Object.create(null);                 // a map may be called anything, "constructor" too
    rows.forEach(function (r) { ids[r.id] = true; });
    var older = have.rows.filter(function (r) { return !ids[r.id] && (r.when < last.when || (r.when === last.when && r.id < last.id)); });
    return { rows: rows.concat(older), more: older.length ? have.more : true };
  }
  /* Every answer has new addresses. One in use is kept while it is good for
     hours yet, or each picture would be fetched and drawn again. kept: {id:
     {at, big, phone, small}}, changed here. */
  function keep(kept, rows, nowMs) {
    rows.forEach(function (r) {
      var k = kept[r.id];
      if (!k || Math.abs(nowMs - k.at) > KEEP_MS || !k.phone !== !r.phone || !k.small !== !r.small) k = kept[r.id] = { at: nowMs, big: r.big, phone: r.phone, small: r.small };
      r.big = k.big; r.phone = k.phone; r.small = k.small;
    });
  }
  /* Where a picture is: this page's own host, the plugin's own port. */
  function pictureUrl(src, loc, cameraCfg) {
    return src ? (loc.protocol || 'http:') + '//' + loc.hostname + ':' + ((cameraCfg && cameraCfg.proxyPort) || 8177) + src : '';
  }

  /* Why the maps did not come: {title, line}. */
  function failure(e, waiting) {
    var status = e && e.status, said = e && e.body && typeof e.body.error === 'string' ? e.body.error : '';
    var why = status === 404 ? 'The Dashboards plugin is older than this page. Restart it after updating.'
      : status === 401 ? 'The dashboards are not signed in on this device.' : status && said ? said : '';
    if (why) return { title: 'The trips cannot be shown.', line: why };
    var m = /^(.*?\.)\s*(.*)$/.exec(waiting) || ['', waiting, ''];
    return { title: m[1], line: m[2] };
  }

  root.TripsView = {
    read: read, lasts: lasts, times: times, whenWords: whenWords, headline: headline, under: under, pictured: pictured,
    weekWords: weekWords, list: list, merge: merge, keep: keep, KEEP_MS: KEEP_MS, pictureUrl: pictureUrl, failure: failure,
    dayOf: dayOf, clockWords: clockWords
  };
})(typeof window !== 'undefined' ? window : this);
