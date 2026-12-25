// Filename:    test_log_news.mjs
// Description: logNews (alerts-view.js), the one count of what is new in the
//              event log. An error that somebody muted or accepted, or that
//              the log itself answered or explained, is not news. A file that
//              could not be read, a check that has never run and one that has
//              stopped are not a clean log. Alerts' own words for each, and
//              Home's count, which has to be the same number every time.
// Author:      CliveS & Claude Opus 5.6
// Date:        24-12-2026
// Version:     1.0
//
// Run: node tests/test_log_news.mjs   (exit 0 = pass)

import fs from "node:fs";
import { check, checkEq, done } from "./lib/check.mjs";
import { houseContext, homePage, homeView } from "./lib/home.mjs";
import { row, log, S, AT } from "./lib/alerts_house.mjs";
import { PAGES, read } from "./lib/page.mjs";

const h = houseContext(AT, { serverTz: "Europe/London" }), V = h.ctx.AlertsView || h.ctx.window.AlertsView;
const warn = { level: "warn", source: "Weather", message: "slow" };
const two = row({ count: 14 }), other = row({ message: "timed out", source: "Z-Wave" });
const settled = [row({ muted: true }), row({ recovered: true, message: "retry" }), row({ explained: true, reason: "a restart" }), row({ accepted: true, message: "known" })];

const CASES = [
    ["two errors and a warning, each once however often it came", log([two, other, row(warn)]), [2, 1], "2 errors and 1 warning."],
    ["an accepted one alone", log([settled[3]]), [0, 0], "Nothing new in the log."],
    ["an accepted one and a new one", log([settled[3], other]), [1, 0], "1 error."],
    ["settled ones only", log(settled), [0, 0], "Nothing new in the log."],
    ["settled warnings", log(settled.map(r => Object.assign({}, r, { level: "warn" }))), [0, 0], "Nothing new in the log."],
    ["warnings only", log([row(warn), row(warn)]), [0, 2], "2 warnings."],
    ["no lines", log([]), [0, 0], "Nothing new in the log."],
    ["a feed with no rows keeps its own two figures", { ok: true, now: S, feed: { _writeTs: S - 60, errors: 3, warnings: 1 } }, [3, 1], "3 errors and 1 warning."],
    ["checked 2 hours and 9 minutes ago", log([other], 7740), [1, 0], "1 error."],
    ["checked 2 hours and 11 minutes ago", log([other], 7860), [1, 0], "The log has not been checked since 4:22pm, so this may be out of date."],
    ["and with nothing new", log([], 7860), [0, 0], "The log has not been checked since 4:22pm, so this may be out of date."],
    ["checked yesterday", log([], 86400), [0, 0], "The log has not been checked since Monday at 6:33pm, so this may be out of date."],
    ["the file could not be read", { ok: false, now: S, feed: null, error: "feed unavailable" }, [0, 0], "The log could not be checked: the hourly check left nothing that could be read."],
    ["a file with nothing in it", { ok: true, now: S, feed: {} }, [0, 0], "The log could not be checked: the hourly check left nothing that could be read."],
    ["the check has never run", { ok: true, now: S, feed: {}, note: "log error watch has not run yet" }, [0, 0], "The hourly check of the log has not run in this house."],
];
for (const [name, reply, [errors, warnings], say] of CASES) {
    const news = V.logNews(reply, AT), items = homeView().attentionItems({ log: reply.ok === false ? null : reply.feed });
    checkEq(name, [news.errors, news.warnings], [errors, warnings]);
    checkEq("  in words", V.logWords(news, "", AT).say, say);
    checkEq("  and Home counts the same", items.map(i => i.title), errors ? [`${errors} ${errors === 1 ? "error" : "errors"} in the Indigo log`] : []);
}

console.log("\nwhat else it says");
{
    const by = (reply, at = AT) => { const n = V.logNews(reply, at); return [n.unread, n.never, n.stale]; };
    checkEq("fresh", by(log([])), [false, false, false]);
    checkEq("a device whose clock is a day out does not call it stale", by(log([]), AT + 86400000), [false, false, false]);
    checkEq("nor does it hide a check that stopped", by(log([], 7860), AT - 86400000), [false, false, true]);
    checkEq("with no moment in the reply the device's clock has to do", by({ ok: true, feed: { rows: [], _writeTs: S - 9000 } }), [false, false, true]);
    checkEq("no answer at all", by(undefined), [true, false, false]);
    checkEq("never run is not a failure to read", by({ ok: true, feed: {}, note: "x" }), [false, true, false]);
    checkEq("the settled ones, each with its word", V.logNews(log(settled), AT).settled.map(s => [s.word, s.why]), [["muted", ""], ["answered", ""], ["explained", "a restart"], ["accepted", ""]]);
    checkEq("the worst is the first error that is news", V.logNews(log([...settled, row(warn), other, two]), AT).worst.message, "timed out");
    checkEq("Home quotes that one", homeView().attentionItems({ log: log([...settled, other]).feed })[0].detail, "Z-Wave: timed out");
    checkEq("a warning is anything that is not an error", V.logNews(log([row({ level: "warning" })]), AT).warnings, 1);
    checkEq("a clean log says when it was looked at", V.logWords(V.logNews(log([]), AT), "", AT).more, "Checked at 6:23pm.");
    const later = V.logWords(V.logNews(log([other]), AT), "the house did not answer", AT);
    checkEq("a later failure is never the clean words, and says what is below", [later.say, later.more], ["The log could not be checked: the house did not answer.", "Below is what it last said, at 6:23pm. 1 error."]);
    checkEq("stopped, with an error: both are said", V.logWords(V.logNews(log([other], 7860), AT), "", AT).more, "1 error.");
    checkEq("not asked yet", V.logWords(null, "", AT).say, "Reading the log.");
}
console.log("\nHome does not count the log as checked when nobody checks it (3.115.0)");
{
    const home = async reply => {
        const page = homePage({ now: AT, keep: ["_refreshLogWatch"] });
        page.ctx._msg = async name => (name === "logErrors" ? JSON.parse(JSON.stringify(reply)) : null);
        page.run("var __said, __things = HomeView.things; HomeView.things = function () { __said = __things.apply(HomeView, arguments); return __said; }; _heavyStarted = true");
        await page.run("_refreshLogWatch()");
        page.draw([]);
        const r = page.run("__said"), of = word => r.notes.filter(n => /the Indigo log/.test(n) && n.startsWith(word)).length;
        return [of("Nothing out of the ordinary in") + of("Checked"), of("Not checked just now"), r.items.filter(i => i.kind === "log").length];
    };
    checkEq("checked an hour ago", await home(log([], 3600)), [1, 0, 0]);
    checkEq("three days ago: not checked just now", await home(log([], 3 * 86400)), [0, 1, 0]);
    checkEq("and what it found then is still listed, as on Alerts", await home(log([other], 3 * 86400)), [0, 1, 1]);
    checkEq("a file with nothing in it", await home({ ok: true, now: S, feed: {} }), [0, 1, 0]);
    checkEq("a file that could not be read", await home({ ok: false, now: S, feed: null, error: "feed unavailable" }), [0, 1, 0]);
    checkEq("a house where the check has never run: neither checked nor missed", await home({ ok: true, now: S, feed: {}, note: "log error watch has not run yet" }), [0, 0, 0]);
    checkEq("a device whose clock is a day out goes by the house's", await home(log([], 600, { now: S })), [1, 0, 0]);
    const page = homePage({ now: AT, keep: ["_refreshLogWatch"] });
    let reply = log([]);
    page.ctx._msg = async () => reply;
    await page.run("_refreshLogWatch()");
    const before = page.run("_attAt.log");
    reply = { ok: false, now: S, feed: null };
    await page.run("_refreshLogWatch()");
    checkEq("read once, then not: the first answer does not stand for the second", [before > 0, page.run("_attAt.log")], [true, 0]);
}
console.log("\na line of the log");
{
    checkEq("often", V.logRowWords(two, AT), "Web Server, 14 times, last at 12:32pm.");
    checkEq("once", V.logRowWords(other, AT), "Z-Wave, at 12:32pm.");
    checkEq("another day", V.logRowWords(row({ last: "2026-12-21 07:05:00" }), AT), "Web Server, on Monday at 7:05am.");
    checkEq("no time", V.logRowWords(row({ last: "" }), AT), "Web Server.");
}
check("Home asks the shared count and has none of its own", !/feed\.errors|x\.muted/.test(homeView().attentionItems.toString()) && /logNews/.test(homeView().attentionItems.toString()));
{
    const asks = fs.readdirSync(PAGES).filter(f => /\.html$/.test(f) && /["']logErrors["']/.test(read(f)));
    checkEq("the pages that ask for the log's errors", asks, ["alerts.html", "index.html"]);
    checkEq("and both have the one count of them", asks.filter(f => !/<script src="alerts-view\.js">/.test(read(f))), []);
    check("System health says nothing of them, and nobody is told that it counts them", !/logErrors|logNews/.test(read("system-health.html") + read("health-view.js"))
          && !/which Home and System health|Alerts and System health count/.test(read("alerts-view.js") + read("home-view.js")));
}
done();
