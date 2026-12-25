/*
 * Filename:    cameras-view.js
 * Description: What the Cameras page says: the sentence it opens with (is
 *              every camera answering?), and the line under it that says how
 *              the pictures come and, when they are not live, why. No DOM:
 *              cameras.html hands in what it knows and writes what comes back,
 *              so a test can ask it every case (test_cameras_view.mjs). The
 *              pictures themselves are the page's own work and none of it is
 *              here.
 *                - every time is the house's clock, with its day when that is
 *                  not today;
 *                - nothing here counts seconds, so the line, which a screen
 *                  reader reads out as it changes, changes seldom.
 * Author:      CliveS & Claude Opus 5.6
 * Date:        24-12-2026
 * Version:     1.0
 */
(function (root) {
    "use strict";

    const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
    const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    const joined = l => (l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + " and " + l[l.length - 1]);
    const AGE = "Each picture says how old it is.", NONE_YET = "No picture since the plugin last started.";

    /* epoch ms -> "9:40pm", "9:40pm yesterday", "9:40pm on Tuesday", "9:40pm on 2 December" */
    function when(ms, nowMs) {
        const at = root.DashUI.serverNow(ms), today = root.DashUI.serverNow(nowMs).ymd;
        const h = Math.floor(at.min / 60), m = at.min % 60;
        const clock = !m && h === 0 ? "midnight" : !m && h === 12 ? "noon" : (h % 12 || 12) + (m ? ":" + String(m).padStart(2, "0") : "") + (h < 12 ? "am" : "pm");
        const day = s => { const p = s.split("-").map(Number); return Date.UTC(p[0], p[1] - 1, p[2]); };
        const d = new Date(day(at.ymd)), ago = Math.round((day(today) - d) / 86400000);
        if (ago <= 0) return clock;
        if (ago === 1) return clock + " yesterday";
        if (ago < 7) return clock + " on " + DAYS[d.getUTCDay()];
        return clock + " on " + d.getUTCDate() + " " + MONTHS[d.getUTCMonth()] + (at.ymd.slice(0, 4) === today.slice(0, 4) ? "" : " " + d.getUTCFullYear());
    }

    /* One or two cameras as a sentence has them: "The Drive camera", "The Drive
       and Patio cameras", "Alex's Room camera". A name that says "camera"
       itself does not get the word again. */
    function called(names) {
        const said = names.map(n => String(n).trim().replace(/^the\s+/i, "").replace(/\s+(camera|cam)$/i, "") || String(n));
        const own = /^\S+['\u2019]s\b/i.test(said[0]);
        return (own ? "" : "The ") + joined(said) + (names.length === 1 ? " camera" : " cameras");
    }

    /* The sentence, and its line where that is not how the pictures come:
         { title, line, link: { href, text } or null, tone: "bad", "later" or "" , pictures }
       title null: nothing is known yet. Its full stop is put on here. pictures: some can be shown, so the
       page says how they come as well.
       s: { missing   the settings file did not arrive
            hosts, names
            guest, key          what this device holds
            refused   the plugin turned this device's key or guest link away
            reason    DashGate.reason(): "unreachable", "stopped" or ""
            health    null before the first reading, else what
                      DashUI.cameraHealthTracker says: { state, health } }     */
    function answer(s, nowMs) {
        const n = s.hosts.length, say = (title, line, tone, more) => Object.assign({ title: title && title + ".", line: line || "", tone: tone || "", link: null, pictures: false }, more);
        if (s.missing) return say("The list of cameras did not arrive", "The house did not send its settings.", "bad");
        if (!n) return s.guest ? say("No cameras yet", "None has been set up.")
            : say("No cameras yet", "Their user name and password go in the plugin\u2019s own Configure window in Indigo. Then restart the plugin.", "", { link: { href: "settings.html", text: "Add them in Settings" } });
        if (!s.key && !s.guest) return say("This device is not paired", "", "", { link: { href: "index.html", text: "Pair it on Home to see the cameras" } });
        const one = n === 1, all = one ? called([s.names[s.hosts[0]] || s.hosts[0]]) : n === 2 ? "Both cameras" : "All " + n + " cameras", none = n === 2 ? "Neither camera" : "None of the " + n + " cameras";
        if (s.reason === "unreachable") return say(one ? "The camera cannot be reached" : "The cameras cannot be reached", "The house is not answering. " + AGE, "bad");
        if (s.refused) return s.guest ? say("This guest link no longer works", "Ask for a new one.", "bad")
            : say("The house refused this device\u2019s key", "", "bad", { link: { href: "index.html", text: "Pair it again on Home" } });
        const state = s.health && s.health.state;
        if (state === "down") return say("The camera service has stopped", "No camera can be shown until it is back. The plugin is starting it again.", "bad");
        if (s.reason === "stopped") return say(one ? "The camera is not being checked" : "The cameras are not being checked", "The Dashboards plugin is restarting. " + AGE, "later");
        if (!state || state === "checking") return say(null, one ? "Checking the camera" : "Checking the cameras");
        if (state !== "ok") return say(one ? "The camera has not been checked lately" : "The cameras have not been checked lately", AGE, "later", { pictures: true });
        // Only the cameras of this page's list: one that the file does not name has not been checked.
        const rows = s.hosts.map(h => Object.assign({ name: s.names[h] || h }, (s.health.health || {})[h]));
        const off = rows.filter(r => r.state === "offline"), late = rows.filter(r => r.state === "retrying"), unread = rows.filter(r => r.state !== "offline" && r.state !== "retrying" && r.state !== "ok");
        const few = (list, single, several, rest) => (list.length < 3 ? called(list.map(r => r.name)) + (list.length === 1 ? single : several) : list.length + " cameras" + several) + (rest || "");
        const names = list => (list.length < 3 ? "" : joined(list.map(r => r.name)) + ".");
        const last = off.reduce((m, r) => Math.max(m, Number(r.lastOkTs) || 0), 0) * 1000, plus = { pictures: true };
        if (off.length === n && !one) return say(none + " is answering", last ? "The last picture came at " + when(last, nowMs) + "." : NONE_YET, "bad", plus);
        if (off.length) return say(few(off, " is not answering", " are not answering"), names(off) || (last ? "No picture since " + when(last, nowMs) + "." : NONE_YET), "bad", plus);
        if (late.length) return say(few(late, " has missed a picture", " have missed a picture"), names(late) || (late.length === 1 ? "It is being asked again." : "They are being asked again."), "later", plus);
        if (unread.length === n) return say(one ? all + " has not been checked" : none + " has been checked", AGE, "", plus);
        if (unread.length) return say((n - unread.length) + " of the " + n + " cameras " + (n - unread.length === 1 ? "is" : "are") + " answering", unread.length === 1 ? "The other has not been checked." : "The other " + unread.length + " have not been checked.", "", plus);
        return say(all + (one ? " is answering" : " are answering"), "", "", plus);
    }

    const often = ms => (ms === 1000 ? "every second" : "every " + ms / 1000 + " seconds");

    /* How the pictures come: { text, live } , live: this device may be put back
       on live video here. "" when there is nothing to say yet.
       p: { count, everyMs, link ("home", "vpn", "reflector"), guest, idle,
            chosen    pictures were chosen on this device
            canPlay   this browser has what live video needs
            offered   the house offers live video at all
            entitled  how many this connection may have live
            live, starting   how many are, and how many are on their way
            tap       the browser waits for a touch
            measuring, mbps, needMbps
            noStills  the plugin has not said where the pictures are }          */
    function pictures(p) {
        const say = (text, live) => ({ text, live: !!live });
        if (!p.count) return say("");
        if (p.link === "reflector" && p.guest) return say("Pictures are sent to a guest\u2019s device only at home.");
        if (p.idle) return say("Paused, as nobody has touched the page for ten minutes. Tap to carry on.");
        if (p.tap) return say("Tap anywhere to start the live video.");
        if (p.noStills && !p.live) return say("The pictures have not come. They are asked for again every minute.");
        if (p.link === "reflector") return say("Still pictures " + often(p.everyMs) + ": live video is not sent through the Indigo reflector.");
        if (p.chosen) return say("Still pictures, as chosen on this device.", p.canPlay && p.offered);
        if (!p.canPlay) return say("Still pictures: this browser cannot play the live video.");
        if (!p.offered) return say("Still pictures " + often(p.everyMs) + ", as chosen in Settings.");
        if (p.entitled) {
            const on = p.live + p.starting, rest = p.count - on;
            if (p.live) return say(!rest ? (p.count === 1 ? "Live." : "All live.") : on + " live, and " + rest + " as " + (rest === 1 ? "a picture " : "pictures ") + often(p.everyMs) + ".");
            if (p.starting || p.measuring) return say("Starting the live video");
            return say("Still pictures: the live video did not start. It is tried again every few minutes.");
        }
        if (p.measuring) return say("Starting the live video");
        if (p.mbps == null) return say("Still pictures: the speed of this connection could not be measured.");
        return say("Still pictures: live video needs " + p.needMbps.toFixed(1) + " Mbit/s and this connection carries " + p.mbps + ".");
    }

    root.CamerasView = { answer, pictures, when, called };
    if (typeof module !== "undefined" && module.exports) module.exports = root.CamerasView;
})(typeof window !== "undefined" ? window : globalThis);
