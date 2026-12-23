// Filename:    dashboards-gate.js
// Description: Liveness gate for every /message/ poller. A /message/ request
//              in flight when the Dashboards plugin host stops wedges the
//              ENTIRE IWS event loop for ~298 s (measured), 500ing every
//              static file and API route. The plugin heartbeats a tiny
//              changed.stamp file into /public (served by IWS itself — no
//              plugin IPC, cannot wedge); this gate reads it and tells
//              pollers whether it is safe to call /message/ right now.
// Author:      CliveS & Claude Fable 5; Claude Opus 5.6 (1.3)
// Date:        23-12-2026
// Version:     1.3
//
// Load order: config.js → dashboards-auth.js → dashboards-gate.js → the rest.
//
// Usage:  const verdict = await DashGate.check();   // "ok" | "down" | "nogate"
//   "ok"     — heartbeat live, poll away.
//   "down"   — plugin stopping / stopped / stamp unreachable: do NOT call
//              /message/; render cached data and try again next tick.
//   "nogate" — no stamp exists (older plugin, or a host that never had it):
//              behave exactly as before this file existed. 404 must never
//              read as "down" or a mixed-version deploy bricks every page.
//
// v1.3 (3.110.0, F-182): a page on which somebody may be typing is no longer
// loaded again when the plugin has been updated. It says so, with a way to do
// it. See tellUpdated.
//
// v1.2 (3.98.0): "down" now says WHY. A stamp that could not be fetched at
// all (no connection, a timeout) is "unreachable"; one that answered but says
// the plugin is stopping, has frozen, or came back 5xx is "stopped". Away from
// home a phone that lost its signal was told "the Dashboards plugin is
// restarting" on every page, which sent the reader looking for a fault in the
// house. DashGate.reason() and DashGate.downWords() carry the difference.
//
// Staleness is judged SKEW-IMMUNE: we never compare the server's ts with the
// client clock. We track when the ts VALUE last advanced, on the client
// clock — "no advance for STALE_MS" is a pure client-side duration.
(function () {
    "use strict";

    const STAMP_URL   = "changed.stamp";  // relative — same dir as the pages, works on LAN + reflector
    const FETCH_MS    = 2000;             // memoise window: ≤1 stamp fetch per 2 s shared by all pollers
    const NOGATE_RECHECK_MS = 60000;      // a 404'd stamp (older plugin) rechecks lazily — IWS logs a
                                          // warning per 404, and "nogate" behaviour is the pre-gate
                                          // status quo, so a slow discovery of a new stamp costs nothing
    const FETCH_TIMEOUT_MS = 5000;
    const STALE_MS    = 12000;            // 6 missed 2 s beats — far below the 298 s wedge
    const BACKOFF_BASE_MS = 3000;
    const BACKOFF_MAX_MS  = 60000;

    const st = {
        lastVerdict:  "nogate",
        lastFetchAt:  0,        // client clock of the last actual stamp fetch
        lastTs:       0,        // last server ts VALUE seen
        lastAdvance:  0,        // client clock when lastTs last advanced
        boot:         0,        // last server boot value seen
        bootFlag:     false,    // set on boot change, cleared by bootChanged()
        backoffMs:    0,        // 0 = not backing off
        backoffUntil: 0,
        why:          "",       // when down: "unreachable" (no answer at all) or "stopped"
        rooms:        "",       // the mark of the rooms' list, as the last stamp had it
        inflight:     null      // shared promise so concurrent callers coalesce
    };

    function noteDown(why) {
        st.why = why === "unreachable" ? "unreachable" : "stopped";
        st.backoffMs = st.backoffMs ? Math.min(st.backoffMs * 2, BACKOFF_MAX_MS)
                                    : BACKOFF_BASE_MS;
        st.backoffUntil = Date.now() + st.backoffMs;
        st.lastVerdict = "down";
        return "down";
    }

    function noteOk() {
        st.why = "";
        st.backoffMs = 0;
        st.backoffUntil = 0;
        st.lastVerdict = "ok";
        return "ok";
    }

    // A newer plugin under an open page (3.45.8). The stamp says which build
    // the server runs; config.js told the page which build it was loaded
    // with. When they differ the page is running old code — a Safari web app
    // left open on the Mac mini ran 3.45.0 for hours after 3.45.7 was in —
    // so reload, once per build, and only while the page is on screen.
    // Once per build (sessionStorage) so a stale cache can never cause a
    // reload loop; the second attempt adds the build to the address, which
    // no cache can answer with the old page.
    let _reloadPending = false;
    function maybeReloadForBuild(build) {
        const mine = window.DASHBOARDS_BUILD;
        if (!editing()) reloadOnce("build", mine, build);
        else if (mine && build !== mine) tellUpdated(build);
    }
    // The camera list changed under an open page (3.79.0). A phone left on
    // the old list asked for a removed camera's stills about twice a second
    // until someone reloaded it (12-Dec-2026). Same once-per-value rule as a
    // new build, but never on a page where someone may be part-way through
    // an edit: those reload on their own next visit.
    const EDITING_PAGES = /(?:^|\/)(?:settings|setup|alerts)\.html$/;
    // Any other page marks what somebody may be part-way through with
    // data-editing, for as long as it is open: Night check's list of what is
    // counted. Once it is put away the page loads itself again as ever.
    const editing = () => EDITING_PAGES.test(location.pathname) || !!document.querySelector("[data-editing]");
    function maybeReloadForCams(cams) {
        if (editing()) return;
        reloadOnce("cams", window.DASHBOARDS_CAMS, cams);
    }
    // The same for what must stay on: an open page gave a freezer its switch
    // for as long as it stood open.
    function maybeReloadForKept(kept) {
        if (editing()) return;
        reloadOnce("kept", window.DASHBOARDS_KEPT, kept);
    }
    // A reload takes what somebody has typed with it: pressing Save loaded
    // Settings again before it could say whether the save had worked (F-182).
    // So these pages say it, under the title (DashPageLine, dashboards-auth.js),
    // and the reader reloads when they have finished. The words go in once
    // nobody has pressed or scrolled for half a second, and the page is
    // scrolled on by the room they take, so that nothing in view moves and
    // nothing is covered. The way to reload is a link: Settings asks before a
    // link takes changes that are not saved, and an iPhone's home-screen app
    // never asks of its own accord.
    const QUIET_MS = 500;
    let _line = null;
    function tellUpdated(build) {
        if (_line || !window.DashPageLine) return;
        // Empty at first, so that a screen reader hears the words arrive.
        _line = document.createElement("div");
        _line.setAttribute("role", "status");
        const above = window.DashPageLine(_line);
        if (!above) return;
        let last = Date.now(), held = false;
        const touched = e => {
            last = Date.now();
            if (e.type !== "scroll") held = e.type === "pointerdown";
        };
        const TOUCHES = ["pointerdown", "pointerup", "pointercancel", "scroll"];
        TOUCHES.forEach(t => window.addEventListener(t, touched, true));
        const wait = setInterval(() => {
            if (held || Date.now() - last < QUIET_MS) return;
            clearInterval(wait);
            TOUCHES.forEach(t => window.removeEventListener(t, touched, true));
            const u = new URL(location.href);
            u.searchParams.set("build", build);       // an address no cache can answer with the old page
            u.hash = "";
            const card = document.createElement("div"), words = document.createElement("p"), again = document.createElement("a");
            card.className = "d-card d-row";
            card.style.cssText = `margin:${above === _line ? "0 0 20px" : "12px 0 0"};min-height:0;padding:4px 4px 4px 20px`;      // no taller than the title it takes the place of
            words.className = "d-txt";
            words.textContent = "Dashboards has been updated. Reload when you have finished.";
            again.className = "d-btn";
            again.setAttribute("href", u.toString());
            again.textContent = "Reload";
            card.append(words, again);
            const was = above.getBoundingClientRect().bottom;
            _line.appendChild(card);
            window.scrollBy(0, above.getBoundingClientRect().bottom - was);
        }, 100);
    }
    function reloadOnce(kind, mine, theirs) {
        if (!mine || !theirs || theirs === mine || _reloadPending) return;
        const key = kind === "build" ? "dash_reload_" + theirs : "dash_reload_" + kind + "_" + theirs;
        let tries = 0;
        try { tries = Number(sessionStorage.getItem(key) || 0); } catch (e) {}
        if (tries >= 2) return;                       // gave it two goes; leave it be
        try { sessionStorage.setItem(key, String(tries + 1)); } catch (e) {}
        _reloadPending = true;
        const go = () => {
            if (tries === 0) { location.reload(); return; }
            const u = new URL(location.href);
            u.searchParams.set(kind, theirs);
            location.replace(u.toString());
        };
        if (!document.hidden) { go(); return; }
        const onShow = () => {
            if (document.hidden) return;
            document.removeEventListener("visibilitychange", onShow);
            go();
        };
        document.addEventListener("visibilitychange", onShow);
    }

    // Wait, then read the stamp once more: has it moved from `ts`?
    const SECOND_LOOK_MS = 2500;
    let _sleep = ms => new Promise(r => setTimeout(r, ms));
    // "unreachable" when the second look itself got no answer (3.98.0).
    let _secondLookNoAnswer = false;
    async function movedOnSecondLook(ts) {
        _secondLookNoAnswer = false;
        // With a time limit, as the first look has: every request of the page
        // waits for this answer.
        const ctrl = new AbortController();
        let timer = 0;
        try {
            await _sleep(SECOND_LOOK_MS);
            timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
            const r = await fetch(STAMP_URL + "?t=" + Date.now(), { cache: "no-store", signal: ctrl.signal });
            if (!r.ok) return false;
            const j = await r.json();
            if (!j || typeof j.ts !== "number" || j.state === "stopping") return false;
            if (j.ts === ts) return false;
            st.lastTs = j.ts; st.lastAdvance = Date.now(); st.lastLookAt = Date.now();
            return true;
        } catch (e) { _secondLookNoAnswer = true; return false; }
        finally { clearTimeout(timer); }
    }

    async function fetchStamp() {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
        try {
            const r = await fetch(STAMP_URL + "?t=" + Date.now(),
                                  { cache: "no-store", signal: ctrl.signal });
            if (r.status === 404) { st.why = ""; st.lastVerdict = "nogate"; return "nogate"; }
            if (!r.ok) return noteDown();          // 5xx = IWS/plugin unwell
            const j = await r.json();
            if (!j || typeof j.ts !== "number") return noteDown();
            if (j.boot && j.boot !== st.boot) {
                if (st.boot) st.bootFlag = true;   // a RE-boot, not first sight
                st.boot = j.boot;
            }
            if (j.build) maybeReloadForBuild(String(j.build));
            if (j.cams) maybeReloadForCams(String(j.cams));
            if (j.kept) maybeReloadForKept(String(j.kept));
            st.rooms = String(j.rooms || "");
            const firstSight = st.lastTs === 0;
            const prevTs = st.lastTs, prevLook = st.lastLookAt || 0, lookAt = Date.now();
            st.lastLookAt = lookAt;
            // Any CHANGE is an advance (v2.95.3), not only an increase: a
            // server clock stepped back after an NTP correction made every
            // new stamp read below the last one, and the gate answered
            // "down" until the clock caught up. A frozen value is still caught.
            if (j.ts !== st.lastTs) {
                st.lastTs = j.ts;
                st.lastAdvance = Date.now();
            }
            if (j.state === "stopping") return noteDown();
            // First sight of a stamp already minutes old is a plugin that died
            // without writing the sentinel (kill -9, force-quit). It used to
            // read "ok" for a full STALE_MS window and let the page fire
            // /message/ calls into a dead host.
            // (Only a ts that IS an epoch can be aged — a synthetic counter is
            // not one, and a plugin cannot write a future stamp either.)
            // Old by THIS device's clock, though, is two things: that, or a
            // tablet whose clock runs five minutes fast, which was then told
            // "the plugin is restarting" on every page load (3.73.13). A
            // second look settles which without trusting either clock: a
            // live writer has moved the stamp on by then.
            if (firstSight && j.ts > 1e9 && (Date.now() / 1000 - j.ts) > 300) {
                return (await movedOnSecondLook(j.ts)) ? noteOk()
                     : noteDown(_secondLookNoAnswer ? "unreachable" : "stopped");
            }
            // Between two looks, the stamp must have kept up with the clock
            // (3.73.13). A page that looks every five or fifteen minutes
            // (Plugs, Savings) used to take ANY change since its last look as
            // "being written now", so a plugin that died a minute after that
            // look read ok. Both differences are durations, each on its own
            // clock, so neither clock need be right. Only for real epoch
            // stamps, and not when the server's clock was stepped back.
            if (!firstSight && prevLook > 0 && prevTs > 1e9 && j.ts > 1e9) {
                const serverGapMs = (j.ts - prevTs) * 1000;
                if (serverGapMs >= 0 && (lookAt - prevLook) - serverGapMs > STALE_MS) return noteDown();
            }
            // A live writer advances ts every ~2 s. A frozen value means the
            // plugin died without writing the sentinel (kill -9, crash).
            if (Date.now() - st.lastAdvance > STALE_MS) return noteDown();
            return noteOk();
        } catch (e) {
            return noteDown("unreachable");        // network error / timeout
        } finally {
            clearTimeout(timer);
        }
    }

    // No stamp fetch is STARTED for a page nobody can see, or one that is
    // leaving. A request the client abandons before reading a byte makes IWS
    // log "internal server error for request .../changed.stamp" — harmless, but
    // it was the estate's most frequent event-log error. `skipped` remembers
    // that we went quiet, so the first look afterwards is treated as a first
    // sight (an old stamp reads down at once; a frozen young one within
    // STALE_MS) instead of judging a long silence as a missed heartbeat.
    let _leaving = false, _skipped = false, _settle = null;
    function quiet() {
        return _leaving || (typeof document !== "undefined" && document.hidden === true);
    }
    // Back in signal (3.98.0): a page that could not reach the house backs
    // off to a minute between looks, so a phone that has just got its
    // connection back could say "can't reach the house" for up to a minute.
    // When the browser says it is online again, or the page comes back on
    // screen, the next check looks at once. Only for "unreachable": a
    // stopping plugin keeps its back-off, which is what protects IWS.
    function lookAgainSoon() {
        if (st.lastVerdict === "down" && st.why === "unreachable") {
            st.backoffUntil = 0;
            st.lastFetchAt = 0;
        }
    }
    if (typeof window.addEventListener === "function") {
        // A press that waits for this look as its page is left goes by the last verdict, or it would never go.
        window.addEventListener("pagehide", () => { _leaving = true; if (_settle) _settle(st.lastVerdict); });
        window.addEventListener("pageshow", () => { _leaving = false; lookAgainSoon(); });
        window.addEventListener("online", lookAgainSoon);
    }
    if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
        document.addEventListener("visibilitychange", () => { if (!document.hidden) lookAgainSoon(); });
    }

    async function check() {
        const now = Date.now();
        if (quiet()) { _skipped = true; return st.lastVerdict; }
        if (_skipped) { _skipped = false; st.lastTs = 0; st.lastAdvance = 0; st.lastFetchAt = 0; }
        // While backing off, answer instantly from the last verdict — no fetch.
        if (st.lastVerdict === "down" && now < st.backoffUntil) return "down";
        // Memoise: many pollers on one page share one stamp fetch per window.
        const windowMs = st.lastVerdict === "nogate" ? NOGATE_RECHECK_MS : FETCH_MS;
        if (now - st.lastFetchAt < windowMs && !st.inflight) return st.lastVerdict;
        if (!st.inflight) {
            st.lastFetchAt = now;
            st.inflight = new Promise(r => { _settle = r; fetchStamp().then(r, () => r(st.lastVerdict)); })
                .finally(() => { st.inflight = _settle = null; });
        }
        return st.inflight;
    }

    window.DashGate = {
        check,
        // True exactly once after the plugin's boot epoch changes — the caller
        // should drop its delta cursor and do a full resync, because the
        // change ledger reset while it was not looking.
        bootChanged() {
            if (!st.bootFlag) return false;
            st.bootFlag = false;
            return true;
        },
        // Why the last verdict was "down": "unreachable" when the house did
        // not answer at all, "stopped" when it answered that the plugin is
        // stopping or has stalled, "" when not down.
        reason() {
            return st.lastVerdict === "down" ? (st.why || "stopped") : "";
        },
        // The same, as words: what is wrong, in a phrase a sentence can carry.
        downWords() {
            return this.reason() === "unreachable"
                ? "the house is not answering: this device may have lost its connection, or the server may be down"
                : "the Dashboards plugin is restarting";
        },
        // The mark of rooms.json as the plugin last wrote it (3.110.0, F-014),
        // or "" when the stamp has none. A page that has read rooms.json
        // compares it with the file's own `sig`, and reads the file again when
        // they differ: a device moved to another room then moves on the page.
        rooms() { return st.rooms; },
        // Test hook: expose internals so the node suite can drive the clock.
        _state: st,
        _setSleep(fn) { _sleep = fn; },
        _constants: { FETCH_MS, STALE_MS, BACKOFF_BASE_MS, BACKOFF_MAX_MS,
                      FETCH_TIMEOUT_MS, NOGATE_RECHECK_MS, SECOND_LOOK_MS }
    };
})();
