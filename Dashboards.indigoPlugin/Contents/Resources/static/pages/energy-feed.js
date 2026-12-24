/* Filename:    energy-feed.js
 * Description: What the energy pages ask SigenEnergyManager for, through the
 *              plugin's sigenApi, asking only for what has changed (F-045).
 *              The page keeps the last answer; the plugin sends the blocks that
 *              differ from it, or says that nothing does. No page keeps a
 *              stamp or puts an answer together itself.
 *
 *                const feed = EnergyFeed.open();
 *                const r = await feed.live({ pendingMs: 4000 });
 *                r.data      the status, in its own shape, with first_forecast
 *                r.same      true when nothing has changed since the last ask
 *                r.at        when this answer came (ms)
 *
 *              A block that has not changed is the same object as before, so a
 *              page can leave alone what it drew from it. A failed ask throws
 *              what DashUI.message throws, and the last answer stays: last().
 * Author:      CliveS & Claude Opus 5.6
 * Date:        24-12-2026
 * Version:     1.0
 */
(function (root) {
  'use strict';

  var CAN_UNPACK = typeof DecompressionStream === 'function' && typeof Blob === 'function' &&
    typeof Response === 'function' && typeof atob === 'function';
  // A long answer comes as gzip in base64: the web server packs nothing itself.
  function unpack(z) {
    var bytes = Uint8Array.from(atob(z), function (c) { return c.charCodeAt(0); });
    return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
  }

  function open(opts) {
    var o = opts || {}, kept = {}, asking = {};
    var send = o.message || function (name, body, how) { return root.DashUI.message(name, body, how); };

    // `older`: what the answer of a plugin without parts holds of this one. The
    // page meets it in the minute after an update, and it is the whole reply.
    function ask(name, body, older, how, second) {
      if (asking[name]) return asking[name];
      var have = kept[name];
      var p = Promise.resolve(send('sigenApi', Object.assign({}, body, { have: (have && have.stamp) || '' }, CAN_UNPACK ? { pack: true } : null), how))
        .then(function (r) {
          if (!r || typeof r !== 'object') throw new Error('the plugin sent no figures');
          return r.z ? unpack(r.z).then(function (rest) { return Object.assign({ stamp: r.stamp, whole: r.whole }, rest); }) : r;
        }).then(function (r) {
          return keep(name, r, older);
        });
      asking[name] = p;
      var done = function () { delete asking[name]; };
      p.then(done, done);
      return p.then(null, function (e) {
        if (!e || e.again !== true) throw e;
        delete kept[name];                          // it did not add up: the whole answer, once
        if (second) throw new Error('the plugin\'s answer did not add up');
        return ask(name, body, older, how, true);
      });
    }

    function keep(name, r, older) {
      var had = kept[name], now = Date.now(), next;
      if (r.stamp === undefined) {
        next = { stamp: '', data: older ? older(r) : r, older: true };
      } else if (r.same) {
        if (!had || !had.stamp) throw { again: true };
        next = Object.assign({}, had, { stamp: r.stamp, same: true });
      } else if (r.whole) {
        next = Object.assign({}, r, { data: r.data || {} });
        delete next.whole;
      } else {
        if (!had || !had.stamp) throw { again: true };
        var data = Object.assign({}, had.data, r.data);
        (r.gone || []).forEach(function (k) { delete data[k]; });
        next = Object.assign({}, had, { stamp: r.stamp, data: data });
      }
      if (!r.same) next.same = false;
      next.at = now;
      kept[name] = next;
      return next;
    }

    function part(name, older) {
      return function (how) { return ask(name, { path: 'status', query: {}, part: name }, older, how); };
    }
    function block(name) { return function (r) { return (r && r[name]) || {}; }; }

    return {
      live: part('live', null),
      economics: part('economics', block('economics')),
      sessions: part('octopus_sessions', block('octopus_sessions')),
      // Half hours: {data: {hours, slots}, missing}. `missing` is undefined where it is not known.
      history: function (hours, fields, how) {
        return ask('history ' + hours + ' ' + fields.join(), { path: 'history', query: { hours: hours }, fields: fields }, null, how);
      },
      // Days: back = [[0, 29]] counts days back from the newest record. An older plugin goes by query.days.
      daily: function (fields, back, how) {
        var most = Math.max.apply(null, back.map(function (b) { return b[1]; })) + 1;
        return ask('daily ' + JSON.stringify(back) + ' ' + fields.join(),
                   { path: 'daily', query: { days: most }, fields: fields, back: back }, null, how);
      },
      // Any other reply, whole: plan, vpp, day-patterns, export-sync.
      get: function (path, query, how) {
        return ask('get ' + path + ' ' + JSON.stringify(query || {}), { path: path, query: query || {} }, null, how);
      },
      // The last answer of a part ('live', 'economics', 'octopus_sessions'), or null.
      last: function (name) { return kept[name] || null; }
    };
  }

  var API = { open: open };
  root.EnergyFeed = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
