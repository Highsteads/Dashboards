/*
 * Filename:    recordings-view.js
 * Description: The Recordings page's words and lists (3.93.0), kept apart from
 *              recordings.html so a test can drive them with the plugin's own
 *              answers. The recordings are a Synology Surveillance Station's;
 *              the plugin lists a day of them and streams one through its own
 *              :8177 server, so the page never holds the Synology login.
 *                - every time is the HOUSE's clock (DashUI.serverNow and
 *                  serverTime), never the phone's;
 *                - a recording still being written is "still recording", and
 *                  plays up to the moment it was asked for;
 *                - a stretch of the day with nothing recorded is said, so a
 *                  missing hour is not mistaken for a quiet one;
 *                - (1.1, 3.94.0) what the camera itself saw - people,
 *                  vehicles, doorbell presses - listed by time, repeats of
 *                  one kind close together kept as one line, each one a
 *                  way into the recording a few seconds before it;
 *                - (1.2, 3.95.0) every camera's day: the same list for all
 *                  the cameras at once, each line naming its camera.
 *                - (1.3, review 16-12-2026) a day older than the Synology
 *                  keeps, a sightings read that failed, and a link the
 *                  recordings cannot be played over are each said, not
 *                  shown as a quiet day; an old answer stops saying "now".
 *                - (1.4, 3.106.1) a past day is asked again every ten
 *                  minutes, not every minute (refreshEvery, dueAgain).
 *                - (1.5, the new look) the sentence the page opens with
 *                  (answer), and rows in the blocks every page uses.
 * Author:      CliveS & Claude Opus 5.6
 * Date:        24-12-2026
 * Version:     1.5
 */
(function (root) {
  'use strict';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  /* A drawn icon, or nothing where the set is not on the page. */
  function icon(name, cls) {
    var di = root.DashIcons;
    return di ? '<span class="' + cls + '" aria-hidden="true">' + di.svg(name) + '</span>' : '';
  }
  function go() { return icon('back', 'go'); }        // the page turns it to point right

  /* ── the house's clock ─────────────────────────────────────────────── */
  function houseAt(ms) {
    var ui = root.DashUI;
    if (ui && typeof ui.serverNow === 'function') {
      var p = ui.serverNow(ms), ymd = p.ymd.split('-').map(Number);
      return { ymd: p.ymd, y: ymd[0], m: ymd[1] - 1, d: ymd[2], min: p.min };
    }
    var dt = new Date(ms);
    return { ymd: dt.getFullYear() + '-' + pad(dt.getMonth() + 1) + '-' + pad(dt.getDate()),
             y: dt.getFullYear(), m: dt.getMonth(), d: dt.getDate(),
             min: dt.getHours() * 60 + dt.getMinutes() };
  }
  /* minutes after midnight -> "4pm", "6:30pm", "midnight", "noon" */
  function clock(mins) {
    mins = ((Math.round(mins) % 1440) + 1440) % 1440;
    if (mins === 0) return 'midnight';
    if (mins === 720) return 'noon';
    var h = Math.floor(mins / 60), m = mins % 60;
    return (h % 12 === 0 ? 12 : h % 12) + (m ? ':' + pad(m) : '') + (h < 12 ? 'am' : 'pm');
  }
  /* epoch seconds -> "4pm" on the house's clock */
  function clockAt(sec) { return clock(houseAt(sec * 1000).min); }
  /* the same with seconds, for the player's caption: "4:05:12pm" */
  function clockSecs(sec) {
    var a = houseAt(sec * 1000), s = ((Math.floor(sec) % 60) + 60) % 60;
    var h = Math.floor(a.min / 60), m = a.min % 60;
    return (h % 12 === 0 ? 12 : h % 12) + ':' + pad(m) + ':' + pad(s) + (h < 12 ? 'am' : 'pm');
  }

  var DAYS   = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
                'August', 'September', 'October', 'November', 'December'];

  function parseYmd(ymd) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || ''));
    return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : NaN;
  }
  function shiftDay(ymd, n) {
    var t = parseYmd(ymd);
    if (isNaN(t)) return ymd;
    var d = new Date(t + n * 86400000);
    return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
  }
  /* "Today", "Yesterday", "Saturday 12 December" */
  function dayWords(ymd, todayYmd) {
    var t = parseYmd(ymd), diff = Math.round((t - parseYmd(todayYmd)) / 86400000);
    if (isNaN(t)) return String(ymd || '');
    if (diff === 0) return 'Today';
    if (diff === -1) return 'Yesterday';
    var d = new Date(t);
    // A day in another year than today's says which (F-199).
    var year = String(d.getUTCFullYear());
    return DAYS[d.getUTCDay()] + ' ' + d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()]
      + (year === String(todayYmd || '').slice(0, 4) || !todayYmd ? '' : ' ' + year);
  }

  /* "Today" and "Yesterday" begin a heading; inside a sentence they are
     "today" and "yesterday". */
  function inSentence(words) {
    return String(words).replace(/^(Today|Yesterday)$/, function (w) { return w.toLowerCase(); });
  }

  /* A length of time in words: "an hour", "45 minutes", "2 hours 10 minutes" */
  function lengthWords(secs) {
    var mins = Math.round(Math.max(0, secs) / 60);
    if (mins < 1) return 'under a minute';
    if (mins === 60) return 'an hour';
    var h = Math.floor(mins / 60), m = mins % 60;
    var parts = [];
    if (h) parts.push(h === 1 ? '1 hour' : h + ' hours');
    if (m) parts.push(m === 1 ? '1 minute' : m + ' minutes');
    return parts.join(' ');
  }

  /* The clip holding a moment (epoch seconds), and how far into it, or null.
     Where two overlap, the later one: its start is nearer the moment. A clip
     still being recorded runs to nowSec, not to the stop the list was given
     a minute or more ago. */
  function clipAt(clips, sec, nowSec) {
    var best = null;
    (clips || []).forEach(function (c) {
      var stop = c.recording && nowSec ? Math.max(c.stop, nowSec) : c.stop;
      if (sec >= c.start && sec < stop && (!best || c.start > best.start)) best = c;
    });
    return best ? { clip: best, offset: sec - best.start } : null;
  }

  /* "13:45" or "13:45:20" on a house day -> epoch seconds, or NaN. Through
     serverTime, so a time on a clock-change day lands on the right hour. */
  /* An alert link's ?at= (epoch seconds) if it falls on that house day,
     else NaN. */
  function momentOnDay(text, ymd) {
    var t = /^\d{9,11}$/.test(String(text == null ? '' : text).trim()) ? +text : NaN;
    var d = parseYmd(ymd);
    if (isNaN(t) || isNaN(d)) return NaN;
    var first = timeOnDay(ymd, '00:00'), last = timeOnDay(ymd, '23:59:59');
    return (t >= first && t <= last) ? t : NaN;
  }

  function timeOnDay(ymd, hhmm) {
    var m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(String(hhmm || '').trim());
    if (!m || +m[1] > 23 || +m[2] > 59 || (m[3] && +m[3] > 59) || isNaN(parseYmd(ymd))) return NaN;
    var s = ymd + 'T' + pad(+m[1]) + ':' + m[2] + ':' + (m[3] || '00');
    var ui = root.DashUI;
    var ms = ui && typeof ui.serverTime === 'function' ? ui.serverTime(s) : Date.parse(s);
    return isNaN(ms) ? NaN : Math.floor(ms / 1000);
  }

  /* True when the day shown is older than anything the Synology still
     keeps for the camera: its recordings were deleted for room. */
  function beforeKept(day) {
    return !!(day && day.oldest && day.dayEnd && day.dayEnd <= day.oldest);
  }
  /* What to say when nothing was recorded at a moment (atTime: its epoch
     seconds, or true) or all day. Plain text: the caller escapes it for HTML. */
  function nothingWords(day, name, atTime) {
    if (beforeKept(day)) {
      return 'The Synology no longer keeps ' + (name ? name + "'s" : "this camera's") +
        ' recordings from that day. The oldest it keeps are from ' + inSentence(dayWordsAt(day.oldest)) + '.';
    }
    if (typeof atTime === 'number' && day && day.oldest && atTime < day.oldest) {
      return 'The Synology no longer keeps ' + (name ? name + "'s" : "this camera's") +
        ' recordings from that time. The oldest it keeps are from ' + clockAt(day.oldest) + '.';
    }
    return atTime ? 'Nothing was recorded at that time' + (name ? ' on ' + name : '') + '.'
                  : 'Nothing was recorded on this camera that day.';
  }

  /* The Synology begins a new recording on the hour: only another length is news. */
  function usual(c) { return lengthWords(c.stop - c.start) === 'an hour'; }

  /* The day's list: each clip a button, each gap a quiet line, oldest at
     the bottom so the most recent is nearest the player. `stale` (the
     answer is old) stops a running recording saying "now": the page no
     longer knows that it is still running. */
  function listHtml(day, playingId, nowSec, stale) {
    var clips = (day && day.clips) || [], gaps = (day && day.gaps) || [];
    var groups = groupDetections(day && day.detections);
    if (!clips.length) {
      return '<div class="d-pad empty">' + esc(nothingWords(day)) + '</div>';
    }
    var rows = clips.map(function (c) {
      var held = clipSummary(c, groups, nowSec).replace(/^./, function (l) { return l.toUpperCase(); });
      return { at: c.start, html:
        '<button type="button" class="d-row clip" data-clip="' + esc(c.id) + '"' + (c.id === playingId ? ' aria-current="true"' : '') + '>' +
        '<span class="d-txt"><span>' + esc(clipRange(c, stale)) + '</span>' + (held ? '<span class="d-s">' + esc(held) + '</span>' : '') + '</span>' +
        '<span class="d-end d-s">' + (c.recording ? (stale ? 'recording when last heard' : 'still recording')
                                      : usual(c) ? '' : esc(lengthWords(c.stop - c.start))) + '</span>' + go() +
        '</button>' };
    }).concat(gaps.map(function (g) {
      return { at: g.from, html: '<div class="d-row d-later gap">Nothing recorded from ' + esc(clockAt(g.from)) +
               ' to ' + esc(clockAt(g.to)) + ' (' + esc(lengthWords(g.to - g.from)) + ')</div>' };
    }));
    rows.sort(function (a, b) { return b.at - a.at; });
    return rows.map(function (r) { return r.html; }).join('');
  }
  function clipRange(c, stale) {
    return clockAt(c.start) + ' to ' + (c.recording && !stale ? 'now' : clockAt(c.stop));
  }

  /* ── what the camera saw (1.1) ─────────────────────────────────────── */
  var KIND = {
    person:   { one: 'person', many: 'people', filter: 'People', icon: 'person' },
    vehicle:  { one: 'vehicle', many: 'vehicles', label: 'Vehicle', filter: 'Vehicles', icon: 'car' },
    doorbell: { one: 'doorbell press', many: 'doorbell presses', label: 'Doorbell pressed', filter: 'Doorbell', icon: 'bell' }
  };
  var GROUP_GAP_S = 120;     // one kind again within two minutes is the same visit
  var LEAD_S = 5;            // start a little before, to see them arrive

  /* Detections of one kind close together become one: {at, last, kind,
     count}, oldest first. A different kind in between does not split them. */
  function groupDetections(dets) {
    var open = {}, out = [];
    (dets || []).slice().sort(function (a, b) { return a.at - b.at; }).forEach(function (d) {
      if (!KIND[d.kind]) return;
      var key = d.kind + '|' + (d.host || '');      // one camera's visits, not two cameras'
      var g = open[key];
      if (g && d.at - g.last <= GROUP_GAP_S) { g.last = d.at; g.count += 1; return; }
      g = { at: d.at, last: d.at, kind: d.kind, count: 1 };
      if (d.host) g.host = d.host;
      open[key] = g;
      out.push(g);
    });
    return out;
  }
  function kindsSeen(dets) {
    return Object.keys(KIND).filter(function (k) {
      return (dets || []).some(function (d) { return d.kind === k; });
    });
  }
  function countWords(n) {
    return ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][n] || String(n);
  }
  /* "twice in a minute", "five times in 3 minutes" */
  function againWords(g) {
    var mins = Math.max(1, Math.ceil((g.last - g.at) / 60));
    return timesWords(g.count) + ' in ' +
      (mins === 1 ? 'a minute' : mins + ' minutes');
  }
  /* What one clip holds, by visits (a visit is the same kind seen again
     within two minutes, so it counts sightings, not heads): "somebody twice
     and a vehicle", or ''. A visit running across the start of the clip
     counts in it too. */
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function held(k) { return root.DashUI.sawWords(k) || 'the doorbell'; }        // the word is one for every page
  function timesWords(n) { return n === 2 ? 'twice' : countWords(n) + ' times'; }
  function clipSummary(clip, groups, nowSec) {
    if (!clip) return '';
    var stop = clip.recording && nowSec ? Math.max(clip.stop, nowSec) : clip.stop;
    var parts = [];
    Object.keys(KIND).forEach(function (k) {
      var n = (groups || []).filter(function (g) {
        return g.kind === k && g.last >= clip.start && g.at < stop;
      }).length;
      if (n) parts.push(held(k) + (n > 1 ? ' ' + timesWords(n) : ''));
    });
    if (parts.length < 2) return parts.join('');
    return parts.slice(0, -1).join(', ') + ' and ' + parts[parts.length - 1];
  }
  /* Where to start playing for a detection: in the recording that holds it,
     a few seconds before it, or from that recording's start when it began
     less than that before (rather than the last seconds of the one before,
     which would end almost at once). */
  function detectionStart(clips, at, nowSec) {
    var hit = clipAt(clips, at, nowSec);
    if (hit) return { clip: hit.clip, offset: Math.max(0, hit.offset - LEAD_S) };
    return clipAt(clips, at - LEAD_S, nowSec);
  }
  /* The list of what was seen, newest first, filtered to one kind or 'all'.
     For every camera's day (day.all) each line names its camera (names:
     host -> name) and none is greyed: that camera's recordings are asked
     for when the line is tapped. What the sentence at the head has said
     (answer(), below) is not said again: '' when there is no more to tell,
     and the page leaves the card out. */
  function seenHtml(day, kind, nowSec, names) {
    var every = !!(day && day.all);
    var dets = day && day.detections;
    if (!dets) {
      // Nothing to list. A read that failed says so; nothing recording
      // sightings at all leaves the card out (the page hides it).
      return day && day.detectionsWhy === 'unreadable' && !every
        ? '<div class="d-pad empty">The sightings could not be read just now. They will be asked for again in a minute.</div>'
        : '';
    }
    var from = day.detectionsFrom;
    var when = day.dayStart && nowSec >= day.dayStart && nowSec < day.dayEnd ? 'today' : 'that day';
    if (from && day.dayEnd && from >= day.dayEnd) {
      return every ? '' : '<div class="d-pad empty">Sightings are not kept from that far back. The oldest are from ' +
        esc(inSentence(dayWordsAt(from))) + '.</div>';
    }
    var later = every ? day.detectionsLatestFrom : from;
    var partly = later && day.dayStart && later > day.dayStart && later < day.dayEnd
      ? '<div class="d-row d-later seen-from">' + (every ? "Some cameras' sightings" : 'Sightings') +
        ' ' + when + ' are kept only from ' + esc(clockAt(later)) + '.</div>' : '';
    if (every && later && day.dayEnd && later >= day.dayEnd && from && from < day.dayEnd) {
      // One camera's history starts after this day: its absence is not a
      // quiet day either.
      partly += '<div class="d-row d-later seen-from">Some cameras\' sightings are not kept from that far back.</div>';
    }
    var groups = groupDetections(dets).filter(function (g) {
      return kind === 'all' || !kind || g.kind === kind;
    });
    if (day.detectionsPartial && !(every && !groupDetections(dets).length)) {
      partly += '<div class="d-row d-later seen-from">' + (every ? 'Not every camera could be read in time'
                                                   : 'Not all of the camera\'s sightings could be read') +
        ', so this list may be missing some.</div>';
    }
    if (!groups.length) {
      var one = kind && kind !== 'all' && KIND[kind];
      if (!one && (every || ((day.clips || []).length && !partly))) return partly;
      return partly + '<div class="d-pad empty">' + (one ? 'No ' + esc(KIND[kind].many) + ' seen ' + when + '.'
        : 'No people or vehicles were seen ' + when + '.') + '</div>';
    }
    groups.sort(function (a, b) { return b.at - a.at; });
    return partly + groups.map(function (g) {
      var k = KIND[g.kind], hit = every || detectionStart(day.clips, g.at, nowSec);
      var under = every ? (names && names[g.host]) || g.host || '' : '';
      return '<button type="button" class="d-row seen-row kind-' + esc(g.kind) + '" data-at="' + esc(g.at) + '"' +
        (every ? ' data-host="' + esc(g.host || '') + '"' : '') + (hit ? '' : ' disabled') + '>' +
        '<span class="seen-time">' + esc(clockAt(g.at)) + '</span>' + icon(k.icon, 'kind-icon') +
        '<span class="d-txt"><span>' + esc(k.label || cap(held(g.kind))) + (g.count > 1 ? ', <span class="d-s">' + esc(againWords(g)) + '</span>' : '') + '</span>' + (under ? '<span class="d-s">' + esc(under) + '</span>' : '') + '</span>' +
        (hit ? go() : '<span class="d-end d-s">' + (day.oldest && g.at < day.oldest ? 'not kept' : 'not recorded') + '</span>') +
        '</button>';
    }).join('');
  }
  /* "Saturday 12 December" style words for an epoch, on the house's clock */
  function dayWordsAt(sec) {
    var a = houseAt(sec * 1000);
    return dayWords(a.ymd, houseAt(Date.now()).ymd);
  }
  /* "12 seen" for the card's corner: counts visits, as the list does, of
     the kind the list is showing. */
  function seenCount(day, kind) {
    var n = groupDetections(day && day.detections).filter(function (g) {
      return !kind || kind === 'all' || g.kind === kind;
    }).length;
    return n === 1 ? '1 seen' : n + ' seen';
  }
  function filterHtml(day, kind) {
    var kinds = kindsSeen(day && day.detections);
    if (kinds.length < 2) return '';
    return ['all'].concat(kinds).map(function (k) {
      return '<button type="button" data-kind="' + esc(k) + '" aria-pressed="' +
        ((kind || 'all') === k) + '">' + esc(k === 'all' ? 'All' : KIND[k].filter) + '</button>';
    }).join('');
  }

  /* ── the sentence the page opens with (1.5) ────────────────────────── */
  /* "the Gate camera"; a name that says "camera" itself does not get it twice. */
  function called(name) {
    var said = String(name || '').trim().replace(/^the\s+/i, '').replace(/\s+(camera|cam)$/i, '') || 'chosen';
    return (/^\S+['\u2019]s\b/i.test(said) ? '' : 'the ') + said + ' camera';
  }
  /* "today", "yesterday", "on Tuesday 22 December" */
  function onDay(ymd, todayYmd) {
    var w = inSentence(dayWords(ymd, todayYmd));
    return /^(today|yesterday)$/.test(w) ? w : 'on ' + w;
  }
  function plenty(n, one) { return n + ' ' + one + (n === 1 ? '' : 's'); }
  /* "19 recordings, none missing." and what is missing where something is. The
     gaps leave out what the Synology has deleted for room, so a day that it
     keeps in part is said to be one: "9 recordings, kept only from 3pm." */
  function heldWords(day) {
    var n = ((day && day.clips) || []).length, gaps = (day && day.gaps) || [];
    if (!n) return '';
    var part = day.oldest && day.dayStart && day.oldest - day.dayStart >= 60;
    var held = plenty(n, 'recording') + (part ? ', kept only from ' + clockAt(day.oldest) : '');
    if (!gaps.length) return held + (part ? '.' : ', none missing.');
    return held + (gaps.length > 1 ? ', with ' + gaps.length + ' gaps.'
      : '. Nothing was recorded from ' + clockAt(gaps[0].from) + ' to ' + clockAt(gaps[0].to) + '.');
  }
  /* { title, line, tone: "bad", "later" or "", link: { href, text } or null,
       again: true for the button Look again }. title null: not known yet; the
       full stop at its end is put on here.
     The count is of visits, as the list counts them, for the whole day.
     s: { guest, key     what this device holds
          state   "asking", "waiting" (it said it needs a while), "off" (not set
                  up), "none" (no camera on it), "failed" (nothing to show) or "day"
          why     the failure in words; refused: the key was turned away;
          reflector  the house does not answer over the Indigo reflector;
          first   the failure was of the page's first question
          silent  it was the Synology that failed, not the plugin
          every, name, names, dayYmd, todayYmd, day, nowSec
          swapped, everyWorks   the camera asked for, which is not recorded, and
                                whether every camera is shown in its place
          stale, readAt   the answer is old; epoch seconds of the last one
          blocked  recordings cannot be played over this link }              */
  function answer(s) {
    function say(title, line, tone, more) {
      var a = { title: title && title + '.', line: line || '', tone: tone || '', link: null, again: false };
      for (var k in more || {}) a[k] = more[k];
      return a;
    }
    var pair = { href: 'index.html', text: 'Pair it on Home' };
    if (s.guest) return say('Recordings are not shown on a guest\u2019s device', 'It has no key to ask for them.');
    if (!s.key) return say('This device is not paired', '', '', { link: pair });
    if (s.reflector) return say('Recordings are not shown over the Indigo reflector', 'Open this page at home or over Tailscale.');
    if (s.refused) return say('The house refused this device\u2019s key', '', 'bad', { link: { href: 'index.html', text: 'Pair it again on Home' } });
    if (s.state === 'off') return say('Recordings are not set up', 'Give the plugin a Synology user that may play back, under Plugins, Dashboards, Configure in Indigo. Then restart the plugin.');
    if (s.state === 'none') return say('The Synology has no recordings from these cameras', 'Its user may not be allowed to see them.', '', { again: true });
    if (s.state === 'failed') return say(s.silent ? 'The Synology is not answering' : 'The recordings could not be read',
      String(s.why).replace(/^./, function (c) { return c.toUpperCase(); }).replace(/[^.!?]$/, '$&.') + (s.first ? ' Trying again in half a minute.' : ' It will be asked again in a minute.'), 'bad');
    if (s.state !== 'day' || !s.day) return say(null, (s.every && s.dayYmd ? 'Reading what the cameras saw.' : 'Asking the Synology.') + (s.state === 'waiting' ? ' It can take up to 45 seconds.' : ''));

    var day = s.day, when = onDay(s.dayYmd, s.todayYmd), who = called(s.name), dets = day.detections;
    var groups = groupDetections(dets), n = groups.length, from = day.detectionsFrom, a;
    var late = s.every ? day.detectionsLatestFrom : from;
    var tooOld = !!(from && day.dayEnd && from >= day.dayEnd);                       // kept only from a later day
    var part = !!(late && day.dayStart && late > day.dayStart) || !!day.detectionsPartial;   // some of it is not known
    var clips = (day.clips || []).length;
    if (n) {
      // The newest is the row at the top of the list, at that row's own time.
      var last = groups.reduce(function (m, g) { return g.at > m.at ? g : m; }), press = last.kind === 'doorbell';
      a = say((day.detectionsPartial ? 'At least ' : '') + plenty(n, 'sighting') + (s.every ? '' : ' by ' + who) + ' ' + when,
        s.every ? 'The last was ' + (press ? 'a press of the doorbell' : 'a ' + KIND[last.kind].one) + ' at ' + clockAt(last.at) + (last.host ? (press ? ', on ' : ', seen by ') + called((s.names || {})[last.host] || last.host) : '') + '.'
                : clips ? heldWords(day) : nothingWords(day));
    } else if (s.every && !dets) {
      a = say('The sightings could not be read', 'They will be asked for again in a minute.', 'bad');
    } else if (s.every && tooOld) {
      a = say('Sightings are not kept from that far back', 'The oldest are from ' + inSentence(dayWordsAt(from)) + '.');
    } else if (s.every && day.detectionsPartial) {
      a = say('Not every camera could be read', 'Those that could saw no person and no vehicle ' + when + '. They will be asked again in a minute.', 'later');
    } else if (s.every && part) {
      a = say('Only part of that day is kept', 'In what is kept, no camera saw a person or a vehicle.');
    } else if (s.every) {
      a = say('Nothing seen ' + when, 'No camera saw a person or a vehicle.');
    } else if (!clips) {
      a = say('Nothing recorded by ' + who + ' ' + when, beforeKept(day) ? nothingWords(day) : '');
    } else if (dets && !tooOld && !part) {
      a = say('Nothing seen by ' + who + ' ' + when, heldWords(day));
    } else {
      a = say(plenty(clips, 'recording') + ' from ' + who + ' ' + when, heldWords(day).replace(/^\d+ recordings?[.,] ?/, '').replace(/^./, function (c) { return c.toUpperCase(); }));
    }
    if (s.stale && s.readAt) { a.line = 'Last read at ' + clockAt(s.readAt) + '.'; if (!a.tone) a.tone = 'later'; }
    if (s.swapped) a.line = s.swapped + ' has no recordings on the Synology, so here is ' + (s.everyWorks ? 'every camera.' : who + '.');
    if (s.blocked) a.line += (a.line ? ' ' : '') + 'They play only at home or over Tailscale.';
    return a;
  }

  /* How many recordings, over their list: "" where the sentence says it already. */
  function clipCount(day, a) {
    var words = plenty(((day && day.clips) || []).length, 'recording');
    return (a.title + ' ' + a.line).indexOf(words) >= 0 ? '' : words;
  }

  /* What the player's caption says. */
  function caption(name, dayYmd, todayYmd, clip) {
    if (!clip) return '';
    return name + ', ' + dayWords(dayYmd, todayYmd).replace(/^(Today|Yesterday)$/, function (w) {
      return w.toLowerCase();
    }) + ', ' + clipRange(clip);
  }

  /* Why a question went unanswered, in words. */
  function failure(e) {
    var status = e && e.status;
    var body = (e && e.body) || {};
    if (body.error) return body.error;
    if (status === 401 || status === 403) return 'The dashboards are not signed in on this device.';
    if (status === 404) return 'The Dashboards plugin is older than this page. Restart it after updating.';
    return 'The Dashboards plugin did not answer.';
  }

  /* Why a recording cannot play over this link, or '' when it can. The
     recordings come through the plugin's own :8177 server, which the Indigo
     reflector does not carry. `linkCls` is DashUI.linkClass(). */
  function blockedHere(linkCls) {
    return linkCls === 'reflector'
      ? 'Recordings play only at home or over Tailscale. The Indigo reflector does not carry them.'
      : '';
  }

  /* The proxy address for a clip: the page's own host, the proxy's port. */
  function streamUrl(src, loc, cameraCfg) {
    loc = loc || {};
    var port = (cameraCfg && cameraCfg.proxyPort) || 8177;
    return (loc.protocol || 'http:') + '//' + (loc.hostname || '') + ':' + port + src;
  }

  /* How often the page asks again for the day it shows (3.106.1). Today,
     or a past day with a recording still being made (one running past
     midnight), grows every minute. Any other past day changes only when the
     Synology deletes old recordings, so every ten minutes is plenty. A day
     with no answer yet, or whose sightings could not be read in full, is
     asked again each minute, as the page says it will be. */
  var REFRESH_MS = 60000, PAST_REFRESH_MS = 10 * 60000;
  function refreshEvery(dayYmd, todayYmd, day) {
    if (!dayYmd || dayYmd === todayYmd) return REFRESH_MS;
    if (!day || day.detectionsWhy === 'unreadable' || day.detectionsPartial) return REFRESH_MS;
    var clips = day && day.clips;
    if (Array.isArray(clips) && clips.some(function (c) { return c && c.recording; })) return REFRESH_MS;
    return PAST_REFRESH_MS;
  }
  /* Is it time to ask again? A timer tick may land a moment early, so five
     seconds short counts. Never asked is always due. */
  function dueAgain(lastAskedMs, nowMs, everyMs) {
    if (!(lastAskedMs > 0)) return true;
    return nowMs - lastAskedMs >= everyMs - 5000;
  }

  root.RecordingsView = {
    refreshEvery: refreshEvery,
    dueAgain: dueAgain,
    REFRESH_MS: REFRESH_MS,
    PAST_REFRESH_MS: PAST_REFRESH_MS,
    esc: esc,
    houseAt: houseAt,
    clock: clock,
    clockAt: clockAt,
    clockSecs: clockSecs,
    shiftDay: shiftDay,
    dayWords: dayWords,
    lengthWords: lengthWords,
    clipAt: clipAt,
    timeOnDay: timeOnDay,
    momentOnDay: momentOnDay,
    listHtml: listHtml,
    clipRange: clipRange,
    inSentence: inSentence,
    beforeKept: beforeKept,
    nothingWords: nothingWords,
    blockedHere: blockedHere,
    answer: answer,
    called: called,
    heldWords: heldWords,
    clipCount: clipCount,
    caption: caption,
    failure: failure,
    streamUrl: streamUrl,
    groupDetections: groupDetections,
    againWords: againWords,
    dayWordsAt: dayWordsAt,
    kindsSeen: kindsSeen,
    clipSummary: clipSummary,
    detectionStart: detectionStart,
    seenHtml: seenHtml,
    seenCount: seenCount,
    filterHtml: filterHtml
  };
})(typeof window !== 'undefined' ? window : globalThis);
