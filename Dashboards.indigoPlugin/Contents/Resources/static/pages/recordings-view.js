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
 *                  missing hour is not mistaken for a quiet one.
 * Author:      CliveS & Claude Opus 5.5
 * Date:        14-12-2026
 * Version:     1.0
 */
(function (root) {
  'use strict';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }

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
    return DAYS[d.getUTCDay()] + ' ' + d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()];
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

  /* "13:45" on a house day -> epoch seconds, or NaN. Through serverTime, so a
     time on a clock-change day lands on the right hour. */
  function timeOnDay(ymd, hhmm) {
    var m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || '').trim());
    if (!m || +m[1] > 23 || +m[2] > 59 || isNaN(parseYmd(ymd))) return NaN;
    var s = ymd + 'T' + pad(+m[1]) + ':' + m[2] + ':00';
    var ui = root.DashUI;
    var ms = ui && typeof ui.serverTime === 'function' ? ui.serverTime(s) : Date.parse(s);
    return isNaN(ms) ? NaN : Math.floor(ms / 1000);
  }

  /* The day's list: each clip a button, each gap a quiet line, oldest at
     the bottom so the most recent is nearest the player. */
  function listHtml(day, playingId) {
    var clips = (day && day.clips) || [], gaps = (day && day.gaps) || [];
    if (!clips.length) {
      return '<div class="empty">Nothing was recorded on this camera that day.</div>';
    }
    var rows = clips.map(function (c) {
      return { at: c.start, html:
        '<button type="button" class="clip' + (c.id === playingId ? ' playing' : '') +
        '" data-clip="' + esc(c.id) + '"' + (c.id === playingId ? ' aria-current="true"' : '') + '>' +
        '<span class="clip-time">' + esc(clipRange(c)) + '</span>' +
        '<span class="clip-len">' + (c.recording ? '<span class="rec-dot"></span>still recording'
                                                 : esc(lengthWords(c.stop - c.start))) + '</span>' +
        '</button>' };
    }).concat(gaps.map(function (g) {
      return { at: g.from, html: '<div class="gap">Nothing recorded from ' + esc(clockAt(g.from)) +
               ' to ' + esc(clockAt(g.to)) + ' (' + esc(lengthWords(g.to - g.from)) + ')</div>' };
    }));
    rows.sort(function (a, b) { return b.at - a.at; });
    return rows.map(function (r) { return r.html; }).join('');
  }
  function clipRange(c) {
    return clockAt(c.start) + ' to ' + (c.recording ? 'now' : clockAt(c.stop));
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
    return 'The Dashboards plugin did not answer' + (status ? ' (' + status + ')' : '') + '.';
  }

  /* The proxy address for a clip: the page's own host, the proxy's port. */
  function streamUrl(src, loc, cameraCfg) {
    loc = loc || {};
    var port = (cameraCfg && cameraCfg.proxyPort) || 8177;
    return (loc.protocol || 'http:') + '//' + (loc.hostname || '') + ':' + port + src;
  }

  root.RecordingsView = {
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
    listHtml: listHtml,
    clipRange: clipRange,
    caption: caption,
    failure: failure,
    streamUrl: streamUrl
  };
})(typeof window !== 'undefined' ? window : globalThis);
