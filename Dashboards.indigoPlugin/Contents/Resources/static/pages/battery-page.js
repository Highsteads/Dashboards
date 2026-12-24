/* Filename:    battery-page.js
 * Description: What Battery plan and Battery health ask the house for, how
 *              often, and when they draw. A page gives its name and draw(src,
 *              now), and is called with what has been read, in the shape that
 *              energy-view.js wants (its head says what each is).
 *
 *                BatteryPage.open("Battery plan", (src, now) => { ... });
 *
 *              - Live figures every five seconds, the plan every minute, the
 *                half hours every five minutes. Each answer that has not
 *                changed is a few bytes (energy-feed.js), and nothing is asked
 *                for while nobody can see the page.
 *              - The first drawing waits a moment for all of it, so that the
 *                sentence does not change under the reader, but no longer.
 *              - A page opened on the list that this tab kept, or looked at
 *                again after an hour, has a moment to ask before it calls
 *                what it holds old.
 *              - No SigenEnergyManager: to Home, as the menu does. A key that
 *                is refused three times is asked for again. A page with no
 *                key at all goes to Home by itself.
 * Author:      CliveS & Claude Opus 5.6
 * Date:        24-12-2026
 * Version:     1.0
 */
(function (root) {
  'use strict';
  /* global IndigoAPI */

  const LIVE_MS = 5000, LIST_MS = 10000, PLAN_MS = 60000, HOURS_MS = 5 * 60000;
  const OLD_MS = 120000;                                  // the sentence's own rule for an old reading (home-view.js)
  const FIRST_MS = 1500, BACK_MS = 4000, PENDING_MS = 15000;
  // An hour more than a day: the day the clocks go back has 25, and the last 24 hours begin inside a half hour.
  const HOURS = 25, COLUMNS = ['soc_start', 'soc_end', 'home_kwh', 'pv_kwh', 'import_kwh', 'export_kwh'];

  function open(name, draw) {
    const cfg = root.INDIGO_CONFIG || {}, doc = root.document, ui = root.DashUI;
    const src = { status: null, statusAtMs: 0, statusErr: null, plan: null, planErr: null, devices: [], device: null, readAtMs: 0, slots: null, slotsErr: null, slotHours: HOURS };
    if (root.DashFeatures && root.DashFeatures.sigenAbsent(name)) return src;         // it is on its way to Home

    const feed = root.EnergyFeed.open(), auth = ui.authStrikes(), live = ui.liveness({ staleAfterMs: OLD_MS });
    const began = Date.now(), waits = new Set(['status', 'plan', 'slots', 'list']);
    let shownAt = began, drawnAt = 0;

    function paint() {
      const now = Date.now();
      if (doc.hidden || (waits.size && now - began < FIRST_MS)) return;
      if (now - src.statusAtMs > OLD_MS && (drawnAt || !src.statusErr) && now - shownAt < BACK_MS) return;
      drawnAt = now;
      const read = root.EnergyView.readings(src, now);
      root.DashNav.live('power', read.any && !read.live && read.at ? { at: read.at, stale: true } : null);
      ui.drawing(() => draw(src, now));
    }
    // The frame says "Live" of the readings: an answer that repeats what a silent inverter said last is not live.
    const heard = () => { if (root.EnergyView.readings(src, Date.now()).live) live.mark(); };
    const came = what => { waits.delete(what); paint(); };

    // One question. What it fails with stands beside what is held, until it is answered again.
    const ask = (what, send, take) => async () => {
      try {
        const r = await send(), back = what === 'status' && !!src.statusErr;
        auth.ok();
        src[what + 'Err'] = null;
        take(r);
        if (back) rest.forEach(p => p.run());             // what failed with it does not say so for another half a minute
      } catch (e) {
        if (e && e.auth) auth.fail(e);
        src[what + 'Err'] = e || new Error('no answer');
      }
      came(what);
      return !src[what + 'Err'];                          // false: asked again in half a minute
    };
    const patient = { pendingMs: PENDING_MS }, rest = [];
    ui.poll(ask('status', () => feed.live(patient), r => { src.status = r.data; src.statusAtMs = r.at; heard(); }), LIVE_MS);
    rest.push(ui.poll(ask('plan', () => feed.get('plan', null, patient), r => { src.plan = r.data; }), PLAN_MS),
              ui.poll(ask('slots', () => feed.history(HOURS, COLUMNS, patient), r => { src.slots = r.data.slots || []; }), HOURS_MS));

    // The battery's own device: since when it has been silent, and that the house is there when its plugin is not.
    const indigo = new IndigoAPI(), mine = d => String(d.id) === String(cfg.sigenDeviceId);
    indigo.onAuthFailure(auth.fail);
    indigo.observeAll(list => {
      src.devices = list || [];
      src.device = src.devices.find(mine) || null;
      src.readAtMs = src.devices.readAt || Date.now();    // a list that this tab kept has its own time
      came('list');
    }, LIST_MS, () => came('list'), () => { auth.ok(); src.readAtMs = Date.now(); heard(); });

    root.setTimeout(paint, FIRST_MS);
    // Steps begin and readings grow old by the clock, and a question that hangs says nothing.
    root.setInterval(() => { if (Date.now() - drawnAt >= LIVE_MS) paint(); }, 1000);
    doc.addEventListener('visibilitychange', () => {
      if (doc.hidden) return;
      shownAt = Date.now();
      paint();
      root.setTimeout(paint, BACK_MS + 50);
    });
    return src;
  }

  root.BatteryPage = { open };
}(typeof window !== 'undefined' ? window : globalThis));
