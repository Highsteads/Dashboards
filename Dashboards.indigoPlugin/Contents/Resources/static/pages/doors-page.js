/* Filename:    doors-page.js
 * Description: What Night check and Every room ask of the house, and how old
 *              the answers are (3.110.0): the device list, the choice of which
 *              doors count, the list of rooms, and the record of the day, which
 *              is where "Shut since 3:11pm" comes from. Home's own rules for
 *              each, so that the three pages say the same at the same time. The
 *              words are doors-view.js's and home-view.js's; what is drawn is
 *              each page's own (nightcheck.html, every-room.js).
 *
 *              DoorsPage.open({ name, draw, choiceMs, wantsYesterday }) gives
 *              back what is known, and its start() begins the asking. draw()
 *              runs whenever what is known may have changed, and every five
 *              seconds, since ages move and readings stop. It returns true once
 *              it has drawn the house.
 * Author:      CliveS & Claude Opus 5.6
 * Date:        23-12-2026
 * Version:     1.0
 */
(function (root) {
    "use strict";
    const window = root, document = root.document;
    const LIST_MS = 3000, BEAT_MS = 5000;
    const STALE_MS = 30000;               // ten missed polls: the readings have stopped
    const BACK_MS = 5000;                 // shown again: what was said stands so long, until the house answers
    const FRESH_MS = 60000;               // a list older than this is no longer judged by the clock
    const CHOICE_WAIT_MS = 4000;          // until then no door is called open that may not count
    const RESTART_MS = 60000;             // a plugin that starts again answers within a minute
    const ROOMS_AGAIN_S = [3, 10, 30];
    const ROOMS_OLD_MS = 10 * 60000;
    const RECORD_KEPT_MS = 61000;         // the house gives out one drawing-up of the day for a minute
    const NIGHT_KEPT = "dash_night_choice";   // the choice as this browser last read it; Home keeps it

    const gateSays = why => !!(window.DashGate && DashGate.reason && DashGate.reason() === why);
    const esc = s => window.DashUI.esc(s);

    function open(o) {
        const cfg = window.INDIGO_CONFIG || {}, GUEST = !!cfg.guestToken, bootAt = Date.now();
        const h = { devices: null, byId: {}, kept: null, rooms: null, roomsMissed: 0, setup: null, setupError: "", rev: null,
                    when: window.DoorsView.times(), guest: GUEST, bootAt, missed: false };
        let lastGood = 0, fromCache = false, backAt = 0, said = null, tiles = null, looked = false, told = false;

        /* ── drawing ───────────────────────────────────────────────── */
        // Shown again after a while: what was read then stands until the house
        // has answered, five seconds at most ("out of date" for half a second is
        // no news). Nothing is drawn while nobody looks.
        const holding = () => !!said && backAt - lastGood > STALE_MS && Date.now() - backAt < BACK_MS;
        function draw() {
            if ((document.hidden && lastGood) || holding()) return;
            if (DashUI.drawing(o.draw) && !looked) { looked = true; askRecord(); }
        }
        setInterval(draw, BEAT_MS);
        document.addEventListener("visibilitychange", () => {
            if (document.hidden) return;
            if (Date.now() - lastGood > STALE_MS) backAt = Date.now();
            if (!h.rooms || Date.now() - roomsAt > ROOMS_OLD_MS) askRooms();
            draw();
            setTimeout(draw, BACK_MS + 100);
        });

        /* ── which doors count ─────────────────────────────────────── */
        // Null until it is known. Home's rule: for four seconds at most no door
        // is called open that may only be a cupboard's; if the choice cannot be
        // had they all count, and the sentence says so.
        let read = null, askedAt = 0, again = 0;
        // While the plugin starts again its answer is late, not refused.
        const late = nowMs => gateSays("stopped") && nowMs - bootAt < RESTART_MS;
        try {
            const kept = GUEST ? null : JSON.parse(localStorage.getItem(NIGHT_KEPT) || "null");
            if (kept) { h.setup = kept.setup || null; read = true; }
        } catch (_) { /* a private window */ }
        h.took = r => {
            h.setup = (r && r.setup) || null;
            h.setupError = (r && r.error) || "";
            h.rev = r ? r.rev : null;
            read = !!r && !h.setupError;
            if (read) { try { localStorage.setItem(NIGHT_KEPT, JSON.stringify({ setup: h.setup })); } catch (_) { /* the same */ } }
        };
        // True when it came. A miss is asked again here, so not `false`, which
        // would have DashUI.poll do it as well.
        h.askChoice = async () => {
            if (GUEST) return null;
            clearTimeout(again);
            askedAt = askedAt || Date.now();
            try {
                h.took(await DashUI.message("nightCheck", {}));
                draw();
                return true;
            } catch (_) {
                if (read) return null;                  // the choice read before still stands
                if (late(Date.now())) {
                    askedAt = Date.now();
                    again = setTimeout(h.askChoice, 2000);
                    return null;
                }
                read = false;
                again = setTimeout(h.askChoice, 15000);
                draw();
                return null;
            }
        };
        h.choiceRead = () => read === true;
        function choice(nowMs) {
            if (GUEST) return { guest: true };
            const asking = read === null && (late(nowMs) || nowMs - (askedAt || nowMs) < CHOICE_WAIT_MS);
            return { asking, unread: !asking && !read, setup: asking ? { openings: [], locks: [], garages: [] } : h.setup };
        }

        /* ── the list of rooms ─────────────────────────────────────── */
        let roomsAt = 0, roomsTimer = 0;
        async function askRooms() {
            clearTimeout(roomsTimer);
            roomsAt = Date.now();
            try {
                const r = await fetch("rooms.json?t=" + roomsAt, { cache: "no-store", signal: DashUI.giveUp(8000) });
                if (r.ok) { h.rooms = await r.json(); h.roomsMissed = 0; tiles = null; draw(); return; }
            } catch (_) { /* counted below */ }
            if (h.rooms) return;                        // the list read before still stands
            roomsTimer = setTimeout(askRooms, ROOMS_AGAIN_S[Math.min(h.roomsMissed, ROOMS_AGAIN_S.length - 1)] * 1000);
            h.roomsMissed++;
            draw();
        }
        // A device moved to another room moves here too: the plugin says by a
        // mark that it has written the list anew (F-014).
        function sameRooms() {
            const mark = window.DashGate && DashGate.rooms ? DashGate.rooms() : "";
            if (h.rooms && Date.now() - roomsAt > (mark && mark !== h.rooms.sig ? 10000 : ROOMS_OLD_MS)) askRooms();
        }

        /* ── the record of the day ─────────────────────────────────── */
        // Asked once the page is drawn, and again when so long has passed unseen
        // that a door may have been used meanwhile. Never in the beat: the house
        // reads its whole history of the day for it.
        let recording = false, tries = 0, firstList = 0, twice = false;
        async function askRecord() {
            if (GUEST || recording || document.hidden) return;
            recording = true;
            const day = n => DashUI.message("timelineDay", { date: window.DoorsView.dayBefore(Date.now(), n) }, { pendingMs: 20000 });
            try {
                const days = [await day(0)];
                h.when.days(days, Date.now());
                draw();
                if (o.wantsYesterday && o.wantsYesterday()) {
                    days.push(await day(1));
                    h.when.days(days, Date.now());
                    draw();
                }
                tries = 0;
                // Drawn up before this page first looked, for another page: what
                // happened between the two is in neither, so once more.
                if (!twice && Number(days[0] && days[0].builtAt) * 1000 < firstList - 3000) { twice = true; setTimeout(askRecord, RECORD_KEPT_MS); }
            } catch (_) {
                // No record, or a house too busy to give it: no times are said.
                if (++tries < 3) setTimeout(askRecord, RECORD_KEPT_MS);
            }
            recording = false;
        }

        /* ── the devices ───────────────────────────────────────────── */
        const alive = DashUI.liveness({ staleAfterMs: STALE_MS });
        // The list the last page in this tab left (kept) is drawn from until the
        // house has answered, and goes then.
        function take(list) {
            if (list.kept && h.devices) return;
            h[list.kept ? "kept" : "devices"] = list;
            if (!list.kept) h.kept = null;
            h.byId = {};
            list.forEach(d => { h.byId[d.id] = d; });
        }
        h.start = () => {
            const indigo = new IndigoAPI(), auth = DashUI.authStrikes();
            indigo.onAuthFailure(auth.fail);
            DashTile.bind(indigo, draw);
            indigo.observeAll(list => { take(list); draw(); }, LIST_MS, e => {
                h.missed = true;
                if (h.devices && e && e.fromCache) fromCache = true;        // the plugin has stopped, and says so
                if (!h.devices || fromCache) draw();
            }, list => {
                const now = Date.now(), back = fromCache || h.missed || now - lastGood > STALE_MS;
                auth.ok();
                fromCache = h.missed = false;
                lastGood = now;
                take(list);
                if (!firstList) firstList = now;
                if (!h.when.look(list, now)) { firstList = now; twice = false; askRecord(); }
                alive.mark();
                sameRooms();
                if (back && looked) draw();             // a list like the one before the gap is not handed on
            });
            askRooms();
            if (!GUEST) { askedAt = Date.now(); DashUI.poll(h.askChoice, o.choiceMs || 5 * 60000); }
        };

        h.draw = draw;                                  // for a page that has asked something of its own

        /* ── what is made of it ────────────────────────────────────── */
        h.lastGood = () => lastGood;
        // Judged as it was read: hours later, by the clock, every sensor in it
        // would seem to have gone silent.
        h.judgedAt = () => (h.kept ? h.kept.readAt : lastGood && Date.now() - lastGood > STALE_MS ? lastGood : Date.now());
        h.fresh = () => Date.now() - lastGood <= FRESH_MS;
        h.roomList = () => {
            if (!h.rooms) return [];
            const opts = { nowMs: h.judgedAt(), notRoomTemp: cfg.notRoomTemp || [] };
            if (h.kept) {
                const k = window.HomeView.unopened(h.kept, h.rooms);
                return window.HomeView.rooms(k.devices, k.roomsJson, opts);
            }
            if (h.devices && (!tiles || h.fresh())) tiles = window.HomeView.rooms(h.devices, h.rooms, Object.assign(opts, { setup: choice(Date.now()).setup }));
            return tiles || [];
        };
        /* Home's own sentence for the same readings. parts: { weather }. */
        h.answer = (rooms, parts) => {
            const nowMs = Date.now();
            const a = window.HomeView.answer(Object.assign({ devices: h.devices, lastGoodMs: lastGood, fromCache, lastVerdict: said && said.verdict,
                    openedMs: Math.max(bootAt, backAt), down: gateSays("unreachable"), restarting: gateSays("stopped"), nowMs }, choice(nowMs)),
                Object.assign({ siteName: cfg.siteName || "Home", rooms, weather: null, devices: h.devices || [], roomsJson: h.rooms }, parts));
            if (a.kind !== "waiting") said = a;
            return a;
        };
        // Once the readings have stopped, a heading says when they were read.
        h.then = a => (a.kind === "stopped" && lastGood ? " " + window.HomeView.atWords(lastGood, Date.now()) : "");

        /* The sentence at the top and the line under it, as Home draws them.
           Without a reading the two grey bars stay; after two seconds the page
           says that it is asking, and after a miss why nothing comes. The place
           is kept as high as it was on the last visit, so that nothing jumps. */
        h.say = a => {
            const title = document.getElementById("ans-title"), line = document.getElementById("ans-line"), box = title.parentNode;
            const none = !a || a.kind === "waiting";
            if (!none) {
                DashUI.draw(title, esc(a.title));
                DashUI.draw(line, a.line.map(s => (s.b ? `<b>${esc(s.t)}</b>` : esc(s.t))).join(""));
            } else if (!h.devices && (h.missed || gateSays("stopped") || gateSays("unreachable"))) {
                const words = /^(.*?\.)\s*(.*)$/.exec(DashUI.noReadingWords());
                DashUI.draw(title, esc(words[1]));
                DashUI.draw(line, esc(words[2]));
            } else {
                if (h.kept) DashUI.draw(title, "Checking the doors and windows.");
                if (h.kept || Date.now() - bootAt > 2000) DashUI.draw(line, "Asking the house");
            }
            const key = window.innerWidth + ":", name = "dash_answer_height" + o.name;
            try {
                const kept = localStorage.getItem(name) || "";
                if (none) box.style.minHeight = kept.startsWith(key) ? parseInt(kept.slice(key.length), 10) + "px" : "";
                else {
                    if (!told) DashUI.steady(box, true);        // the last visit's place has done its work
                    DashUI.steady(box);
                }
                told = !none;
                if (told && h.fresh() && kept !== key + box.offsetHeight) localStorage.setItem(name, key + box.offsetHeight);
            } catch (_) { /* a private window */ }
        };
        setTimeout(draw, 2100);
        return h;
    }

    root.DoorsPage = { open };
})(window);
