#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    plugs_mixin.py
# Description: The Plugs page (3.69.0): what every plug that measures its own
#              energy costs a day, each one and all of them together, for
#              today, yesterday, the last 7 and the last 30 days.
#
#              PRICED AT THE CHEAP RATE ONLY (CliveS, 08-11-2026, as for the
#              Air page): the house runs from a battery filled in Flux's cheap
#              window, so every kWh is priced at that window's rate. Each day
#              is priced at the cheap rate published FOR that day, read from
#              the SQL Logger's history of elec_rates_today_json - the rate
#              went from 13.9p to 15.5p on 19-10-2026, and pricing October at
#              November's rate would be wrong. A day with no published list on
#              record shows its energy and no price.
#
#              Thirty days of readings is about 65,000 rows for one busy
#              Shelly, so a finished day is worked out once and kept in
#              plug_costs.json in the plugin's Preferences folder; after that
#              only today is read from the history on each request. All of it
#              runs off the dispatch path, on its own lane.
#
#              Also here: the things that must stay on, which the pages give
#              no switch (3.110.0, stay_on.py).
#              Plugin inherits this.
# Author:      CliveS & Claude Opus 5.6
# Date:        24-12-2026
# Version:     1.3 (3.113.0: the short replies)

try:
    import indigo
except ImportError:
    pass

import json
import os
import threading
import time
from datetime import date, datetime, timedelta, timezone

import device_cost as C
import history_db as _history_db
import stay_on as S
from dash_common import LEVOIT_DEVICE_TYPE, LEVOIT_PLUGIN_ID
from dash_util import is_lock

PLUGS_TTL = 300                 # the page asks every 5 minutes
PLUGS_WAIT = 0.15               # the page asks again: nobody else need wait for a first build
PLUGS_DAYS = 30                 # today and the 29 days before it
PLUGS_LEDGER = "plug_costs.json"
# 2 (3.73.4): the days kept under 1 were worked out before a change of unit
# and an impossible jump were set aside, and before a failed read stopped
# being kept as "nothing recorded". A ledger of another version is ignored
# and every finished day is worked out again from the history.
PLUGS_LEDGER_VERSION = 2
PLUGS_SETTLE_S = 15 * 60        # a day is kept only once it is this long over
RATES_VARIABLE = "elec_rates_today_json"
# The state a plug's watts are logged under, the first one its history has.
WATTS_COLUMNS = ("curenergylevel", "powerwatts", "power")


def day_starts(today, days=PLUGS_DAYS):
    """Local-midnight epochs for the last `days` days, oldest first, the last
    one today. mktime gives each its own offset, so a clocks-change day is
    23 or 25 hours long, as it really is."""
    out = []
    for back in range(days - 1, -1, -1):
        d = today - timedelta(days=back)
        out.append(int(time.mktime(datetime(d.year, d.month, d.day).timetuple())))
    return out


def plug_answering(dev):
    """Can this plug's readings be believed now? The pages' own rule
    (DashTile.isReachable): no errorState, and none of the ways a plugin says
    it cannot reach a device. errorState alone is not enough: ESPHome Bridge
    never sets it, and ShellyDirect (which does from 4.7.0) leaves it empty
    while Suppress Offline Alerts is ticked."""
    if str(getattr(dev, "errorState", "") or "").strip():
        return False
    try:
        states = dev.states
        for key in ("deviceOnline", "connected"):
            if key in states and str(states[key]).strip().lower() == "false":
                return False
        if "availability" in states and str(states["availability"]).strip().lower() == "offline":
            return False
    except Exception:
        pass
    return True


def build_report(plugs, starts, rates, now, unrecorded=None, history=True, kind=""):
    """The page's reply from plain data, so the tests need no database.

    plugs:  [{"id", "name", "room", "answering", "kwh": [kWh or None per day]}]
            None means nothing was recorded for the plug that day. A plug fed
            paired with another may carry "above": [True per day its own figure
            is not added up] and "countedIn": whose figure is added instead.
    starts: the day_starts the kwh lists line up with.
    rates:  [(pence, start_minute, end_minute) or None per day].
    unrecorded: [True for a day on which no meter wrote anything at all].
    history: False while the history cannot be read, so that a page can say why
    a day it has not kept is empty.
    kind: device_cost.rate_kind of today's prices.
    """
    n = len(starts)

    def priced(kwhs):
        return [C.cost_pence(k, r[0]) if (k is not None and r) else None
                for k, r in zip(kwhs, rates)]

    def span(kwhs, pences, a, b):
        """kWh and pence over days a..b-1 (indexes into the day lists)."""
        ks, ps = kwhs[a:b], pences[a:b]
        used = [k for k in ks if k is not None]
        kwh = round(sum(used), 3) if used else None
        known = [p for p in ps if p is not None]
        unpriced = any(p is None and k for p, k in zip(ps, ks))
        pence = round(sum(known), 2) if known else (0.0 if kwh == 0 else None)
        return {"kwh": kwh, "pence": pence, "unpriced": unpriced,
                "missing": sum(1 for x in (unrecorded or [])[a:b] if x)}

    def spans(kwhs, pences):
        return {
            "today": span(kwhs, pences, n - 1, n),
            "yesterday": span(kwhs, pences, n - 2, n - 1) if n > 1 else None,
            "week": span(kwhs, pences, max(0, n - 7), n),
            "month": span(kwhs, pences, 0, n),
        }

    out_plugs = []
    tot_k = [None] * n
    tot_p = [None] * n
    for p in plugs:
        kwhs = list(p["kwh"])
        pences = priced(kwhs)
        above = p.get("above") or [False] * n
        for i in range(n):
            if above[i]:
                continue                  # in the totals once, in its feeder's figure
            if kwhs[i] is not None:
                tot_k[i] = round((tot_k[i] or 0) + kwhs[i], 4)
            if pences[i] is not None:
                tot_p[i] = round((tot_p[i] or 0) + pences[i], 2)
        recorded = [i for i, k in enumerate(kwhs) if k is not None]
        since = since_day = None
        if recorded and recorded[0] > 0:
            first = datetime.fromtimestamp(starts[recorded[0]])
            since, since_day = first.strftime("%A %-d %B"), first.strftime("%Y-%m-%d")
        out_plugs.append({
            "id": p["id"], "name": p["name"], "room": p.get("room") or "",
            "answering": bool(p.get("answering", True)),
            # 3.74.0: one row for every plug that has since been disabled or
            # deleted, so the totals for past days do not change when it goes.
            "removed": bool(p.get("removed")),
            "names": list(p.get("names") or []),
            "countedIn": p.get("countedIn") or "",
            "meterDisagrees": p.get("meterDisagrees"),
            **spans(kwhs, pences),
            # sinceDay is the one to read: the page words it, with its year
            # when that is not this one (F-199). "since" is for a page that
            # was open before 3.113.0.
            "since": since, "sinceDay": since_day,
            "days": [{"kwh": k, "pence": c} for k, c in zip(kwhs, pences)],
        })
    out_plugs.sort(key=lambda x: (x["removed"], -(x["month"]["kwh"] or 0), x["name"].lower()))
    totals = spans(tot_k, tot_p)
    today_rate = rates[-1] if rates else None
    return {
        "ok": True,
        "at": int(now),
        "days": [datetime.fromtimestamp(s).strftime("%Y-%m-%d") for s in starts],
        "plugs": out_plugs,
        "totals": totals,
        "daily": [{"kwh": k, "pence": c} for k, c in zip(tot_k, tot_p)],
        "rate": {"pence": round(today_rate[0], 2), "words": C.rate_words(today_rate), "kind": kind} if today_rate else None,
        "unpricedDays": sum(1 for r in rates if not r),
        "history": bool(history),
    }


SPANS = ("today", "yesterday", "week", "month")


def brief_report(report):
    """The same report for the list on the Plugs page, a seventh of the size:
    no plug's own days, and each plug's four spans as two short lists in the
    order of SPANS. What a plug does not have is left out (F-045)."""
    def lean(p):
        spans = [p.get(s) or {} for s in SPANS]
        out = {"id": p["id"], "name": p["name"],
               "kwh": [s.get("kwh") for s in spans], "pence": [s.get("pence") for s in spans]}
        for key in ("room", "removed", "names", "countedIn", "meterDisagrees", "sinceDay"):
            if p.get(key):
                out[key] = p[key]
        if not p.get("answering", True):
            out["answering"] = False
        return out
    return dict(report, plugs=[lean(p) for p in report["plugs"]], brief=True)


def one_report(report, dev_id):
    """One plug of the report with its days, for its own page. plug is None for
    a device that keeps no count of its energy."""
    plug = next((p for p in report["plugs"] if p["id"] == dev_id and not p["removed"]), None)
    return dict({k: report[k] for k in ("ok", "at", "days", "rate", "unpricedDays", "history")}, plug=plug)


def removed_plugs_row(days, keys, live_ids, names, counted=None):
    """One plug row for the energy of plugs that are no longer listed, or None.

    A plug that is disabled or deleted stops being asked about, and its past
    days used to drop out of the 7-day and 30-day totals the moment it went
    (3.74.0). The finished days already kept for it are added up here under
    one row. Today is not in it: a plug that is gone records nothing today.

    days: the ledger's {day key: {"kwh": {"<id>": kWh or None}}}.
    keys: the page's day keys, oldest first, today last.
    live_ids: the ids of the plugs listed now.
    names: {"<id>": name} as last seen.
    counted(id, day index, kWh): True when this energy is in the total by way
    of another meter's figure for that day, so it is not added here."""
    live = {str(i) for i in live_ids}
    values = [None] * len(keys)
    seen = set()
    for i, key in enumerate(keys[:-1]):
        rec = days.get(key) or {}
        if rec.get("recorded") is False:
            continue                  # nothing was recorded that day, for anyone
        for dev_id, kwh in (rec.get("kwh") or {}).items():
            if dev_id in live or kwh is None:
                continue
            try:
                kwh = float(kwh)
            except (TypeError, ValueError):
                continue
            if counted is not None and counted(dev_id, i, kwh):
                continue
            values[i] = round((values[i] or 0) + kwh, 4)
            seen.add(dev_id)
    if not seen:
        return None
    known = sorted(str(names.get(d)) for d in seen if names.get(d))
    return {"id": 0, "name": "Plugs since removed", "room": "", "answering": True,
            "removed": True, "names": known, "kwh": values}


class PlugsMixin:
    _plugs_lock = threading.Lock()

    def handlePlugCosts(self, action, dev=None, callerWaitingForResult=True):
        """POST /message/com.clives.indigoplugin.dashboards/plugCosts/

        Body: {"brief": true} for the list (brief_report), {"id": 123} for one
        plug with its days (one_report), or {} for all of it (build_report).
        Reads only."""
        payload, _reply = self._request_body(action)
        if _reply:
            return _reply
        dev_id = payload.get("id")
        if dev_id is not None and (isinstance(dev_id, bool) or not isinstance(dev_id, int)):
            return self._evo_reply({"ok": False, "error": "id must be a device id"}, status=400)
        state, result = self._plug_report()
        if state == "fresh":
            # The one sum, whichever part of it is asked for.
            return self._evo_reply(one_report(result, dev_id) if dev_id is not None
                                   else brief_report(result) if payload.get("brief") is True else result)
        if state == "failed":
            self.logger.warning(f"[Plugs] adding up the plugs failed: {result}")
            return self._evo_reply({"ok": False, "error": str(result)}, status=500)
        return self._evo_reply({"ok": False, "pending": True, "error": "still adding it up"}, status=503)

    def _plug_report(self):
        """(state, build_report's reply) from the off-path pool. The Plugs page
        and the Air page ask through here, so there is one sum between them."""
        # The marks are part of the key, so a save shows on the next request,
        # and so is the day: a sum from before midnight is not today's after it.
        links = self._fed_by()
        key = f"plugCosts {date.today().isoformat()}" + (f" {sorted(links.items())}" if links else "")
        return self._offpath_get(key, self._plug_costs, PLUGS_TTL, wait=PLUGS_WAIT, lane="plugs")

    # ---- the meters ------------------------------------------------------

    def _plug_meters(self):
        """[(device, (state, column, kind))] for every enabled device that
        measures its own energy."""
        out = []
        for dev in indigo.devices:
            try:
                if not dev.enabled or self._not_used(dev):
                    continue
                # globalProps: another plugin's pluginProps read empty here.
                meter = C.meter_for(dev.pluginId, dev.states.keys(), dev.deviceTypeId,
                                    dev.globalProps.get(dev.pluginId),
                                    switch=dev.__class__.__name__ in ("RelayDevice", "DimmerDevice"))
            except Exception:
                continue
            if meter:
                out.append((dev, meter))
        return out

    def _fed_by(self):
        """{child id: parent id} as Settings has it."""
        return C.fed_by_links((getattr(self, "cfg_store", None) or {}).get("meterFedBy"))

    def _meter_choices(self):
        """[{id, name}] Settings offers for "is fed by": every plug the Plugs
        page lists and every meter it adds up the watts of."""
        found = {}
        try:
            for dev, _meter in self._plug_meters():
                found[dev.id] = dev.name
            running, now = {}, datetime.now()
            for dev in indigo.devices:
                if dev.id not in found and not self._not_used(dev) \
                        and self._mains_row(dev, running, now) is not None:
                    found[dev.id] = dev.name
        except Exception as exc:
            self.logger.warning(f"[Settings] could not list the meters ({exc})")
        return sorted(({"id": i, "name": n} for i, n in found.items()),
                      key=lambda x: x["name"].lower())

    # ---- what must stay on (3.110.0) --------------------------------------

    def _stay_on_rows(self, devices=None):
        """[(id, name, True when the device says so itself)] for all that
        Settings can mark as having to stay on: every plug and switch, and
        every meter that has no switch. A lock is neither. A meter that feeds
        others is a circuit's, and so is no one thing's."""
        feeding = set(self._fed_by().values())
        rows = []
        for dev in (indigo.devices if devices is None else devices):
            try:
                kind, type_id = dev.__class__.__name__, dev.deviceTypeId or ""
                if self._not_used(dev):
                    continue
                if kind == "RelayDevice":
                    if is_lock(dev):
                        continue
                    itself = S.plug_says_so(dev.name, type_id, self._has_word(dev.name, self._LIGHT_WORDS))
                elif kind in ("SensorDevice", "Device") and dev.pluginId \
                        and C.meter_for(dev.pluginId, dev.states.keys(), type_id):
                    itself = type_id not in S.CIRCUIT_METERS and dev.id not in feeding
                else:
                    continue
                rows.append((dev.id, dev.name, itself))
            except Exception:
                continue
        return rows

    def _must_stay_on(self):
        """The device ids config.js gives the pages, lowest first. Asked in
        startup and every 30 seconds, so it never raises: while the devices
        cannot be listed, what was said last stands, because an empty list
        would hand a freezer its switch back."""
        said = S.choices((getattr(self, "cfg_store", None) or {}).get("mustStayOn"))
        try:
            self._stay_on_seen = self._stay_on_rows()
        except Exception as exc:
            self.logger.debug(f"[Settings] what must stay on: the devices could not be listed ({exc})")
        return S.settled(getattr(self, "_stay_on_seen", ()), said)

    def _stay_on_choices(self, devices):
        """[{id, name, itself}] by name, for the tick boxes in Settings."""
        try:
            return sorted(({"id": i, "name": n, "itself": itself} for i, n, itself in self._stay_on_rows(devices)),
                          key=lambda x: x["name"].lower())
        except Exception as exc:
            self.logger.warning(f"[Settings] could not list what must stay on ({exc})")
            return []

    # ---- a thing and the plug it is on (3.110.1) ---------------------------

    # Where each of these plugins' own settings name the plug a thing runs from:
    # an air purifier's "Plug it is on", an RF fire's or lamp's "Power meter".
    _PLUG_PROPS = {LEVOIT_PLUGIN_ID: "powerPlug", "com.clives.indigoplugin.broadlinkrf": "feedbackDevice"}

    @staticmethod
    def _power_plug(dev):
        """The plug a thing says it runs from, or 0 where it names none or one
        that is gone."""
        # Another plugin's props: pluginProps reads empty from here, globalProps does not.
        try:
            props = dev.globalProps.get(dev.pluginId) or {}
            plug_id = int(str(props.get(PlugsMixin._PLUG_PROPS[dev.pluginId]) or "0"))
            return plug_id if plug_id and plug_id in indigo.devices else 0
        except (KeyError, TypeError, ValueError, AttributeError):
            return 0

    def _powered_by(self):
        """{"<device id>": plug id} for config.js, so that What's on shows such
        a thing and its plug as the one thing they are. Ids only. Asked with the
        list above, and like it never raises: while the devices cannot be
        listed, what was said last stands."""
        try:
            pairs = ((dev, self._power_plug(dev)) for plugin_id in self._PLUG_PROPS for dev in indigo.devices.iter(plugin_id)
                     if plugin_id != LEVOIT_PLUGIN_ID or dev.deviceTypeId == LEVOIT_DEVICE_TYPE)
            self._powered_seen = {str(dev.id): plug_id for dev, plug_id in pairs if plug_id and plug_id != dev.id}
        except Exception as exc:
            self.logger.debug(f"[Config] which plug a thing is on: the devices could not be listed ({exc})")
        return dict(getattr(self, "_powered_seen", None) or {})

    def _plug_room(self, dev):
        """The room a plug is in: its folder, where Settings says that the
        folder is a room, else "". A plugin's own folder is none (F-145)."""
        try:
            name = indigo.devices.folders[dev.folderId].name if dev.folderId else ""
            return name if name in self._room_folders() else ""
        except Exception:
            return ""

    # ---- the ledger of finished days --------------------------------------

    def _plug_ledger_path(self):
        base = indigo.server.getInstallFolderPath()
        d = os.path.join(base, "Preferences", "Plugins", self.pluginId)
        os.makedirs(d, exist_ok=True)
        return os.path.join(d, PLUGS_LEDGER)

    def _plug_ledger_load(self):
        try:
            with open(self._plug_ledger_path(), encoding="utf-8") as f:
                data = json.load(f)
            if isinstance(data, dict) and data.get("v") == PLUGS_LEDGER_VERSION \
                    and isinstance(data.get("days"), dict):
                return data
        except FileNotFoundError:
            pass
        except Exception as exc:
            self.logger.warning(f"[Plugs] {PLUGS_LEDGER} could not be read ({exc}); working it out again")
        return {"v": PLUGS_LEDGER_VERSION, "days": {}}

    def _plug_ledger_save(self, ledger):
        path = self._plug_ledger_path()
        tmp = f"{path}.tmp.{threading.get_ident()}"
        try:
            with open(tmp, "w", encoding="utf-8") as f:
                json.dump(ledger, f, separators=(",", ":"))
            os.replace(tmp, path)
        except Exception as exc:
            try:
                os.remove(tmp)
            except OSError:
                pass
            self.logger.warning(f"[Plugs] could not save {PLUGS_LEDGER} ({exc})")

    # ---- the history --------------------------------------------------------

    def _plug_rows(self, hist, conn, dev_id, col, start_epoch):
        """[(epoch, value)] for one state from start_epoch to now, led by the
        last reading before start_epoch so the first slice has a start.
        None when the plug has no history table or no such column."""
        if col not in hist.column_names(conn, dev_id):
            return None
        table = f"device_history_{int(dev_id)}"
        start_utc = datetime.fromtimestamp(start_epoch, timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
        lo, _hi = self._pk_window(hist, conn, table, start_utc)
        pk_sql, pk_args = self._pk_clause(lo, None)
        rows = conn.execute(
            f'SELECT {hist.epoch()}, CAST("{col}" AS REAL) FROM "{table}" '
            f'WHERE ts >= ? AND "{col}" IS NOT NULL{pk_sql} ORDER BY id',
            (start_utc, *pk_args)).fetchall()
        lead = []
        if lo is not None:
            lead = conn.execute(
                f'SELECT {hist.epoch()}, CAST("{col}" AS REAL) FROM "{table}" '
                f'WHERE id < ? AND "{col}" IS NOT NULL ORDER BY id DESC LIMIT 1', (lo,)).fetchall()
        return [(int(e), float(v)) for e, v in list(lead) + list(rows) if e is not None and v is not None]

    @staticmethod
    def _rate_history(hist, conn, var_id, start_epoch):
        """[(epoch, rates json)] written to the rates variable since
        start_epoch, oldest first. [] when nothing was written. Raises when
        the read fails, so a failure is not kept as "no price"."""
        table = f"variable_history_{int(var_id)}"
        start_utc = datetime.fromtimestamp(start_epoch, timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
        rows = conn.execute(
            f'SELECT {hist.epoch()}, value FROM "{table}" WHERE ts >= ? ORDER BY id',
            (start_utc,)).fetchall()
        return [(int(e), v) for e, v in rows if e is not None and v]

    def _day_recorded(self, hist, conn, meters, start, end):
        """True when any listed meter wrote anything between start and end,
        False when none did, None when no meter has a history at all. The
        SQL Logger writes only on a change, so one quiet plug proves nothing.
        Raises when a read fails."""
        start_utc, end_utc = (datetime.fromtimestamp(s, timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
                              for s in (start, end))
        any_table = None
        for dev, _meter in meters:
            if not hist.column_names(conn, dev.id):
                continue
            any_table = False
            table = f"device_history_{int(dev.id)}"
            lo, hi = self._pk_window(hist, conn, table, start_utc, end_utc)
            pk_sql, pk_args = self._pk_clause(lo, hi)
            if conn.execute(f'SELECT 1 FROM "{table}" WHERE ts >= ? AND ts < ?{pk_sql} LIMIT 1',
                            (start_utc, end_utc, *pk_args)).fetchone():
                return True
        return any_table

    # ---- the producer -----------------------------------------------------

    def _plug_costs(self):
        """Off the dispatch path: build_report for every plug."""
        with self._plugs_lock:
            return self._plug_costs_locked()

    def _plug_costs_locked(self):
        now = time.time()
        today = date.today()
        starts = day_starts(today)
        keys = [datetime.fromtimestamp(s).strftime("%Y-%m-%d") for s in starts]
        meters = self._plug_meters()
        ledger = self._plug_ledger_load()
        days = ledger["days"]

        try:
            rates_var = indigo.variables[RATES_VARIABLE]
            rates_now = C.cheap_rate(rates_var.value)
            tariff = C.rate_kind(rates_var.value)
            rates_var_id = rates_var.id
        except Exception:
            rates_now, rates_var_id, tariff = None, None, ""

        hist = conn = None
        try:
            hist = self._history()
            conn = hist.connect()
        except (ValueError, _history_db.HistoryUnavailable) as exc:
            self.logger.debug(f"[Plugs] no history ({exc}); today only, from the plugs")
            hist = conn = None

        changed = False
        try:
            # Which finished days still need working out, and for whom.
            missing, missing_watts = {}, {}
            for i, key in enumerate(keys[:-1]):
                rec = days.get(key) or {}
                kwh = rec.get("kwh") or {}
                watts = rec.get("watts") or {}
                need = [dev.id for dev, _m in meters if str(dev.id) not in kwh]
                need_w = [dev.id for dev, _m in meters if str(dev.id) not in watts]
                if need or need_w or "rate" not in rec:
                    missing[i] = need
                    if need_w:
                        missing_watts[i] = need_w

            # A read that FAILS is not an answer (3.73.4). Kept, it stayed
            # "nothing recorded" or "no price" until the day left the page:
            # one page load while the database was busy blanked the day.
            failed = {}                # device id -> why, and "rates" -> why
            rates_by_day = {}
            if conn is not None and rates_var_id is not None and any("rate" not in (days.get(keys[i]) or {}) for i in missing):
                try:
                    published = self._rate_history(hist, conn, rates_var_id, starts[min(missing)])
                except Exception as exc:
                    failed["rates"] = str(exc)
                else:
                    for i in missing:
                        end = starts[i + 1]
                        rates_by_day[i] = C.rate_for_day(published, starts[i], end)

            # A finished day on which no meter wrote anything was not recorded.
            unrecorded, unprobed = set(), set()
            for i, need in missing.items():
                rec = days.get(keys[i]) or {}
                if conn is None or not need or rec.get("recorded") is False \
                        or any((rec.get("kwh") or {}).values()):
                    continue
                try:
                    if self._day_recorded(hist, conn, meters, starts[i], starts[i + 1]) is False:
                        unrecorded.add(i)
                except Exception as exc:
                    unprobed.add(i)
                    failed[f"day {keys[i]}"] = str(exc)

            per_dev = {}
            per_watts, watts_failed = {}, set()     # what each day's watts add up to
            for dev, (state, col, kind) in meters:
                need_days = [i for i, need in missing.items() if dev.id in need]
                need_days += [i for i, need in missing_watts.items() if dev.id in need]
                first_i = min(need_days) if need_days else len(starts) - 1
                values = [None] * len(starts)
                rows = None
                if conn is not None:
                    try:
                        rows = self._plug_rows(hist, conn, dev.id, col, starts[first_i])
                    except Exception as exc:
                        failed[dev.id] = f"{dev.name}: {exc}"
                        rows = None
                # No reading of the counter on record is no figure, not nought,
                # and so is any day that ended before the first one (rows[0] is
                # it, when there is none before the window).
                if rows:
                    slices = C.slices_for(rows, kind)
                    if kind == "daily":
                        # The first reading of a day's running total has nothing
                        # before it to be measured from, and is use since midnight.
                        lead = C.first_reading_slice(rows, starts[first_i])
                        if lead:
                            slices = [lead] + slices
                    got = C.daily_kwh(slices, starts[first_i:])
                    for j, kwh in enumerate(got):
                        i = first_i + j
                        end = starts[i + 1] if i + 1 < len(starts) else now
                        values[i] = None if rows[0][0] >= end else kwh
                # Today can only be counted short: the logged figure after a gap in
                # the logging, the plug's own after a restart. So the larger of the
                # two, unless the plug says its count belongs to another day.
                if kind == "daily":
                    try:
                        if str(dev.states.get("energyDate") or "") in ("", today.isoformat()):
                            own = round(float(dev.states[state]), 4)
                            if values[-1] is None or own > values[-1]:
                                values[-1] = own
                    except (KeyError, TypeError, ValueError):
                        pass
                for i in unrecorded:
                    values[i] = None
                per_dev[dev.id] = values

                # And the same days by the plug's own watts, to check the meter.
                sums = [None] * len(starts)
                if conn is not None:
                    try:
                        have = hist.column_names(conn, dev.id)
                        watts_col = next((c for c in WATTS_COLUMNS if c in have), None)
                        if watts_col and need_days:
                            drawn = self._plug_rows(hist, conn, dev.id, watts_col, starts[first_i])
                            sums[first_i:] = C.watts_kwh(drawn or [], starts[first_i:])
                    except Exception as exc:
                        watts_failed.add(dev.id)
                        failed[f"watts {dev.id}"] = f"{dev.name}: {exc}"
                per_watts[dev.id] = sums

            # Keep the finished days that have settled. Never without the
            # history: a day kept as "nothing recorded" would stay so for good.
            for i, need in missing.items():
                if conn is None or i in unprobed or now < starts[i + 1] + PLUGS_SETTLE_S:
                    continue
                rec = days.setdefault(keys[i], {})
                rec.setdefault("kwh", {})
                for dev_id in need:
                    if dev_id in failed:
                        continue                  # asked again next time
                    rec["kwh"][str(dev_id)] = per_dev[dev_id][i]
                for dev_id in missing_watts.get(i, ()):
                    if dev_id not in watts_failed:
                        rec.setdefault("watts", {})[str(dev_id)] = per_watts[dev_id][i]
                if i in unrecorded:
                    rec["recorded"] = False
                if "rate" not in rec and i in rates_by_day:
                    r = rates_by_day[i]
                    rec["rate"] = list(r) if r else None
                changed = True
        finally:
            if conn is not None:
                try:
                    conn.close()
                except Exception:
                    pass

        # Said once per run of failures, not every five minutes of an outage.
        if failed and not getattr(self, "_plugs_read_failed", False):
            first_why = next(iter(failed.values()))
            self.logger.warning(
                f"[Plugs] the history could not be read for {len(failed)} "
                f"{'thing' if len(failed) == 1 else 'things'} ({first_why}). Nothing is kept for "
                f"those days until it can be, so the page may show them as not recorded for now.")
        self._plugs_read_failed = bool(failed)

        # Drop days that have fallen off the page.
        for key in list(days):
            if key < keys[0]:
                del days[key]
                changed = True

        rates = []
        for i, key in enumerate(keys):
            if i == len(keys) - 1:
                rates.append(rates_now)
                continue
            rec = days.get(key) or {}
            if "rate" in rec:
                r = rec["rate"]
                rates.append(tuple(r) if r else None)
            else:
                rates.append(rates_by_day.get(i))

        blank = [i in unrecorded or (days.get(key) or {}).get("recorded") is False
                 for i, key in enumerate(keys)]

        def day_figures(dev_id, part, fresh):
            """One plug's days: the kept figure for a finished day, else today's work."""
            out = []
            for i, key in enumerate(keys):
                kept = ((days.get(key) or {}).get(part) or {})
                if blank[i]:
                    out.append(None)
                elif i < len(keys) - 1 and str(dev_id) in kept:
                    out.append(kept[str(dev_id)])
                else:
                    out.append(fresh[dev_id][i])
            return out

        plugs = []
        for dev, (state, _col, kind) in meters:
            values = day_figures(dev.id, "kwh", per_dev)
            drawn = day_figures(dev.id, "watts", per_watts)
            # A running total that still reads nought, with no day above it, has
            # never sent a figure. That is no energy on record, not "used nothing".
            if kind == "lifetime" and not any(values):
                try:
                    if float(dev.states[state]) == 0:
                        values = [None] * len(keys)
                except (KeyError, TypeError, ValueError):
                    pass
            plugs.append({"meterDisagrees": C.meter_disagrees(values[:-1], drawn[:-1], blank[:-1]),
                          "id": dev.id, "name": dev.name, "room": self._plug_room(dev),
                          "answering": plug_answering(dev),
                          "kwh": values})
        # The names are kept beside the days, so a plug can still be named
        # once it has gone. Saved only when one is new or has changed.
        names = ledger.setdefault("names", {})
        renamed = False
        for dev, _meter in meters:
            if names.get(str(dev.id)) != dev.name:
                names[str(dev.id)] = dev.name
                renamed = True
        # A plug and what is fed through it count once each day, as the larger
        # of the two figures. The saved days keep every plug's own figure, so
        # a change of mark adds them up afresh.
        links = self._fed_by()
        listed = {p["id"]: p for p in plugs}

        once = []                              # per day: what is not added up
        for i, key in enumerate(keys):
            figures = {}
            if i < len(keys) - 1 and not blank[i]:              # meters no longer listed, from the saved days
                for dev_id, kwh in ((days.get(key) or {}).get("kwh") or {}).items():
                    try:
                        figures[int(dev_id)] = float(kwh)
                    except (TypeError, ValueError):
                        pass
            figures.update({dev_id: p["kwh"][i] for dev_id, p in listed.items()})
            once.append(C.counted_once(links, figures))

        for p in plugs:
            p["above"] = [p["id"] in day for day in once]
            stood = dict.fromkeys(up for day in once for up in day.get(p["id"], []))
            p["countedIn"] = C.list_words(
                listed[up]["name"] if up in listed else f"{names.get(str(up)) or 'another meter'} (removed)"
                for up in stood)

        gone = removed_plugs_row(
            days, keys, {dev.id for dev, _m in meters}, names,
            counted=lambda dev_id, i, kwh: dev_id.isdigit() and int(dev_id) in once[i])
        if gone:
            plugs.append(gone)
        for dev_id in [k for k in names if k not in {str(d.id) for d, _m in meters}
                       and not any(k in ((days.get(key) or {}).get("kwh") or {}) for key in keys)]:
            del names[dev_id]                      # gone, and off the page: forget it
            renamed = True
        # Saved once, with the names in it. A name alone is saved only beside
        # kept days: with no day kept there is nothing it could be needed for.
        if changed or (renamed and days):
            self._plug_ledger_save(ledger)
        return build_report(plugs, starts, rates, now, unrecorded=blank, history=hist is not None,
                            kind=tariff)
