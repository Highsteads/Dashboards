#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    insights_mixin.py
# Description: Home Insights: things out of the ordinary against the house's
#              own norms — a battery falling faster than usual, a sensor gone
#              quiet, a room colder than it tends to be, a device on for far
#              longer than normal — built from the SQL Logger history. Split out
#              of plugin.py in v3.30.0; Plugin inherits it.
# Author:      CliveS & Claude Opus 5.6
# Date:        23-12-2026
# Version:     1.2 (F-008: a room is judged by what the Floor plan measures it
#              by, and left out while its heating is asked for something else)

import json
import os
from datetime import date, datetime, timedelta, timezone
from statistics import mean, median

import room_air
from dash_common import _safe_int_list
from dash_util import as_bool01
from health_mixin import HealthMixin

try:
    import indigo
except ImportError:
    pass
try:
    import history_db as _history_db
except ImportError:
    _history_db = None


class InsightsMixin:
    # --------------------------------------------------------
    # Home Insights (v2.42.0) — auto-surface anomalies vs each device's OWN
    # norms, computed from the history the SQL Logger already keeps. Not a
    # status page (system-health owns live errors): these are "different from
    # usual" findings — a battery falling fast, a normally-chatty motion
    # sensor gone silent, a room off its usual temperature, a device on far
    # longer than its daily norm. Powers the hub's Insights card.
    # --------------------------------------------------------

    # Thresholds — deliberately conservative so the card stays quiet unless
    # something is genuinely off. Tweak here, not in the evaluators.
    _INS_BATT_WEEK_DROP   = 12     # pts fallen in 7 days before we care

    _INS_BATT_WARN_DAYS   = 21     # projected days-to-empty for a warn

    _INS_BATT_DAYS        = 28     # days of readings looked at

    _INS_BATT_STEP        = 15     # pts in one move: a step, or a new battery

    _INS_QUIET_EXPECTED   = 6.0    # times a sensor has usually noticed something
                                   # by now, before silence is odd

    _INS_TEMP_NOTE_DELTA  = 2.5    # degC off the same-hour norm

    _INS_TEMP_WARN_DELTA  = 4.0

    _INS_TEMP_MIN_SAMPLES = 12     # history rows needed for a meaningful norm

    _INS_TEMP_MIN_DAYS    = 3      # and how many days they must come from

    _INS_ON_MIN_EXTRA     = 90.0   # minutes beyond the daily norm

    _INS_ON_RATIO         = 2.0    # and at least this multiple of the norm

    _INS_MIN_DAYS         = 5      # whole days of record before there is a norm

    @staticmethod
    def _battery_middles(readings, now):
        """{day: its middle reading} since the battery was last renewed, from
        (epoch, pct) readings, oldest first. A day with none holds the value
        before it (SQL Logger writes changes only). None where a fall could not
        be told: nothing on record, under three days of it, or a battery that
        drops in big steps, which has no rate to project from."""
        seq = HealthMixin._stood(readings)
        if not seq:
            return None
        today = date.fromtimestamp(now)
        day = max(date.fromtimestamp(seq[0][0]),
                  today - timedelta(days=InsightsMixin._INS_BATT_DAYS))
        mids, held, i = {}, None, 0
        while day <= today:
            values = []
            while i < len(seq) and date.fromtimestamp(seq[i][0]) <= day:
                if date.fromtimestamp(seq[i][0]) == day:
                    values.append(seq[i][1])
                else:
                    held = seq[i][1]
                i += 1
            if values:
                mids[day], held = median(values), values[-1]
            elif held is not None:
                mids[day] = held
            day += timedelta(days=1)
        if today not in mids:
            return None
        days = sorted(mids)
        for before, after in zip(days, days[1:]):
            if mids[after] - mids[before] >= InsightsMixin._INS_BATT_STEP:
                days = [d for d in days if d >= after]      # a new battery
        # The reading before the first day used counts however old it is:
        # a step from it is still a step.
        if (today - days[0]).days < 3 or any(
                a - b >= InsightsMixin._INS_BATT_STEP
                for (_, a), (at, b) in zip(seq, seq[1:])
                if date.fromtimestamp(at) >= days[0]):
            return None
        return {d: mids[d] for d in days}

    @staticmethod
    def _battery_trend(readings, now):
        """How fast a battery is running down. None unless it has fallen
        smoothly for three days or more, and still is."""
        mids = InsightsMixin._battery_middles(readings, now)
        if mids is None:
            return None
        today    = date.fromtimestamp(now)
        days     = sorted(mids)
        now_pct  = mids[today]
        week_ago = today - timedelta(days=7)
        ref      = mids[week_ago if week_ago in mids else days[0]]
        if ref - now_pct < InsightsMixin._INS_BATT_WEEK_DROP:
            return None
        peak  = max(mids[d] for d in days)
        began = max(d for d in days if mids[d] >= peak - 2)
        span  = (today - began).days
        if span < 3:
            return None

        def fell(days, day):
            return mids[day - timedelta(days=days)] - mids[day]
        # A fall that has levelled off is over, though its average still points
        # at an empty battery. It stands still when two days went by at under
        # half the average pace, the last of them with next to no fall, and
        # until two days go by at the average again, or it has lost as much
        # since it stopped as makes a fall here: after a long stop it may go on
        # more slowly than before, and would never have been named again. Some
        # batteries stop for a day or two on their way down: this one has
        # levelled off once it has stood still for longer than it did before in
        # this fall.
        still, longest, stood = 0, 0, 0.0
        for n in range(3, span + 1):
            day  = began + timedelta(days=n)
            pace = fell(n, day) / n
            if fell(2, day) / 2 >= pace or (
                    still and stood - mids[day] >= InsightsMixin._INS_BATT_WEEK_DROP):
                longest, still = max(longest, still), 0
            elif still or (fell(2, day) / 2 < pace / 2
                           and fell(1, day) < pace / 4):
                still += 1
                if still == 1:
                    stood = mids[day]
        if still > longest:
            return None
        # The days left go by the last three days where the pace has changed,
        # or where it fell on each of them. Two would swing with the weather.
        # One that reports in steps of 5 or 10 has one step or two in three
        # days, and its days left jumped between half and twice the truth: it
        # goes by the average since the fall began.
        lately  = fell(3, today) / 3
        daily   = all(fell(1, today - timedelta(days=n)) > 0 for n in range(3))
        changed = ("faster" if lately > pace * 1.5 else
                   "slower" if 0 < lately < pace / 1.5 else "")
        return {"began": began, "began_pct": mids[began], "now_pct": now_pct,
                "changed": changed,
                "days_left": int(now_pct / (lately if changed or daily else pace))}

    @staticmethod
    def _insight_battery_trend(name, dev_id, readings, now, latest):
        """A battery that has fallen fast over the last week, with a
        days-to-empty projection. Returns an insight dict or None. The days are
        counted from the daily middles. "Now" is `latest`, what the device
        reads, so it matches System health. A battery reading what it did
        when the fall began, or more, is not shown as falling."""
        t = InsightsMixin._battery_trend(readings, now)
        if t is None or latest >= t["began_pct"]:
            return None
        left  = t["days_left"]
        level = "warn" if (left <= InsightsMixin._INS_BATT_WARN_DAYS or t["now_pct"] <= 20) else "note"
        days  = ("less than a day" if left < 1 else
                 f"about {left} {'day' if left == 1 else 'days'}")
        days  = {"faster": f"It is falling faster now: {days}",
                 "slower": f"It has slowed down: {days}"}.get(
                     t["changed"], days[0].upper() + days[1:])
        return {"kind": "battery", "level": level, "icon": "battery",
                "title": f"{name} battery "
                         f"{'running down' if t['changed'] == 'slower' else 'falling fast'}",
                "detail": f"{t['began_pct']:.0f}% on {t['began'].day} {t['began']:%B}, "
                          f"{latest:.0f}% now. {days} left at this rate.",
                "deviceId": dev_id}

    @staticmethod
    def _noticed_by_now(rows, now, days):
        """How often a sensor has noticed something: (today, [by this time of
        day on each of the `days` days before]). `rows` = [(epoch, value)],
        oldest first. A change to on counts, the change back does not. Goes by
        the clock, so a day of 23 or 25 hours is compared like any other."""
        at, was = datetime.fromtimestamp(now), 0
        today, before = 0, [0] * days
        for epoch, value in rows:
            on = as_bool01(value)
            if on and not was:
                when = datetime.fromtimestamp(float(epoch))
                ago = (at.date() - when.date()).days
                if ago == 0:
                    today += 1
                elif 0 < ago <= days and when.time() <= at.time():
                    before[ago - 1] += 1
            was = on
        return today, before

    @staticmethod
    def _insight_quiet_sensor(name, dev_id, today, before):
        """A motion or presence sensor that has noticed NOTHING today, though
        by this time of day it had on every one of the days `before`, and
        usually about _INS_QUIET_EXPECTED times or more. Sharing a day's count
        evenly over 24 hours called a camera on the drive broken by four in
        the morning: 129 times in a fortnight here, against once this way
        (33 sensors, 23-Dec-2026)."""
        if today or not before or not all(before):
            return None
        usual = sum(before) / len(before)
        if usual < InsightsMixin._INS_QUIET_EXPECTED:
            return None
        return {"kind": "quiet", "level": "warn", "icon": "walk",
                "title": f"{name} has gone quiet",
                "detail": f"Nothing new today. By this time it has usually noticed "
                          f"something about {usual:.0f} times. It may be stuck or offline.",
                "deviceId": dev_id}

    @staticmethod
    def _insight_room_temp(room, temp_now, usual, samples, heat=""):
        """A room materially off its own same-hour-of-day fortnight norm. `heat`
        is what its radiators are doing about it, if anything."""
        if temp_now is None or usual is None or samples < InsightsMixin._INS_TEMP_MIN_SAMPLES:
            return None
        delta = temp_now - usual
        if abs(delta) < InsightsMixin._INS_TEMP_NOTE_DELTA:
            return None
        level = "warn" if abs(delta) >= InsightsMixin._INS_TEMP_WARN_DELTA else "note"
        word = "warmer" if delta > 0 else "colder"

        def deg(value):
            return f"{value + 1e-7:.1f}°C"       # a half goes up, as on the pages (DashUI.deg)
        return {"kind": "temp", "level": level, "icon": "thermo",
                "title": f"{room} is {word} than usual",
                "detail": f"{deg(temp_now)} now against a usual {deg(usual)} "
                          f"at this time of day ({deg(abs(delta))} {word}).{heat}",
                "room": room}

    @staticmethod
    def _heat_words(room, name, radiators):
        """What the radiators of a room (or the one that stands for itself, by
        its own name) are doing, said after its temperature."""
        hot = sum(map(room_air.heating, radiators))
        if not hot:
            return ""
        if name != room:
            return " It is heating."
        if len(radiators) == 1:
            return " Its radiator is heating."
        return " Its radiators are heating." if hot == len(radiators) else " Not all of its radiators are heating."

    def _heating_by_hand(self):
        """(is a Boost running, {radiators left as somebody set them}), from the
        heating plugin's own file. A house without that plugin has neither."""
        try:
            timers = self._read_evo_timers()
            return bool(timers["boostExpiry"]), {h["id"] for h in timers["handHolds"]}
        except Exception:
            return False, set()

    @staticmethod
    def _insight_on_too_long(name, dev_id, on_min_today, daily_avg_min):
        """A device that is ON and has already clocked far more ON-time today
        than its daily norm. Absolute + ratio guard so a usually-off device
        needs a real stretch, not 10 minutes vs 2. No norm, no line."""
        if daily_avg_min is None:
            return None
        extra = on_min_today - daily_avg_min
        if extra < InsightsMixin._INS_ON_MIN_EXTRA:
            return None
        if daily_avg_min > 0 and on_min_today < daily_avg_min * InsightsMixin._INS_ON_RATIO:
            return None
        level = "warn" if (extra >= 180 and
                           (daily_avg_min <= 0 or on_min_today >= daily_avg_min * 3)) else "note"
        hrs = on_min_today / 60.0
        avg_h = daily_avg_min / 60.0
        return {"kind": "onlong", "level": level, "icon": "bulb",
                "title": f"{name} has been on longer than usual",
                "detail": f"On for {hrs:.1f}h so far today; "
                          f"its daily norm is {avg_h:.1f}h.",
                "deviceId": dev_id}

    @staticmethod
    def _whole_days_since(first_epoch, today, span):
        """How many of the `span` days before `today` (a date) a device has a
        whole day of record for: those whose midnight is at or after its first
        record. None below _INS_MIN_DAYS, so nothing is said."""
        if first_epoch is None:
            return None
        first = datetime.fromtimestamp(first_epoch)
        day = first.date()
        if first != datetime(day.year, day.month, day.day):
            day += timedelta(days=1)
        n = min(span, (today - day).days)
        return n if n >= InsightsMixin._INS_MIN_DAYS else None

    @staticmethod
    def _active_minutes_per_day(initial_on, rows, days, now_min=None):
        """Total ON-minutes per fixed 1440-min day across a multi-day window.
        `rows` = [(minute_offset_from_window_start, value), ...] sorted by time;
        `initial_on` = carry-in state at the window start; `now_min` = the
        current moment as a minute offset — a still-open trailing span closes
        THERE, not at the window end, because the window's last day runs to
        tomorrow midnight and closing at the end credited a device that is ON
        NOW with hours that have not happened yet. Pure — testable without a
        database. (Fixed-length days means a DST boundary is off by an hour
        that day — fine for a norm comparison.)"""
        total = days * 1440.0
        spans = []
        open_at = 0.0 if initial_on else None
        for mn, v in rows:
            b = as_bool01(v)
            mn = max(0.0, min(total, mn))
            if b and open_at is None:
                open_at = mn
            elif not b and open_at is not None:
                if mn > open_at:
                    spans.append((open_at, mn))
                open_at = None
        if open_at is not None:
            end = total if now_min is None else max(0.0, min(total, now_min))
            if end > open_at:
                spans.append((open_at, end))
        per_day = [0.0] * days
        for s, e in spans:
            first = int(s // 1440)
            last = min(days - 1, int((e - 0.001) // 1440))
            for d in range(first, last + 1):
                lo, hi = d * 1440.0, (d + 1) * 1440.0
                per_day[d] += max(0.0, min(e, hi) - max(s, lo))
        return per_day

    def _home_insights(self):
        """Gather the data and run every evaluator. Each section is isolated —
        one failure logs and skips, never blanks the card. Returns the full
        payload dict. ALL history reads are PK-ranged via _rowid_for_ts — see
        its docstring for why a ts-filtered scan is never acceptable here."""
        import time as _t
        hist = self._history()

        now = _t.time()
        lt = datetime.fromtimestamp(now)
        midnight = datetime(lt.year, lt.month, lt.day)
        start_epoch = int(_t.mktime(midnight.timetuple()))

        def utc(epoch):
            return datetime.fromtimestamp(epoch, timezone.utc).strftime("%Y-%m-%d %H:%M:%S")

        today_utc = utc(start_epoch)
        fortnight_utc = utc(start_epoch - 14 * 86400)
        week_epoch = start_epoch - 7 * 86400
        week_utc = utc(week_epoch)

        # Device sets from the rooms map (already classified).
        try:
            with open(os.path.join(self._public_dashboards_dir(), "rooms.json"),
                      encoding="utf-8") as _f:
                rooms = json.load(_f).get("rooms", {})
        except Exception:
            rooms = (self._build_rooms_json() or {}).get("rooms", {})

        insights = []
        # Counted once it is known that there was enough on record to judge by:
        # Home prints these as what it has looked at.
        checked = {"batteries": 0, "sensors": 0, "rooms": 0, "devices": 0}
        try:
            conn = hist.connect()
        except _history_db.HistoryUnavailable as exc:
            raise ValueError(str(exc))
        try:
            def has_col(dev_id, want):
                # Artefact-filtered — see the note in _timeline_day.
                cols = hist.column_names(conn, dev_id)
                if want in cols:
                    return want
                return next((c for c in cols if c.startswith(want)), None)

            def device(dev_id):
                try:
                    return indigo.devices[dev_id]
                except Exception:
                    return None

            def readable(dev_id):
                # A disabled device's states are frozen; an errored one's are
                # stale. Neither is evidence about the house.
                d = device(dev_id)
                if not getattr(d, "enabled", True) or (getattr(d, "errorState", "") or "").strip():
                    return None
                return d

            def first_record(table, col):
                row = conn.execute(
                    f'SELECT {hist.epoch()} FROM "{table}" '
                    f'WHERE "{col}" IS NOT NULL ORDER BY id LIMIT 1').fetchone()
                return float(row[0]) if row else None

            # ── batteries falling fast ──────────────────────────────────
            try:
                for d in indigo.devices:
                    if self._not_used(d):
                        continue
                    pct, _alarm = self._battery_pct(d)
                    if pct is None:
                        continue
                    if readable(d.id) is None:
                        continue
                    native = getattr(d, "batteryLevel", None) is not None
                    readings = self._battery_history(
                        hist, conn, d.id, native, now - self._INS_BATT_DAYS * 86400)
                    if self._battery_middles(readings, now) is None:
                        continue
                    checked["batteries"] += 1
                    ins = self._insight_battery_trend(d.name, d.id, readings, now, pct)
                    if ins:
                        insights.append(ins)
            except Exception as exc:
                self.logger.warning(f"[Insights] battery section failed: {exc}")

            # ── motion sensors gone quiet ───────────────────────────────
            try:
                motion_ids = []
                for r in rooms.values():
                    motion_ids += (r.get("motion") or [])
                for dev_id in dict.fromkeys(motion_ids):
                    if readable(dev_id) is None:
                        continue               # disabled on purpose is not 'gone quiet'
                    col = has_col(dev_id, "onoffstate")
                    if not col:
                        continue
                    table = f"device_history_{dev_id}"
                    n = self._whole_days_since(first_record(table, col), midnight.date(), 14)
                    if not n:
                        continue               # too new to have a usual day
                    checked["sensors"] += 1
                    since = midnight - timedelta(days=n)
                    rows = conn.execute(
                        f'SELECT {hist.epoch()}, "{col}" FROM "{table}" '
                        f'WHERE id >= ? AND "{col}" IS NOT NULL ORDER BY id',
                        (self._rowid_for_ts(
                            conn, table, utc(_t.mktime(since.timetuple()))),)).fetchall()
                    ins = self._insight_quiet_sensor(
                        self._device_name(dev_id), dev_id,
                        *self._noticed_by_now(rows, now, n))
                    if ins:
                        insights.append(ins)
            except Exception as exc:
                self.logger.warning(f"[Insights] quiet-sensor section failed: {exc}")

            # ── rooms off their usual temperature ───────────────────────
            # Measured as the Floor plan measures them (room_air.py), and each
            # thermometer against its own record, on the days whose timetable
            # had the same figure for this time.
            try:
                here = datetime.fromtimestamp(now)
                utc_hour = datetime.fromtimestamp(now, timezone.utc).strftime("%H")
                boost, by_hand = self._heating_by_hand()
                not_room = _safe_int_list((getattr(self, "cfg_store", None) or {}).get("notRoomTemp"))

                def usual_now(dev_id, want, like_today):
                    """(mean, readings) of a device's own record at this hour on
                    the days of the fortnight that are `like_today`."""
                    col, table = has_col(dev_id, want), f"device_history_{dev_id}"
                    b_fort = self._rowid_for_ts(conn, table, fortnight_utc) if col else None
                    if b_fort is None:
                        return None, 0
                    # A reading of nought is the bridge's seed for a new sensor. Left out
                    # here and not in the WHERE: PostgreSQL may try the number there first,
                    # and an empty text is none.
                    value = f'NULLIF(CAST("{col}" AS REAL), 0)'
                    days = [(avg, n) for day, avg, n in conn.execute(
                        f'SELECT {hist.epoch()} / 86400, avg({value}), count({value}) '
                        f'FROM "{table}" '
                        f'WHERE id >= ? AND id < ? AND {hist.hour_of()} = ? '
                        f'  AND "{col}" IS NOT NULL AND CAST("{col}" AS TEXT) != \'\' GROUP BY 1',
                        (b_fort, self._rowid_for_ts(conn, table, today_utc), utc_hour)).fetchall()
                        if n and like_today(datetime.fromtimestamp(day * 86400 + now % 86400))]
                    n = sum(n for _, n in days)
                    if n < self._INS_TEMP_MIN_SAMPLES or len(days) < self._INS_TEMP_MIN_DAYS:
                        return None, 0
                    return sum(avg * k for avg, k in days) / n, n

                for room, cfg in rooms.items():
                    judged = False
                    for name, air, rads in room_air.thermometers(room, cfg, device, now, not_room):
                        if rads and (boost or any(d.id in by_hand for d in rads)):
                            continue               # changed on purpose, for a while
                        weeks = [room_air.week_of(d) for d in rads]
                        plans = [room_air.plan_at(w, here) for w in weeks]
                        norms = [(t, *usual_now(d.id, col, lambda day: [
                            room_air.plan_at(w, day) for w in weeks] == plans)) for d, t, col in air]
                        off = [t - usual for t, usual, n in norms if n]
                        if not off:
                            continue               # too little on record to have a usual
                        temp = mean(t for t, _, _ in norms)
                        ins = self._insight_room_temp(
                            name, temp, temp - mean(off), min(n for _, _, n in norms if n),
                            self._heat_words(room, name, rads))
                        if ins and room_air.meant_otherwise(rads, plans, mean(off) > 0):
                            continue               # the heating was asked for it
                        judged = True
                        if ins:
                            insights.append(ins)
                    checked["rooms"] += judged
            except Exception as exc:
                self.logger.warning(f"[Insights] room-temp section failed: {exc}")

            # ── devices on longer than usual (only those ON now) ────────
            try:
                light_ids = []
                for r in rooms.values():
                    light_ids += (r.get("lights") or []) + (r.get("extras") or [])
                for dev_id in dict.fromkeys(light_ids):
                    d_now = readable(dev_id)
                    if d_now is None:
                        continue               # a lamp disabled while on is not 'on too long'
                    try:
                        if not bool(d_now.onState):
                            continue
                    except Exception:
                        continue
                    col = has_col(dev_id, "onoffstate")
                    if not col:
                        continue
                    table = f"device_history_{dev_id}"
                    n = self._whole_days_since(
                        first_record(table, col), midnight.date(), 7)
                    if not n:
                        continue               # too new to have a norm
                    checked["devices"] += 1
                    b_week = self._rowid_for_ts(conn, table, week_utc)
                    carry = conn.execute(
                        f'SELECT "{col}" FROM "{table}" '
                        f'WHERE id < ? AND "{col}" IS NOT NULL '
                        f'ORDER BY id DESC LIMIT 1', (b_week,)).fetchone()
                    rows = conn.execute(
                        f'SELECT ({hist.epoch()} - {week_epoch}) / 60.0, '
                        f'       "{col}" FROM "{table}" '
                        f'WHERE id >= ? AND "{col}" IS NOT NULL '
                        f'ORDER BY id ASC', (b_week,)).fetchall()
                    per_day = self._active_minutes_per_day(
                        self._as_bool01(carry[0]) if carry else 0, rows, 8,
                        now_min=(now - week_epoch) / 60.0)
                    # Day 8 is today (partial); days 1-7 are the norm, less
                    # any from before the device was first recorded.
                    ins = self._insight_on_too_long(
                        self._device_name(dev_id), dev_id,
                        per_day[7], sum(per_day[7 - n:7]) / n)
                    if ins:
                        insights.append(ins)
            except Exception as exc:
                self.logger.warning(f"[Insights] on-too-long section failed: {exc}")
        finally:
            conn.close()

        insights.sort(key=lambda i: (0 if i["level"] == "warn" else 1, i["title"]))
        return {"ok": True, "generated": now, "insights": insights[:8],
                "checked": checked}

    def handleHomeInsights(self, action, dev=None, callerWaitingForResult=True):
        """POST /message/com.clives.indigoplugin.dashboards/homeInsights/
        Bearer-authed by IWS. Stale-while-revalidate: always answers instantly
        from the cache (15-min TTL); a stale/missing cache kicks ONE background
        rebuild and, until the first build lands, replies {building: true} so
        the page just tries again on its next poll."""
        _refused = self._refuse_reflector(action)
        if _refused:
            return _refused
        # On the shared pool (v3.27.0). A failure is remembered for five
        # minutes: without that a SQL-Logger-less install would retry the
        # build, and warn, on every 20 s poll for ever.
        return self._evo_reply(self._offpath_swr(
            "insights", self._home_insights, ttl=900, fail_ttl=300,
            placeholder={"ok": True, "building": True, "insights": [], "checked": {}},
            on_fail=lambda d: {"ok": False, "insights": [], "checked": {},
                               "error": f"insights unavailable: {d}"}))
