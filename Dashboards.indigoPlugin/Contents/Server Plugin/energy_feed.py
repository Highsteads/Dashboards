#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    energy_feed.py
# Description: What SigenEnergyManager says, cut to what a page shows (F-045):
#              the part of the status that moves, its two large blocks by
#              themselves, days and half hours with the columns asked for, and
#              a stamp, so that what has not changed is answered in a few
#              bytes. It says which half hours and days have no record
#              (F-039), and keeps the day's first forecast (F-036).
#              All of it above the mixin is plain Python, with no call to
#              Indigo and none to the network.
# Author:      CliveS & Claude Opus 5.6
# Date:        24-12-2026
# Version:     1.0
#
# How it works
#   - A page that asks for "path" and "query" alone gets what
#     SigenEnergyManager wrote, as it always did (handleSigenApi). One that
#     sends any of "part", "fields", "back" or "have" gets a reply from here.
#   - The figures are passed on as they came. Nothing is added up, rounded or
#     filled in. What is not known goes out as null, or is named beside "data".
#   - The noughts written while the inverter is silent are no figures. They are
#     left out, and the next record, which holds that time too, begins there.
#   - The status is cut once for each fetch, on an off-path worker. Each block
#     carries the number of the fetch that last changed it, and the stamp a
#     page sends back says up to which fetch it has them.
#   - Days, half hours and the rest carry a stamp made from their own text, so
#     it holds across a restart.

import hashlib
import json
import math
import os
import re
import threading
import time
import uuid
from datetime import date, datetime, timedelta
from typing import NamedTuple
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from dash_common import log
from device_list import packed

# The status in parts. `live` is the whole of it, in its own shape, but for its
# long tables. The other two parts are those two blocks, whole.
PARTS = ("live", "economics", "octopus_sessions")
LONG_TABLES = {"economics": ("periods", "calendar_months"),
               "octopus_sessions": ("history",)}
THIRTY_DAYS = "series30"    # of economics.whole_house, whose other figures are few and wanted every time

ROWS = {"history": "slots", "daily": "records"}             # the paths that are a list, and its name
ALWAYS = {"history": ("start", "t"), "daily": ("date",)}    # without these a row has no place

# The figures a day's record can call unread, by SigenEnergyManager's names for
# them. It writes 0.0 in their place, which it calls a place-holder itself.
UNREAD = {"pv": "pv_kwh", "home": "home_kwh",
          "gridImport": "grid_import_kwh", "gridExport": "grid_export_kwh",
          "batteryCharge": "battery_charge_kwh", "batteryDischarge": "battery_discharge_kwh"}
BATTERY = ("battery_charge_kwh", "battery_discharge_kwh")

try:
    MANAGERS_ZONE = ZoneInfo("Europe/London")       # its records and its days go by this, whatever this Mac goes by
except (ZoneInfoNotFoundError, OSError):
    MANAGERS_ZONE = None                            # then this Mac's own

HALF_HOUR = 1800
LONG = 2700                 # an ordinary record is half an hour, or a few minutes over
COUNTERS = ("home_kwh", "pv_kwh", "import_kwh", "export_kwh",       # of a half hour
            "charge_kwh", "discharge_kwh")                          # which an older version does not send
SLACK = 600                 # seconds between two records that are no gap (a restart), as in energy-calc.js
STILL_COMING = 2400         # the newest record may be this old: they come every half hour, and a little over

FILE_VERSION = 1            # of the file that holds the day's first forecast
SETTLED = 45                # minutes past midnight: before then the forecast may be yesterday's (see FirstForecast)
PAID_NONE = 3 * 3600        # nothing paid on top in the statuses of so long: there is none here
LOOK_EVERY = 1800           # seconds between two looks for it with no page open: as often as it is fetched

NOT_SENT = "SigenEnergyManager did not send all of this. An older version may not have it."
TOO_OLD = {"error": "This version of SigenEnergyManager does not have this. A newer one does",
           "reason": "sem_older"}


# ── what a page asks for ─────────────────────────────────────────────────

class Ask(NamedTuple):
    part: str = ""          # the status: which part
    fields: tuple = ()      # days and half hours: which columns
    back: tuple = ()        # days: which, as ((0, 6), (364, 370)) days back from the newest record
    have: str = ""          # the stamp of the answer the page holds
    pack: bool = False      # the browser can unpack a long answer (device_list.packed)

    @property
    def days(self):
        """How many records reach as far back as asked, or None."""
        return max(b for _a, b in self.back) + 1 if self.back else None


def _whole(value):
    return isinstance(value, int) and not isinstance(value, bool)


def read_ask(path, body):
    """The Ask in a request's body, or None where the page wants the reply as
    SigenEnergyManager wrote it. ValueError, in words, for one that makes no
    sense: a mistake is told, not guessed at."""
    if not any(k in body for k in ("part", "fields", "back", "have")):
        return None
    part, fields, back, have = (body.get(k) for k in ("part", "fields", "back", "have"))
    if path == "status":
        if part not in PARTS:
            raise ValueError(f"part must be one of {', '.join(PARTS)}")
    elif part is not None:
        raise ValueError("part goes with the status only")
    if fields is not None:
        if path not in ROWS:
            raise ValueError("fields goes with history and daily only")
        if not (isinstance(fields, list) and 0 < len(fields) <= 40
                and all(isinstance(f, str) and re.fullmatch(r"[a-z][a-z0-9_]{0,39}", f) for f in fields)):
            raise ValueError("fields must be a list of column names")
    if back is not None:
        if path != "daily":
            raise ValueError("back goes with daily only")
        if not (isinstance(back, list) and 0 < len(back) <= 6
                and all(isinstance(r, list) and len(r) == 2 and all(map(_whole, r))
                        and 0 <= r[0] <= r[1] <= 4000 for r in back)):
            raise ValueError("back must be a list of pairs of days, such as [[0, 6], [364, 370]]")
    return Ask(part=part or "", fields=tuple(dict.fromkeys(fields or ())),
               back=tuple(map(tuple, back or ())), have=str(have or "")[:80], pack=body.get("pack") is True)


# ── the reply ────────────────────────────────────────────────────────────

def compact(obj):
    return json.dumps(obj, separators=(",", ":"), allow_nan=False)


def read(text):
    """SigenEnergyManager's answer. NaN and Infinity are not JSON to a
    browser: one figure that says so is not known, and costs no other."""
    reply = json.loads(text, parse_constant=lambda _name: None)
    if not isinstance(reply, dict) or set(reply) == {"error"}:      # an older version says a fault so, with a 200
        raise ValueError("SigenEnergyManager's answer holds no figures")
    return reply


def _number(value):
    return value if isinstance(value, (int, float)) and not isinstance(value, bool) \
        and math.isfinite(value) else None


def _reply(stamp, body, pack):
    head = {"stamp": stamp, "whole": True} if body.pop("whole", False) else {"stamp": stamp}
    return compact(packed(head, body) if pack else {**head, **body})


def _same(stamp):
    return compact({"stamp": stamp, "same": True})


# ── the status, in parts ─────────────────────────────────────────────────

def cut_status(status, first=None, today=None):
    """{part: {block: value}}. A block of `live` is one of the status's own;
    a block of the other two is one of theirs."""
    def less(table, names):
        return {k: v for k, v in table.items() if k not in names} if isinstance(table, dict) else table
    live = {**status, **{name: less(status[name], names) for name, names in LONG_TABLES.items() if name in status}}
    money = live.get("economics")
    if isinstance(money, dict) and "whole_house" in money:
        money["whole_house"] = less(money["whole_house"], (THIRTY_DAYS,))
    live.setdefault("first_forecast", first)        # these two blocks are the plugin's own
    live.setdefault("money_today", today)           # savings_model.money_today
    return {"live": live, **{name: status[name] if isinstance(status.get(name), dict) else {} for name in LONG_TABLES}}


def paid_on_top(status):
    """True when the status has a session, a free hour or a grid event in it,
    or anything that one of them has paid. The pages' paidFrom() (energy-calc.js)
    is the same rule."""
    def block(of, name):
        value = of.get(name) if isinstance(of, dict) else None
        return value if isinstance(value, dict) else {}
    octopus, axle = block(status, "octopus_sessions"), block(status, "vpp")
    paid = block(axle, "earnings")
    return bool(any(octopus.get(k) for k in ("windows", "upcoming", "history", "free_hour_credits"))
                or any(octopus.get(k) is not None for k in ("token_balance", "points_balance"))
                or axle.get("next_event") or paid.get("events_pending") or paid.get("lifetime_gbp") is not None)


class StatusFeed:
    """The status as it was last fetched, and which fetch last changed each of
    its blocks. take() is only ever called by one worker at a time: the pool
    runs one fetch for all who ask for the same thing."""

    def __init__(self):
        self._id = uuid.uuid4().hex[:8]     # this run's: a page that holds another's is sent the whole
        self._n = 0
        self._parts = {part: ({}, {}) for part in PARTS}

    def take(self, status, first=None, money=None):
        self._n += 1
        parts = {}
        for part, new in cut_status(status, first, money).items():
            old, gone = self._parts[part]
            blocks = {}
            for name, value in new.items():
                text = compact(value)
                blocks[name] = old[name] if name in old and old[name][0] == text else (text, value, self._n)
            gone = {**gone, **{name: self._n for name in old}}
            parts[part] = blocks, {name: n for name, n in gone.items() if name not in blocks}
        self._parts = parts
        return StatusCopy(self._id, self._n, parts)


class StatusCopy(NamedTuple):
    """One fetch, never changed after it is made: replies are written from it
    while the next comes in."""
    run: str
    n: int
    parts: dict             # part -> ({block: (text, value, fetch that changed it)}, {block that went: fetch})

    def answer(self, ask):
        blocks, gone = self.parts[ask.part]
        stamp = f"{self.run}.{ask.part}.{self.n}"
        had = re.fullmatch(rf"{self.run}\.{ask.part}\.(\d{{1,15}})", ask.have)
        had = int(had.group(1)) if had else -1
        if had > self.n:
            had = -1                            # not a stamp of ours
        news = {name: b[1] for name, b in blocks.items() if b[2] > had}
        went = [name for name, n in gone.items() if n > had]
        if had >= 0 and not news and not went:
            return _same(stamp)
        if len(news) < len(blocks):
            return _reply(stamp, {"data": news, "gone": went} if went else {"data": news}, ask.pack)
        body = {"whole": True, "data": news}    # all of it is new to the page, or none of it is left
        if not blocks:
            body.update(without=[ask.part], note=NOT_SENT)
        return _reply(stamp, body, ask.pack)


# ── days, half hours and the rest ────────────────────────────────────────

class Cut(NamedTuple):
    """One answer, ready to send."""
    stamp: str
    text: str

    def answer(self, ask):
        return _same(self.stamp) if ask.have == self.stamp else self.text


def cut(path, reply, ask, now):
    """A reply that is not the status, with what the page asked for and
    nothing else, and what is not known named beside it. `now` in seconds."""
    body = {"data": reply}
    if path in ROWS:
        rows = reply.get(ROWS[path])
        rows = [r for r in rows if isinstance(r, dict)] if isinstance(rows, list) else []
        if path == "history":
            placed = _joined(_placed(rows, now))
            rows = [row for _began, _ended, row in placed]
            body["missing"] = half_hours_missing(placed, reply.get("hours"), now)
            long = [{"at": i, "minutes": round((b - a) / 60)} for i, (a, b, _row) in enumerate(placed) if b - a > LONG]
            if long:                            # each holds a stop of up to three hours, or a silence, as well
                body["long"] = long
        else:
            rows = _days(rows, ask, now, body)
        if ask.fields:
            without = [f for f in ask.fields if rows and not any(f in r for r in rows)]
            if without:
                body.update(without=without, note=NOT_SENT)
            keep = dict.fromkeys(ALWAYS[path] + ask.fields)
            rows = [{f: r[f] for f in keep if f in r} for r in rows]
        body["data"] = {**reply, ROWS[path]: rows}
    stamp = hashlib.blake2b(compact(body).encode("ascii"), digest_size=6).hexdigest()
    return Cut(stamp, _reply(stamp, {"whole": True, **body}, ask.pack))


# ── half hours with no record (F-039) ────────────────────────────────────

def _moment(label):
    """A record's time as it is written, or None."""
    try:
        return datetime.fromisoformat(str(label)[:19]).replace(tzinfo=None)
    except ValueError:
        return None


def _seconds(moment):
    """A time on SigenEnergyManager's clock, in seconds: (the first time it was
    that, the last). They differ for the hour that comes twice in autumn, and
    for the one that spring leaves out."""
    both = [moment.replace(tzinfo=MANAGERS_ZONE, fold=fold).timestamp() for fold in (0, 1)]
    return min(both), max(both)


def _placed(rows, now):
    """[(began, ended, row)] in real seconds, earliest first. A row whose time
    cannot be read has no place, and is left out.

    SigenEnergyManager writes both times by the clock. Over the hour that spring
    leaves out they stand an hour further apart than the time between them; over
    the one that comes twice it writes the start as the end less the length. So
    the shorter span is the right one. With no start, or one later than the end,
    as older versions have it, it was half an hour.

    A record that ends in the hour that comes twice may be of either round. One
    begins where another ended, and the newest ended not long ago, so each goes
    where it joins on best."""
    out, twice = [], []
    for row in rows:
        ended, began = _moment(row.get("t")), _moment(row.get("start"))
        if ended is None:
            continue
        at, later = _seconds(ended)
        spans = [(ended - began).total_seconds(), at - _seconds(began)[0]] if began else []
        length = min((s for s in spans if s >= 0), default=HALF_HOUR)
        if later > at:
            twice.append([(at - length, at, row), (later - length, later, row)])
        else:
            out.append((at - length, at, row))

    def apart(one):
        """Seconds to the nearest record that has its place, or to now. Infinite
        where this one cannot be: after now, or where another stands."""
        began, ended, _row = one
        if ended > now or any(a + SLACK < ended and b - SLACK > began for a, b, _row in out):
            return math.inf
        return min([now - ended] + [min(abs(began - b), abs(ended - a)) for a, b, _row in out])
    while twice:
        rounds = min(twice, key=lambda both: min(map(apart, both)))
        twice.remove(rounds)
        out.append(min(rounds, key=apart))
    return sorted(out, key=lambda one: one[:2])


def _joined(placed):
    """The same without the records in which no counter moved: a house always
    uses something, so the inverter was silent. Its counters go on from where
    they stood, so the first record after a silence holds all that was used in
    it, and is given the start of the silence. One with no start of its own (an
    older version) may not hold it, and is left alone: then that time is
    missing, as it is when no record follows."""
    out, since, until = [], None, None
    for began, ended, row in placed:
        if since is not None and began - until > SLACK:
            since = None                        # a stop of over three hours: what went before is in no record
        if all(f in row for f in COUNTERS[:4]) and not any(_number(row.get(f)) for f in COUNTERS):
            since, until = began if since is None else since, ended
            continue
        if since is not None and _moment(row.get("start")):
            # As SigenEnergyManager writes one, over a change of the clocks too (see _placed).
            start = min(datetime.fromtimestamp(since, MANAGERS_ZONE).replace(tzinfo=None),
                        _moment(row["t"]) - timedelta(seconds=ended - since))
            began, row = since, {**row, "start": start.isoformat()}
        since = None
        out.append((began, ended, row))
    return out


def half_hours_missing(placed, hours, now):
    """[{at, after, until, minutes}]: each time longer than ten minutes for
    which there is no record. `at` is the place in the list of the first
    record after it; `after` and `until` are times as they are written, and
    `until` is null when nothing has been written since. The minutes are real
    ones: the hour the clocks skip in spring is not missing."""
    hours = hours if _number(hours) and hours > 0 else 24
    # The window begins where SigenEnergyManager's own does: so many hours back on the clock.
    opened = datetime.fromtimestamp(now, MANAGERS_ZONE).replace(tzinfo=None, microsecond=0) - timedelta(hours=hours)
    reach, after, out = _seconds(opened)[1], opened.isoformat(), []

    def note(at, until, seconds):
        out.append({"at": at, "after": after, "until": until, "minutes": round(seconds / 60)})
    for at, (began, ended, row) in enumerate(placed):
        if began - reach > SLACK:
            note(at, row.get("start") or (_moment(row["t"]) - timedelta(seconds=HALF_HOUR)).isoformat(), began - reach)
        if ended > reach:
            reach, after = ended, row["t"]
    if now - reach > STILL_COMING:
        note(len(placed), None, now - reach)
    return out


# ── days with no record, or with part of one ─────────────────────────────

def _day(row):
    try:
        return date.fromisoformat(str(row.get("date"))[:10])
    except ValueError:
        return None


def _battery_missed(row):
    """The battery's level moved by 5% or more, and next to no energy stands
    against it: that was not recorded (F-050). Power flow has the same rule."""
    hi, lo = _number(row.get("peak_soc")), _number(row.get("min_soc"))
    return hi is not None and lo is not None and hi - lo >= 5 and all((_number(row.get(f)) or 0) < 0.05 for f in BATTERY)


def _days(rows, ask, now, body):
    """The days asked for. Beside them in the reply:
      first    the oldest day SigenEnergyManager sent: when its records began,
               for a page that asks further back than they go
      missing  the days since then, of those asked for, that have no record
      partly   [{date, unread}]: the days that were not seen whole, by its own
               marks or by _battery_missed. `unread` names the columns nothing
               was read for: they go out as null, never as its 0.0."""
    days = {}
    for row in rows:
        if _day(row):
            days[_day(row)] = row
    body.update(first=None, missing=[], partly=[])
    if not days:
        return []
    first, newest = min(days), max(days)
    # A day is missed once it has been over for an hour: its record is written just after midnight.
    over = datetime.fromtimestamp(now - 3600, MANAGERS_ZONE).date() - timedelta(days=1)
    wanted = [first + timedelta(days=n) for n in range((max(newest, over) - first).days + 1)]
    if ask.back:
        wanted = [d for d in wanted if any(a <= (newest - d).days <= b or (a == 0 and d > newest) for a, b in ask.back)]
    out = []
    for d in wanted:
        row = days.get(d)
        if row is None:
            body["missing"].append(d.isoformat())
            continue
        marks = row.get("energy_unknown")
        unread = [f for k, f in UNREAD.items() if isinstance(marks, list) and k in marks]
        if not any(f in unread for f in BATTERY) and _battery_missed(row):      # where one is marked, the other was read
            unread += BATTERY
        unread = [f for f in unread if f in row and (not ask.fields or f in ask.fields)]
        if unread or row.get("energy_partial") is True:
            body["partly"].append({"date": d.isoformat(), "unread": unread})
        out.append({**row, **dict.fromkeys(unread)})
    body["first"] = first.isoformat()
    return out


# ── the day's first forecast (F-036) ─────────────────────────────────────

def _hours(value):
    """{"HH:00": kWh}, or None when it is anything else."""
    if not isinstance(value, dict) or not value:
        return None
    ok = all(re.fullmatch(r"(?:[01]\d|2[0-3]):00", str(h)) and _number(k) is not None for h, k in value.items())
    return dict(value) if ok else None


class FirstForecast:
    """The forecast of the day as it first stood. SigenEnergyManager fetches it
    anew every half hour and sends only the newest, which by the afternoon has
    seen half the day. So what it said first is kept here, in one small file,
    and a page can hold the day against it.

    Just after midnight the status still has yesterday's forecast, until the
    first fetch of the new day, and it has no date on it. So nothing is kept
    before SETTLED; and until the sun is due, all of it must still be to come."""

    def __init__(self):
        self.kept = None        # {date, seen, kwh, hours, late}

    def note(self, status, now):
        """Look at a status; `now` is the time in MANAGERS_ZONE. True when it
        held the day's first forecast."""
        if not self.wanted(now):
            return False
        solar = status.get("solar") if isinstance(status.get("solar"), dict) else {}
        hours, kwh, left = _hours(status.get("hourly_forecast")), _number(solar.get("today_kwh")), \
            _number(solar.get("remaining_kwh"))
        if hours is None:
            return False
        sun = [h for h, k in sorted(hours.items()) if k > 0]
        late = bool(sun) and now.strftime("%H:%M") >= sun[0]
        if not late and kwh is not None and left is not None and abs(kwh - left) > 0.15:
            return False                        # both come rounded to a tenth, so they may be one apart
        self.kept = {"date": now.strftime("%Y-%m-%d"), "seen": now.strftime("%H:%M"),
                     "kwh": kwh, "hours": hours, "late": late}
        return True

    def wanted(self, now):
        return self.today(now) is None and now.hour * 60 + now.minute >= SETTLED

    def today(self, now):
        kept = self.kept
        return kept if kept and kept["date"] == now.strftime("%Y-%m-%d") else None

    def load(self, path):
        """A file that is not there or cannot be read is no forecast, not a fault."""
        try:
            with open(path, encoding="utf-8") as f:
                was = json.load(f)
            hours, kwh = _hours(was["hours"]), _number(was["kwh"])
            date.fromisoformat(was["date"])
            if was["v"] == FILE_VERSION and hours and re.fullmatch(r"\d\d:\d\d", was["seen"]):
                self.kept = {"date": was["date"], "seen": was["seen"], "kwh": kwh,
                             "hours": hours, "late": was["late"] is True}
        except (OSError, ValueError, KeyError, TypeError):
            return

    def save(self, path):
        tmp = path + ".tmp"
        with os.fdopen(os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w", encoding="utf-8") as f:
            json.dump({"v": FILE_VERSION, **self.kept}, f)
        os.replace(tmp, path)


# ── the plugin's side ────────────────────────────────────────────────────

class EnergyFeedMixin:
    """What the off-path workers run for an Ask, and the file of the day's
    first forecast. The thread that answers a page runs _energy_source()
    alone, which fetches nothing."""
    _energy_lock = threading.Lock()

    def _energy_source(self, path, url=None, ask=None):
        """(key, producer) for _offpath_get. All parts of the status come from
        one fetch, under one key, so StatusFeed.take() has one caller at a
        time. Anything else is cut once for each way of asking."""
        if path == "status":
            return "energy:status", self._energy_status
        return (f"energy:{url} {ask._replace(have='')}",
                lambda: cut(path, read(self._sigen_fetch(url)), ask, time.time()))

    def _energy_status(self):
        status, now = read(self._sigen_fetch(f"{self._SIGEN_API_BASE}/status")), datetime.now(MANAGERS_ZONE)
        self._note_paid_on_top(status)
        first = self._energy_first()
        if first.note(status, now):
            try:
                first.save(self._energy_first_path())
            except Exception as exc:
                log(f"[Energy] the day's first forecast could not be saved, and will be lost at a restart: {exc}",
                    level="WARNING")
        feed = self.__dict__.get("_energy_feed")
        if feed is None:
            feed = self._energy_feed = StatusFeed()
        return feed.take(status, first.today(now), self._money_today(status, now.strftime("%Y-%m-%d"),
                                                                             now.hour * 60 + now.minute))

    def _note_paid_on_top(self, status):
        """Whether the page Paid on top has anything to show here. One status
        with something in it settles it for this run. One without is no proof:
        the manager reads Octopus every hour or so, and has none of it for a
        while after its own restart. So the first and the latest of them have to
        be PAID_NONE apart: hours in which nothing was read count for nothing."""
        if paid_on_top(status):
            self._paid_on_top_none = False
        elif getattr(self, "_paid_on_top_none", None) is not False:
            now = time.time()
            self._paid_on_top_none = ((getattr(self, "_paid_on_top_none", None) or (now,))[0], now)

    def _paid_on_top_here(self):
        """For config.js: False only where there is surely none of the three."""
        none = getattr(self, "_paid_on_top_none", None)
        return not none or none[1] - none[0] < PAID_NONE

    def _energy_first_path(self):
        return os.path.join(os.path.dirname(self._open_since_path()), "first_forecast.json")

    def _energy_first(self):
        with self._energy_lock:         # the loop and a worker may both be the first to ask
            first = self.__dict__.get("_first_forecast")
            if first is None:
                first = FirstForecast()
                try:
                    first.load(self._energy_first_path())
                except Exception:
                    pass
                self._first_forecast = first
            return first

    def _energy_tick(self):
        """From the plugin's loop, every 30 seconds: sees to it that the day's
        first forecast is caught with no page open. It only asks for the
        status. The worker keeps what it finds."""
        if not self._energy_first().wanted(datetime.now(MANAGERS_ZONE)) or time.time() < getattr(self, "_energy_next_look", 0):
            return
        self._energy_next_look = time.time() + LOOK_EVERY
        if self._sigen_available():
            self._offpath_get(*self._energy_source("status"), self.SIGEN_FRESH_SECONDS, wait=0, lane="sigen")
