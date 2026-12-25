#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    history_mixin.py
# Description: Everything that reads the SQL Logger history database: the
#              Graphs page's series and state lists, the Timeline page's day
#              replay, the per-string solar hours, and the primary-key window
#              helpers that keep every one of those queries PK-ranged (the
#              database has no ts index; a ts scan wedged the web server for
#              minutes on 15-Jul-2026). Split out of plugin.py in v3.30.0;
#              Plugin inherits it. The cache lifetimes (HISTORY_TTL and the
#              rest) stay on Plugin beside the off-path pool they belong to.
# Author:      CliveS & Claude Opus 5.5
# Date:        25-12-2026
# Version:     1.4 (a day begins with the last word that tells, not with "unknown")
#              1.3 (22-12-2026: each slot of a series carries its last value and when; an
#              on/off state is measured by time on, not by a count of records)
#              1.2 (review 16-12-2026: a compare of whole days lines up the same clock
#              time across a clock change; a number too long for a float is refused cleanly)
#              1.1 (3.104.0: offsetHours, a series window that ends in the past)

import json
import os
import re
import sys as _sys
import time
import heating_history
from datetime import datetime, timedelta, timezone

try:
    import indigo
except ImportError:
    pass
try:
    import history_db as _history_db
except ImportError:
    _history_db = None

# Optional PostgreSQL backend credentials, per key so one missing key never
# blanks the others. plugin.py has already put the Perceptive Automation
# folder on sys.path; it is repeated here so this module stands on its own.
_sys.path.insert(0, "/Library/Application Support/Perceptive Automation")
from dash_secrets import as_text, is_secret_name, secret
from dash_common import door_open01, is_garage_door, is_not_used
HISTORY_PG_HOST = secret("HISTORY_PG_HOST")
HISTORY_PG_PORT = secret("HISTORY_PG_PORT")
HISTORY_PG_USER = secret("HISTORY_PG_USER")
HISTORY_PG_PASSWORD = secret("HISTORY_PG_PASSWORD")
HISTORY_PG_DATABASE = secret("HISTORY_PG_DATABASE")

# Nothing written by any of the busy tables looked at, for this long, is the
# logger not running. That time is neither on nor off.
LOGGER_GAP_SECONDS = 900
# How many rows back an on/off state's last value before a window is looked
# for. A switch can go days unchanged on a table that writes every few seconds.
ONOFF_LOOKBACK_ROWS = 500000


# Settings, not measurements: each holds until it is changed, so the Chart
# draws a step at every real change. Averaged into slots they became slopes,
# and settings that never were.
HELD_STATES    = frozenset(("setpointheat", "setpointcool", "brightnesslevel",
                            "speedlevel", "speedindex"))
HELD_ROWS_MAX  = 5000          # past this a window is slotted, on each slot's last


def on_off_slots(rows, carried, start, end, bucket, gaps=()):
    """An on/off series worked out from time, not from a count of records.

    rows     [(epoch, value)] recorded between start and end, oldest first
    carried  the value in force at start, or None when it is not known
    gaps     [(from, to)] with no record at all: neither on nor off

    Returns (points, summary). Each point is one slot that has records: the
    old avg/min/max/n of those records, the last value and its time, and `on`,
    the share of the slot's known time it was on. The summary counts the times
    it was on and the seconds on, known and asked for."""
    spans, at, value = [], start, carried        # known time, and the value in it
    for when, v in rows:
        when = min(end, max(start, when))
        if value is not None and when > at:
            spans.append((at, when, value))
        at, value = when, v
    if value is not None and end > at:
        spans.append((at, end, value))
    for a, b in gaps:
        spans = [(c, d, v) for x, y, v in spans
                 for c, d in ((x, min(y, a)), (max(x, b), y)) if d > c]

    times, was_on = 0, False
    for v in ([] if carried is None else [carried]) + [v for _, v in rows]:
        times += v > 0.5 and not was_on
        was_on = v > 0.5

    slots = {}
    for when, v in rows:
        slots.setdefault((when // bucket) * bucket, []).append((when, v))
    points, first = [], 0
    for slot in sorted(slots):
        lo, hi = max(slot, start), min(slot + bucket, end)
        while first < len(spans) and spans[first][1] <= lo:
            first += 1
        on = known = 0
        k = first
        while k < len(spans) and spans[k][0] < hi:
            seconds = min(spans[k][1], hi) - max(spans[k][0], lo)
            known += seconds
            on += seconds if spans[k][2] > 0.5 else 0
            k += 1
        values = [v for _, v in slots[slot]]
        when, last = slots[slot][-1]
        points.append({"t": slot, "avg": sum(values) / len(values), "min": min(values),
                       "max": max(values), "n": len(values), "last": last, "lastT": when,
                       "on": on / known if known else None})
    return points, {"times": int(times),
                    "onSeconds": sum(b - a for a, b, v in spans if v > 0.5),
                    "knownSeconds": sum(b - a for a, b, _ in spans),
                    "spanSeconds": end - start}


def table_gaps(conn, table, i, j, start, end):
    """[(from, to)] inside start..end (epoch seconds) in which `table` has no
    row for LOGGER_GAP_SECONDS or more. i and j are the first row ids at or
    after start and end. Found by halving the id range, so a busy span costs a
    few primary-key seeks and not a read of every row."""
    def row(where, args, order="ASC"):
        return conn.execute(
            f"SELECT id, CAST(strftime('%s', ts) AS INTEGER) FROM \"{table}\" "
            f"WHERE {where} ORDER BY id {order} LIMIT 1", args).fetchone()
    before = row("id < ?", (i,), "DESC") or (i - 1, start)
    after = row("id >= ?", (j,)) or (j, end)
    found, todo = [], [(before, after)]
    while todo:
        a, b = todo.pop()
        lo, hi = max(a[1], start), min(b[1], end)
        if hi - lo < LOGGER_GAP_SECONDS:
            continue
        mid = max(a[0] + 1, (a[0] + b[0]) // 2)
        m = (row("id >= ? AND id < ?", (mid, b[0])) or
             row("id > ? AND id < ?", (a[0], mid), "DESC"))
        if m is None:
            found.append((lo, hi))
        else:
            todo += [(a, m), (m, b)]
    return sorted(found)


# Upper bound on one plausible PV string's instantaneous watts. Not a display
# clamp — a filter on what the SQL Logger already holds. SigenEnergyManager
# read the inverter's per-string CURRENT as unsigned until v5.84.0, so a
# string at its dawn or dusk zero-crossing logged 655.3 A (65534 raw = -2 as
# S16) and V*I put up to 219,667 W on a 4.275 kWp string. That is in this
# database on 21 days from 13-08-2026 and cannot be undone — rows are never
# rewritten — so the READER has to reject it. One such sample lifted an hour's
# mean by ~2 kW and took one day's South total from 9.8 kWh to 219.8 kWh.
#
# 15 kW sits in a measured gap, not a guessed one: across 383k logged rows the
# largest GENUINE per-string sample is 4,705 W and the smallest WRAPPED one is
# 32,832 W (the dusk figure falls with the string voltage, so a cap set by the
# 200 kW headline would miss the low-voltage end — 45,416 W at 69 V did slip a
# 50 kW cap). Filtering on watts rather than the current also matters: 97 of
# the bad rows have no current logged beside them, the SQL Logger writing only
# what changed. No residential string reaches 15 kW.
PV_STRING_SANE_MAX_W = 15000


class HistoryMixin:
    _pg_port_told = None        # the port that was no number and has been said so

    def _history_db_path(self):
        base = indigo.server.getInstallFolderPath()
        return os.path.join(base, "Logs", "indigo_history.sqlite")

    def _history(self):
        """The SQL Logger history, on whichever backend is configured.

        SQLite by default. A user whose SQL Logger writes to PostgreSQL sets
        the backend in Configure; credentials come from IndigoSecrets.py first
        and fall back to the dialog, per the secrets policy.
        """
        if _history_db is None:
            raise ValueError("history_db.py is missing from the plugin bundle")
        # getattr, not attribute access — this has to work before the prefs
        # dict exists (a never-configured install, and the contract tests).
        prefs = getattr(self, "pluginPrefs", None) or {}
        backend = str(prefs.get("historyBackend") or "sqlite").strip().lower()

        def _pick(secret, pref_key, default=""):
            v = as_text(secret) or prefs.get(pref_key) or default
            return str(v).strip()

        port = _pick(HISTORY_PG_PORT, "pgPort", "5432")
        try:
            port = int(port)
            self._pg_port_told = None
        except (TypeError, ValueError):
            # Guard the coercion — a blank or non-numeric port must not kill
            # the page, it should fall back and say so. Once for each slip: Health
            # comes this way every 30 seconds.
            lg = getattr(self, "logger", None)
            if lg and self._pg_port_told != port:
                lg.warning("[History] the PostgreSQL port is not a number — using 5432")
                self._pg_port_told = port
            port = 5432
        return _history_db.HistoryDB(
            backend=backend,
            sqlite_path=self._history_db_path(),
            pg_config={
                "host":     _pick(HISTORY_PG_HOST, "pgHost", "127.0.0.1"),
                "port":     port,
                "user":     _pick(HISTORY_PG_USER, "pgUser", "postgres"),
                "password": _pick(HISTORY_PG_PASSWORD, "pgPassword"),
                "database": _pick(HISTORY_PG_DATABASE, "pgDatabase", "indigo_history"),
            },
            logger=getattr(self, "logger", None),
        )

    @staticmethod
    def _wall_clock_offset(hours, now_epoch=None):
        """A whole number of days back, in hours, to the same clock time on
        this Mac (review 16-12-2026). The Timeline's compare asks for 24, 168
        or 720 hours; across a clock change the same wall-clock time is 23 or
        25 hours (167/169, 719/721) back, so a fixed offset drew the period
        before an hour out. mktime reads the Mac's own zone rules, the house's
        clock. Anything that is not whole days, or that the clock cannot
        answer, is left as it was. Whole seconds, so the answer (and the cache
        key built from it) stays the same within the hour."""
        if not (hours > 0) or hours % 24:
            return hours
        now = int(time.time() if now_epoch is None else now_epoch)
        try:
            wall = datetime.fromtimestamp(now) - timedelta(days=int(hours // 24))
            then = time.mktime(wall.timetuple())
        except (OverflowError, ValueError, OSError):
            return hours
        off = (now - then) / 3600.0
        return off if abs(off - hours) <= 2 else hours

    @staticmethod
    def _history_params(params):
        """The one reading of a history request's parameters (review
        24-09-2026). The cache key and the query used to parse them apart:
        "0.5" hours keyed as 24 but built a 30-minute series, and "Voltage"
        and "voltage" keyed apart, so two different questions could share an
        answer and one question could build twice. Both now read this.
        dev_id is None when it is not an integer."""
        import math
        try:
            dev_id = int(params.get("deviceId") or 0)
        except (ValueError, TypeError, OverflowError):
            dev_id = None
        state = re.sub(r"[^a-z0-9_]", "", str(params.get("state") or "").strip().lower())
        try:
            hours = float(params.get("hours") or 24)
        except (ValueError, TypeError, OverflowError):
            hours = 24.0
        if not math.isfinite(hours):
            hours = 24.0
        hours = min(2160.0, max(0.25, hours))
        try:
            max_points = min(1000, max(20, int(params.get("maxPoints") or 240)))
        except (ValueError, TypeError, OverflowError):
            max_points = 240
        action = str(params.get("action") or "series").strip().lower()
        action = action if action in ("states", "heating") else "series"
        if action == "heating":
            hours = min(168.0, hours)
        # How far back the window ENDS (3.104.0): 0 is "up to now"; the
        # Timeline's compare asks for the same length ending one period ago.
        try:
            offset = float(params.get("offsetHours") or 0)
        except (ValueError, TypeError, OverflowError):
            offset = 0.0
        if not math.isfinite(offset) or action != "series":
            offset = 0.0
        offset = min(2160.0, max(0.0, offset))
        offset = HistoryMixin._wall_clock_offset(offset)
        return {"action": action, "dev_id": dev_id, "state": state,
                "hours": hours, "max_points": max_points, "offset": offset}

    @staticmethod
    def _shown_columns(cols, dev_id):
        """The recorded readings a page may be shown. One whose name says that
        it holds a PIN, a key or a pairing code is left out, as it is from the
        device's own record: a guest may ask for history too (3.109.1). The
        logger keeps names in lower case, so the device says how it spells
        them (mqttPass, not mqttpass)."""
        try:
            own = {re.sub(r"[^a-z0-9_]", "", str(s).lower()): str(s) for s in indigo.devices[dev_id].states}
        except Exception:               # a device since deleted, and its spelling with it
            cols = [c for c in cols if not re.search(r"(?:pass|pwd|psw|psk|pin|code)\d*$", c["name"])]
            own = {}
        return [c for c in cols if not is_secret_name(own.get(c["name"], c["name"]))
                or c["name"].endswith("tokens") and c["type"] in ("int", "float")]        # a count of them is none

    def _history_query(self, params):
        """Shared core for the Bearer endpoint and the guest passthrough.
        params: {action: "states"|"series", deviceId, state?, hours?, maxPoints?}
        Returns a JSON-able dict; raises ValueError with a friendly message."""
        q = self._history_params(params)
        dev_id = q["dev_id"]
        if dev_id is None:
            raise ValueError("deviceId must be an integer")
        if dev_id <= 0:
            raise ValueError("deviceId required")

        hist = self._history()
        table = hist.quote(f"device_history_{dev_id}")
        try:
            conn = hist.connect()
        except _history_db.HistoryUnavailable as exc:
            raise ValueError(str(exc))
        try:
            # Real states only. The SQL Logger leaves an epoch-suffixed copy of
            # a column behind whenever a logged state changes type, so the
            # picker used to offer "batterysoc" alongside a dead
            # "batterysoc_1782308459229" — 17 such on the Sigen inverter alone.
            cols = self._shown_columns(hist.columns(conn, dev_id), dev_id)
            if not cols:
                raise ValueError(f"no history recorded for device {dev_id}")
            by_name = {c["name"]: c for c in cols}

            if q["action"] == "heating":
                try:
                    states = {str(k).lower(): v for k, v in dict(indigo.devices[dev_id].states).items()}
                except (KeyError, AttributeError, TypeError):
                    states = None
                result = heating_history.read_history(self, hist, conn, dev_id, by_name, q["hours"], states=states)
                result["decisions"] = {"items": [], "available": False}
                try:
                    device = indigo.devices[dev_id]
                    if device.pluginId == "uk.co.clives.ramses.esp":
                        zone = str(device.states.get("zoneName") or "")
                        if zone:
                            directory = os.path.join(indigo.server.getInstallFolderPath(),
                                "Preferences", "Plugins", "com.clives.indigoplugin.evohomecontrol", "logs")
                            result["decisions"] = heating_history.decisions(
                                directory, zone, result["start"], result["end"])
                except (KeyError, AttributeError, OSError):
                    pass  # History remains useful without the optional decision log.
                return result

            if q["action"] == "states":
                # count/min/max with no ts index is a FULL TABLE SCAN — on the
                # multi-million-row inverter table that is a multi-second read
                # lock against the logger, fired from the Graphs state picker.
                # ts is monotone in id, so the PK endpoints answer first/last
                # in two B-tree seeks; the row count becomes the id-span
                # estimate (display-only, slightly high across rowid gaps).
                try:
                    first = conn.execute(
                        f'SELECT id, ts FROM {table} ORDER BY id LIMIT 1')[0]
                    last = conn.execute(
                        f'SELECT id, ts FROM {table} ORDER BY id DESC LIMIT 1')[0]
                    rows_est = int(last[0]) - int(first[0]) + 1
                    first_ts, last_ts = first[1], last[1]
                except (IndexError, TypeError, ValueError):
                    rows_est, first_ts, last_ts = 0, "", ""
                return {"ok": True, "deviceId": dev_id,
                        "states": [c["name"] for c in cols],
                        # Types let the page step a boolean instead of sloping
                        # a line between 0 and 1.
                        "types": {c["name"]: c["type"] for c in cols},
                        "backend": hist.backend,
                        "rows": rows_est, "firstTs": first_ts, "lastTs": last_ts}

            requested = q["state"]
            if requested not in by_name:
                raise ValueError(f"state {requested!r} not recorded for device {dev_id}")
            col = hist.quote(requested)
            hours, max_points, offset = q["hours"], q["max_points"], q["offset"]
            bucket = max(60, int(hours * 3600 / max_points))

            # PK-range the window before touching it. The ts filter stays as
            # the correctness boundary; the rowid bound is what stops the
            # query full-scanning a multi-million-row table and locking the
            # SQL Logger out of its own writes (see _pk_window). With an
            # offset (3.104.0) the window also ends in the past, bounded the
            # same way at both ends.
            now_utc = datetime.now(timezone.utc).replace(tzinfo=None)
            cutoff = (now_utc - timedelta(hours=hours + offset)).strftime("%Y-%m-%d %H:%M:%S")
            end_cut = (now_utc - timedelta(hours=offset)).strftime("%Y-%m-%d %H:%M:%S") if offset else None
            lo, hi = self._pk_window(hist, conn, f"device_history_{dev_id}", cutoff, end_cut)
            pk_sql, pk_args = self._pk_clause(lo, hi if offset else None)
            ts_end = f"  AND ts < {hist.utc_now_minus(offset)} " if offset else ""

            # `requested` is guaranteed to be an existing column name (checked
            # against the live column list above), so interpolating it is
            # injection-safe. Same for the bucket size, which is an int.
            kind = by_name[requested]["type"]
            num = hist.as_real(col, kind)
            where = (f'WHERE ts >= {hist.utc_now_minus(hours + offset)} '
                     f'{ts_end}'
                     f"  AND {col} IS NOT NULL AND CAST({col} AS TEXT) != '' "
                     f'{pk_sql} ')
            # "end" is where the window ENDS: now itself, or one offset ago
            # for a compare (chartSeries draws to it).
            end = int(datetime.now(timezone.utc).timestamp() - offset * 3600)
            start = end - int(hours * 3600)

            def _f(v):
                try:
                    return float(v)
                except (TypeError, ValueError):
                    return None
            # The last value recorded BEFORE the window (3.73.13). The SQL
            # Logger writes a row only when a value changes, so a light left
            # on for a week has no row in "the last 24 hours" and the chart
            # said "Nothing recorded". Rowid-bounded both ends, so the seek
            # can never walk a whole table looking for a value that is not
            # there.
            reach = ONOFF_LOOKBACK_ROWS if kind == "bool" else 50000
            before = None
            if lo is not None:
                try:
                    prev = conn.execute(
                        f'SELECT {hist.epoch()}, {num} FROM {table} '
                        f"WHERE id < ? AND id >= ? AND {col} IS NOT NULL AND CAST({col} AS TEXT) != '' "
                        f'ORDER BY id DESC LIMIT 1',
                        (int(lo), max(0, int(lo) - reach))).fetchone()
                    if prev and _f(prev[1]) is not None:
                        before = {"t": int(prev[0]), "v": _f(prev[1])}
                except Exception:
                    before = None       # the chart is still drawn from what is in range

            extra = {}
            if kind == "bool":
                # An on/off state is measured by how long it was on (v1.3), so
                # its changes are read one by one. A switch changes rarely.
                rows = conn.execute(
                    f'SELECT {hist.epoch()}, {num} FROM {table} {where} ORDER BY id',
                    tuple(pk_args))
                changes = [(int(r[0]), _f(r[1])) for r in rows if _f(r[1]) is not None]
                try:
                    gaps = self._logger_gaps(hist, conn, start, end)
                except Exception:
                    gaps = []           # the figures then count a stopped logger as carried on
                points, extra["onoff"] = on_off_slots(
                    changes, before["v"] if before else None, start, end, bucket, gaps)
                if gaps:
                    extra["gaps"] = [list(g) for g in gaps]
            else:
                held = requested in HELD_STATES
                changes = None
                if held:
                    extra["held"] = True
                    changes = conn.execute(
                        f'SELECT {hist.epoch()}, {num} FROM {table} {where} '
                        f'ORDER BY id LIMIT {HELD_ROWS_MAX + 1}', tuple(pk_args)).fetchall()
            if kind != "bool" and changes is not None and len(changes) <= HELD_ROWS_MAX:
                points = [{"t": int(t), "avg": _f(v), "min": _f(v), "max": _f(v),
                           "n": 1, "last": _f(v), "lastT": int(t)}
                          for t, v in changes if _f(v) is not None]
            elif kind != "bool":
                # max(id) finds each slot's last row, fetched by its key.
                rows = conn.execute(
                    f'SELECT g.slot, g.mean, g.low, g.high, g.n, {hist.epoch("t.ts")}, '
                    f'       {hist.as_real("t." + col, kind)} '
                    f'FROM (SELECT ({hist.epoch()} / {bucket}) * {bucket} AS slot, '
                    f'             avg({num}) AS mean, min({num}) AS low, '
                    f'             max({num}) AS high, count(*) AS n, max(id) AS last_id '
                    f'      FROM {table} {where} GROUP BY 1) AS g '
                    f'JOIN {table} AS t ON t.id = g.last_id ORDER BY g.slot', tuple(pk_args))
                points = [{"t": int(r[0]), "avg": _f(r[1]), "min": _f(r[2]), "max": _f(r[3]),
                           "n": int(r[4]), "last": _f(r[6]), "lastT": int(r[5])} for r in rows]
                if held:
                    for point in points:
                        point["avg"] = point["last"]
            return {"ok": True, "deviceId": dev_id, "state": requested,
                    "type": kind, "backend": hist.backend,
                    "hours": hours, "bucketSeconds": bucket, "offsetHours": offset,
                    "now": end, "before": before, "points": points, **extra}
        finally:
            conn.close()

    def _logger_gaps(self, hist, conn, start, end):
        """[(from, to)] inside start..end with no record at all: the logger was
        not running. Told by the busiest tables, each from a different plugin,
        all going quiet at once. A quiet device on its own says nothing. With
        fewer than two tables busy enough to tell, no gap is claimed. SQLite
        only: on Postgres every probe is its own psql run."""
        if hist.backend != "sqlite":
            return []
        sizes = []
        for dev_id in hist.device_tables(conn):
            row = conn.execute(f'SELECT max(id) FROM "device_history_{dev_id}"').fetchone()
            if row and row[0]:
                sizes.append((int(row[0]), dev_id))
        utc = lambda e: datetime.fromtimestamp(e, timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
        need = 4 * (end - start) / LOGGER_GAP_SECONDS      # a row every few minutes
        picked, sources = [], set()
        for _size, dev_id in sorted(sizes, reverse=True)[:20]:
            try:
                source = indigo.devices[dev_id].pluginId
            except Exception:
                source = None
            source = source if isinstance(source, str) and source else dev_id
            if source in sources:
                continue
            table = f"device_history_{dev_id}"
            i = self._rowid_for_ts(conn, table, utc(start))
            j = self._rowid_for_ts(conn, table, utc(end))
            if j - i < need or not conn.execute(
                    f'SELECT id FROM "{table}" WHERE id < ? LIMIT 1', (i,)).fetchone():
                continue
            picked.append((table, i, j))
            sources.add(source)
            if len(picked) == 3:
                break
        if len(picked) < 2:
            return []
        table, i, j = picked[0]
        gaps = table_gaps(conn, table, i, j, start, end)
        for table, _i, _j in picked[1:]:
            gaps = [g for a, b in gaps for g in table_gaps(
                conn, table, self._rowid_for_ts(conn, table, utc(a)),
                self._rowid_for_ts(conn, table, utc(b)), a, b)]
        return gaps

    def handleHistoryQuery(self, action, dev=None, callerWaitingForResult=True):
        """POST /message/com.clives.indigoplugin.dashboards/historyQuery/
        Body: {"action": "states"|"series", "deviceId": N, "state": "...",
        "hours": N, "maxPoints": N}. Bearer-authenticated by IWS."""
        _refused = self._refuse_reflector(action)
        if _refused:
            return _refused
        params, _reply = self._request_body(action, refuse_reflector=False)
        if _reply:
            return _reply
        # Off the dispatch path (v3.20.0). Measured 18-09-2026 with the
        # parameters the Graphs page actually sends — action=series,
        # maxPoints=240, the 720 h chip, against the biggest history table
        # (4.0 M rows): 5.2-6.1 SECONDS on every call, uncached. Three and a
        # half times what timelineDay cost before 3.19.0, and one click reaches
        # it. The SQL is not at fault: it is PK-bounded through _pk_window and
        # buckets server-side, so SQLite returns 240 rows and not a million.
        # The time is SQLite scanning ~1.3 M rows in that id range with no
        # index to help, which is inherent — so the fix is where it runs.
        #
        # The guest passthrough at /guest/history uses the same key and
        # producer (v3.27.0), with a longer wait: it runs on the :8177 proxy's
        # own threads, so waiting there holds up nothing else.
        dev_id = self._history_params(params)["dev_id"] or 0
        if dev_id <= 0:
            # Checked HERE because it is free, so a malformed request is a 400
            # the page reports rather than something a worker discovers.
            return self._evo_reply({"ok": False, "error": "deviceId required"},
                                   status=400)

        key = self._history_key(params)
        state, payload = self._offpath_get(key, lambda: self._history_producer(params),
                                           self.HISTORY_TTL, wait=self.HISTORY_WAIT)
        if state == "fresh":
            # The producer separates the two failure kinds EXPLICITLY rather
            # than leaving the handler to guess one from the text of an
            # exception — which is exactly how timelineDay's bad-date path came
            # to answer 500 while its test passed.
            if payload.get("client_error"):
                return self._evo_reply({"ok": False, "error": payload["client_error"]},
                                       status=400)
            return self._evo_reply(payload["result"])
        if state == "failed":
            self.logger.error(f"[History] query failed: {payload}")
            return self._evo_reply({"ok": False, "error": payload}, status=500)
        return self._evo_reply(
            {"ok": False, "pending": True,
             "error": "the chart is still being built — try again shortly"},
            status=503)

    @classmethod
    def _history_key(cls, params):
        """Cache key for one question. Every parameter that changes the answer
        is in it, normalised by _history_params exactly as the query reads it,
        so two pages asking the same thing share a build and two different
        questions never collide."""
        q = cls._history_params(params)
        return "history:{}:{}:{}:{!r}:{}:{!r}".format(
            q["action"], q["dev_id"] or 0, q["state"], q["hours"], q["max_points"], q["offset"])

    def _history_producer(self, params):
        """Run the query on a worker. A ValueError from _history_query means
        the CALLER asked for something impossible — an unknown device or state,
        or a history database that is not there — and must come back as a 400,
        so it is returned as data. Anything else propagates, the pool records a
        failure, and the handler answers 500."""
        try:
            return {"result": self._history_query(params)}
        except ValueError as exc:
            return {"client_error": str(exc)}

    # ── Clock time on a clock-change day (review 24-09-2026) ─────────────
    # The SQL gives minutes ELAPSED since local midnight, which is exact and
    # cheap, but the page draws them on a 0-1440 CLOCK axis. On the 23-hour
    # March day everything after 01:00 sat an hour early, and on the 25-hour
    # October day an hour late, with the last hour clamped away. These map
    # elapsed time to clock time from the local UTC offset at each moment.

    @staticmethod
    def _clock_of(start_epoch, elapsed_min):
        """Clock minutes (0-1440) for a moment `elapsed_min` after the local
        midnight at `start_epoch`."""
        base = time.localtime(start_epoch).tm_gmtoff
        off = time.localtime(start_epoch + int(elapsed_min * 60)).tm_gmtoff
        return max(0.0, min(1440.0, elapsed_min + (off - base) / 60.0))

    @staticmethod
    def _dst_fold(start_epoch):
        """(change_min, shift_min) when the clocks go BACK during this local
        day, else None. change_min is the elapsed (and clock) minute at which
        they go back; the clock minutes change_min-shift_min .. change_min
        then happen twice."""
        base = time.localtime(start_epoch).tm_gmtoff
        end = time.localtime(start_epoch + 1500 * 60).tm_gmtoff
        if end >= base:
            return None
        lo, hi = 0, 1500                 # first elapsed minute on the new offset
        while lo < hi:
            mid = (lo + hi) // 2
            if time.localtime(start_epoch + mid * 60).tm_gmtoff == base:
                lo = mid + 1
            else:
                hi = mid
        return lo, (base - end) / 60.0

    def _clock_spans(self, start_epoch, spans):
        """Elapsed-minute spans -> clock-minute spans. An end of None means
        still active at the end of the day. A span that crosses the repeated
        hour of the October change covers that whole hour on the clock."""
        fold = self._dst_fold(start_epoch)
        out = []
        for s, e in spans:
            cs = self._clock_of(start_epoch, s)
            ce = 1440 if e is None else self._clock_of(start_epoch, e)
            if ce < cs and fold:
                change, shift = fold
                cs, ce = min(ce, change - shift), max(cs, change)
            if ce > cs:
                # Two places: with one, 12:08:58 is 12:09, and the page cuts a time to its minute.
                out.append([round(cs, 2) if cs else 0, ce if ce == 1440 else round(ce, 2)])
        return out

    def _timeline_garage_doors(self):
        """The garage doors, by id. No room lists them among its windows, so the
        Day left them out of what was opened (3.114.0)."""
        try:
            return [d.id for d in indigo.devices
                    if d.enabled and is_garage_door(d) and not is_not_used(d.name)]
        except Exception as exc:
            self.logger.debug(f"[Timeline] the garage doors could not be listed: {exc}")
            return []

    # How many words before the day are looked at for one that tells, and in how
    # many rows: most rows of a door are about something else and have none.
    CARRY_ROWS = 20
    CARRY_SPAN = 200

    def _timeline_active_spans(self, hist, conn, dev_id, col, bounds, info=None, reads=None):
        """Return active spans [[startMin, endMin], ...] (minutes from local
        midnight, 0-1440) for a device's boolean column on the given day.
        `bounds` = (start_epoch, start_utc, end_utc). Filters on the RAW ts
        (UTC, index-friendly) — wrapping ts in datetime(...,'localtime') in the
        WHERE would defeat the index and full-scan multi-million-row tables.
        Local minutes come from epoch arithmetic. `col` is caller-validated."""
        start_epoch, start_utc, end_utc = bounds
        table = f"device_history_{dev_id}"
        # PK-range the day before scanning it — see _pk_window. Without this
        # a timeline load full-scans every lane's table on the request thread.
        lo, hi = self._pk_window(hist, conn, table, start_utc, end_utc)
        pk_sql, pk_args = self._pk_clause(lo, hi)
        # State as of the start of the day (last transition strictly before it).
        # Bounded by the rowid of the day's first row: ts is monotone in id, so
        # the newest row with id < lo IS the last one before midnight, and the
        # planner answers it with a reverse B-tree seek. Until 2.95.1 this one
        # query ran BEFORE the PK window, unbounded and ts-ordered, once per
        # lane device — the full-scan-under-read-lock shape the PK-range work
        # removed everywhere else, left on the page most likely to be scrubbed
        # through a month of days.
        if lo is not None:
            carry = conn.execute(
                f'SELECT "{col}", {hist.epoch()}, id FROM "{table}" '
                f'WHERE id < ? AND "{col}" IS NOT NULL '
                f'ORDER BY id DESC LIMIT 1', (lo,)).fetchone()
        else:
            carry = conn.execute(
                f'SELECT "{col}", {hist.epoch()}, id FROM "{table}" '
                f'WHERE "{col}" IS NOT NULL AND ts < ? '
                f'ORDER BY ts DESC LIMIT 1', (start_utc,)).fetchone()
        reads = reads or self._as_bool01
        if carry and reads(carry[0]) is None:
            # A word that does not tell, such as the "unknown" of a plugin just
            # started again: what was known before it stands, as it does within
            # the day. The few rows next to it, by the key: never a search.
            carry = next((row for row in conn.execute(
                f'SELECT "{col}", {hist.epoch()} FROM "{table}" '
                f'WHERE id < ? AND id >= ? AND "{col}" IS NOT NULL '
                f'ORDER BY id DESC LIMIT {self.CARRY_ROWS}',
                (int(carry[2]), int(carry[2]) - self.CARRY_SPAN)).fetchall()
                if reads(row[0]) is not None), None)
        state = reads(carry[0]) if carry else 0
        # When the state the day opens with was recorded (3.73.13). A device
        # that stopped logging while it was on is drawn on from midnight every
        # day after; the page can now say since when.
        if state and info is not None:
            try:
                info["onSince"] = int(carry[1])
            except (TypeError, ValueError, IndexError):
                pass
        rows = conn.execute(
            f'SELECT ({hist.epoch()} - {start_epoch}) / 60.0, "{col}" '
            f'FROM "{table}" '
            f'WHERE "{col}" IS NOT NULL AND ts >= ? AND ts < ?{pk_sql} '
            f'ORDER BY ts ASC', (start_utc, end_utc, *pk_args)).fetchall()
        # Assembled in ELAPSED minutes, where time only runs forwards, then
        # put on the clock (see _clock_of).
        spans, open_at = [], (0 if state else None)
        for mn, v in rows:
            b = reads(v)
            if b is None:                            # a word that does not tell: what was known stands
                continue
            mn = max(0.0, float(mn))
            if b and open_at is None:
                open_at = mn
            elif not b and open_at is not None:
                if mn > open_at:
                    spans.append([open_at, mn])
                open_at = None
        if open_at is not None:
            spans.append([open_at, None])            # still active at day end
        return self._clock_spans(start_epoch, spans)

    def _timeline_day(self, date_str):
        """Build the timeline payload for one LOCAL day (YYYY-MM-DD)."""
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", date_str or ""):
            raise ValueError("date must be YYYY-MM-DD")
        hist = self._history()

        # UTC bounds of the LOCAL day. time.mktime honours the DST that was in
        # force on that date, so BST/GMT is handled for the bounds. We filter
        # the raw UTC ts against these (index-friendly), take minutes elapsed
        # since start_epoch, and put them on the clock with _clock_of, which is
        # what the page's 0-1440 axis means on the 23- and 25-hour days too.
        import time as _t
        naive = datetime.strptime(date_str, "%Y-%m-%d")
        start_epoch = int(_t.mktime(naive.timetuple()))
        # The NEXT local midnight, not +86400: a clock-change day is 23 or 25
        # hours long, and a fixed day put the last hour in the wrong bucket.
        end_epoch = int(_t.mktime((naive + timedelta(days=1)).timetuple()))
        start_utc = datetime.fromtimestamp(start_epoch, timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
        end_utc = datetime.fromtimestamp(end_epoch, timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
        bounds = (start_epoch, start_utc, end_utc)
        # Taken before anything is read: the day is known up to here and no
        # further, so the page must not carry an "on" past it.
        built = _t.time()

        # Device sets from the rooms map (already classified). Fall back to a
        # live rebuild if the file isn't there yet.
        try:
            with open(os.path.join(self._public_dashboards_dir(), "rooms.json"),
                      encoding="utf-8") as _f:
                rooms = json.load(_f).get("rooms", {})
        except Exception:
            rooms = (self._build_rooms_json() or {}).get("rooms", {})

        lanes_cfg = [
            ("presence", "Presence",       "motion",    "onoffstate",     "#34a0d6"),
            ("lights",   "Lights",         "lights",    "onoffstate",     "#ff9f0a"),
            ("doors",    "Doors & windows","windows",   "onoffstate",     "#af52de"),
            ("heating",  "Heating",        "radiators", "hvacheaterison", "#ff453a"),
        ]
        try:
            conn = hist.connect()
        except _history_db.HistoryUnavailable as exc:
            raise ValueError(str(exc))
        try:
            def has_col(dev_id, want):
                # Artefact-filtered, so the prefix fallback below can no longer
                # land on a dead "<state>_<epoch>" type-change duplicate — it
                # only ever finds a real variant such as "batterysoc_ui".
                cols = hist.column_names(conn, dev_id)
                if want in cols:
                    return want
                for c in cols:
                    if c.startswith(want):
                        return c
                return None

            lanes = []
            for key, label, cat, col, colour in lanes_cfg:
                ids = []
                for r in rooms.values():
                    ids += (r.get(cat) or [])
                garages = self._timeline_garage_doors() if key == "doors" else []
                ids += garages
                rows = []
                for dev_id in dict.fromkeys(ids):     # de-dup, keep order
                    # A garage door says it in words, in a column of its own.
                    cols = hist.column_names(conn, dev_id) if dev_id in garages else []
                    garage = "doorstate" in cols
                    real = "doorstate" if garage else has_col(dev_id, col)
                    if not real:
                        continue
                    info = {}
                    spans = self._timeline_active_spans(hist, conn, dev_id, real, bounds, info,
                                                        door_open01 if garage else None)
                    if spans:
                        row = {"id": dev_id,
                               "name": self._device_name(dev_id),
                               "spans": spans}
                        if garage:
                            # The state its chart can draw: words cannot be.
                            row["state"] = "doorstate_open" if "doorstate_open" in cols else ""
                        if info.get("onSince") and spans[0][0] == 0:
                            row["onSince"] = info["onSince"]
                        rows.append(row)
                rows.sort(key=lambda x: x["name"].lower())
                # `has`: how many devices of this kind the rooms list. With none,
                # "none today" would be said of something the house has not got.
                lanes.append({"key": key, "label": label, "colour": colour,
                              "has": len(dict.fromkeys(ids)), "devices": rows})

            energy = self._timeline_energy(hist, conn, bounds)
        finally:
            conn.close()
        out = {"ok": True, "date": date_str, "lanes": lanes, "energy": energy,
               "builtAt": int(built),
               "builtMin": 1440 if built >= end_epoch else
                           int(self._clock_of(start_epoch, (built - start_epoch) / 60))}
        # How long since the history file was written to (SQLite only). More
        # than a day means the SQL Logger is writing somewhere else, and
        # every lane here stopped at that moment.
        age = hist.source_age_seconds()
        if age is not None:
            out["historyAgeSeconds"] = int(age)
        return out

    def _timeline_energy(self, hist, conn, bounds):
        """Battery SOC + solar-power trace for the day, 5-min samples. Uses the
        same raw-ts / epoch approach as the lanes (index-friendly).

        Each point is the average of its five minutes. Where the last reading
        in them was something else, it is there too, as socEnd or pvEnd: that
        is the figure which stands until the next change. Solar's last change
        of the day is to nothing, and holding the average instead had the page
        saying 802 W all evening.

        None without SigenEnergyManager (3.48.6): the lane is left out, and an
        inverter device that outlived its plugin is not read for it."""
        if not self._sigen_available():
            return None
        start_epoch, start_utc, end_utc = bounds
        dev = self._sigen_inverter()
        if dev is None:
            return None
        inv = dev.id
        table = f"device_history_{inv}"
        # Artefact-filtered, so the startswith fallbacks below cannot land on a
        # dead "batterysoc_<epoch>" left behind by a logged type change.
        cols = hist.column_names(conn, inv)
        soc = "batterysoc" if "batterysoc" in cols else \
            next((c for c in cols if c.startswith("batterysoc") and not c.endswith("_ui")), None)
        pv = "pvpowerwatts" if "pvpowerwatts" in cols else \
            next((c for c in cols if c.startswith("pvpowerwatts") and not c.endswith("_ui")), None)
        if not soc:
            return None
        pv_sel = f', CAST("{pv}" AS REAL)' if pv else ", NULL"
        # A row counts when it carries EITHER reading. The SQL Logger writes
        # only the states that changed, so most solar rows have no battery
        # figure; filtering on the battery alone threw them away and the solar
        # trace was drawn from the few rows where both happened to change
        # (review 28-10 and 26-11-2026).
        has_reading = f'("{soc}" IS NOT NULL OR "{pv}" IS NOT NULL)' if pv else f'"{soc}" IS NOT NULL'
        # The inverter is the largest table in the DB — this is the single
        # worst offender for the lock-the-logger-out scan. PK-range it.
        lo, hi = self._pk_window(hist, conn, table, start_utc, end_utc)
        pk_sql, pk_args = self._pk_clause(lo, hi)
        rows = conn.execute(
            f'SELECT {hist.epoch()} - {start_epoch}, CAST("{soc}" AS REAL){pv_sel} '
            f'FROM "{table}" WHERE ts >= ? AND ts < ? AND {has_reading}'
            f'{pk_sql} '
            f'ORDER BY id', (start_utc, end_utc, *pk_args)).fetchall()
        blocks = {}
        for since, *values in rows:
            block = blocks.setdefault(int(since) // 300, ([], []))
            for kept, value in zip(block, values):
                if value is not None:
                    kept.append(value)
        # On the clock (see _clock_of). Time must only run forwards along a
        # trace, so the second pass through October's repeated hour is left
        # out rather than drawn back over the first.
        pts, last = [], -1.0
        for b5 in sorted(blocks):
            m = int(round(self._clock_of(start_epoch, b5 * 5)))
            if m <= last:
                continue
            last = m
            point = {"m": m}
            for key, values, dp in zip(("soc", "pv"), blocks[b5], (1, None)):
                point[key] = round(sum(values) / len(values), dp) if values else None
                if values and round(values[-1], dp) != point[key]:
                    point[key + "End"] = round(values[-1], dp)
            pts.append(point)
        return {"points": pts}

    @staticmethod
    def _hour_frac(hb, now_hour, now_frac):
        """Elapsed fraction of hour `hb`, or None when it hasn't started.

        A mean over an hour's samples only covers the part that HAS happened,
        so the current hour's energy is that mean scaled by how much of the
        hour has run. now_hour None = the day is not today, all hours whole."""
        if now_hour is None:
            return 1.0
        if hb > now_hour:
            return None                      # the future has no samples
        if hb == now_hour:
            return max(0.0, min(1.0, now_frac))
        return 1.0

    @staticmethod
    def _sane_avg_sql(col):
        """SQL for the mean of `col` over a group, ignoring impossible samples.

        Valid on both SQLite and PostgreSQL: BETWEEN, CASE and CAST are
        standard, and avg() skips NULLs on both. See PV_STRING_SANE_MAX_W for
        why a reader has to filter at all and how the bound was measured.
        """
        cast = f'CAST("{col}" AS REAL)'
        return (f'avg(CASE WHEN {cast} BETWEEN {-PV_STRING_SANE_MAX_W} '
                f'AND {PV_STRING_SANE_MAX_W} THEN {cast} END)')

    @staticmethod
    def _string_hours_payload(hour_rows, now_hour, now_frac):
        """Pure: hour-bucket rows -> (strings, site) 24-entry lists.

        hour_rows: [(hb, avg_w1..avg_w4, avg_site_w), ...] — hb is the local
        hour 0-23, avgs are mean watts over that hour's samples (None when a
        column had none). Mean power over the hour IS the hour's kWh at /1000
        — exact only if the samples are evenly spaced, which they effectively
        are while PV is moving (the logger writes on change, and PV changes
        every poll in daylight). Verified against the day's own total.

        An hour with no row stays None in BOTH lists — the page draws a gap
        rather than a fabricated zero (absent is never a reading). A row
        whose per-string columns are all absent still yields its site figure,
        which is what covers the days before per-string logging began.
        """
        strings = [None] * 24
        site = [None] * 24
        for row in hour_rows or []:
            try:
                hb = int(row[0])
            except (TypeError, ValueError):
                continue
            if not (0 <= hb <= 23):
                continue
            frac = HistoryMixin._hour_frac(hb, now_hour, now_frac)
            if frac is None:
                continue

            def _kwh(v):
                try:
                    return round(float(v) / 1000.0 * frac, 3)
                except (TypeError, ValueError):
                    return None

            parts = [_kwh(v) for v in row[1:5]]
            if all(p is not None for p in parts):
                strings[hb] = parts
            if len(row) > 5:
                s = _kwh(row[5])
                if s is not None:
                    site[hb] = s
        return strings, site

    @staticmethod
    def _metered_hours(means, counter, hours_run, clock_hour):
        """Pure: -> (strings, site) 24-entry lists, an hour's height being what
        the day counter went up by in it.

        means: {elapsed hour: (w1..w4 mean watts)} - present when the hour has
        any inverter row. counter: {elapsed hour: last day-counter reading}.
        hours_run: elapsed hours to walk. clock_hour: elapsed -> clock hour.

        The arrays only share the height out: their watts are measured before
        the inverter's losses. An hour with no row is None, and so is the next
        one if the counter rose, as that step covers more than an hour.
        """
        found = {}                               # clock hour -> (kWh, parts)
        prev, gap = 0.0, False
        for h in range(hours_run):
            value = parts = None
            if h not in means:
                gap = True
            else:
                end = counter.get(h, prev)
                if not (gap and end - prev > 0):
                    value = round(end - prev, 3)
                    if value < 0:
                        value = None
                prev, gap = end, False
            if value is not None:
                try:
                    watts = [max(0.0, float(w)) for w in means[h]]
                except (TypeError, ValueError):
                    watts = []
                if len(watts) == 4 and (sum(watts) > 0 or value == 0):
                    total = sum(watts) or 1.0
                    parts = [round(value * w / total, 3) for w in watts]
            ch = clock_hour(h)
            if ch in found:                      # the October hour, run twice
                was, was_parts = found[ch]
                value = None if value is None or was is None else round(was + value, 3)
                parts = ([round(a + b, 3) for a, b in zip(was_parts, parts)]
                         if value is not None and parts and was_parts else None)
            found[ch] = (value, parts)
        strings = [found.get(h, (None, None))[1] for h in range(24)]
        site = [found.get(h, (None, None))[0] for h in range(24)]
        return strings, site

    def _solar_string_hours(self, date_str):
        """Per-string AND site-total kWh per LOCAL hour of one day, from the
        inverter's pv1watts..pv4watts, pvpowerwatts and pvdailykwh history
        columns. PK-ranged like every other read of this DB.

        With a pvdailykwh column an hour's height is the meter's step (see
        _metered_hours). Without one (an older energy plugin) it is the mean
        watts.

        The site series matters as much as the strings: it has been logged
        for years, so it covers every hour of every day including those
        before per-string logging began — which is what lets BOTH pages draw
        a full day from this ONE call, with no second history fetch and no
        slot-midpoint approximation. hours=[] only when even the site column
        is missing."""
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", date_str or ""):
            raise ValueError("date must be YYYY-MM-DD")
        hist = self._history()

        import time as _t
        naive = datetime.strptime(date_str, "%Y-%m-%d")
        start_epoch = int(_t.mktime(naive.timetuple()))
        # The NEXT local midnight, not +86400: a clock-change day is 23 or 25
        # hours long, and a fixed day put the last hour in the wrong bucket.
        end_epoch = int(_t.mktime((naive + timedelta(days=1)).timetuple()))
        start_utc = datetime.fromtimestamp(start_epoch, timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
        end_utc = datetime.fromtimestamp(end_epoch, timezone.utc).strftime("%Y-%m-%d %H:%M:%S")

        dev = self._sigen_inverter()
        if dev is None:
            return {"ok": True, "date": date_str, "hours": [], "site": []}
        inv = dev.id

        try:
            conn = hist.connect()
        except _history_db.HistoryUnavailable as exc:
            raise ValueError(str(exc))
        try:
            cols = hist.column_names(conn, inv)
            if "pvpowerwatts" not in cols:
                return {"ok": True, "date": date_str, "hours": [], "site": []}
            pv_cols = [f"pv{i}watts" for i in range(1, 5)]
            have_strings = all(c in cols for c in pv_cols)
            # NULL placeholders keep the row shape fixed at 6 columns, so the
            # pure decoder never has to know whether strings are logged here.
            #
            # _sane_avg_sql nulls an implausible sample BEFORE avg(), which
            # ignores NULLs — so an hour keeps the mean of its real samples,
            # and an hour with nothing left yields NULL, which the page draws
            # as a gap rather than a fabricated figure.
            _sane_avg = self._sane_avg_sql
            sel = ", ".join(_sane_avg(c) if have_strings else "NULL"
                            for c in pv_cols)
            table = f"device_history_{inv}"
            metered = "pvdailykwh" in cols
            # With the meter every row counts in the arrays' means: they
            # change while the plant figure does not.
            plant_only = "" if metered else ' AND "pvpowerwatts" IS NOT NULL'
            lo, hi = self._pk_window(hist, conn, table, start_utc, end_utc)
            pk_sql, pk_args = self._pk_clause(lo, hi)
            rows = conn.execute(
                f'SELECT (({hist.epoch()} - {start_epoch}) / 3600) AS hb, {sel}, '
                f'       {_sane_avg("pvpowerwatts")} '
                f'FROM "{table}" WHERE ts >= ? AND ts < ?{plant_only}'
                f'{pk_sql} '
                f'GROUP BY hb ORDER BY hb', (start_utc, end_utc, *pk_args)).fetchall()
            readings = conn.execute(
                f'SELECT (({hist.epoch()} - {start_epoch}) / 3600) AS hb, '
                f'       CAST("pvdailykwh" AS REAL) '
                f'FROM "{table}" WHERE ts >= ? AND ts < ? AND "pvdailykwh" IS NOT NULL'
                f'{pk_sql} '
                f'ORDER BY ts', (start_utc, end_utc, *pk_args)).fetchall() if metered else []
        finally:
            conn.close()

        if metered:
            means = {int(r[0]): tuple(r[1:5]) for r in rows}
            # Ordered by time, so the last reading of each hour wins.
            counter = {int(h): float(v) for h, v in readings}
            hours_run = int(round((end_epoch - start_epoch) / 3600))
            # The current hour is the counter so far; later ones have not run.
            hours_run = max(0, min(hours_run, int((_t.time() - start_epoch) // 3600) + 1))
            strings, site = self._metered_hours(
                means, counter, hours_run,
                lambda h: int(self._clock_of(start_epoch, h * 60) // 60))
            return {"ok": True, "date": date_str, "hours": strings, "site": site}

        # The SQL buckets hours ELAPSED since local midnight; the chart's bars
        # are CLOCK hours (review 24-09-2026), which differ after the change
        # on the two clock-change days. The change falls at night, when there
        # is no solar to double-count in October's repeated hour.
        rows = [(int(self._clock_of(start_epoch, int(r[0]) * 60) // 60),) + tuple(r[1:])
                for r in rows]
        now = datetime.now()
        if date_str == now.strftime("%Y-%m-%d"):
            # Clock time too, to match the rows above.
            now_hour = now.hour
            now_frac = (now.minute * 60 + now.second) / 3600.0
        else:
            now_hour, now_frac = None, 1.0
        strings, site = self._string_hours_payload(rows, now_hour, now_frac)
        return {"ok": True, "date": date_str, "hours": strings, "site": site}

    def handleSolarStringHours(self, action, dev=None, callerWaitingForResult=True):
        """POST /message/com.clives.indigoplugin.dashboards/solarStringHours/
        Body: {"date": "YYYY-MM-DD"} (default: today, local). Bearer-authed
        upstream by IWS like every /message route. Cached 120 s — the chart
        polls with the page's 5-min history cycle, but several open pages
        must not each pay a history query."""
        if not self._sigen_available():
            # No SigenEnergyManager (3.48.3): there is no inverter history to
            # chart, so answer at once rather than scan the biggest table for
            # nothing. 200, not 503 — a 503 reads as "still building" and the
            # pages would poll it.
            return self._evo_reply({"ok": False, "reason": "sem_absent",
                                    "error": "SigenEnergyManager is not installed"})
        params, _reply = self._request_body(action)
        if _reply:
            return _reply
        date_str = str(params.get("date") or "").strip()
        if not date_str:
            date_str = datetime.now().strftime("%Y-%m-%d")
        # Validated here, on the dispatch path, so a bad date is a 400 and a 503
        # can only mean "not ready yet" — the same split handleTimelineDay makes.
        try:
            datetime.strptime(date_str, "%Y-%m-%d")
        except ValueError:
            return self._evo_reply(
                {"ok": False, "error": "date must be YYYY-MM-DD"}, status=400)
        # Off the dispatch path (v3.25.0), on the shared pool. It was the one
        # history read 3.19/3.20 left inline: a PK-ranged aggregate over the
        # inverter table, the biggest there is. The old one-slot cache also lost
        # today's entry whenever someone looked at another day.
        today = datetime.now().strftime("%Y-%m-%d")
        live  = date_str >= today
        ttl   = self.SOLAR_HOURS_TODAY_TTL if live else self.TIMELINE_PAST_TTL
        # Completeness is part of the key, as in handleTimelineDay: an entry
        # built while this was today holds a part day scaled to the hour it
        # was built, and must never be handed out as the finished day.
        state, payload = self._offpath_get(
            f"solarhours:{date_str}:{'live' if live else 'final'}",
            lambda: self._solar_string_hours(date_str), ttl,
            wait=self.SOLAR_HOURS_WAIT)
        if state == "fresh":
            return self._evo_reply(payload)
        if state == "failed":
            self.logger.debug(f"[SolarHours] build failed: {payload}")
            return self._evo_reply({"ok": False, "error": payload}, status=500)
        return self._evo_reply(
            {"ok": False, "pending": True,
             "error": "the solar chart is still being built — try again shortly"},
            status=503)

    def handleTimelineDay(self, action, dev=None, callerWaitingForResult=True):
        """POST /message/com.clives.indigoplugin.dashboards/timelineDay/
        Body: {"date": "YYYY-MM-DD"} (default: today, local). Bearer-authed."""
        _refused = self._refuse_reflector(action)
        if _refused:
            return _refused
        params, _reply = self._request_body(action, refuse_reflector=False)
        if _reply:
            return _reply
        date_str = str(params.get("date") or "").strip()
        if not date_str:
            date_str = datetime.now().strftime("%Y-%m-%d")
        # Check the date HERE, not on a worker. It is a pure string test costing
        # nothing on the dispatch path, and it keeps the two failure kinds
        # apart: a malformed date is a 400 the page reports to the user, while
        # a 503 means "not ready yet" and DashUI.message polls it. Deciding
        # that from the text of the exception instead — which is what the first
        # version of this did — got it wrong, because the real message reads
        # "date must be YYYY-MM-DD" and the guess looked for the word "format".
        try:
            datetime.strptime(date_str, "%Y-%m-%d")
        except ValueError:
            return self._evo_reply(
                {"ok": False, "error": "date must be YYYY-MM-DD"}, status=400)
        # A day the house has not reached is refused (3.73.13). It used to be
        # built: every device that is on now came back on from midnight to
        # midnight, for a date that had not started here.
        if date_str > datetime.now().strftime("%Y-%m-%d"):
            return self._evo_reply(
                {"ok": False, "error": "that day has not started at the house yet"}, status=400)
        # Off the dispatch path (v3.19.0). Measured at 1707 ms worst of three
        # on 18-09-2026 — the slowest endpoint in the plugin, and every
        # millisecond of it was a stall of everything else IWS was serving.
        # The query itself is not the problem: _rowid_for_ts already binary-
        # searches the integer PK because the history DB has no ts index. It is
        # simply a lot of correct small queries across a whole day, so the fix
        # is where it runs, not how it is written.
        #
        # A past day cannot change, so it is cached for the session; today's is
        # still being written, so it gets a minute.
        today = datetime.now().strftime("%Y-%m-%d")
        live  = date_str >= today
        ttl   = self.TIMELINE_TODAY_TTL if live else self.TIMELINE_PAST_TTL
        # Whether the day was complete when it was built goes in the KEY. The
        # reader picks the TTL, so with the date alone an entry built at 9pm
        # as "today" was read after midnight with the day-long past TTL and
        # served as the finished day, cut off at 9pm, for up to 24 hours.
        state, payload = self._offpath_get(
            f"timeline:{date_str}:{'live' if live else 'final'}",
            lambda: self._timeline_day(date_str), ttl,
            wait=self.TIMELINE_WAIT)
        if state == "fresh":
            return self._evo_reply(payload)
        if state == "failed":
            return self._evo_reply({"ok": False, "error": payload}, status=500)
        return self._evo_reply(
            {"ok": False, "pending": True,
             "error": "the history is still being put together — try again shortly"},
            status=503)

    def _pk_window(self, hist, conn, table, start_utc, end_utc=None):
        """Rowid bounds for a ts window, so a query can be PK-RANGED rather
        than ts-scanned. Returns (lo, hi); either may be None meaning
        "unbounded that end".

        This is not an optimisation, it is the difference between a query that
        holds a read lock for milliseconds and one that holds it for the whole
        table. `indigo_history.sqlite` has NO index on ts and runs
        journal_mode=delete, so a ts-filtered query full-scans AND blocks the
        SQL Logger's writes for the duration — that is exactly what wedged
        IWS and MCP for ~3 minutes on 15-Jul-2026. `_rowid_for_ts` was written
        then to fix it, but only Home Insights was ever moved onto it; Graphs
        and Timeline kept scanning, which is the wedge still being seen.

        Both backends (v2.95.1). This used to exempt Postgres on the belief
        that the SQL Logger indexes ts there — it does not; its Postgres DDL
        is `ts TIMESTAMP DEFAULT CURRENT_TIMESTAMP` with no index, so every
        ts-filtered query was a sequential scan inside a 10 s-capped psql
        subprocess on the plugin's one dispatch thread. The probes here are
        PK seeks, cheap on either engine. The ONE difference is the ts
        convention: `ts` is UTC on SQLite and session-LOCAL on Postgres, so
        _rowid_for_ts asks the connection to translate the bound (ts_key).
        """
        try:
            lo = self._rowid_for_ts(conn, table, start_utc)
            hi = self._rowid_for_ts(conn, table, end_utc) if end_utc else None
            return lo, hi
        except Exception as exc:
            # A probe failure must not cost the caller its data — fall back to
            # the ts filter, which is slow but correct.
            self.logger.debug(f"[History] PK-range probe failed on {table}: {exc}")
            return None, None

    @staticmethod
    def _pk_clause(lo, hi, alias="id"):
        """SQL fragment + params for the bounds _pk_window returned."""
        parts, args = [], []
        if lo is not None:
            parts.append(f" AND {alias} >= ?")
            args.append(lo)
        if hi is not None:
            parts.append(f" AND {alias} < ?")
            args.append(hi)
        return "".join(parts), args

    @staticmethod
    def _rowid_for_ts(conn, table, ts_utc):
        """Smallest rowid whose ts >= ts_utc, found by BINARY SEARCH on the
        integer PK. The SQL Logger appends chronologically, so ts is monotone
        in id — and the history DB has NO ts index and journal_mode=delete,
        meaning any full-table scan holds a read lock that BLOCKS the logger's
        writes (live-confirmed 15-Jul-2026: the first insights build wedged
        IWS + MCP for ~3 min doing exactly that on the 1.5GB DB). Every probe
        here is a PK-ranged point query, so locks stay microscopic.
        Returns None for an empty table; max(id)+1 if every row is older.
        `ts_utc` is UTC; the Python-side comparisons use the connection's own
        ts convention (ts_key) so the same code binary-searches a Postgres
        table, whose ts is session-local, correctly. A bare sqlite3 connection
        (the tests pass one) has no ts_key and compares UTC to UTC."""
        ts_key = conn.ts_key(ts_utc) if hasattr(conn, "ts_key") else ts_utc
        # min() and max() are fetched SEPARATELY on purpose. SQLite rewrites a
        # lone min()/max() over an INTEGER PRIMARY KEY into a B-tree seek, but
        # asking for BOTH in one statement defeats that and it full-scans —
        # measured on the 1.5M-row table here: `min(id), max(id)` together is
        # a SCAN at 96 ms, each alone is a SEARCH at 0.01 ms. Since this
        # function exists precisely to avoid full scans, having one on its
        # first line made every caller pay the cost it was written to remove.
        lo_row = conn.execute(f'SELECT min(id) FROM "{table}"').fetchone()
        if not lo_row or lo_row[0] is None:
            return None
        hi_row = conn.execute(f'SELECT max(id) FROM "{table}"').fetchone()
        lo, hi = int(lo_row[0]), int(hi_row[0])

        def probe(i):
            r = conn.execute(
                f'SELECT id, ts FROM "{table}" WHERE id >= ? ORDER BY id LIMIT 1',
                (i,)).fetchone()
            return (int(r[0]), r[1]) if r else None

        first = probe(lo)
        if first and str(first[1]) >= ts_key:      # ISO strings compare chronologically
            return first[0]
        last = conn.execute(
            f'SELECT id, ts FROM "{table}" WHERE id <= ? ORDER BY id DESC LIMIT 1',
            (hi,)).fetchone()
        if not last or str(last[1]) < ts_key:
            return hi + 1
        # Invariant: ts at lo < ts_key <= ts at hi. Ids may have gaps — each
        # probe lands on the first real row at/after the midpoint.
        while hi - lo > 1:
            mid = (lo + hi) // 2
            p = probe(mid)
            if p is None or str(p[1]) >= ts_key:
                hi = p[0] if (p and p[0] < hi) else mid
            else:
                lo = p[0]
        return hi
