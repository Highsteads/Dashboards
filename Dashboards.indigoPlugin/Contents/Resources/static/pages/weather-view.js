/*
 * Filename:    weather-view.js
 * Description: What the weather station and the forecast say, and in what
 *              words: the Weather card on Home and the Weather page
 *              (ecowitt.html) have one set of rules, so that they cannot
 *              differ. Pure functions over the device list and weather.json: no
 *              page, no fetch, no clock of their own.
 *
 *                station         the station's own devices, by what they send
 *                weather         Home's card (home-view.js hands it on by the same name)
 *                freshWeather, todaysWeather, windChill, findBySignature, nextSuns   the rules under them
 *
 *                read            the Weather page: { answer, cards, others, about }
 *                airSensors      the fine dust and carbon dioxide sensors, for Air
 *                resetDay        the day on which the weekly rain total begins,
 *                                from its history
 *                daySoFar        today's temperature, for the chart
 *
 *              The station settles whether it is raining: the forecast only says
 *              what is expected. A sensor that is silent is never read as if it
 *              were heard now, and a silent rain gauge is never "dry".
 *
 *              Sensors are found by the names of their states (the Ecowitt
 *              plugin's), never by an id. The kinds under Inside and other
 *              sensors are looked for among that plugin's devices alone, so that
 *              a plant sensor in a room is not taken for the garden's.
 *
 *              Needs dashboards-ui.js. The page's own part also needs
 *              dashboards-controls.js, and daySoFar timeline-views.js.
 * Author:      CliveS & Claude Opus 5.6
 * Date:        24-12-2026
 * Version:     1.0
 */
(function (root) {
    "use strict";

    const U = () => root.DashUI, WX = () => root.DashUI.wx;
    const cap = s => { s = String(s || ""); return s.charAt(0).toUpperCase() + s.slice(1); };
    const joinAnd = l => (l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + " and " + l[l.length - 1]);
    const finite = v => (v == null || v === "" || typeof v === "boolean" || !isFinite(Number(v)) ? null : Number(v));
    const deg = (v, places) => U().deg(v, places);
    const asRead = (readAt, nowMs) => (readAt > 0 ? Math.min(readAt, nowMs) : nowMs);
    /* "2am", "3:42pm", by the house's clock. */
    function clockAt(ms) {
        const m = U().serverNow(ms).min, h = Math.floor(m / 60), n = m % 60;
        return !m ? "midnight" : m === 720 ? "noon" : ((h % 12) || 12) + (n ? ":" + String(n).padStart(2, "0") : "") + (h < 12 ? "am" : "pm");
    }

    /* ── the rules that Home and Weather share ─────────────────────── */
    const WEATHER_MAX_AGE_S = 3 * 3600;
    function freshWeather(j, nowMs) {
        if (!j || typeof j !== "object") return null;
        const at = Number(j._writeTs);
        if (isFinite(at) && at > 0 && nowMs / 1000 - at > WEATHER_MAX_AGE_S) return null;
        return j;
    }
    /* The same, but for what is said of today. After midnight the file is still
       yesterday's until the next one is fetched, for an hour or more: its words,
       its range and its sunrise are then of a day that is over. A file with no
       stamp is taken as it is. Home's Coming up, Night check and Solar go by
       freshWeather: they ask only when the sun next rises. */
    function todaysWeather(j, nowMs) {
        const f = freshWeather(j, nowMs), at = f ? Number(f._writeTs) * 1000 : 0;
        return f && at > 0 && U().serverNow(at).ymd !== U().serverNow(nowMs).ymd ? null : f;
    }
    // Wind chill (UK Met Office formula): only valid when T < 10°C and wind > 4.8 km/h.
    // Outside that range "feels like" is essentially the actual temp, so we return null
    // to suppress the line rather than print misleading data.
    function windChill(tempC, windMph) {
        if (!isFinite(tempC) || !isFinite(windMph) || tempC >= 10 || windMph < 3) return null;
        const v = windMph * 1.609344;                    // → km/h
        const fl = 13.12 + 0.6215 * tempC - 11.37 * Math.pow(v, 0.16) + 0.3965 * tempC * Math.pow(v, 0.16);
        return fl;
    }
    /* What it feels like, in the station's own unit, or null when that is less
       than a degree from the temperature. In the cold it is the wind; from 27
       degrees it is the damp, and the station's own figure is taken. */
    const HOT_C = 27, APART = 1;
    function feelsLike(outdoorStates, mph) {
        const o = outdoorStates || {}, t = finite(o.temperature);
        if (t == null) return null;
        const c = WX().tempC(t, o), f = WX().tempUnit(o) === "\u00b0F";
        const chill = mph == null ? null : windChill(c, mph);
        const says = chill != null ? (f ? chill * 1.8 + 32 : chill) : c >= HOT_C ? finite(o.feelsLike) : null;
        return says != null && Math.abs(says - t) >= APART ? says : null;
    }
    // Ecowitt sensors found by STATE SIGNATURE, not hardcoded device ids —
    // the ids that used to sit here were this author's house and nobody
    // else's, so the card read "Ecowitt unavailable" on every other install.
    // The signature is the Ecowitt plugin's own state vocabulary.
    function findBySignature(devices, required, preferName) {
        const hits = devices.filter(d => {
            const s = d.states || {};
            return required.every(k => s[k] !== undefined);
        });
        if (hits.length > 1 && preferName) {
            const named = hits.find(d => preferName.test(d.name || ""));
            if (named) return named;
        }
        return hits[0] || null;
    }
    function station(devices) {
        const list = devices || [];
        const indoor = findBySignature(list, ["temperature", "pressureRelative"], /indoor/i);
        return {
            outdoor: findBySignature(list.filter(d => d !== indoor), ["temperature", "humidity", "dewPoint"], /outdoor/i),
            wind: findBySignature(list, ["windSpeed", "windGust"]),
            rain: findBySignature(list, ["rainDaily"]),
            uv: findBySignature(list, ["uvIndex"]),
            indoor, gateway: findBySignature(list, ["stationType", "connectionStatus"]),
        };
    }
    /* Today's own part of the forecast. It is asked for in Celsius, and turned
       to Fahrenheit for a station that measures in it (f). range is in figures,
       for Home's card, and spoken is the same in a sentence. measured: the
       station gives the temperature. Then the range goes once the sun has set:
       the day's warmth is over, and what was measured says what it was. */
    function today(fc, f, now, measured) {
        const words = String(fc.today_summary || fc.now_conditions || "").trim().toLowerCase();
        const turn = v => { const n = finite(v); return n == null ? null : f ? n * 1.8 + 32 : n; };
        const hi = turn(fc.today_max), lo = turn(fc.today_min), over = measured && finite(fc.sunset) && now >= fc.sunset * 1000;
        const has = hi != null && lo != null && !over;
        return { words: cap(words), range: has ? deg(lo, 0) + "\u00b0 to " + deg(hi, 0) + "\u00b0" : "", spoken: has ? said(lo) + " to " + degrees(hi) : "" };
    }
    /* When the sun next rises and sets: Home's Coming up, Night check, Energy and
       the Sun card here say the same. The forecast has today's two times and no
       others. Past sunrise the next is the time the battery plan goes by, so that
       no page differs from Battery plan. Where there is no plan it is worked out
       from today's two. status: Sigenergy Manager's, or null. All in ms or null;
       about: it may be two minutes out, and the words say so. */
    const DAY_MS = 86400000, RAD = Math.PI / 180, PLAN_NEAR_MS = 15 * 60000;
    /* The sun on the day of ms: minutes that a sundial is behind the clock, and how
       far it stands north, in radians. NOAA's equations, as in sigen-flow-bridge.js. */
    function sunOf(ms) {
        const g = 2 * Math.PI / 365 * Math.floor((ms - Date.UTC(new Date(ms).getUTCFullYear(), 0, 1)) / DAY_MS);
        return { behind: -229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g)),
                 north: 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g) };
    }
    /* From sunrise to noon at a latitude, in minutes. */
    function halfDay(lat, north) {
        const c = Math.cos(90.833 * RAD) / (Math.cos(lat * RAD) * Math.cos(north)) - Math.tan(lat * RAD) * Math.tan(north);
        return Math.acos(Math.max(-1, Math.min(1, c))) / RAD * 4;
    }
    /* Tomorrow's two times from today's. How long the day is tells the latitude, and
       that how much tomorrow's differs. Not in the week of an equinox, when the day is
       as long everywhere, nor by the poles: then it is today's time, said with "about". */
    function dayOn(rise, set) {
        const noon = (rise + set) / 2, a = sunOf(noon), b = sunOf(noon + DAY_MS), half = (set - rise) / 120000;
        let lo = -66, hi = 66;
        for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if ((halfDay(mid, a.north) < half) === (a.north > 0)) lo = mid; else hi = mid; }
        if (!(half > 0 && half < 720) || Math.abs(a.north) < 2 * RAD || Math.abs(lo) > 65.5) return { rise: rise + DAY_MS, set: set + DAY_MS, about: true };
        const later = b.behind - a.behind, longer = halfDay(lo, b.north) - halfDay(lo, a.north);
        return { rise: rise + DAY_MS + (later - longer) * 60000, set: set + DAY_MS + (later + longer) * 60000, about: false };
    }
    function nextSuns(fc, now, status) {
        const ms = v => (finite(v) ? finite(v) * 1000 : null), rise = ms((fc || {}).sunrise), set = ms((fc || {}).sunset);
        const on = rise == null || set == null ? { rise: rise && rise + DAY_MS, set: set && set + DAY_MS, about: true } : dayOn(rise, set);
        const next = (t, then) => (t == null ? null : t > now ? t : then > now ? then : null), out = { rise: next(rise, on.rise), set: next(set, on.set), about: !!(fc || {}).about };
        if (out.rise == null || out.rise === rise) return out;
        const plan = Date.parse(((status || {}).decision || {}).dawn_at || ""), planned = plan > now && Math.abs(plan - out.rise) < PLAN_NEAR_MS;
        return { rise: planned ? plan : out.rise, set: out.set, about: !planned && on.about };
    }
    const aboutWord = is => (is ? "about " : "");
    /* Just after midnight the file is still yesterday's, and for up to an hour it
       has nothing of today but its sun, a day on. */
    function turned(j, now, status) {
        const s = nextSuns(freshWeather(j, now), now, status);
        return s.rise || s.set ? { sunrise: s.rise && s.rise / 1000, sunset: s.set && s.set / 1000, about: s.about } : null;
    }
    /* readAt: when the device list was read; the station is judged as it was then. */
    function weather(forecast, devices, nowMs, readAt) {
        const fc = todaysWeather(forecast, nowMs);
        const st = station(devices);
        if (!fc && !st.outdoor) return null;
        const read = asRead(readAt, nowMs);
        const out = { temp: null, tempText: "", unit: "\u00b0C", source: "forecast", sourceNote: "", sky: "", wind: "",
                      rain: "", feels: "", humidity: "", uv: "", uvNote: "", sunrise: "", sunset: "", stale: "" };
        if (st.outdoor) {
            const live = WX().freshness(st.outdoor, read);
            if (live.stale) out.stale = "The weather station is not live: " + live.words + ".";
            else {
                const o = st.outdoor.states || {};
                const t = finite(o.temperature);
                out.source = "station";
                out.unit = WX().tempUnit(o);
                if (t != null) { out.temp = t; out.tempText = deg(t) + "\u00b0"; }
                const hum = finite(o.humidity);
                if (hum != null) out.humidity = Math.round(hum) + "%";
                const w = (st.wind || {}).states;
                let mph = null;
                if (w && !WX().freshness(st.wind, read).stale) {
                    mph = WX().windMph(finite(w.windSpeed), w.windSpeedUnit);
                    const dir = w.windDirectionCardinal || w.windCardinal || "";
                    if (mph != null) out.wind = Math.round(mph) === 0 ? "Calm" : Math.round(mph) + " mph" + (dir ? " " + dir : "");
                }
                const feels = feelsLike(o, mph);
                if (feels != null) out.feels = deg(feels) + "\u00b0";
                const r = (st.rain || {}).states;
                if (r && !WX().freshness(st.rain, read).stale) {
                    const mm = WX().rainMm(finite(r.rainDaily), r.rainUnit);
                    if (mm != null) out.rain = mm > 0 ? mm.toFixed(1) + " mm" : "Dry";
                }
                const uv = st.uv && !WX().freshness(st.uv, read).stale ? finite((st.uv.states || {}).uvIndex) : null;
                if (uv != null) out.uv = String(Math.round(uv));
            }
        }
        if (fc) {
            if (out.source === "forecast") {
                // The forecast file carries no temperature for now, so none
                // is shown: today's range is in the sky line.
                out.sourceNote = "From the forecast";
            }
            if (!out.uv && finite(fc.now_uvi) != null) { out.uv = String(Math.round(fc.now_uvi)); out.uvNote = "forecast"; }
            const day = today(fc, !!st.outdoor && WX().tempUnit(st.outdoor.states) === "\u00b0F", nowMs, out.temp != null);
            const sky = day.words ? day.words + " today" : "";
            out.sky = sky && day.range ? sky + ", " + day.range + "." : sky ? sky + "." : day.range ? "Today " + day.range + "." : "";
            if (finite(fc.sunrise)) out.sunrise = clockAt(fc.sunrise * 1000);
            if (finite(fc.sunset)) out.sunset = clockAt(fc.sunset * 1000);
        } else {
            out.source = "station";
        }
        return out;
    }

    /* ── the Weather page ──────────────────────────────────────────── */
    const WINDY_MPH = 30;                      // a gust from which the sentence speaks of the wind
    const MINUTE = 60000;
    const num = (s, key) => finite((s || {})[key]);
    const FROM = { N: "north", E: "east", S: "south", W: "west" };
    const POINTS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
    /* "from the west", "from the south-west", "from the west-south-west" */
    function fromWords(cardinal, degrees) {
        const named = String(cardinal || "").trim().toUpperCase(), a = finite(degrees);
        const p = POINTS.includes(named) ? named : a == null ? "" : POINTS[Math.round((((a % 360) + 360) % 360) / 22.5) % 16];
        if (!p) return "";
        const w = p.split("").map(c => FROM[c]);
        return "from the " + w.join("-");
    }
    function uvWord(uv) { return uv < 3 ? "low" : uv < 6 ? "moderate" : uv < 8 ? "high" : uv < 11 ? "very high" : "extreme"; }
    const mm = v => v.toFixed(1) + " mm", power = w => (Math.round(w) < 1000 ? Math.round(w) + " W" : (w / 1000).toFixed(1) + " kW");
    /* A figure in a sentence, as it is said: "minus 3 degrees", "1 degree". */
    function said(v) { const n = Math.round(Math.abs(v) + 1e-6); return (v < 0 && n ? "minus " : "") + n; }
    const degrees = v => { const s = said(v); return s + (s === "1" || s === "minus 1" ? " degree" : " degrees"); };

    /* Why a sensor's figures are not of now, in the words that stand on its card, or "". */
    function oldWords(dev, asOf, now) {
        const fr = WX().freshness(dev, asOf);
        return !fr.stale ? "" : fr.why === "disabled" ? "Disabled in Indigo" : fr.why === "error" ? "Reporting an error"
            : fr.at != null ? "Last report " + U().ago(Math.max(0, now - fr.at), { words: true }) + " ago" : fr.why === "offline" ? "Offline" : "No report yet";
    }

    /* What the panels make now, or why that cannot be trusted. A device's state
       is its last value: with SigenEnergyManager stopped it stays as it was. The
       plugin writes every few seconds, so ten quiet minutes means nothing comes. */
    const SIGEN_STALE_MS = 10 * MINUTE;
    function panels(devices, nowMs) {
        const dev = (devices || []).find(d => d.states && d.states.pvPowerWatts !== undefined);
        if (!dev) return null;
        if (dev.enabled === false) return { w: null, why: "the inverter device is disabled" };
        if (String(dev.errorState || "").trim()) return { w: null, why: "the inverter reports an error" };
        const at = U().serverTime(dev.lastSuccessfulComm);
        if (isFinite(at) && nowMs - at > SIGEN_STALE_MS) return { w: null, why: "no reading from the inverter lately" };
        const w = parseFloat(dev.states.pvPowerWatts);
        return isNaN(w) ? null : { w, why: "" };
    }

    /* The rest of today's sun, from the forecast. In the evening the next
       sunrise is what the Sun card leads with. */
    function sunWords(fc, now) {
        const rise = fc && finite(fc.sunrise) ? fc.sunrise * 1000 : null, set = fc && finite(fc.sunset) ? fc.sunset * 1000 : null;
        return rise != null && now < rise ? "The sun rises at " + aboutWord(fc.about) + clockAt(rise) + "." : set != null && now < set && rise != null ? "The sun sets at " + clockAt(set) + "." : "";
    }
    function forecastWords(fc, f, now, measured) {
        const d = today(fc, f, now, measured);
        return d.words ? d.words + (/[^s]s$/.test(d.words) ? " are" : " is") + " forecast today" + (d.spoken ? ", " + d.spoken : "") + "."
            : d.spoken ? "Today\u2019s forecast is " + d.spoken + "." : "";
    }

    // A station of another make may well be there: the page knows one by what it sends.
    const NO_STATION = "This page has found no weather station that it can read.";
    const ADVICE = "Install the Ecowitt plugin, or check that its devices are enabled in Indigo.";
    /* The sentence at the head, the quiet line under it, and what is running flat. */
    function answer(st, fc, o) {
        const { now, asOf } = o, WXX = WX(), core = [st.outdoor, st.wind, st.rain, st.uv].filter(Boolean);
        const silent = d => !!d && WXX.freshness(d, asOf).stale, join = l => l.filter(Boolean).join(" ");
        const f = !!st.outdoor && WXX.tempUnit(st.outdoor.states) === "\u00b0F", measured = !!st.outdoor && !silent(st.outdoor) && num(st.outdoor.states, "temperature") != null;
        const ahead = fc ? join([forecastWords(fc, f, now, measured), sunWords(fc, now)]) : "";
        if (!core.length) {
            const d = fc && today(fc, false, now, false), sky = d && (d.words ? d.words + " today" + (d.spoken ? ", " + d.spoken : "") : d.spoken ? "Today " + d.spoken : "");
            if (sky) return { title: sky + ".", line: join(["From the forecast." + (st.any ? "" : " " + NO_STATION), sunWords(fc, now)]), tone: "" };
            return st.any ? { title: "The weather station has nothing to say of outside yet.", line: "", tone: "" }
                : o.wasSky ? { title: "There is no forecast for today just now.", line: "A new one is asked for every hour.", tone: "" } : { title: NO_STATION, line: o.look ? "" : ADVICE, tone: "" };
        }
        if (core.every(silent)) {
            const all = core.map(d => WXX.freshness(d, asOf)), at = Math.max(...all.map(x => x.at || 0)), off = all.every(x => x.why === "disabled");
            return { title: off ? "The weather station is disabled in Indigo." : at ? "The weather station last reported " + root.DashTile.words.at(at, now) + "." : "The weather station is not reporting.",
                     line: join([at && !off ? "The figures below are from then." : "", ahead]), tone: "later" };
        }
        const live = d => (d && !silent(d) ? d.states || {} : null), out = live(st.outdoor), w = live(st.wind), r = live(st.rain);
        const t = out && num(out, "temperature"), mph = w && WXX.windMph(num(w, "windSpeed"), w.windSpeedUnit), gust = w && WXX.windMph(num(w, "windGust"), w.windSpeedUnit);
        const feels = out ? feelsLike(out, mph) : null, day = r && WXX.rainMm(num(r, "rainDaily"), r.rainUnit), rate = r && num(r, "rainRate");
        const windy = gust != null && gust >= WINDY_MPH, gusts = windy ? "gusts of " + Math.round(gust) + " mph" : "", fell = day > 0 ? mm(day) : "";
        const deaf = silent(st.rain) ? "The rain gauge is not reporting." : "", cold = silent(st.outdoor) ? "The outside sensor is not reporting." : "";
        if (rate > 0) {
            return { title: t == null ? "It is raining." : "It is raining, and " + degrees(t) + ".",
                     line: join([fell && fell + " so far today.", windy && "The wind has " + gusts + ".", cold, ahead]), tone: "" };
        }
        const rain = deaf || (fell ? fell + " of rain today." : "");
        if (windy || feels != null) {
            const title = (t == null ? "It is windy" : cap(degrees(t)) + (windy ? " and windy" : "")) + (windy ? ", with " + gusts : ", and feels like " + said(feels)) + ".";
            return { title, line: join([windy && feels != null && "It feels like " + said(feels) + ".", rain, cold, ahead]), tone: "" };
        }
        if (t != null) return { title: cap(degrees(t)) + (rain ? ". " + rain : day == null ? "." : " and dry."), line: ahead, tone: "" };
        if (cold) return { title: cold, line: join([rain || (day == null ? "" : "It is dry."), ahead]), tone: "later" };
        return { title: rain || (day == null ? (mph == null ? "The weather station has given no reading of outside." : Math.round(mph) ? "The wind is " + Math.round(mph) + " mph." : "It is calm outside.") : "It is dry."), line: ahead, tone: "" };
    }

    /* The four cards. fig is the figure a card leads with, beside what stands
       by it; a row is [name, value] with, for one that leads on, its page. */
    function cards(st, fc, o) {
        const out = [], WXX = WX(), old = d => oldWords(d, o.asOf, o.now);
        const add = (key, title, d, c) => out.push(Object.assign({ key, title, old: d ? old(d) : "", fig: "", beside: "", rows: [] }, c, { rows: c.rows.filter(Boolean) }));
        const wind = (st.wind || {}).states, mph = k => (wind ? WXX.windMph(num(wind, k), wind.windSpeedUnit) : null), whole = v => Math.round(v) + " mph";
        if (st.outdoor) {
            const s = st.outdoor.states || {}, u = "\u00b0", t = num(s, "temperature"), h = num(s, "humidity"), dp = num(s, "dewPoint");
            // Its own wind is of the same moment, or it is not asked.
            const together = !!st.wind && !!old(st.wind) === !!old(st.outdoor), feels = feelsLike(s, together ? mph("windSpeed") : null);
            add("outside", "Outside", st.outdoor, { fig: t == null ? "" : deg(t) + u, rows: [
                feels != null && ["Feels like", deg(feels) + u], h != null && ["Humidity", Math.round(h) + "%"], dp != null && ["Dew point", deg(dp) + u], pressure(st, old)] });
        }
        if (wind) {
            const v = mph("windSpeed"), gust = mph("windGust"), most = mph("maxDailyGust");
            const from = v != null && Math.round(v) === 0 ? "" : fromWords(wind.windDirectionCardinal, num(wind, "windDirection"));
            add("wind", "Wind", st.wind, { fig: v == null ? "" : Math.round(v) === 0 ? "Calm" : whole(v), beside: from,
                rows: [gust != null && ["Gust now", whole(gust)], most != null && ["Strongest today", whole(most)]] });
        }
        if (st.rain) {
            const s = st.rain.states || {}, v = k => WXX.rainMm(num(s, k), s.rainUnit), day = v("rainDaily"), rate = v("rainRate"), falls = rate > 0 && !old(st.rain);
            const event = v("rainEvent"), week = v("rainWeekly"), month = v("rainMonthly"), year = v("rainYearly");
            add("rain", "Rain", st.rain, { fig: day == null ? "" : mm(day), beside: day == null ? "" : "today", rows: [
                falls && ["Falling now", rate.toFixed(1) + " mm an hour"], event > 0 && [falls ? "This shower" : "Last shower", mm(event)],
                week != null && [weekWords(o.weekFrom, o.now), mm(week)], month != null && ["This month", mm(month)], year != null && ["This year", Math.round(year) + " mm"]] });
        }
        const uvLive = st.uv ? num(st.uv.states, "uvIndex") : null, uv = uvLive != null ? uvLive : fc ? finite(fc.now_uvi) : null, has = fc || {};
        const pv = o.panels, rises = has.sunrise && ["Sunrise", clockAt(has.sunrise * 1000)], sets = has.sunset && ["Sunset", clockAt(has.sunset * 1000)];
        const panel = pv && !o.look && ["Solar panels now", pv.w == null ? cap(pv.why) : power(Math.max(0, pv.w)), "solar.html"], sun = [rises, sets, panel];
        /* In the dark the UV index is nought, and what there is to know of the sun is when it is back. */
        const { rise, set, about: roughly } = nextSuns(has, o.now, o.status), dark = rise != null && set != null && rise < set && !(uv >= 0.5) && !(uvLive != null && old(st.uv));
        if (dark) {
            const same = U().serverNow(rise).ymd === U().serverNow(o.now).ymd;
            add("sun", "Sun", null, { fig: "Sunrise " + aboutWord(roughly) + clockAt(rise), beside: same ? "today" : "tomorrow", rows: [sets, uv != null && ["UV", Math.round(uv) + ", " + uvWord(uv)], panel] });
        } else if (uv != null || sun.some(Boolean)) {
            add("sun", "Sun", uvLive != null ? st.uv : null, { fig: uv == null ? "" : "UV " + Math.round(uv), beside: uv == null ? "" : uvWord(uv) + (uvLive == null ? ", from the forecast" : ""), rows: sun });
        } else if (st.uv) add("sun", "Sun", st.uv, { rows: [] });
        return out;
    }
    /* The pressure is measured indoors, and is the same out there. */
    function pressure(st, old) {
        const s = st.indoor && !old(st.indoor) ? st.indoor.states : null, p = s && (num(s, "pressureRelative") ?? num(s, "pressureAbsolute"));
        if (p == null) return null;
        const u = WX().pressUnit(s);
        return [WX().pressLabel(s), (u === "hPa" ? p.toFixed(0) : p.toFixed(2)) + " " + u];
    }
    /* The station begins its week on a day of its own. from is the day seen in
       its records ("Sunday"), or "" while nothing shows it. */
    function weekWords(from, now) {
        if (!from) return "This week, by the station";
        return from === U().houseDate(now).toLocaleDateString("en-GB", { weekday: "long" }) ? "This week, since midnight" : "Since " + from;
    }

    /* ── inside, and whatever else the station has ─────────────────── */
    const ECOWITT = /\becowitt\b/i;
    const yes = v => v === true || /^(true|on|yes|1)$/i.test(String(v == null ? "" : v).trim());
    const isAir = s => s.pm25 !== undefined || s.co2 !== undefined;
    const climate = s => {
        const t = num(s, "temperature"), h = num(s, "humidity");
        return [t == null ? "" : deg(t) + "\u00b0", h == null ? "" : Math.round(h) + "%"].filter(Boolean).join(", ");
    };
    /* What one of them says, by what it sends: { icon, words, bad }, or null for
       a kind that this page has no words for. */
    function kind(d) {
        const s = d.states || {}, n = k => num(s, k), is = (icon, words, bad) => ({ icon, words, bad: !!bad });
        if (s.leakDetected !== undefined || s.leakStatus !== undefined) return yes(s.leakDetected) ? is("drop", "Water found", true) : is("drop", s.leakDetected === undefined ? cap(s.leakStatus) : "Dry");
        if (s.strikeCount !== undefined) {
            const c = n("strikeCount"), far = n("distance"), u = /^mi/i.test(s.distanceUnit || "") ? "mile" : /^km/i.test(s.distanceUnit || "km") ? "km" : "";
            const away = c > 0 && far > 0 && u ? ", the last " + Math.round(far) + " " + u + (u === "mile" && Math.round(far) !== 1 ? "s" : "") + " away" : "";
            return is("bolt", c == null ? "" : c === 0 ? "No strikes today" : c + (c === 1 ? " strike" : " strikes") + " today" + away);
        }
        if (s.moisture !== undefined) return is("plant", n("moisture") == null ? "" : "Moist " + Math.round(n("moisture")) + "%" + (n("temperature") == null ? "" : ", " + climate({ temperature: s.temperature, temperatureUnit: s.temperatureUnit })));
        if (s.waterLevelPct !== undefined || s.waterLevelMm !== undefined || s.distanceMm !== undefined) {
            const pct = n("waterLevelPct"), level = n("waterLevelMm"), gap = n("distanceMm");
            return is("drop", pct > 0 ? "Water at " + Math.round(pct) + "%" : level > 0 ? "Water " + Math.round(level) + " mm deep" : gap > 0 ? "Water " + Math.round(gap) + " mm below the sensor" : "");
        }
        if (s.windSpeed !== undefined) { const v = WX().windMph(n("windSpeed"), s.windSpeedUnit), g = WX().windMph(n("windGust"), s.windSpeedUnit); return is("cloudsun", v == null ? "" : (Math.round(v) ? Math.round(v) + " mph" : "Calm") + (g > v ? ", gusts of " + Math.round(g) + " mph" : "")); }
        if (s.rainDaily !== undefined) { const v = WX().rainMm(n("rainDaily"), s.rainUnit); return is("drop", v == null ? "" : mm(v) + " today"); }
        if (s.uvIndex !== undefined) return is("sun", n("uvIndex") == null ? "" : "UV " + Math.round(n("uvIndex")) + ", " + uvWord(n("uvIndex")));
        if (s.wbgt !== undefined || s.blackGlobeTemp !== undefined) return is("sun", n("blackGlobeTemp") == null ? "" : "In the sun " + deg(n("blackGlobeTemp")) + "\u00b0");
        if (s.temperature !== undefined) return is("thermo", climate(s));
        return null;
    }
    // To the minute, so that a list of them is not written anew at every reading (F-202).
    const heardWords = ms => (ms < MINUTE ? "Heard just now" : "Heard " + U().ago(ms, { words: true }) + " ago");
    const theirs = devices => (devices || []).filter(d => d && d.states && ECOWITT.test(d.pluginId || ""));
    const byName = (a, b) => String(a.name || "").localeCompare(String(b.name || ""));
    function row(d, name, o) {
        const old = oldWords(d, o.asOf, o.now), k = kind(d), off = /^Disabled/.test(old), at = WX().freshness(d, o.asOf).at;
        const heard = at == null ? "No words here for this kind of sensor" : heardWords(o.now - at);
        return { id: d.id, name, icon: k ? k.icon : "health", words: old || (!k ? heard : k.words || "No reading"), fault: !old && !!k && k.bad, later: !!old && !off };
    }
    function others(st, devices, o) {
        const shown = new Set([st.outdoor, st.wind, st.rain, st.uv, st.gateway, st.indoor].filter(Boolean).map(d => d.id));
        const list = theirs(devices).filter(d => !shown.has(d.id) && !isAir(d.states) && d.states.stationType === undefined).sort(byName).map(d => row(d, d.name || "A sensor", o));
        // What wants somebody comes first, then the house's own.
        const inside = st.indoor ? [Object.assign(row(st.indoor, "Inside", o), { icon: "house" })] : [];
        // The pressure stands on the Outside card. A house without one has it here.
        const air = !st.outdoor && pressure(st, d => oldWords(d, o.asOf, o.now));
        if (air) inside[0].words += ", " + air[0].toLowerCase() + " " + air[1];
        return list.filter(r => r.fault).concat(inside, list.filter(r => !r.fault));
    }
    /* For Air: figures and units, and no verdict, for the page does not know the scale. */
    function airSensors(devices, now, asOf) {
        const at = asOf || now;
        return theirs(devices).filter(d => isAir(d.states)).sort(byName).map(d => {
            const s = d.states, dust = num(s, "pm25"), gas = num(s, "co2"), old = oldWords(d, at, now);
            const words = [dust == null ? "" : "Fine dust " + String(Math.round(dust * 10) / 10), gas > 0 ? "carbon dioxide " + Math.round(gas) + " ppm" : ""].filter(Boolean).join(", ");
            return { id: d.id, name: d.name || "An air sensor", icon: "purifier", words: old || cap(words) || "No reading", later: !!old && !/^Disabled/.test(old) };
        });
    }

    /* ── about the station ─────────────────────────────────────────── */
    /* "3 days 4 hours", "2 hours 5 minutes". */
    function lasted(sec) {
        const m = Math.floor(sec / 60), h = Math.floor(m / 60), n = (v, unit) => v + " " + unit + (v === 1 ? "" : "s"), two = (a, b) => a + (b ? " " + b : "");
        return m < 1 ? "under a minute" : h < 1 ? n(m, "minute") : h < 48 ? two(n(h, "hour"), m % 60 && n(m % 60, "minute")) : two(n(Math.floor(h / 24), "day"), h % 24 && n(h % 24, "hour"));
    }
    function about(st, devices, o) {
        const s = (st.gateway || {}).states || {}, rows = [], add = (name, v) => { if (v != null && v !== "") rows.push([name, String(v)]); };
        const run = parseFloat(s.runtime), every = parseFloat(s.interval), live = d => (d && !oldWords(d, o.asOf, o.now) ? d.states || {} : null);
        add("Name", s.stationType);
        add("Model", s.model);
        add("Radio", String(s.frequency || "").replace(/^(\d+)\s*M$/i, "$1 MHz"));
        if (!isNaN(run)) add("Running for", lasted(run));
        add("Sends every", !s.interval ? "" : isNaN(every) ? s.interval : every + (every === 1 ? " second" : " seconds"));
        const out = live(st.outdoor), sun = live(st.uv), wind = live(st.wind), watts = sun ? num(sun, "solarRadiation") : null, a = wind ? num(wind, "windDirection") : null;
        if (watts != null) add("Sunlight", Math.round(watts) + " W on each square metre");
        /* How the panels do against how bright it is. The sensor lies flat and
           panels do not, so it is a guide: below 50 W it says nothing, and over
           130% the sun is too low for the sensor. No colour: panels held back by
           a full battery look the same as shaded ones (F-148). */
        const pv = o.panels, could = pv && pv.w != null && o.arrayKwp > 0 && watts > 50 ? Math.round(pv.w / (watts * o.arrayKwp) * 100) : null;
        if (could != null && could <= 130) add("Of what this sun could give", could + "%");
        if (a != null) add("Wind direction", Math.round(a) + "\u00b0");
        if (out && num(out, "vpd") != null) add("Air dryness (VPD), for a greenhouse", num(out, "vpd").toFixed(2) + " kPa");
        const mine = new Set([st.gateway, st.outdoor, st.wind, st.rain, st.uv, st.indoor].filter(Boolean).concat(theirs(devices)));
        const sensors = [...mine].sort(byName).map(d => {
            const pct = root.DashTile.battery(d), low = yes(d.states.batteryLow), has = d.states.batteryLow !== undefined || pct != null, fr = WX().freshness(d, o.asOf);
            const power = low ? "Battery low" + (pct == null ? "" : ", " + pct + "%") : pct != null ? "Battery " + pct + "%" : has ? "Battery OK" : "";
            const age = oldWords(d, o.asOf, o.now) || (fr.at == null ? "" : heardWords(o.now - fr.at));
            return { id: d.id, name: d.name || "A sensor", words: [power, age].filter(Boolean).join(". "), low: low && d.enabled !== false };
        });
        return { rows, sensors };
    }
    /* "The rain gauge's battery is low." Its limit is the owner's, set in the Ecowitt plugin. */
    function lowWords(st, sensors) {
        const NAMES = [["outdoor", "outside sensor"], ["wind", "wind sensor"], ["rain", "rain gauge"], ["uv", "sun sensor"], ["indoor", "inside sensor"]];
        const low = sensors.filter(s => s.low), called = s => { const n = NAMES.filter(([k]) => st[k] && st[k].id === s.id); return n.length === 1 ? "the " + n[0][1] : root.DashTile.words.said(s.name); };
        const each = [...new Set(low.map(called))];
        return !each.length ? "" : each.length === 1 ? cap(each[0]) + "\u2019s battery is low." : "The batteries of " + joinAnd(each) + " are low.";
    }

    /* The whole page. o: now, asOf (when the readings were last known to be
       good), was ("at 2:10pm" when that is a while ago: then nothing is said as if it
       were so now), look (a guest), panels (panels(), or null where there is no
       Sigenergy Manager), arrayKwp, weekFrom (resetDay()), status (its status, whose plan
       knows tomorrow's sunrise). */
    function read(devices, forecast, opts) {
        const now = opts.now || Date.now(), o = Object.assign({}, opts, { now, asOf: asRead(opts.asOf, now) });
        const own = todaysWeather(forecast, now), fc = own || turned(forecast, now, o.status), st = station(devices);
        o.wasSky = !own && !!forecast && typeof forecast === "object";            // this house has a forecast, though not one of today
        st.any = !!(st.outdoor || st.wind || st.rain || st.uv || st.indoor || st.gateway);
        if (!st.any && !fc) return { none: true, answer: answer(st, null, o), low: "", cards: [], others: [], about: { rows: [], sensors: [] } };
        const facts = about(st, devices, o);
        const says = o.was && st.any ? { title: "The house last answered " + o.was + ".", line: "What is below was so then.", tone: "later" } : answer(st, fc, o);
        return { none: false, answer: says, low: lowWords(st, facts.sensors), cards: cards(st, fc, o), others: others(st, devices, o), about: facts, outdoor: st.outdoor, rain: st.rain };
    }

    /* ── from the records ──────────────────────────────────────────── */
    /* On which day of the week the weekly total goes back to nought, or "". It
       is recorded only when it changes, so the fall to nought stands at the
       minute it was made: within an hour and a half of a midnight, or it was
       something else, a new gauge say. A week with no rain leaves no mark. */
    const NEAR_MS = 90 * MINUTE;
    function resetDay(res) {
        const pts = ((res && res.points) || []).filter(p => p && finite(p.last != null ? p.last : p.avg) != null);
        let was = res && res.before ? finite(res.before.v) : null, day = "";
        pts.forEach(p => {
            const v = finite(p.last != null ? p.last : p.avg), low = finite(p.min) == null ? v : Math.min(v, finite(p.min));
            if (was != null && was > 0 && low < was * 0.5) {
                const at = (Number(p.lastT) && low === v ? Number(p.lastT) : Number(p.t)) * 1000, min = U().serverNow(at).min;
                if (min * MINUTE <= NEAR_MS) day = U().houseDate(at).toLocaleDateString("en-GB", { weekday: "long" });
                else if ((1440 - min) * MINUTE <= NEAR_MS) day = U().houseDate(at + NEAR_MS).toLocaleDateString("en-GB", { weekday: "long" });
            }
            was = v;
        });
        return day;
    }
    /* Today's temperature, from the house's midnight to its next one, which is
       23 or 25 hours on when the clocks change: { data, from, to, says, scale }, or null. */
    function daySoFar(res, now) {
        const midnight = ms => U().serverTime(U().serverNow(ms).ymd + " 00:00:00", ms), from = midnight(now), to = midnight(from + 36 * 60 * MINUTE);
        const S = root.TimelineViews.chartSeries(res, now / 1000), all = S.pts.map(p => ({ at: p.t * 1000, v: finite(p.avg) }));
        const before = all.filter(p => p.at <= from && p.v != null).pop(), data = (before ? [{ at: from, v: before.v }] : []).concat(all.filter(p => p.at > from && p.at <= now)), known = data.filter(p => p.v != null);
        if (known.length < 3) return null;
        const low = known.reduce((a, p) => (p.v < a.v ? p : a)), high = known.reduce((a, p) => (p.v > a.v ? p : a)), a = said(low.v), b = said(high.v);
        const when = p => (p.at - from < 15 * MINUTE ? "at midnight" : now - p.at < 15 * MINUTE ? "now" : "at " + clockAt(Math.round(p.at / (30 * MINUTE)) * 30 * MINUTE));
        const says = a === b ? "It has been about " + degrees(low.v) + " so far today." : "Today it has been between " + a + " and " + degrees(high.v) + ", " + (when(low) === "now" ? "and is coldest now" : "coldest " + when(low)) + ".";
        // A tenth of a degree is not drawn as a peak: the scale is two degrees high at the least.
        const mid = Math.round((low.v + high.v) / 2), scale = high.v - low.v < 2 ? { from: Math.min(Math.floor(low.v), mid - 1), to: Math.max(Math.ceil(high.v), mid + 1) } : {};
        return { data, from, to, says, scale };
    }

    const API = { station, weather, freshWeather, todaysWeather, WEATHER_MAX_AGE_S, windChill, feelsLike, findBySignature, nextSuns,
                  read, panels, airSensors, resetDay, daySoFar, oldWords, fromWords, uvWord };
    root.WeatherView = API;
    if (typeof module !== "undefined" && module.exports) module.exports = API;
})(typeof window !== "undefined" ? window : globalThis);
