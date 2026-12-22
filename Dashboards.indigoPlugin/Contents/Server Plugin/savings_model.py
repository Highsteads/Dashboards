#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    savings_model.py
# Description: The Savings page's sums (3.71.0), from plain data so the tests
#              need no Indigo, no network and no database.
#
#              The question is "what has the solar and battery saved", answered
#              as five steps that each change one thing, so every pound lands in
#              exactly one place:
#
#                1. No kit      the house's own use, every kWh bought at the
#                               standard capped price (Flexible Octopus), plus
#                               its standing charge.
#                2. Solar       the same use with the panels and no battery:
#                               each half hour the house uses what the panels
#                               make, buys the shortfall at the capped price
#                               and sells the rest at the standard export
#                               price (Outgoing Octopus).
#                3. Tariff      step 2's energy priced at the tariff really in
#                               force each half hour, with its standing charge.
#                4. Battery     what the meters really recorded (import and
#                               export) at those same prices.
#                5. Extras      grid-event payments (Axle) and Octopus free-hour
#                               credits, taken off.
#
#              Saved = step 1 - step 5. Each step's difference is that step's
#              share. Nothing here is invented: a day with no usable record is
#              left out and counted, and a day priced from daily totals because
#              it has less than 20 hours of half hours is marked as estimated.
# Author:      CliveS & Claude Opus 5.5
# Date:        21-11-2026
# Version:     1.0

import bisect
import math
import statistics
from collections import OrderedDict
from datetime import date, datetime, timedelta, timezone

FULL_DAY_SECONDS = 20 * 3600 # a day whose half hours cover this much is priced slot by slot
BALANCE_LIMIT_KWH = 3.0      # a daily-only record that does not balance by more is unusable
BATTERY_FALLBACK_KWH = 35.0  # only if the battery manager does not say
NEAR_DAYS = 7                # how far from its mirror a stand-in day may sit (project_year)
LOSS_MIN_PAIRS = 30          # fewer starts and stops than this measure nothing (loss_share)
LOSS_MAX = 0.08              # no more than this share is believed


# ---------------------------------------------------------------- rates ----

class RateTable:
    """Published prices over time: [(from_epoch, to_epoch_or_inf, pence)].

    at(epoch) gives the price in force then, or None outside every interval."""

    def __init__(self, intervals):
        rows = []
        for frm, to, p in intervals or []:
            try:
                f = float(frm)
                t = math.inf if to is None else float(to)
                v = float(p)
            except (TypeError, ValueError):
                continue
            if t > f and math.isfinite(v):
                rows.append((f, t, v))
        rows.sort()
        self.rows = rows
        self.starts = [r[0] for r in rows]

    def __bool__(self):
        return bool(self.rows)

    def at(self, epoch):
        i = bisect.bisect_right(self.starts, epoch) - 1
        # The latest-starting interval that covers the moment wins; one step
        # back covers an open-ended price followed by a dated one.
        for j in (i, i - 1):
            if j >= 0:
                f, t, v = self.rows[j]
                if f <= epoch < t:
                    return v
        return None


def iso_to_epoch(text):
    """Octopus's '2026-11-18T19:00:00Z' to an epoch, or None."""
    if not text:
        return None
    try:
        return datetime.fromisoformat(str(text).replace("Z", "+00:00")).timestamp()
    except ValueError:
        return None


def octopus_intervals(results, payment_method="DIRECT_DEBIT"):
    """Octopus `results` rows to RateTable intervals (pence inc VAT). Rows for
    another payment method are skipped; rows with none apply to everyone."""
    out = []
    for r in results or []:
        pm = r.get("payment_method")
        if pm and payment_method and pm != payment_method:
            continue
        frm = iso_to_epoch(r.get("valid_from"))
        to = iso_to_epoch(r.get("valid_to"))
        if frm is None:
            continue
        out.append((frm, to, r.get("value_inc_vat")))
    return out


# ---------------------------------------------------------------- inputs ---

def _num(x):
    try:
        v = float(x)
    except (TypeError, ValueError):
        return None
    return v if math.isfinite(v) else None


def slot_epoch(text, tz=None):
    """A slot's local naive ISO time to an epoch, in `tz` (None = this machine's
    local time, which is the battery manager's)."""
    dt = datetime.fromisoformat(str(text))
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=tz) if tz is not None else dt.astimezone()
    return dt.timestamp()


def covered_seconds(slots, tz=None):
    """How much of a day its half hours cover. Time is counted, not rows,
    because a restart makes short ones. No row counts for more than half an
    hour (one over a spring clock change reads as longer)."""
    total = 0.0
    for s in slots:
        try:
            a = slot_epoch(s.get("start"), tz)
            b = slot_epoch(s["end"], tz) if s.get("end") else a + 1800
        except (TypeError, ValueError):
            continue
        total += min(max(b - a, 0.0), 1800)
    return total


def rows_to_slots(fields, rows):
    """/api/halfhourly's list rows to dicts. The battery's two readings are
    sent as battery_charge_kwh and battery_discharge_kwh and called charge_kwh
    and discharge_kwh here."""
    fields = [f[len("battery_"):] if f in ("battery_charge_kwh", "battery_discharge_kwh") else f
              for f in fields or []]
    out = []
    for r in rows or []:
        if isinstance(r, (list, tuple)) and len(r) == len(fields):
            out.append(dict(zip(fields, r)))
    return out


def day_is_usable(rec):
    """A daily record is usable on its own when its flows balance: what came
    in (solar and import) equals what went out (house, export) plus what the
    battery kept. Early records rebuilt from the Sigenergy app have days with
    the solar missing; those do not balance and are left out."""
    pv, imp = _num(rec.get("pv_kwh")), _num(rec.get("grid_import_kwh"))
    exp, home = _num(rec.get("grid_export_kwh")), _num(rec.get("home_kwh"))
    if None in (pv, imp, exp, home) or home <= 0:
        return False
    ch = _num(rec.get("battery_charge_kwh")) or 0.0
    dis = _num(rec.get("battery_discharge_kwh")) or 0.0
    return abs(pv + imp - exp - home - (ch - dis)) <= BALANCE_LIMIT_KWH


# Each half-hour field, the daily record's field for the same thing, and the
# name the record uses in `energy_unknown` when it was not read.
SLOT_FIELDS = (("pv_kwh", "pv_kwh", "pv"), ("home_kwh", "home_kwh", "home"),
               ("import_kwh", "grid_import_kwh", "gridImport"),
               ("export_kwh", "grid_export_kwh", "gridExport"),
               ("charge_kwh", "battery_charge_kwh", "batteryCharge"),
               ("discharge_kwh", "battery_discharge_kwh", "batteryDischarge"))


def fit_to_day(slots, rec):
    """Copies of a day's half hours, scaled so that they add up to the day's
    own totals: the half hours give the shape of the day and the daily record
    its size, so a gap in them loses nothing. A quantity the day did not read
    in full is left as the half hours have it. The battery's two are scaled
    only when every half hour has a reading."""
    out = [dict(s) for s in slots]
    if rec.get("energy_partial"):
        return out
    unknown = set(rec.get("energy_unknown") or ())
    for key, day_key, name in SLOT_FIELDS:
        want = _num(rec.get(day_key))
        if want is None or want < 0 or name in unknown:
            continue
        got = [_num(s.get(key)) for s in out]
        if name.startswith("battery") and None in got:
            continue
        have = [max(v or 0.0, 0.0) for v in got]
        total = sum(have)
        if total > 0:
            have = [v * want / total for v in have]
        elif want > 0 and out:
            have = [want / len(out)] * len(out)
        else:
            continue
        for s, v in zip(out, have):
            s[key] = v
    return out


def loss_share(slots, tz=None):
    """The share of what the battery takes from the grid and gives back that is
    lost in turning the power round, measured from the half hours. None when
    there is not enough to measure it, which is not the same as nought.

    The house's figure is what is left over from the other meters, so the loss
    sits in it. Between two dark half hours side by side where charging starts
    or stops, the rise in the house's figure against the rise in charging is
    the share. Only charge the battery recorded counts: a figure worked out
    from the balance would already hold the house's."""
    rows = []
    for s in slots:
        ch, home = _num(s.get("charge_kwh")), _num(s.get("home_kwh"))
        try:
            a, b = slot_epoch(s.get("start"), tz), slot_epoch(s.get("end"), tz)
        except (TypeError, ValueError):
            continue
        rows.append((a, b, ch, home, _num(s.get("pv_kwh")) or 0.0))
    rows.sort(key=lambda r: r[0])
    ratios = []
    for (a0, a1, ach, ahome, apv), (b0, b1, bch, bhome, bpv) in zip(rows, rows[1:]):
        if None in (ach, bch, ahome, bhome) or abs(b0 - a1) > 60 or apv + bpv > 0.2:
            continue
        if not (1620 <= a1 - a0 <= 1980 and 1620 <= b1 - b0 <= 1980):
            continue
        if abs(bch - ach) > 2:
            ratios.append((bhome - ahome) / (bch - ach))
    if len(ratios) < LOSS_MIN_PAIRS:
        return None
    return min(max(statistics.median(ratios), 0.0), LOSS_MAX)


def _lost(k, charge, discharge, pv, home):
    """kWh of the house's figure that is the battery system's own loss: the
    share `k` of what was charged from the grid and what was given back."""
    if k is None:
        return 0.0
    grid_charge = max(charge - max(pv - min(pv, home), 0.0), 0.0)
    return min(k * (grid_charge + discharge), home)


# ---------------------------------------------------------------- model ----

def _empty_day(d):
    return {"date": d, "home": 0.0, "pv": 0.0, "imp": 0.0, "exp": 0.0,
            "nokit": 0.0, "solar": 0.0, "tariff": 0.0, "actual": 0.0, "lost": 0.0,
            "events": 0.0, "credits": 0.0, "own_credit": 0.0,
            "direct": 0.0, "solar_direct": 0.0, "solar_stored": 0.0, "solar_exported": 0.0,
            "home_solar": 0.0, "home_grid_direct": 0.0, "home_grid_battery": 0.0,
            "batt_export": 0.0, "estimated": False, "tariff_name": "unknown",
            "unpriced": False, "billed": False, "model_actual": 0.0}


class SavingsModel:
    """Works out every day once; `summary(start, end)` then adds up any range.

    daily:     the battery manager's daily records (/api/daily).
    slots:     half-hourly dicts (rows_to_slots of /api/halfhourly).
    cap_unit / cap_standing / std_export / flux_export: RateTables, pence.
    events:    Axle payments, [{"type", "start", "end", "pence", "kwh"}] as
               /api/halfhourly's axle_payments gives them.
    credits:   [{"date": "YYYY-MM-DD", "pence": int, "for": "YYYY-MM-DD"}]
               free-hour credits: the day paid, and the day of the free hour
               when the battery manager knows it.
    waiting:   dates whose free hour has not been paid yet.
    capacity:  usable battery kWh, to turn state of charge into energy.
    """

    def __init__(self, daily, slots, cap_unit, cap_standing, std_export,
                 flux_export=None, events=None, credits=None, capacity=None, tz=None,
                 waiting=None, export_limit=None):
        self.tz = tz
        self.export_limit = _num(export_limit)     # kW the house may send out
        self.waiting = {str(d)[:10] for d in waiting or []}
        self.cap_unit = cap_unit
        self.cap_standing = cap_standing
        self.std_export = std_export
        self.flux_export = flux_export or RateTable([])
        self.capacity = _num(capacity) or BATTERY_FALLBACK_KWH
        self.records = OrderedDict()
        for rec in daily or []:
            d = str(rec.get("date") or "")
            if len(d) == 10:
                self.records[d] = rec
        self.days = OrderedDict()
        self.missing = []        # dates with a record that could not be used
        self.notes = []
        self.loss_k = loss_share(slots or [], tz)
        self._build(slots or [], events or [], credits or [])

    # -- helpers --------------------------------------------------------------

    def _noon_epoch(self, d):
        return slot_epoch(f"{d}T12:00:00", self.tz)

    def _your_standing_gbp(self, rec, d):
        v = _num(rec.get("elec_standing_gbp"))
        if v is not None and rec.get("cost_settled"):
            return v
        p = _num(rec.get("elec_standing_p_day"))
        if p is not None:
            return p / 100.0
        cap = self.cap_standing.at(self._noon_epoch(d))
        return cap / 100.0 if cap is not None else 0.0

    def _export_rate(self, rec, epoch):
        if str(rec.get("tariff") or "").lower() == "flux":
            p = self.flux_export.at(epoch)
            if p is not None:
                return p
        p = _num(rec.get("export_rate_p"))
        # "weighted" and "metered" are a day's average over several prices,
        # which is no price for any one half hour.
        if p is not None and str(rec.get("export_rate_basis") or "") not in ("weighted", "metered"):
            return p
        q = self.std_export.at(epoch)
        return q if q is not None else (p or 0.0)

    # -- the work -------------------------------------------------------------

    def _build(self, slots, events, credits):
        by_day = OrderedDict()
        for s in slots:
            st = s.get("start")
            if not st:
                continue
            by_day.setdefault(str(st)[:10], []).append(s)

        # How much of the smaller of a day's solar and use the house really used
        # as it was made, measured on days recorded half-hourly; used to estimate
        # the days that were not. Per calendar month, nearest month otherwise.
        ratio_num, ratio_den = {}, {}

        # A few early records carry no tariff name or day rate (the manager was
        # new); borrow both from the nearest day that has them.
        known = [(d, r) for d, r in self.records.items() if _num(r.get("rate_today_p")) is not None]
        for d, rec in self.records.items():
            if _num(rec.get("rate_today_p")) is None and known:
                near = min(known, key=lambda kr: abs(_day_index(kr[0]) - _day_index(d)))[1]
                rec = dict(rec)
                rec["rate_today_p"] = near.get("rate_today_p")
                if str(rec.get("tariff") or "unknown").lower() == "unknown":
                    rec["tariff"] = near.get("tariff")
                rec["_borrowed_rate"] = True
                self.records[d] = rec

        pool = None                # [solar kWh, grid kWh, solar share] in the battery
        mix = 1.0                  # the solar share last known, for where the pool starts again
        for d, rec in self.records.items():
            day_slots = by_day.get(d, [])
            if covered_seconds(day_slots, self.tz) >= FULL_DAY_SECONDS:
                day, pool = self._day_from_slots(d, rec, day_slots, pool, mix)
                mix = pool[2] if pool else mix
                m = d[:7]
                ratio_num[m] = ratio_num.get(m, 0.0) + day["direct"]
                ratio_den[m] = ratio_den.get(m, 0.0) + min(day["pv"], day["home"])
                self.days[d] = day
            elif day_is_usable(rec):
                self.days[d] = None          # filled below, once the ratios exist
                pool = None
            else:
                self.missing.append(d)
                pool = None

        months = sorted(m for m in ratio_den if ratio_den[m] > 0)
        for d, day in list(self.days.items()):
            if day is None:
                m = d[:7]
                if m not in months and months:
                    m = min(months, key=lambda x: abs(_month_index(x) - _month_index(d[:7])))
                k = (ratio_num[m] / ratio_den[m]) if m in ratio_den and ratio_den[m] else 0.6
                self.days[d] = self._day_from_totals(d, self.records[d], min(1.0, k))

        # A day with no price is in none of the money: counting it as nought
        # would still charge what was paid on it.
        self.unpriced = [d for d, day in self.days.items() if day["unpriced"]]
        for d in self.unpriced:
            del self.days[d]

        # Where Octopus has settled the day, its own bill is the real figure
        # paid. The model's figure is kept beside it, so the page can say how
        # closely the two agree.
        for d, day in self.days.items():
            bill = octopus_bill_gbp(self.records[d])
            day["model_actual"] = day["actual"]
            if bill is not None:
                day["actual"] = bill
                day["billed"] = True

        # The paid extras, one list the page can show line by line. A payment
        # dated on a day with no usable record is listed but not counted, so
        # every pound in the totals has a day behind it.
        self.extras = []
        for e in events:
            item = axle_item(e, self.tz)
            if item:
                self.extras.append(item)
        for c in credits:
            v = _num(c.get("pence"))
            d = str(c.get("date") or "")[:10]
            if v is not None and len(d) == 10:
                # It belongs to the day of its free hour. Where that day is
                # not known, or has no record, it stays on the day it was paid.
                hour = str(c.get("for") or "")[:10]
                if self.days.get(hour) is not None:
                    self.days[hour]["own_credit"] += v / 100.0
                self.extras.append({"date": hour if hour in self.days else d, "paid": d,
                                    "kind": "free_hour", "gbp": round(v / 100.0, 2),
                                    "kwh": None, "counted": True})
        self.extras.sort(key=lambda x: x["date"])
        for x in self.extras:
            day = self.days.get(x["date"])
            if not x["counted"]:
                continue
            if day is None:
                x["counted"] = False
                x["why"] = ("no price for that day" if x["date"] in self.unpriced
                            else "no record that day")
                continue
            day["credits" if x["kind"] == "free_hour" else "events"] += x["gbp"]

    def _day_from_slots(self, d, rec, slots, pool, mix=1.0):
        day = _empty_day(d)
        day["tariff_name"] = str(rec.get("tariff") or "unknown").lower()
        cap_std = self.cap_standing.at(self._noon_epoch(d))
        your_std = self._your_standing_gbp(rec, d)
        day_rate = _num(rec.get("rate_today_p"))
        if day_rate is None:
            # Agile days carry no single day rate: a slot with no price takes
            # the day's average half-hourly price.
            seen = [_num(s.get("import_rate_p")) for s in slots]
            seen = [v for v in seen if v is not None]
            day_rate = sum(seen) / len(seen) if seen else None
        # Octopus Tracker has one price from midnight to midnight, so the day's
        # own price is the price of every half hour in it. A half hour can hold
        # another one: a neighbouring day's, or a tariff that was only looked at.
        one_price = (day["tariff_name"] == "tracker" and _num(rec.get("rate_today_p")) is not None
                     and str(rec.get("import_rate_basis") or "") not in ("weighted", "metered"))
        cap = self.capacity
        for s in fit_to_day(slots, rec):
            pv = max(_num(s.get("pv_kwh")) or 0.0, 0.0)
            home = max(_num(s.get("home_kwh")) or 0.0, 0.0)
            imp = max(_num(s.get("import_kwh")) or 0.0, 0.0)
            exp = max(_num(s.get("export_kwh")) or 0.0, 0.0)
            try:
                ep = slot_epoch(s.get("start"), self.tz) + 900   # the slot's middle
            except (TypeError, ValueError):
                continue
            c_imp = self.cap_unit.at(ep)
            s_exp = self.std_export.at(ep)
            r_imp = _num(s.get("import_rate_p"))
            if r_imp is None or one_price:
                r_imp = day_rate
            r_exp = self._export_rate(rec, ep)
            if c_imp is None or s_exp is None or r_imp is None:
                day["unpriced"] = True
                c_imp = c_imp or 0.0
                s_exp = s_exp or 0.0
                r_imp = r_imp or 0.0

            # Where the energy went, on the house as recorded. The battery is
            # a mixed pool of solar and grid energy; what leaves it carries
            # the mix it holds.
            net = pv + imp - exp - home              # + into the battery
            charge, dis = max(net, 0.0), max(-net, 0.0)
            read_ch, read_dis = _num(s.get("charge_kwh")), _num(s.get("discharge_kwh"))
            lost = _lost(self.loss_k, charge if read_ch is None else max(read_ch, 0.0),
                         dis if read_dis is None else max(read_dis, 0.0), pv, home)
            used = home - lost          # what the house would use with no battery
            share = used / home if home > 0 else 1.0

            direct = min(pv, used)
            so_imp = used - direct
            so_exp = pv - direct
            if self.export_limit is not None:
                # With no battery, sun over the limit has nowhere to go.
                so_exp = min(so_exp, self.export_limit * covered_seconds([s], self.tz) / 3600.0)
            day["lost"] += lost
            day["home"] += used
            day["pv"] += pv
            day["imp"] += imp
            day["exp"] += exp
            day["nokit"] += used * c_imp / 100.0
            day["solar"] += (so_imp * c_imp - so_exp * s_exp) / 100.0
            day["tariff"] += (so_imp * r_imp - so_exp * r_exp) / 100.0
            day["actual"] += (imp * r_imp - exp * r_exp) / 100.0

            direct = min(pv, home)
            surplus = pv - direct
            deficit = home - direct
            solar_ch = min(charge, surplus)
            grid_ch = charge - solar_ch
            dis_home = min(dis, deficit)
            dis_exp = dis - dis_home
            if pool is None:
                soc0 = _num(s.get("soc_start"))
                e0 = cap * soc0 / 100.0 if soc0 is not None else 0.0
                # What the battery holds where the count starts again is split
                # as it was last known; the very first time, counted as solar.
                pool = [e0 * mix, e0 * (1.0 - mix), mix]
            held = pool[0] + pool[1]
            # An empty pool (no state of charge to reconcile against) keeps the
            # last mix it had, rather than calling whatever comes out solar.
            fs = pool[0] / held if held > 1e-9 else pool[2]
            # The house's copy loses its share with the house. The solar's own
            # does not: with stored and sold it must still add up to what was made.
            day["direct"] += direct * share
            day["solar_direct"] += direct
            day["solar_stored"] += solar_ch
            day["solar_exported"] += max(surplus - solar_ch, 0.0)
            day["home_solar"] += (direct + dis_home * fs) * share
            day["home_grid_battery"] += dis_home * (1.0 - fs) * share
            day["home_grid_direct"] += max(deficit - dis_home, 0.0) * share
            day["batt_export"] += dis_exp
            out_s, out_g = dis * fs, dis * (1.0 - fs)
            pool = [max(pool[0] - out_s, 0.0) + solar_ch, max(pool[1] - out_g, 0.0) + grid_ch, fs]
            soc1 = _num(s.get("soc_end"))
            total = pool[0] + pool[1]
            if total > 1e-9:
                pool[2] = pool[0] / total
                if soc1 is not None:
                    scale = (cap * soc1 / 100.0) / total      # losses come off both in proportion
                    pool = [pool[0] * scale, pool[1] * scale, pool[2]]

        if cap_std is None:
            day["unpriced"] = True
            cap_std = 0.0
        day["nokit"] += cap_std / 100.0
        day["solar"] += cap_std / 100.0
        day["tariff"] += your_std
        day["actual"] += your_std
        return day, pool

    def _day_from_totals(self, d, rec, k):
        day = _empty_day(d)
        day["estimated"] = True
        day["tariff_name"] = str(rec.get("tariff") or "unknown").lower()
        ep = self._noon_epoch(d)
        pv = _num(rec.get("pv_kwh")) or 0.0
        home = _num(rec.get("home_kwh")) or 0.0
        imp = _num(rec.get("grid_import_kwh")) or 0.0
        exp = _num(rec.get("grid_export_kwh")) or 0.0
        c_imp = self.cap_unit.at(ep)
        s_exp = self.std_export.at(ep)
        cap_std = self.cap_standing.at(ep)
        r_imp = _num(rec.get("rate_today_p"))
        r_exp = _num(rec.get("export_rate_p"))
        if r_exp is None:
            r_exp = s_exp
        if None in (c_imp, s_exp, cap_std, r_imp, r_exp):
            day["unpriced"] = True
        c_imp, s_exp, cap_std = c_imp or 0.0, s_exp or 0.0, cap_std or 0.0
        r_imp, r_exp = r_imp or 0.0, r_exp or 0.0
        ch = _num(rec.get("battery_charge_kwh"))
        dis = _num(rec.get("battery_discharge_kwh"))
        if ch is not None and dis is not None:
            day["lost"] = _lost(self.loss_k, ch, dis, pv, home)
        ch = ch or 0.0
        metered = k * min(pv, home)     # for "where the solar went"
        home -= day["lost"]
        direct = k * min(pv, home)
        so_imp, so_exp = home - direct, pv - direct
        your_std = self._your_standing_gbp(rec, d)
        day.update({"home": home, "pv": pv, "imp": imp, "exp": exp})
        day["nokit"] = home * c_imp / 100.0 + cap_std / 100.0
        day["solar"] = (so_imp * c_imp - so_exp * s_exp + cap_std) / 100.0
        day["tariff"] = (so_imp * r_imp - so_exp * r_exp) / 100.0 + your_std
        day["actual"] = (imp * r_imp - exp * r_exp) / 100.0 + your_std
        # Sources: before Flux the battery was filled from the panels, so the
        # grid's share of the house is what was imported.
        home_grid = min(imp, home)
        day["direct"] = direct
        day["solar_direct"] = metered
        day["home_solar"] = home - home_grid
        day["home_grid_direct"] = home_grid
        day["solar_stored"] = min(ch, max(pv - metered, 0.0))
        day["solar_exported"] = max(pv - metered - day["solar_stored"], 0.0)
        return day

    # -- adding up ------------------------------------------------------------

    def summary(self, start=None, end=None):
        """Totals for the days start..end inclusive ('YYYY-MM-DD'), all days by
        default."""
        keys = ("home", "pv", "imp", "exp", "nokit", "solar", "tariff", "actual",
                "events", "credits", "direct", "solar_direct", "solar_stored", "solar_exported",
                "home_solar", "home_grid_direct", "home_grid_battery", "batt_export", "lost")
        tot = {k: 0.0 for k in keys}
        n = est = billed = 0
        unpriced = sum(1 for d in self.unpriced
                       if not ((start and d < start) or (end and d > end)))
        bill_model = bill_octopus = 0.0
        first = last = None
        eras = []
        for d, day in self.days.items():
            if (start and d < start) or (end and d > end):
                continue
            n += 1
            est += 1 if day["estimated"] else 0
            if day["billed"]:
                billed += 1
                bill_model += day["model_actual"]
                bill_octopus += day["actual"]
            first = first or d
            last = d
            for k in keys:
                tot[k] += day[k]
            # Eras run in date order, so going back to an earlier tariff
            # starts a new one rather than merging with the old.
            if not eras or eras[-1]["name"] != day["tariff_name"]:
                eras.append({"name": day["tariff_name"], "days": 0, "first": d, "last": d,
                             "saved": 0.0, "tariffEffect": 0.0, "pv": 0.0})
            era = eras[-1]
            era["days"] += 1
            era["last"] = d
            era["saved"] += day["nokit"] - (day["actual"] - day["events"] - day["credits"])
            era["tariffEffect"] += day["solar"] - day["tariff"]
            era["pv"] += day["pv"]
        no_record = 0
        if self.records:
            lo = max(start or "", min(self.records))
            hi = end or max(self.records)
            if lo <= hi:
                span = _day_index(hi) - _day_index(lo) + 1
                no_record = span - sum(1 for d in self.records if lo <= d <= hi)
        missing = [d for d in self.missing if not ((start and d < start) or (end and d > end))]
        paid = tot["actual"] - tot["events"] - tot["credits"]
        steps = {
            "nokit": tot["nokit"],
            "solar": tot["nokit"] - tot["solar"],
            "tariff": tot["solar"] - tot["tariff"],
            "battery": tot["tariff"] - tot["actual"],
            "extras": tot["events"] + tot["credits"],
            "paid": paid,
        }
        home = tot["home"]
        return {
            "days": n, "estimatedDays": est, "unpricedDays": unpriced,
            "missingDays": len(missing), "first": first, "last": last,
            "noRecordDays": no_record,
            "lossKwh": None if self.loss_k is None else round(tot["lost"], 1),
            "saved": tot["nokit"] - paid,
            "steps": {k: round(v, 2) for k, v in steps.items()},
            "events": round(tot["events"], 2), "credits": round(tot["credits"], 2),
            "energy": {k: round(tot[k], 1) for k in
                       ("home", "pv", "imp", "exp", "direct", "solar_direct", "solar_stored", "solar_exported",
                        "home_solar", "home_grid_direct", "home_grid_battery", "batt_export")},
            # Sent unrounded: the page rounds them, and only once.
            "selfSufficiencyPct": 100.0 * tot["home_solar"] / home if home else None,
            "solarOnlySelfUsePct": 100.0 * tot["direct"] / home if home else None,
            "pricePaidP": round(100.0 * paid / home, 1) if home else None,
            "priceNoKitP": round(100.0 * tot["nokit"] / home, 1) if home else None,
            "eras": [{k: (round(v, 2) if isinstance(v, float) else v) for k, v in e.items()}
                     for e in eras],
            "billedDays": billed,
            "billCheck": ({"model": round(bill_model, 2), "octopus": round(bill_octopus, 2)}
                          if billed else None),
        }

    def extras_in(self, start=None, end=None):
        """The paid extras dated start..end, oldest first."""
        return [dict(x) for x in self.extras
                if not ((start and x["date"] < start) or (end and x["date"] > end))]

    def weeks(self, start=None, end=None):
        """Saved per week (Monday to Sunday) with the solar made, oldest first."""
        out = OrderedDict()
        for d, day in self.days.items():
            if (start and d < start) or (end and d > end):
                continue
            dt = date.fromisoformat(d)
            monday = (dt - timedelta(days=dt.weekday())).isoformat()
            w = out.setdefault(monday, {"week": monday, "days": 0, "saved": 0.0, "pv": 0.0,
                                        "estimated": False})
            w["days"] += 1
            w["saved"] += day["nokit"] - (day["actual"] - day["events"] - day["credits"])
            w["pv"] += day["pv"]
            w["estimated"] = w["estimated"] or day["estimated"]
        return [{**w, "saved": round(w["saved"], 2), "pv": round(w["pv"], 1)} for w in out.values()]

    def by_day(self):
        """{'YYYY-MM-DD': (saved, solar kWh)} for every day on record."""
        return OrderedDict((d, (day["nokit"] - (day["actual"] - day["events"] - day["credits"]), day["pv"]))
                           for d, day in self.days.items())

    def best_and_worst(self, start=None, end=None):
        """The days are ranked on what their energy saved, with the credit for
        a free hour of their own and no other money on top: a grid payment, or
        a credit paid for another day, says nothing about the day. A day still
        waiting for its credit is not ranked. A ranked day that has such a
        credit says how much (ownCredit), so the page can."""
        best = worst = None
        for d, day in self.days.items():
            if (start and d < start) or (end and d > end) or d in self.waiting:
                continue
            s = day["nokit"] - day["actual"] + day["own_credit"]
            if best is None or s > best[1]:
                best = (d, s, day["pv"], day["own_credit"])
            if worst is None or s < worst[1]:
                worst = (d, s, day["pv"], day["own_credit"])

        def told(t):
            if t is None:
                return None
            out = {"date": t[0], "saved": round(t[1], 2), "pv": round(t[2], 1)}
            if t[3] > 0:
                out["ownCredit"] = round(t[3], 2)
            return out

        return told(best), told(worst)


def _month_index(m):
    y, mo = m.split("-")
    return int(y) * 12 + int(mo)


def _day_index(d):
    return date.fromisoformat(d).toordinal()


def _local_date(text, tz):
    ep = iso_to_epoch(text)
    if ep is None:
        return None
    dt = datetime.fromtimestamp(ep, tz) if tz is not None else datetime.fromtimestamp(ep)
    return dt.date().isoformat()


def axle_item(t, tz=None):
    """One Axle payment as an extras line, or None if it carries no amount.

    A grid event is dated by its start. A monthly top-up is dated on the last
    day of the month it pays for. A referral credit is money for signing
    someone up, not something the kit earned, so it is listed and not
    counted."""
    pence = _num(t.get("pence"))
    if pence is None:
        return None
    kind = str(t.get("type") or "").lower()
    if kind == "flex event":
        d, k = _local_date(t.get("start"), tz), "grid_event"
    elif "top-up" in kind or "top up" in kind:
        # Axle's months run midnight to midnight UTC: read the end in UTC, or
        # July's 23:59:59 becomes 1 August in summer time.
        d, k = _local_date(t.get("end") or t.get("start"), timezone.utc), "top_up"
    else:
        d, k = _local_date(t.get("start"), tz), "other"
    if not d:
        return None
    kwh = _num(t.get("kwh"))
    item = {"date": d, "kind": k, "gbp": round(pence / 100.0, 2),
            "kwh": round(abs(kwh), 2) if kwh is not None else None,
            "counted": k != "other"}
    if k == "other":
        item["why"] = "not earned by the kit"
        item["label"] = str(t.get("type") or "")
    return item


def octopus_bill_gbp(rec):
    """The day's electricity bill as Octopus settled it (units - export +
    standing), or None when it has not settled."""
    if not rec.get("cost_settled"):
        return None
    u = _num(rec.get("elec_unit_cost_gbp"))
    x = _num(rec.get("export_revenue_gbp"))
    s = _num(rec.get("elec_standing_gbp"))
    if None in (u, x, s):
        return None
    return u - x + s


# ---------------------------------------------------------------- settings -

SAVINGS_NUMBERS = {
    "systemCost": ("what the system cost", 10_000_000),
    "quoteAnnualSaving": ("the yearly saving the quote promised", 1_000_000),
    "quoteAnnualKwh": ("the yearly solar the quote promised", 10_000_000),
    "quotePaybackYears": ("the payback the quote promised", 100),
    "exportLimitKw": ("the export limit", 1000),
}


def clean_savings_settings(raw):
    """The Settings page's Savings fields to the stored shape.

    Returns (dict, None) or (None, "plain-English reason"). Blank fields are
    left out; anything else must be a number in range, or a real date."""
    if not isinstance(raw, dict):
        return None, "the savings settings must be an object"
    out = {}
    for key, (words, top) in SAVINGS_NUMBERS.items():
        v = raw.get(key)
        if v is None or (isinstance(v, str) and not v.strip()):
            continue
        if isinstance(v, bool):
            return None, f"{words} must be a number"
        try:
            n = float(str(v).replace(",", "").replace("£", "").strip())
        except ValueError:
            return None, f"{words} must be a number"
        if not math.isfinite(n) or n < 0 or n > top:
            return None, f"{words} is out of range"
        out[key] = int(n) if n == int(n) else round(n, 2)
    d = raw.get("installDate")
    if d is not None and str(d).strip():
        try:
            out["installDate"] = date.fromisoformat(str(d).strip()).isoformat()
        except ValueError:
            return None, "the date it started working must be a date"
    return out, None


# ---------------------------------------------------------------- payback --

def _from_shortest_day(d):
    """Days from the nearest 21 December: below nought before it, above after.
    Two days the same number either side have the sun at the same height."""
    return min(((d - date(y, 12, 21)).days for y in (d.year - 1, d.year)), key=abs)


def _a_year_before(d):
    """The same date a year earlier. 29 February has none, so the 28th."""
    try:
        return d.replace(year=d.year - 1)
    except ValueError:
        return d.replace(year=d.year - 1, day=28)


def project_year(days):
    """A year's saving and solar: the 365 days ending on the last record.

    `days` is SavingsModel.by_day(). A day on record counts its record. A day
    with none (not yet recorded, or unusable) takes the record of the day the
    same distance the other side of 21 December: the solar it made and what it
    saved then, at that day's prices and with its paid-on-top money. When that
    day has no record either, the nearest to it within NEAR_DAYS stands in,
    and failing that the same date a year earlier (28 February for the 29th).

    Returns {"saved", "pv", "filledDays", "yearEarlierDays", "uncoveredDays",
    "from"}, or None with nothing on record. filledDays counts the days taken
    from the other side of 21 December, yearEarlierDays those taken from a
    year earlier. If any day has nothing to stand in for it, saved and pv are
    None: no figure rather than a guess. "from" says where the filledDays came
    from: "autumn" (spring days taken from autumn ones), "spring" (the other
    way about), "mixed", or None when there are none."""
    if not days:
        return None
    end = date.fromisoformat(max(days))
    window = [end - timedelta(days=i) for i in range(365)]
    by_distance = {}             # days from 21 December -> [(saved, pv, side)]
    for d in window:
        rec = days.get(d.isoformat())
        if rec is not None:
            side = _from_shortest_day(d)
            by_distance.setdefault(abs(side), []).append((rec[0], rec[1], side))
    saved = pv = 0.0
    filled = earlier = uncovered = autumn = spring = 0
    for d in window:
        rec = days.get(d.isoformat())
        if rec is None:
            side = _from_shortest_day(d)
            src = []
            for off in range(NEAR_DAYS + 1):
                src = [r for dist in {abs(side) - off, abs(side) + off}
                       for r in by_distance.get(dist, [])]
                if src:
                    break
            if src:
                filled += 1
                autumn += 1 if side > 0 and all(r[2] < 0 for r in src) else 0
                spring += 1 if side < 0 and all(r[2] > 0 for r in src) else 0
                rec = (sum(r[0] for r in src) / len(src), sum(r[1] for r in src) / len(src))
            else:
                rec = days.get(_a_year_before(d).isoformat())
                if rec is None:
                    uncovered += 1
                    continue
                earlier += 1
        saved += rec[0]
        pv += rec[1]
    came_from = None
    if filled:
        came_from = ("autumn" if autumn >= 0.9 * filled
                     else "spring" if spring >= 0.9 * filled else "mixed")
    return {"saved": None if uncovered else round(saved, 2),
            "pv": None if uncovered else round(pv, 1),
            "filledDays": filled, "yearEarlierDays": earlier,
            "uncoveredDays": uncovered, "from": came_from}


def payback(cost, saved_so_far, annual, install, today):
    """Paid back so far, and the date it is likely to be paid off at `annual`
    a year. None when the cost is not set."""
    cost = _num(cost)
    if not cost or cost <= 0:
        return None
    out = {"cost": round(cost, 2), "savedSoFar": round(saved_so_far, 2),
           "pct": 100.0 * saved_so_far / cost}       # the page rounds it, once
    if annual and annual > 0:
        left = max(cost - saved_so_far, 0.0)
        years_left = left / annual
        # Past any date a calendar holds there is no payback date to give. A
        # tiny yearly saving used to raise OverflowError here, and the whole
        # Savings reply failed with it (review 26-11-2026).
        if years_left <= 200:
            out["yearsTotal"] = round(cost / annual, 1)
            try:
                out["paidOffDate"] = (today + timedelta(days=round(years_left * 365.25))).isoformat()
            except (OverflowError, ValueError):
                out.pop("yearsTotal", None)
        if install:
            try:
                out["yearsFromInstall"] = round(
                    (today - date.fromisoformat(install)).days / 365.25 + years_left, 1)
            except ValueError:
                pass
    return out
