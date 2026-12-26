// Filename:    dashboard.js
// Description: Shared IndigoAPI client for every Dashboards page. Replaces
//              the per-page inline copies (v1.22.0) and adds delta-aware
//              device fetching: a module-level cache plus the plugin's
//              changedSince endpoint mean each poll refetches only the
//              devices that actually changed, so pages can poll fast.
// Author:      CliveS & Claude Fable 5
// Date:        11-06-2026
// Version:     1.0
//
// Load order on every page: config.js → dashboards-auth.js →
// dashboards-gate.js → dashboard.js. The gate is optional (pages without it
// behave as before); when present, getDevices() consults DashGate.check()
// before touching /message/ — a request in flight there when the plugin
// host stops wedges the whole IWS event loop for ~5 min (v2.70.0).
//
// How the delta cycle works (3.110.0, F-190):
//   1. getDevices() asks POST /message/.../changedSince/ {since: T, v: 2, of: C}
//      (T = the server clock of the previous reply, C = the name of the
//      plugin's copy of the list that it came from).
//   2. The plugin answers with what changed: {v: 2, now, of, n, patch, whole,
//      deleted}, or with the whole list ("all", devices) when it does not
//      know C and T. A long answer comes packed, under "z". Clocks and signal
//      strengths come once a minute (device_list.py).
//   3. _putIntoList() puts that into the module-level cache. n is how many devices
//      the plugin has: a list that does not add up is asked for whole.
//   4. A safety full refresh happens every 15 minutes regardless.
// The older way is still here, for a browser that cannot unpack an answer
// (Safari before 16.4) and for when the plugin cannot vouch for its copy:
// {now, changed: [ids], deleted: [ids]} or {now, full: true}, and the page
// reads each changed device, or the whole list, for itself.
//
// The last list is kept in the tab (3.110.0, F-189), so that the next page
// asks only for what changed since, and draws from it while it waits: see
// "The list the tab keeps" below.
//
// The pages ship inside the plugin, so the endpoint is always there: a 404
// is treated as the outage it would be, not as an older plugin (v3.26.0).

// What DashGate's "down" means, in words (3.98.0). A phone that has lost its
// signal is not looking at a restarting plugin, and used to be told it was.
// Given `lower`, the words come as they are, for use mid-sentence; without
// it the first letter is a capital, for a message on its own.
function _gateDownWords(lower) {
    const g = window.DashGate;
    const w = g && typeof g.downWords === "function" ? g.downWords()
            : "the Dashboards plugin is restarting";
    return lower ? w : w.charAt(0).toUpperCase() + w.slice(1);
}

class IndigoAPIError extends Error {
    constructor(msg, status) { super(msg); this.name = "IndigoAPIError"; this.status = status; }
}

// Module-level device cache shared by every IndigoAPI instance on the page.
const _INDIGO_STORE = {
    devices:  null,   // Map id -> device object
    sinceTs:  0,      // server clock from the last changedSince reply
    of:       "",     // the plugin's copy it came from; "" when this page read it for itself
    doors:    [],     // the devices that are a door, a window or a lock, as far as anybody can tell
    at:       0,      // Date.now() of the last answer that put it right
    cannotUnpack: false,    // a packed answer would not open: this page goes the older way
    lastFull: 0,      // Date.now() of the last full list fetch
    // Bumped whenever the cached list changes: a full fetch, a device set
    // or a device deleted. observeAll re-renders when it differs from the
    // generation it last drew, instead of serialising the whole list (685 kB
    // here) every tick to find out. It lives on the SHARED store because
    // another IndigoAPI's delta cycle (DashAction.selfPoll, the hub's own)
    // can absorb a change first; a per-call "changed" flag would lose it.
    gen:      0
};
const _FULL_REFRESH_MS = 300000;   // safety full resync every 5 min, where the page reads each device itself
const _WHOLE_MS = 900000;          // and every 15 where the plugin sends the changes
// The plugin may answer "in a moment": it had nobody to read the list for, and
// is reading it now (cold, some 0.2 s); or a change is being read at this very
// instant (soon), and a page that asked because of a press wants to have it.
const _COLD_MS = 200, _COLD_TRIES = 25, _SOON_MS = 80, _SOON_TRIES = 2;
const _FETCH_TIMEOUT_MS = 10000;   // per-request cap — a hung socket must not hold a slot for the OS's minutes-long default
// How long to keep asking a handler that says its answer is still being
// built, and how often. The 30-day chart takes about six seconds to
// build the first time (measured 18-09-2026), so the ceiling has to
// clear that comfortably or the page gives up before the data lands.
const _PENDING_POLL_MS    = 400;
const _PENDING_TIMEOUT_MS = 30000;
const _DELTA_PATH = "/message/com.clives.indigoplugin.dashboards/changedSince/";

const _pauseFor = ms => new Promise(res => setTimeout(res, ms));

// A long answer comes as gzip in base64: the web server packs nothing itself.
const _CAN_UNPACK = typeof DecompressionStream === "function" && typeof Blob === "function"
    && typeof Response === "function" && typeof atob === "function";
function _unpackReply(z) {
    const bytes = Uint8Array.from(atob(z), c => c.charCodeAt(0));
    return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"))).json();
}

// Puts an answer into the list. A device is replaced, never changed, so a page
// may keep the one it drew. False when it does not add up: then the next ask
// is for the whole list.
function _putIntoList(r) {
    const s = _INDIGO_STORE;
    if (r.all) { s.devices = new Map(); s.lastFull = Date.now(); }
    else if (!s.devices && s.kept) { Object.assign(s, s.kept); s.gen++; }   // the tab's list is this page's now
    s.kept = null;
    if (!s.devices) { s.sinceTs = 0; s.of = ""; return false; }
    let fits = true;
    (r.deleted || []).forEach(id => s.devices.delete(id));
    [...(r.devices || []), ...(r.whole || [])].forEach(d => s.devices.set(d.id, d));
    (r.patch || []).forEach(p => {
        const old = s.devices.get(p.id);
        if (!old) { fits = false; return; }
        const d = { ...old, ...p.top };
        (p.gone || []).forEach(k => { delete d[k]; });
        if (p.states || p.goneStates) {
            d.states = { ...old.states, ...p.states };
            (p.goneStates || []).forEach(k => { delete d.states[k]; });
        }
        s.devices.set(p.id, d);
    });
    if (r.all || r.whole || r.patch || r.deleted) s.gen++;
    if (r.doors) s.doors = r.doors;
    fits = fits && s.devices.size === r.n;
    s.sinceTs = fits ? r.now : 0;
    s.of = fits ? r.of : "";
    if (fits) s.at = Date.now();
    return fits;
}

// ── The list the tab keeps (3.110.0, F-189) ─────────────────────────────
// A page leaves its last list in the tab's own storage. The next one draws
// from it while it waits for the house, with its age said by the frame
// ("Live, 7:54am", and "Checking" when it is more than a minute old), and
// asks only for what changed since.
//   - Such a list says so: list.kept is true and list.readAt is when it was
//     read. Its doors, windows and locks have no reading and are marked
//     `checking`: nobody has looked at them since.
//   - It is thrown away when the day, the key or the guest, or the plugin's
//     version is another; and when the key is refused or taken off.
//   - Only a list from the plugin's copy is kept: that has no settings and
//     no secrets in it, and says which devices are doors.
const _Kept = {
    ITEM: "dash_list",
    HEAD_START_MS: 80,      // the house often answers within this: then nothing is drawn twice
    LATE_MS: 10000,         // on the screen this long with no answer: the frame says it is out of date
    LIVE_MS: 60000,         // older than this it is not called live: a page such as Cost, which reads no list, came between
    // Night check is nothing but a verdict on the doors, and the floor plan names
    // every sensor without a reading as one that has failed: a fresh list or none.
    FRESH_ONLY: /\/(nightcheck|floorplan)(\.html)?$/,

    // Whose list it is: a short mark made from the key, from which the key cannot be had.
    mark(text) {
        let a = 0xdeadbeef, b = 0x41c6ce57;
        for (let i = 0; i < text.length; i++) {
            a = Math.imul(a ^ text.charCodeAt(i), 2654435761);
            b = Math.imul(b ^ text.charCodeAt(i), 1597334677);
        }
        return ((a ^ (a >>> 16)) >>> 0).toString(36) + ((b ^ (b >>> 13)) >>> 0).toString(36);
    },
    houseDay(ms) {
        const ui = window.DashUI;
        return ui && ui.serverNow ? ui.serverNow(ms).ymd : "";
    },
    drop() {
        _INDIGO_STORE.kept = null;
        _INDIGO_STORE.who = "";             // nor this page's own, until the next answer
        try { sessionStorage.removeItem(this.ITEM); } catch (e) { /* no storage */ }
    },
    // Does this browser still hold the key that the list came with? "Reset
    // connection", a setup link and a guest's pairing change it under a page,
    // which goes on with the one it had.
    held(who) {
        try {
            const key = (IndigoAPI.getStoredConfig() || {}).apiKey, guest = localStorage.getItem("dash_guest");
            return (!!key && this.mark("key:" + key) === who) || (!!guest && this.mark("guest:" + guest) === who);
        } catch (e) { return false; }
    },
    keep() {
        const s = _INDIGO_STORE;
        if (s.who && !this.held(s.who)) { this.drop(); return; }
        const day = s.at ? this.houseDay(s.at) : "";
        if (!s.devices || !s.of || !s.who || !day || s.keptAt === s.at) return;
        s.keptAt = s.at;
        try {
            sessionStorage.setItem(this.ITEM, JSON.stringify({
                v: 1, build: window.DASHBOARDS_BUILD || "", who: s.who, day,
                at: s.at, full: s.lastFull, since: s.sinceTs, of: s.of, doors: s.doors,
                devices: Array.from(s.devices.values()) }));
        } catch (e) { this.drop(); }        // no room for it
    },
    // Read once a page, at the first ask. null: there is none, or it is not for this page.
    forWho(who) {
        const s = _INDIGO_STORE;
        if (s.kept !== undefined) return s.kept;
        s.kept = null;
        let k = null;
        try { k = JSON.parse(sessionStorage.getItem(this.ITEM) || "null"); } catch (e) { k = null; }
        if (!k) return null;
        const ok = k.v === 1 && k.who === who && k.build === (window.DASHBOARDS_BUILD || "") && k.of
            && k.day && k.day === this.houseDay(Date.now()) && k.at <= Date.now() && Array.isArray(k.devices);
        if (!ok) { this.drop(); return null; }
        s.kept = { devices: new Map(k.devices.map(d => [d.id, d])), doors: k.doors || [],
                   sinceTs: k.since, of: k.of, at: k.at, lastFull: k.full };
        return s.kept;
    },
    // A door as a page may have it before the house has answered: no reading.
    unanswered(d) {
        const out = { ...d, checking: true, states: {} };
        Object.keys(d.states || {}).forEach(k => { out.states[k] = null; });
        ["onState", "sensorValue", "displayStateValRaw", "displayStateValUi"].forEach(k => {
            if (k in out) out[k] = null;
        });
        return out;
    }
};
if (window.addEventListener) {
    window.addEventListener("pagehide", () => _Kept.keep());
    // A phone may end a page in the background without a word.
    document.addEventListener("visibilitychange", () => { if (document.hidden) _Kept.keep(); });
}

class IndigoAPI {
    constructor(config) {
        const c = config || window.INDIGO_CONFIG || IndigoAPI.getStoredConfig();
        if (!c) throw new IndigoAPIError("Not configured", 0);
        this._base = ""; // same-origin: Indigo /v2/api lacks CORS preflight, so always use page origin
        this._key = c.apiKey;
        // Guest mode (v2.1.0): no API key, reads go via the :8177 proxy with
        // the guest token, commands are politely refused client-side (and
        // would fail server-side anyway — a guest holds no IWS credential).
        this._guest = (!c.apiKey && c.guestToken) ? c.guestToken : "";
        this._guestBase = location.protocol + "//" + location.hostname + ":8177";
        this._errH = []; this._authH = [];
    }
    // A device whose name says NOT USED, such as the spare second channel of
    // a double wall switch, is on no page (3.84.0). Same rule as the plugin's
    // dash_common.is_not_used.
    static isNotUsed(d) { return /\bnot\s+used\b/i.test(String((d && d.name) || "")); }
        static isConfigured() {
        const c = window.INDIGO_CONFIG || IndigoAPI.getStoredConfig();
        return !!(c && c.baseURL && (c.apiKey || c.guestToken));
    }
    static getStoredConfig() {
        try { return JSON.parse(localStorage.getItem("indigo_config") || "null"); }
        catch { return null; }
    }
    static saveConfig(cfg) { localStorage.setItem("indigo_config", JSON.stringify(cfg)); _Kept.drop(); }
    static clearConfig() { localStorage.removeItem("indigo_config"); _Kept.drop(); }
    onError(fn) { this._errH.push(fn); }
    onAuthFailure(fn) { this._authH.push(fn); }
    async _fetch(path, opts = {}, pendingUntil = 0) {
        // A handler that moved its slow work onto a worker (plugin 3.18.0
        // onwards) answers 503 + {"pending": true} while that work runs, so
        // the FIRST ask for a cold chart lands on pending. Retrying here
        // rather than in each caller means every /message/ call this class
        // makes gets the behaviour, including ones added later.
        if (!pendingUntil) pendingUntil = Date.now() + _PENDING_TIMEOUT_MS;
        // The liveness gate, ONCE, for every /message/ call made through this
        // class (v2.95.3). Graphs (historyQuery) went ungated because only
        // getDevices consulted DashGate; a /message/ request landing on a
        // restarting plugin wedges the whole IWS loop for ~5 minutes.
        if (window.DashGate && path.startsWith("/message/")
                && await window.DashGate.check() === "down") {
            const err = new IndigoAPIError(_gateDownWords(), 0);
            this._errH.forEach(h => h(err)); throw err;
        }
        const headers = { Authorization: "Bearer " + this._key, Accept: "application/json", ...(opts.headers || {}) };
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs || _FETCH_TIMEOUT_MS);
        try {
            let r;
            try { r = await fetch(this._base + path, { ...opts, headers, signal: ctrl.signal }); }
            catch (e) {
                const err = new IndigoAPIError("Network error: " + e.message, 0);
                this._errH.forEach(h => h(err)); throw err;
            }
            if (r.status === 401 || r.status === 403) {
                const err = new IndigoAPIError("Auth failed", r.status);
                // Carry the plugin's reply, so an auth handler can tell a
                // wrong key from the server refusing the reflector (403,
                // reason "reflector_blocked") — which is not a bad key.
                let body = null;
                try { body = await r.clone().json(); } catch (e) { body = null; }
                err.body = body;
                err.reason = (body && typeof body === "object" && body.reason) || "";
                if (!err.reason) _Kept.drop();
                this._authH.forEach(h => h(err)); throw err;
            }
            if (r.status === 503) {
                let pb = null;
                try { pb = await r.clone().json(); } catch (e) { pb = null; }
                if (pb && pb.pending && Date.now() < pendingUntil) {
                    clearTimeout(timer);
                    await new Promise(res => setTimeout(res, _PENDING_POLL_MS));
                    return this._fetch(path, opts, pendingUntil);
                }
            }
            if (!r.ok) {
                const err = new IndigoAPIError("HTTP " + r.status, r.status);
                // The plugin's own reason, for a page that can use it: a chart
                // with no SQL Logger behind it. The message stays the bare
                // status, which the pages know for an answer without words.
                try { err.body = await r.clone().json(); } catch (e) { err.body = null; }
                this._errH.forEach(h => h(err)); throw err;
            }
            const ct = r.headers.get("Content-Type") || "";
            return ct.includes("json") ? await r.json() : null;
        } finally {
            clearTimeout(timer);
        }
    }
    async _guestFetch(path) {
        // Same timeout as _fetch (v2.95.3): one hung socket used to latch
        // observeAll's busy flag for ever, and the guest tablet froze silently.
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), _FETCH_TIMEOUT_MS);
        let r, body = null;
        try {
            r = await fetch(this._guestBase + path, {
                headers: { "X-Guest-Token": this._guest }, signal: ctrl.signal
            });
            // The reason, as _fetch keeps it, and inside the same time limit.
            if (!r.ok) body = await r.json().catch(() => null);
        } catch (e) {
            const err = new IndigoAPIError("Network error: " + e.message, 0);
            this._errH.forEach(h => h(err)); throw err;
        } finally {
            clearTimeout(timer);
        }
        if (r.status === 401 || r.status === 403) {
            const err = new IndigoAPIError("Guest auth failed", r.status);
            _Kept.drop();
            this._authH.forEach(h => h(err)); throw err;
        }
        if (!r.ok) {
            const err = new IndigoAPIError("HTTP " + r.status, r.status);
            err.body = body; throw err;
        }
        return r.json();
    }

    // Guest block + per-tile PIN speed bump, shared by every path that
    // COMMANDS a device. Factored out in v2.94.0 so applyColour() below goes
    // through exactly the same gate as _cmd — a second command path that
    // quietly skipped the PIN would be a hole, and a silent one.
    async _gate(objectId) {
        return this.gateAny([objectId]);
    }

    // The same gate for a command that acts on SEVERAL devices at once
    // (3.46.0): the Heating page's boost and force buttons went straight to
    // the plugin and skipped the PIN every radiator's own buttons asked for.
    // Asks once per session if ANY of `ids` is on the PIN list.
    async gateAny(ids) {
        if (this._guest) {
            alert("This device has read-only guest access — controls are disabled.");
            throw new IndigoAPIError("Guest access is read-only", 403);
        }
        // Per-tile PIN speed bump (v2.1.0): a paired device must enter the
        // control PIN once per session before commanding a protected device.
        // A scene that works one of them asks as well (3.116.0). An action
        // group's number is never a device's, so one list can hold both.
        const conf = window.INDIGO_CONFIG || {}, pinIds = (conf.pinRequired || []).concat(conf.pinActions || []);
        const guarded = (ids || []).some(id => pinIds.includes(id));
        if (guarded && !sessionStorage.getItem("dash_pin_ok")) {
            const pin = prompt("This control is PIN-protected. Enter the control PIN:");
            if (pin == null) throw new IndigoAPIError("PIN entry cancelled", 0);
            const res = await this._fetch(
                "/message/com.clives.indigoplugin.dashboards/verifyPin/", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ pin })
                });
            if (!res || !res.valid) {
                alert("Incorrect PIN.");
                throw new IndigoAPIError("Incorrect PIN", 0);
            }
            sessionStorage.setItem("dash_pin_ok", "1");
        }
    }

    /* One request for a whole colour change (v2.94.0). The page used to fire
       turnOn, setBrightness and setColorLevels itself, in that order, each in
       an empty catch — so a phone locking or losing signal part-way left the
       lamp half-set with nothing said. The plugin now runs the sequence and
       reports each step, so a failure is a thrown error here rather than a
       silence. Pass either {preset:"warm"} or explicit level keys. */
    // Whose device this is (3.100.0): goes with a command, never with a read.
    _sender() { return window.DashDevice ? window.DashDevice.headers() : {}; }

    async applyColour(objectId, payload) {
        await this._gate(objectId);
        const res = await this._fetch(
            "/message/com.clives.indigoplugin.dashboards/applyColour/", {
                method: "POST",
                keepalive: true,        // as a command is sent
                headers: { "Content-Type": "application/json", ...this._sender() },
                body: JSON.stringify(Object.assign({ deviceId: objectId }, payload || {}))
            });
        if (!res || res.ok !== true) {
            const bad = (res && res.steps || []).filter(st => !st.ok).map(st => st.step);
            throw new IndigoAPIError(
                (res && res.error) || (bad.length ? bad.join(", ") + " failed" : "colour command failed"), 0);
        }
        return res;
    }

    async _cmd(message, objectId, parameters) {
        await this._gate(objectId);
        const body = { message, objectId };
        if (parameters) body.parameters = parameters;
        return this._fetch("/v2/api/command", {
            method: "POST",
            keepalive: true,        // sent as the page is left, it still goes (F-129)
            headers: { "Content-Type": "application/json", ...this._sender() },
            body: JSON.stringify(body)
        });
    }

    // ── Delta-aware device list ─────────────────────────────────────────
    _who() { return _Kept.mark((this._guest ? "guest:" : "key:") + (this._guest || this._key || "")); }

    // What has changed since this page has its list: since the last answer, or
    // on a page's first ask since the list the tab kept.
    async _askChanged() {
        const s = _INDIGO_STORE;
        const v2 = _CAN_UNPACK && !s.cannotUnpack;
        const from = s.devices ? s : (v2 && _Kept.forWho(this._who())) || s;
        const overdue = s.devices && s.of && Date.now() - s.lastFull > _WHOLE_MS;
        const ask = { since: overdue ? 0 : from.sinceTs };
        if (v2) { ask.v = 2; ask.of = overdue ? "" : from.of || ""; }
        for (let n = 0; ; n++) {
            const r = this._guest
                ? await this._guestFetch("/guest/changedSince?since=" + encodeURIComponent(ask.since)
                                         + (v2 ? "&v=2&of=" + encodeURIComponent(ask.of) : ""))
                : await this._fetch(_DELTA_PATH, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(ask)
                });
            if (r && r.cold && n < _COLD_TRIES) { await _pauseFor(_COLD_MS); continue; }
            if (!r || !r.z) return r;
            try { return Object.assign(r, await _unpackReply(r.z)); }
            catch (e) { s.cannotUnpack = true; s.sinceTs = 0; s.of = ""; s.kept = null; return this._askChanged(); }
        }
    }
    // What rides on the answer besides the devices.
    _heard(resp) {
        // The server saw this poll arrive through the reflector (v2.96.1):
        // tell DashUI.linkClass so every page slows its pictures down, even
        // where the address bar shows a name the classifier does not know.
        if (resp && resp.via === "reflector") window.__DASH_VIA = "reflector";
        // 3.74.0: when each open window and door was opened, which only the
        // plugin knows. It rides on this reply, so it costs no request.
        if (resp && resp.ok && resp.openSince && window.DashUI && window.DashUI.noteOpenSince) {
            window.DashUI.noteOpenSince(resp.openSince, resp.now);
        }
    }

    // `now` is the server clock the changedSince reply carried. It MUST be
    // recorded here as well as on the delta path: the cursor starts at 0, the
    // server answers `since <= 0` with {full:true}, and getDevices() returns
    // this function's result early — so without seeding the cursor here it
    // could never leave 0, every poll asked with since=0, every reply said
    // "full", and the delta system built in v1.22.0 never once engaged.
    // Measured before the fix: 685 kB of device list every 3 s per open page
    // where the delta reply is 498 bytes.
    async _fullDeviceFetch(now) {
        const all = this._guest
            ? await this._guestFetch("/guest/devices")
            : await this._fetch("/v2/api/indigo.devices");
        // A reply that is not a list is a failed read, never a house with no
        // devices (review 16-12-2026): the pages must say they cannot read it.
        if (!Array.isArray(all)) throw new IndigoAPIError("The device list did not arrive", 0);
        // A device named NOT USED is on no page (3.84.0).
        const list = all.filter(d => !IndigoAPI.isNotUsed(d));
        _INDIGO_STORE.devices  = new Map(list.map(d => [d.id, d]));
        _INDIGO_STORE.of       = "";       // its own reading, with every setting in it: not one to keep,
        _Kept.drop();                       // and newer than the one the tab has
        _INDIGO_STORE.lastFull = Date.now();
        _INDIGO_STORE.gen++;
        // Fall back to the local clock only when the server did not give us
        // one (endpoint unreachable). A local clock is a slightly wrong cursor
        // but a far better starting point than 0, which pins us to full
        // fetches for ever.
        if (now) _INDIGO_STORE.sinceTs = now;
        else if (!_INDIGO_STORE.sinceTs) _INDIGO_STORE.sinceTs = Date.now() / 1000;
        return list;
    }
    async getDevices() {
        // Coalesce (v2.95.3): observeAll and DashAction.selfPoll each own an
        // IndigoAPI but share _INDIGO_STORE, and two overlapping delta cycles
        // could store an older per-device read over a newer one and then
        // advance the cursor past it. One cycle in flight at a time.
        const s = _INDIGO_STORE;
        if (s.inflight) return s.inflight;
        s.inflight = this._getDevicesInner();
        try { return await s.inflight; } finally { s.inflight = null; }
    }
    async _getDevicesInner() {
        const s = _INDIGO_STORE;
        // v2.70.0 liveness gate: while the plugin is stopping/stopped, a
        // /message/ call can wedge the whole IWS event loop for ~5 min — so
        // don't make one. Serve the cache and recover on a later tick. On a
        // boot-epoch change the server's change ledger has reset, so drop the
        // cursor: the next changedSince answers {full:true} and we resync.
        if (window.DashGate) {
            const verdict = await window.DashGate.check();
            if (verdict === "down") {
                if (s.devices) {
                    // Served from cache while the plugin is down. Flagged so a
                    // page does not advance its "Updated" clock on it (v2.95.3).
                    const cached = Array.from(s.devices.values());
                    cached.fromCache = true;
                    return cached;
                }
                throw new IndigoAPIError(_gateDownWords(), 0);
            }
            if (window.DashGate.bootChanged()) s.sinceTs = 0;
        }
        // An outage (network error, timeout, 5xx, auth) is thrown on rather
        // than answered with a 685 kB full fetch every 3 s from every open
        // tab. The "older plugin" 404/405 fallback went in v3.26.0: the
        // pages ship inside the plugin, so the endpoint is always there.
        let resp = await this._askChanged();
        this._heard(resp);
        for (let n = 0; resp && resp.ok && resp.v === 2; n++) {
            if (_putIntoList(resp)) {
                s.who = this._who();
                if (!resp.soon || n >= _SOON_TRIES) return Array.from(s.devices.values());
                await _pauseFor(_SOON_MS);
            } else if (n > _SOON_TRIES) {
                throw new IndigoAPIError("The device list did not arrive", 0);
            }
            resp = await this._askChanged();
            this._heard(resp);
        }
        // From here on the older way: the page reads the devices for itself. The
        // two never mix, so a list that came from the plugin's copy is read again.
        const mustFull = !resp || !resp.ok || resp.full || !s.devices || s.of
            || (Date.now() - s.lastFull > _FULL_REFRESH_MS);
        if (mustFull) return this._fullDeviceFetch(resp && resp.ok ? resp.now : 0);

        (resp.deleted || []).forEach(id => { if (s.devices.delete(id)) s.gen++; });
        // Advance the delta cursor only AFTER every changed device is refetched
        // successfully. If a getDevice drops (transient error), leave sinceTs at
        // the old value so the next poll re-requests the same window — otherwise
        // that device silently stays stale in the cache until the 5-min full
        // resync (v2.37.0 fix: the cursor advance used to run before the refetch).
        const ids = resp.changed || [];
        let allOk = true;
        if (ids.length) {
            const fetched = await Promise.all(
                ids.map(id => this.getDevice(id).catch(() => null)));
            fetched.forEach((d, i) => {
                if (d && IndigoAPI.isNotUsed(d)) { if (s.devices.delete(d.id)) s.gen++; }
                else if (d) { s.devices.set(d.id, d); s.gen++; }
                else allOk = false;   // this id will reappear next window
            });
        }
        if (allOk && resp.ok) s.sinceTs = resp.now || 0;
        const list = Array.from(s.devices.values());
        // A device that could not be read again is still in this list, with
        // the states it had before. The list says so (3.73.12), because a
        // page that stamped "Updated" on it was vouching for a reading it
        // did not have. One missed read is asked for again on the next poll.
        if (!allOk) list.incomplete = true;
        return list;
    }

    /* The list the tab kept, for a page to draw while it waits, or null. It is
       marked: list.kept, list.readAt, and `checking` on a door, a window or a
       lock. Only a page whose frame can say its age gets one. */
    keptDevices() {
        const s = _INDIGO_STORE;
        const framed = document.getElementById && document.getElementById("dash-nav");
        if (s.devices || !framed || !_CAN_UNPACK || _Kept.FRESH_ONLY.test(location.pathname)) return null;
        const k = _Kept.forWho(this._who());
        if (!k) return null;
        const doors = new Set(k.doors);
        const list = Array.from(k.devices.values(), d => doors.has(d.id) ? _Kept.unanswered(d) : d);
        list.kept = true;
        list.readAt = k.at;
        return list;
    }
    /* Draws from it, once, when the house has not answered within a moment, and
       has the frame say its age. observeAll does this by itself. A page with a
       beat of its own calls it before its first ask, and then over() when an
       answer is in and missed(e) when none came. */
    firstFromKept(draw) {
        const kept = this.keptDevices();
        // `at`: when it was read, while it is what the page shows.
        let at = 0, misses = 0, timer = 0, late = false, again = false;
        const say = () => {
            const nav = window.DashNav, g = window.DashGate;
            if (nav && nav.live) nav.live("kept", at ? {
                at, stale: late, waiting: !late && (again || Date.now() - at > _Kept.LIVE_MS),
                why: g && g.reason && g.reason() === "unreachable" ? "unreachable" : "" } : null);
        };
        const rest = () => { if (timer) { clearTimeout(timer); timer = 0; } };
        // Neither an answer nor an error for so long: out of date.
        const watch = () => {
            rest();
            timer = setTimeout(() => { if (!document.hidden) { late = true; say(); } }, _Kept.LATE_MS);
        };
        // Looked at again, after an hour perhaps: "Checking", as the frame says
        // of any reading then, and not at once out of date, unless it already was.
        const back = () => {
            if (document.hidden || late) return;
            again = true;
            say();
            watch();
        };
        const over = () => {
            rest();
            if (!at) return;
            at = 0;
            document.removeEventListener("visibilitychange", back);
            say();
        };
        if (kept) timer = setTimeout(() => {
            if (document.hidden) return;
            at = kept.readAt;
            document.addEventListener("visibilitychange", back);
            say();
            watch();
            try { draw(kept); } catch (e) { console.warn("[Pages] the kept list could not be drawn", e); }
        }, _Kept.HEAD_START_MS);
        return {
            over,
            // True while the kept list stays on the screen. A key that is
            // refused is the end of it.
            missed(e) {
                if (e && (e.status === 401 || e.status === 403)) over();
                if (at) { if (++misses > 1) late = true; say(); }
                return !!at;
            }
        };
    }

    async getDevice(id) {
        return this._guest
            ? this._guestFetch("/guest/device/" + id)
            : this._fetch("/v2/api/indigo.devices/" + id);
    }

    // ── History (v2.4.0) — time-series from SQL Logger via the plugin ───
    async getHistoryStates(deviceId) {
        if (this._guest) {
            return this._guestFetch("/guest/history?action=states&deviceId=" + deviceId);
        }
        return this._fetch("/message/com.clives.indigoplugin.dashboards/historyQuery/", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ action: "states", deviceId })
        });
    }
    // offsetHours (3.104.0): the same length of window, ending that many hours ago.
    async getHistory(deviceId, state, hours, maxPoints, offsetHours) {
        const off = Number(offsetHours) > 0 ? Number(offsetHours) : 0;
        if (this._guest) {
            return this._guestFetch("/guest/history?action=series&deviceId=" + deviceId +
                "&state=" + encodeURIComponent(state) + "&hours=" + (hours || 24) +
                "&maxPoints=" + (maxPoints || 240) + (off ? "&offsetHours=" + off : ""));
        }
        const q = { action: "series", deviceId, state, hours: hours || 24, maxPoints: maxPoints || 240 };
        if (off) q.offsetHours = off;
        return this._fetch("/message/com.clives.indigoplugin.dashboards/historyQuery/", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(q)
        });
    }
    async getVariables() {
        return this._guest
            ? this._guestFetch("/guest/variables")
            : this._fetch("/v2/api/indigo.variables");
    }
    turnOn(id)            { return this._cmd("indigo.device.turnOn", id); }
    turnOff(id)           { return this._cmd("indigo.device.turnOff", id); }
    toggle(id)            { return this._cmd("indigo.device.toggle", id); }
    setBrightness(id, v)  { return this._cmd("indigo.dimmer.setBrightness", id, { value: v }); }
    // params: { redLevel, greenLevel, blueLevel, whiteLevel, whiteTemperature } — all optional, 0-100 levels, Kelvin temp.
    setHeatSetpoint(id, v){ return this._cmd("indigo.thermostat.setHeatSetpoint", id, { value: v }); }
    executeActionGroup(id){ return this._cmd("indigo.actionGroup.execute", id); }
    observeAll(cb, ms = 3000, onErr, onOk) {
        let lastGen = -1;   // the store generation this observer last drew
        let busy = false;   // in-flight guard: a slow tick must not be overlapped by the next
        const ui = window.DashUI, first = this.firstFromKept(cb);
        // A finger on its way is not to meet another control: see DashUI.drawing.
        const draw = list => (ui && ui.drawing ? ui.drawing(() => cb(list)) : cb(list));
        const tick = async () => {
            if (busy || document.hidden) return;
            busy = true;
            try {
                const d = await this.getDevices();
                first.over();
                // onOk fires on EVERY successful poll (cb only on change) —
                // it exists so a page's "Updated" clock can tell the truth
                // instead of advancing on a blind timer through an outage.
                // A list served from the cache while the plugin is down is
                // NOT a successful poll: it is the last known states, and
                // stamping "Updated" on it showed frozen readings under a
                // clock that kept moving. It goes to onErr instead.
                if (d && d.fromCache) {
                    if (onErr) {
                        const err = new IndigoAPIError(
                            "Showing the last known states: " + _gateDownWords(true), 0);
                        err.fromCache = true;
                        try { onErr(err); } catch {}
                    }
                } else if (d && d.incomplete) {
                    // Neither a failure nor a good poll: the page's clock
                    // simply does not move, so a device that stays unreadable
                    // turns the page's status line amber after its usual wait.
                } else if (onOk) { try { onOk(d); } catch {} }
                // Re-render when the SHARED store has moved since this
                // observer last drew — whoever's cycle moved it. Until
                // 24-09-2026 this stringified the whole list every tick.
                const g = _INDIGO_STORE.gen;
                if (g !== lastGen) { lastGen = g; draw(d); }
            } catch (e) {
                // The kept list stays on the screen, with its age: as with a
                // list from the cache, the page is told so and does not wipe it.
                if (first.missed(e) && e) e.fromCache = true;
                if (onErr) { try { onErr(e); } catch {} }
            } finally {
                busy = false;
            }
        };
        tick();
        const t = setInterval(tick, ms);
        // Hidden tabs skip ticks (nothing is looking); an immediate tick on
        // return to visible so the page catches up without waiting a period.
        const onVis = () => { if (!document.hidden) tick(); };
        document.addEventListener("visibilitychange", onVis);
        return { stop: () => {
            clearInterval(t);
            first.over();
            document.removeEventListener("visibilitychange", onVis);
        } };
    }
}
