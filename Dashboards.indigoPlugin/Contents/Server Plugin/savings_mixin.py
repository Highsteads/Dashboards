#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    savings_mixin.py
# Description: What Money draws (the Savings page of 3.71.0): what the solar and battery have saved
#              against the same house with neither on the standard capped
#              tariff, in five steps (savings_model.py does the sums).
#
#              Its inputs: SigenEnergyManager's daily records (/api/daily),
#              half-hourly slots, Axle payments and free-hour credits
#              (/api/halfhourly, SEM 5.146.0), the battery size and tariff
#              codes (/api/status), and Octopus's own published prices for
#              Flexible Octopus, Outgoing Octopus and the Flux export bands,
#              read from Octopus's public price list (no account, only the
#              region letter) and kept for a day in savings_rates.json.
#
#              One build reads months of slots, so it runs on its own off-path
#              lane and the reply (every period at once) is kept 15 minutes.
#              Plugin inherits this.
#
#              Since 2.0 (3.113.0) the reply has `money`: the days, the months
#              and every total in whole pence, for the Money pages. A house with
#              no standard price to compare with still gets what electricity
#              cost. Each build leaves what today is reckoned with (the prices
#              and the battery's loss), and the live part of the status carries
#              `money_today` made from it, so Home, Energy and Money have one
#              figure. The loop builds once after a start and once an hour.
# Author:      CliveS & Claude Opus 5.6
# Date:        24-12-2026
# Version:     2.0

try:
    import indigo
except ImportError:
    pass

import calendar
import json
import os
import threading
import time
import urllib.request
from datetime import date, timedelta

import savings_model as SM

SAVINGS_TTL = 15 * 60
SAVINGS_WAIT = 0.15                    # the page asks again: nobody else need wait
SAVINGS_DAYS = 36600                   # every day on record (an older SEM allows 800)
SAVINGS_EVERY = 3600                   # the loop's own build, with no page open
SAVINGS_AGAIN = 600                    # ... after one that failed, or that had nothing to compare with
SAVINGS_RETRY = 60                     # ... after the first failure: the manager may still be starting
SAVINGS_SOON = 30                      # ... while a page waits for the first
SAVINGS_KEPT = 48 * 3600               # how old a reply may be that stands in for a build that failed
SAVINGS_SHORT = 6                      # so many in a row with nothing to compare with, and it is the hour again
SETTLES = 2                            # minutes after midnight in which the manager may still give yesterday's totals
RATES_FILE = "savings_rates.json"
CLOSED_FILE = "savings_closed.json"    # what each finished month was closed with
RATES_MAX_AGE = 24 * 3600
# Octopus moved its API to api.oegb-kraken.energy; the old api.octopus.energy host answers HTTP 410 "This API address has changed" (first seen 02-Dec-2026).
OCTOPUS_API = "https://api.oegb-kraken.energy/v1/products"
# Octopus's standard products. Looked up by name first (codes change when
# Octopus relaunches a product); these are the codes in use in November 2026.
FLEXIBLE_NAME, FLEXIBLE_CODE = "Flexible Octopus", "VAR-22-11-01"
OUTGOING_NAME, OUTGOING_CODE = "Outgoing Octopus", "OUTGOING-VAR-24-10-26"
# The Flux export bands, for days on record as Flux once the house has left it
# and no code was ever kept.
FLUX_EXPORT_CODE = "FLUX-EXPORT-23-02-14"

PERIODS = (("1m", 30), ("3m", 91), ("ytd", None), ("12m", 365), ("all", None))
WHOLE = ("ytd", "12m")     # left out while they hold the same days as "since records began"


def period_bounds(key, last, today=None):
    """(start, end) dates for a period ending on `last` ('YYYY-MM-DD'). "This
    year" is `today`'s year, so it can start after the last record."""
    end = date.fromisoformat(last)
    if key == "all":
        return None, last
    if key == "ytd":
        return date((today or end).year, 1, 1).isoformat(), last
    days = dict(PERIODS)[key]
    return (end - timedelta(days=days - 1)).isoformat(), last


def region_of(tariff_code):
    """The region letter at the end of an Octopus tariff code
    ('E-1R-FLUX-IMPORT-23-02-14-F' -> 'F'), or None."""
    code = str(tariff_code or "").strip()
    if len(code) > 2 and code[-2] == "-" and code[-1].isalpha():
        return code[-1].upper()
    return None


def product_of(tariff_code):
    """'E-1R-FLUX-EXPORT-23-02-14-F' -> 'FLUX-EXPORT-23-02-14', or None."""
    code = str(tariff_code or "").strip()
    if code.startswith("E-1R-") and region_of(code):
        return code[5:-2]
    return None


def merge_prices(old, new):
    """Two lists of Octopus price rows for one thing, the newer fetch winning
    from the earliest price it holds (for each payment method). Older prices
    starting before that are kept and end where the newer ones begin, so a day
    priced once stays priced after Octopus replaces a product."""
    first = {}
    for r in new or []:
        t = SM.iso_to_epoch(r.get("valid_from"))
        pm = r.get("payment_method")
        if t is not None and (pm not in first or t < first[pm][0]):
            first[pm] = (t, r.get("valid_from"))
    kept = []
    for r in old or []:
        t = SM.iso_to_epoch(r.get("valid_from"))
        if t is None:
            continue
        cut = first.get(r.get("payment_method"))
        if cut:
            if t >= cut[0]:
                continue
            end = SM.iso_to_epoch(r.get("valid_to"))
            if end is None or end > cut[0]:
                r = dict(r, valid_to=cut[1])
        kept.append(r)
    return kept + list(new or [])


WHY = {"no_region": "The battery manager does not say which Octopus region this is, so there is no "
                    "standard price to compare with.",
       "no_prices": "Octopus's price list could not be read, so there is no standard price to compare with."}


def _since(end, days):
    return (date.fromisoformat(end) - timedelta(days=days)).isoformat()


def money_reply(model, days, settings, today, why="", steps_why=""):
    """The `money` of the reply: whole pence, and every total a sum of the
    rows beside it. `days` are the dates on record."""
    out = {"first": days[0] if days else None, "last": days[-1] if days else None,
           "compared": model.compared, "why": "" if model.compared else why or "no_prices", "stepsWhy": "",
           "days": [], "months": [], "seven": None, "sevenBefore": None, "sevenYearAgo": None, "periods": {},
           "leftOut": sorted(model.missing + model.unpriced), "waiting": sorted(model.waiting),
           "standard": None, "year": None, "payback": None}
    out["stepsWhy"] = out["why"] or steps_why
    noon = SM.slot_epoch(f"{today.isoformat()}T12:00:00", model.tz)
    if model.compared:
        out["standard"] = SM.standard_now(model.cap_unit, model.cap_standing, noon, model.tz)
    if not model.days:
        return out
    last = days[-1]

    def total(start=None, end=None):
        return model.total(start, end, steps=not steps_why)
    out["days"] = model.rows(*period_bounds("1m", last))
    for month in dict.fromkeys(d[:7] for d in model.days):
        t = total(month + "-01", month + "-31")
        y, m = map(int, month.split("-"))
        out["months"].append({"month": month, "whole": t["days"] == calendar.monthrange(y, m)[1], **t})
    out["seven"] = total(_since(last, 6), last)
    out["sevenBefore"] = total(_since(last, 13), _since(last, 7))
    ago = total(_since(last, 370), _since(last, 364))
    out["sevenYearAgo"] = ago if ago and ago["days"] == 7 else None
    for key, _n in PERIODS:
        start, end = period_bounds(key, last, today)
        t = None if key in WHOLE and start <= days[0] else total(start, end)
        if t:
            out["periods"][key] = t
    if not model.compared:
        return out
    if out["standard"]:
        since = out["standard"]["since"]
        out["standard"]["settledSince"] = any(r["settled"] for r in model.rows(since))
    # A year of each by itself: the quote was for the panels and the battery,
    # and money paid on top must not make it look kept.
    kit, axle, free = (SM.project_year(model.by_day(k)) for k in ("kit", "axle", "free"))
    pence = SM.whole_pence
    out["year"] = {**kit, "better": pence(kit["saved"]), "axle": pence(axle["saved"]), "free": pence(free["saved"])}
    del out["year"]["saved"]
    everything = out["periods"]["all"]
    began = settings.get("installDate") or days[0]
    out["payback"] = SM.payback_of_kit(settings.get("systemCost"), everything["better"],
                                       everything["std"] - everything["cost"], out["year"]["better"],
                                       date.fromisoformat(began), today)
    return out


def build_reply(model, settings, today, rates_note=None, why="", steps_why=""):
    """Everything the page draws, from a built SavingsModel. Plain data in,
    plain data out, so the tests drive it directly. `why`: why there is no
    standard price; `steps_why`: why the saving cannot be told in steps."""
    # A day with no price is still a day on record: the periods run to it.
    days = sorted(list(model.days) + model.unpriced)
    money = money_reply(model, days, settings, today, why, steps_why)
    paid = {"money": money, "extras": model.extras_in()}
    if not model.days:
        return {"ok": True, "empty": True, "periods": {}, **paid,
                "reason": ("No prices could be found for these days." if model.unpriced else
                           "There are no usable daily records from the battery manager yet.")}
    if not model.compared:
        return {"ok": True, "empty": True, "at": int(time.time()), "first": days[0], "last": days[-1], "periods": {},
                **paid, "reason": WHY[money["why"]], "missing": list(model.missing), "rates": rates_note or {}}
    last = days[-1]
    periods = {}
    for key, _n in PERIODS:
        start, end = period_bounds(key, last, today)
        if key in WHOLE and start <= days[0]:
            continue                  # the same days as "since records began"
        s = model.summary(start, end)
        if not s["days"]:
            continue
        best, worst = model.best_and_worst(start, end)
        s.update({"weeks": model.weeks(start, end), "best": best, "worst": worst,
                  # The pages of 3.112.0 read this one: the hours are in `extras`.
                  "extrasList": [{k: v for k, v in x.items() if k not in ("start", "end")}
                                 for x in model.extras_in(start, end)]})
        s["saved"] = round(s["saved"], 2)
        periods[key] = s
    allp = periods.get("all") or {}
    proj = SM.project_year(model.by_day())
    pb = SM.payback(settings.get("systemCost"), allp.get("saved", 0.0),
                    proj["saved"] if proj else None, settings.get("installDate"), today)
    quote = None
    if any(settings.get(k) is not None for k in ("quoteAnnualSaving", "quoteAnnualKwh",
                                                  "quotePaybackYears")):
        quote = {"annualSaving": settings.get("quoteAnnualSaving"),
                 "annualKwh": settings.get("quoteAnnualKwh"),
                 "paybackYears": settings.get("quotePaybackYears")}
    install = settings.get("installDate")
    before_records = None
    if install and days and install < days[0]:
        before_records = (date.fromisoformat(days[0]) - date.fromisoformat(install)).days
    return {
        "ok": True,
        "at": int(time.time()),
        "first": days[0],
        "last": last,
        "periods": periods,
        "projection": proj,
        "exportLimitKw": settings.get("exportLimitKw"),
        "lossPct": None if model.loss_k is None else round(100.0 * model.loss_k, 2),
        "payback": pb,
        "quote": quote,
        "installDate": install,
        "daysBeforeRecords": before_records,
        "missing": list(model.missing),
        "rates": rates_note or {},
        **paid,
    }


class NothingSent(ValueError):
    """The manager answered, with an empty list of what it had before."""


class SavingsMixin:
    _savings_rates_lock = threading.Lock()

    def handleSavingsReport(self, action, dev=None, callerWaitingForResult=True):
        """POST /message/com.clives.indigoplugin.dashboards/savingsReport/

        Body: {} - every period comes back at once.

        Reply: build_report's dictionary. Reads only. While a build that failed
        waits for its next try it is not built over and over for a page that asks
        on. The last reply that came off stands in for it for two days: it is
        about whole days, and names them. Its `at` says when it was made, and
        its `behind` why there is no newer one: "empty" when the manager sent
        none of the records it had before, "failed" for anything else. With none, the
        answer is that it failed (500, "state": "failed")."""
        _payload, _reply = self._request_body(action)
        if _reply:
            return _reply
        if not self._sigen_available():
            return self._evo_reply({"ok": False, "reason": "sem_absent",
                                    "error": "SigenEnergyManager is not installed"}, status=503)
        failed = self._savings_failed
        if failed and time.time() < self._savings_next:
            state, result = "failed", failed["error"]
        else:
            state, result = self._offpath_get("savingsReport", self._savings_build, SAVINGS_TTL,
                                              wait=SAVINGS_WAIT, lane="savings")
        # Read once more, and once only: a build that comes right clears it on its own thread.
        kept, failed = self._savings_reply, self._savings_failed
        if state != "fresh" and failed and kept and time.time() - kept[0] < SAVINGS_KEPT:
            state, result = "fresh", {**kept[1], "behind": failed.get("why", "failed")}
        if state == "fresh":
            return self._evo_reply(result)
        if state == "failed":
            return self._evo_reply({"ok": False, "state": "failed", "error": str(result)}, status=500)
        return self._evo_reply({"ok": False, "pending": True, "error": "still adding it up"},
                               status=503)

    # ---- the build (off the dispatch path) ----------------------------------

    def _savings_settings(self):
        store = getattr(self, "cfg_store", None) or {}
        sav = store.get("savings")
        clean, _err = SM.clean_savings_settings(sav if isinstance(sav, dict) else {})
        return clean or {}

    def _sem_json(self, path):
        return json.loads(self._sigen_fetch(f"{self._SIGEN_API_BASE}/{path}", quiet=True))   # _savings_say says it

    _savings_reply = None       # (when, the last reply that came off): it stands while a later build fails
    _savings_failed = None      # {"error", "times", "why"} from a build that failed until one succeeds
    _savings_short = 0          # builds in a row that had nothing to compare with
    _savings_had = ()           # which of the manager's lists the last reply was made from

    def _savings_say(self, topic, words="", kind=""):
        """One warning for a fault, however often the loop meets it: the next
        is after it has been put right (no words) or is of another kind."""
        told = self.__dict__.setdefault("_savings_told", {})
        if not words:
            told.pop(topic, None)
        elif told.get(topic) != kind:
            told[topic] = kind
            self.logger.warning(f"[Savings] {words}")

    def _savings_build(self):
        """The reply, and when the loop builds next."""
        try:
            reply = self._savings_work_out()
        except Exception as exc:
            times = (self._savings_failed or {"times": 0})["times"] + 1
            self._savings_next = time.time() + (SAVINGS_RETRY if times == 1 else SAVINGS_AGAIN)
            self._savings_failed = {"error": str(exc), "times": times, "why": "empty" if isinstance(exc, NothingSent) else "failed"}
            self._savings_say("build", f"what the solar and battery have saved could not be worked out: {exc}. It is "
                                       f"tried again every {SAVINGS_AGAIN // 60} minutes, and until then the pages have the last "
                                       f"figures, or say that there are none")
            exc._dash_logged = True         # the off-path worker need not repeat it
            raise
        self._savings_failed, self._savings_reply = None, (time.time(), reply)
        self._savings_say("build")
        self._savings_short = self._savings_short + 1 if self._savings_basis["why"] else 0
        self._savings_next = time.time() + (SAVINGS_AGAIN if 0 < self._savings_short <= SAVINGS_SHORT else SAVINGS_EVERY)
        return reply

    def _savings_events(self, status):
        """The days whose grid event Axle has still to pay. Asked for only when
        the status says there is one, and no figure waits for it."""
        try:
            if not status["vpp"]["earnings"]["events_pending"]:
                return set()
            return SM.event_days(self._sem_json("vpp").get("events"))
        except Exception as exc:
            self.logger.debug(f"[Savings] the grid events could not be read: {exc!r}")
            return set()

    def _savings_list(self, reply, key, words):
        """A list from the manager. It sends an empty one, and no error, when it
        cannot read its own records: that must not take the place of good figures."""
        rows = reply.get(key) or []
        if not rows and key in self._savings_had:
            raise NothingSent(f"the battery manager sent no {words}, and it had them before")
        return rows

    def _savings_work_out(self):
        daily = self._savings_list(self._sem_json(f"daily?days={SAVINGS_DAYS}"), "records", "daily records")
        steps_why = ""
        try:
            hh = self._sem_json(f"halfhourly?days={SAVINGS_DAYS}")
            rows = self._savings_list(hh, "rows", "half hours")
        except Exception as exc:
            if getattr(exc, "code", None) != 404:
                raise
            # Before 5.146.0 it has none to share: the days are priced from
            # their totals, and nobody can say what made the saving.
            hh, rows, steps_why = {}, [], "no_half_hours"
        status = self._sem_json("status")
        battery = status.get("battery") or {}
        tariff = status.get("tariff") or {}
        imp_code = (tariff.get("import_side") or {}).get("tariff_code")
        exp_code = (tariff.get("export_side") or {}).get("tariff_code")
        # A status that names no tariff for a while: the house has not moved.
        kept_want = (self._savings_rates_cached() or {}).get("want")
        region = region_of(imp_code) or region_of(exp_code) or \
            (kept_want.get("region") if isinstance(kept_want, dict) else None)
        today = date.today()
        first = min((r.get("date") for r in daily if r.get("date")), default=None)
        rates, note, why = {}, {}, "" if region else "no_region"
        if region:
            try:
                rates, note = self._savings_rates(region, first or today.isoformat(),
                                                  self._savings_flux_product(exp_code, daily))
                if not note.get("stale"):
                    self._savings_say("prices")
            except Exception as exc:
                why = "no_prices"
                self._savings_say("prices", f"{exc}. Until it can be, the pages say what electricity cost "
                                            f"and compare it with nothing", "none")
        table = {k: SM.RateTable(SM.octopus_intervals(rates.get(k)))
                 for k in ("cap_unit", "cap_standing", "std_export", "flux_export")}
        settings = self._savings_settings()
        slots = SM.rows_to_slots(hh.get("fields") or [], rows)

        def model(closed):
            return SM.SavingsModel(
                daily, slots, table["cap_unit"], table["cap_standing"], table["std_export"], table["flux_export"],
                events=hh.get("axle_payments") or [],
                credits=hh.get("free_hour_credits") or [],
                capacity=battery.get("capacity_kwh"),
                waiting=hh.get("free_hour_waiting"),
                export_limit=settings.get("exportLimitKw"), closed=closed)
        # A month that is over keeps the loss it was closed with.
        kept = self._savings_closed()
        made = model(kept)
        if slots:
            closed = SM.close_months(kept, sorted({d[:7] for d in made.records}), today.strftime("%Y-%m"), made.loss_k,
                                     SM.grid_charged_days(daily))
            if closed != kept:
                self._savings_keep_closed(closed)
        own = [r.get("elec_standing_p_day") for r in daily if r.get("elec_standing_p_day") is not None]
        self._savings_basis = {"why": why, "unit": table["cap_unit"], "standing": table["cap_standing"],
                               "loss": made.loss_k, "ownStandingP": own[-1] if own else None,
                               "events": self._savings_events(status)}
        reply = build_reply(made, settings, today, note, why, steps_why)
        self._savings_had = tuple(key for key, got in (("records", daily), ("rows", rows)) if got)
        return reply

    def _savings_closed_path(self):
        return os.path.join(os.path.dirname(self._savings_rates_path()), CLOSED_FILE)

    def _savings_closed(self):
        """{month: loss share} as kept. Where there is no file yet none is. From
        one that cannot be read the months are closed again with the share of
        today, and that is said, because it may move figures already seen."""
        try:
            with open(self._savings_closed_path(), encoding="utf-8") as f:
                kept = {str(m): None if k is None else float(k) for m, k in json.load(f)["loss"].items()}
        except FileNotFoundError:
            kept = {}
        except (OSError, ValueError, KeyError, TypeError, AttributeError) as exc:
            self._savings_say("kept", f"{CLOSED_FILE} could not be read ({exc!r}): past months are reckoned again "
                                      f"with the battery's loss of today, so their figures may move by a few pence")
            return {}
        self._savings_say("kept")
        return kept

    def _savings_keep_closed(self, closed):
        tmp = ""
        try:
            path = self._savings_closed_path()
            tmp = f"{path}.tmp.{threading.get_ident()}"
            with open(tmp, "w", encoding="utf-8") as f:
                json.dump({"v": 1, "loss": closed}, f)
            os.replace(tmp, path)
            self._savings_say("closed")
        except Exception as exc:
            try:
                os.remove(tmp)
            except OSError:
                pass
            self._savings_say("closed", f"{CLOSED_FILE} could not be saved ({exc}): the figures of past months "
                                        f"may move by a few pence")

    # ---- today, for the live part of the status -----------------------------

    _savings_basis = None       # what the last build left for money_today
    _savings_next = 0.0         # when the loop builds next
    _savings_event = ""         # the last day on which a grid event was seen running

    def _savings_ask(self, again):
        self._savings_next = time.time() + again
        # Not the answer of ten minutes ago, which a page may still have: the loop asks because that one will not do.
        self._offpath_get("savingsReport", self._savings_build, SAVINGS_SOON, wait=0, lane="savings")

    def _savings_tick(self):
        """From the plugin's loop, every 30 seconds: one build after a start and
        one an hour, so that today's figure is there before a page asks and the
        prices and the loss it goes by are not old. A build that did not come
        off, or had nothing to compare with, brings the next one forward."""
        if time.time() >= self._savings_next and self._sigen_available():
            self._savings_ask(SAVINGS_EVERY if self._savings_basis else SAVINGS_AGAIN)

    def _money_today(self, status, day, minute=None):
        """The live part's block of today's money. Never fails with it: the rest
        of the status is worth more than this. `minute`: of the day. In the first
        two the manager may still give yesterday's totals, so none are given."""
        try:
            basis = self._savings_basis
            if basis is None and self._savings_failed:
                basis = SM.FAILED                       # the loop tries again, in its own time
            elif basis is None and self._savings_next - time.time() < SAVINGS_AGAIN - SAVINGS_SOON:
                self._savings_ask(SAVINGS_AGAIN)        # the manager answers, and somebody waits
            if SM.event_running(status, day):
                self._savings_event = day
            event = self._savings_event == day or day in (basis or {}).get("events", ())
            today = SM.no_money(day, "adding", event) if minute is not None and minute < SETTLES \
                else SM.money_today(status, basis, day, event=event)
            self._savings_say("today")
            return today
        except Exception as exc:
            self._savings_say("today", f"today's money could not be worked out: {exc!r}")
            return SM.no_money(day, "failed")

    # ---- Octopus's published prices -----------------------------------------

    def _savings_rates_path(self):
        base = indigo.server.getInstallFolderPath()
        d = os.path.join(base, "Preferences", "Plugins", self.pluginId)
        os.makedirs(d, exist_ok=True)
        return os.path.join(d, RATES_FILE)

    def _savings_rates_cached(self):
        """The price list as last saved, or None."""
        try:
            with open(self._savings_rates_path(), encoding="utf-8") as f:
                cached = json.load(f)
        except FileNotFoundError:
            return None
        except Exception as exc:
            self._savings_say("read", f"{RATES_FILE} could not be read ({exc}); fetching again")
            return None
        self._savings_say("read")
        return cached if isinstance(cached, dict) else None

    def _savings_flux_product(self, exp_code, daily):
        """The Flux export product whose band prices are wanted: today's while
        the house sells on Flux, and afterwards, for the days on record as
        Flux, the one remembered."""
        if "FLUX" in str(exp_code or "").upper() and product_of(exp_code):
            return product_of(exp_code)
        if not any(str(r.get("tariff") or "").lower() == "flux" for r in daily):
            return None
        cached = self._savings_rates_cached() or {}
        return ((cached.get("products") or {}).get("flux")
                or (cached.get("want") or {}).get("flux") or FLUX_EXPORT_CODE)

    def _savings_rates(self, region, first_date, flux_product):
        """({table: Octopus results}, note). Fetched at most once a day; when
        Octopus cannot be reached the last copy is used and the note says how
        old it is."""
        path = self._savings_rates_path()
        want = {"region": region, "from": first_date, "flux": flux_product or ""}
        cached = self._savings_rates_cached()
        # The same region's saved prices, whatever else has changed.
        held = {}
        if cached and (cached.get("want") or {}).get("region") == region \
                and isinstance(cached.get("tables"), dict):
            held = cached["tables"]
        fresh = (cached is not None and cached.get("want") == want
                 and time.time() - float(cached.get("fetched", 0)) < RATES_MAX_AGE)
        if fresh:
            return cached["tables"], {"fetched": cached["fetched"], "stale": False,
                                      "products": cached.get("products")}
        with self._savings_rates_lock:
            try:
                tables, products = self._savings_fetch_rates(region, first_date, flux_product, held)
            except Exception as exc:
                if held:
                    self._savings_say("prices", f"Octopus's price list could not be read ({exc}); using the copy from "
                                                f"{time.strftime('%d %b %H:%M', time.localtime(cached['fetched']))}", "held")
                    return cached["tables"], {"fetched": cached["fetched"], "stale": True,
                                              "products": cached.get("products")}
                raise RuntimeError(f"Octopus's price list could not be read: {exc}") from exc
            for k, rows in held.items():
                tables[k] = merge_prices(rows, tables.get(k))
            now = time.time()
            data = {"want": want, "fetched": now, "tables": tables, "products": products}
            tmp = f"{path}.tmp.{threading.get_ident()}"
            try:
                with open(tmp, "w", encoding="utf-8") as f:
                    json.dump(data, f, separators=(",", ":"))
                os.replace(tmp, path)
                self._savings_say("save")
            except Exception as exc:
                try:
                    os.remove(tmp)
                except OSError:
                    pass
                self._savings_say("save", f"could not save {RATES_FILE} ({exc})")
            return tables, {"fetched": now, "stale": False, "products": products}

    def _octopus_get(self, url):
        req = urllib.request.Request(url, headers={"User-Agent": "Dashboards"})
        with urllib.request.urlopen(req, timeout=20) as resp:
            return json.loads(resp.read().decode("utf-8"))

    def _octopus_results(self, url):
        out, pages = [], 0
        while url and pages < 30:
            page = self._octopus_get(url)
            out.extend(page.get("results") or [])
            url = page.get("next")
            pages += 1
        return out

    def _octopus_product_code(self, name, direction, fallback):
        try:
            page = self._octopus_get(f"{OCTOPUS_API}/?brand=OCTOPUS_ENERGY&is_variable=true"
                                     f"&page_size=100")
            for p in page.get("results") or []:
                if p.get("display_name") == name and p.get("direction") == direction \
                        and not p.get("is_business") and not p.get("is_prepay"):
                    return p.get("code") or fallback
        except Exception as exc:
            self.logger.debug(f"[Savings] product list unreadable ({exc}); using {fallback}")
        return fallback

    def _savings_fetch_rates(self, region, first_date, flux_product, held=None):
        since = (date.fromisoformat(first_date) - timedelta(days=1)).isoformat() + "T00:00Z"
        flex = self._octopus_product_code(FLEXIBLE_NAME, "IMPORT", FLEXIBLE_CODE)
        outg = self._octopus_product_code(OUTGOING_NAME, "EXPORT", OUTGOING_CODE)

        def tariff_url(product, kind):
            return (f"{OCTOPUS_API}/{product}/electricity-tariffs/E-1R-{product}-{region}/"
                    f"{kind}/?period_from={since}&page_size=1500")

        tables = {
            "cap_unit": self._octopus_results(tariff_url(flex, "standard-unit-rates")),
            "cap_standing": self._octopus_results(tariff_url(flex, "standing-charges")),
            "std_export": self._octopus_results(tariff_url(outg, "standard-unit-rates")),
            "flux_export": [],
        }
        if flux_product:
            try:
                tables["flux_export"] = self._octopus_results(
                    tariff_url(flux_product, "standard-unit-rates"))
            except Exception as exc:
                if not (held or {}).get("flux_export"):
                    raise
                self.logger.debug(f"[Savings] {flux_product} prices unreadable ({exc}); "
                                  f"using the ones held")
        # With nothing saved, the earlier prices are asked for under the codes
        # known here too, in case Octopus has replaced a product.
        if not held:
            for key, kind, today, known in (
                    ("cap_unit", "standard-unit-rates", flex, FLEXIBLE_CODE),
                    ("cap_standing", "standing-charges", flex, FLEXIBLE_CODE),
                    ("std_export", "standard-unit-rates", outg, OUTGOING_CODE)):
                if today == known:
                    continue
                try:
                    old = self._octopus_results(tariff_url(known, kind))
                except Exception as exc:
                    self.logger.debug(f"[Savings] {known} prices unreadable ({exc})")
                    continue
                tables[key] = merge_prices(old, tables[key])
        for k in ("cap_unit", "cap_standing", "std_export"):
            if not tables[k]:
                raise RuntimeError(f"Octopus published no {k.replace('_', ' ')} prices "
                                   f"for region {region}")
        return tables, {"standard": flex, "export": outg, "flux": flux_product, "region": region}
