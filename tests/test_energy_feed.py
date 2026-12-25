#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_energy_feed.py
# Description: The replies the Energy pages live on (energy_feed.py, F-045): a
#              page that asks the old way gets SigenEnergyManager's own text;
#              one that names a part, columns or days gets those and nothing
#              else, the figures untouched; a page that sends its stamp back is
#              sent what has changed, and always ends up with what a whole
#              reply would say. No battery, an older SigenEnergyManager, a slow
#              or a stopped one: each is said in words, at once. The half hours
#              and days with no record and the day's first forecast have files
#              of their own.
# Author:      CliveS & Claude Opus 5.6
# Date:        24-12-2026
# Version:     1.0

import base64
import copy
import gzip
import http.client
import json
import random
import re
import sys
import threading
import time
from datetime import datetime
from types import SimpleNamespace

import pytest
from conftest import SP, answered, bare_plugin, load_plugin_module

if SP not in sys.path:
    sys.path.insert(0, SP)
load_plugin_module()
import energy_feed as ef  # noqa: E402
import savings_model as SM  # noqa: E402

# A made-up house: every block the pages read, and round figures.
STATUS = {
    "timestamp": "10:00:00", "snapshot_age_s": 0.4,
    "battery": {"soc_pct": 50.0, "power_w": -400, "capacity_kwh": 10.0, "temp_c": 20.0},
    "solar": {"power_w": 600, "today_kwh": 8.0, "remaining_kwh": 6.0, "actual_today_kwh": 2.0,
              "strings": [{"label": "South", "power_w": 400}, {"label": "West", "power_w": 200}]},
    "grid": {"power_w": 0, "status": "On-grid"}, "home": {"power_w": 1000},
    "tariff": {"name": "Made-up Flux", "import_side": {"now_p": 20.0, "next": None}},
    "today_summary": {"pv_kwh": 2.0, "import_kwh": 1.5, "partial": False},
    "power_cut": {"ongoing": False, "events": []},
    "economics": {"today": {"net_today_gbp": -1.5, "import_rate_p": 15.25},
                  "yesterday": {"net_today_gbp": 2.0}, "yesterday_date": "2026-06-09",
                  "periods": {"week": {"saved_gbp": 5.0}},
                  "calendar_months": [{"month": "2026-05", "saved_gbp": 20.0}],
                  "whole_house": {"today": {"electric_standing_gbp": 0.6}, "yesterday": {"import_kwh": 30.0, "export_kwh": 10.0},
                                  "series30": [{"date": "2026-06-09", "bill": 3.0, "export": 2.0}]}},
    "octopus_sessions": {"windows": [], "next_start": None, "token_balance": 2, "points_balance": 800,
                         "upcoming": [{"code": "E1", "start": "2026-06-11T12:00:00+01:00"}],
                         "history": [{"code": "E0", "kwh": 4.0}], "free_hour_credits": []},
    "hourly_forecast": {"08:00": 1.0, "12:00": 5.0, "16:00": 2.0},
}
HISTORY = {"hours": 24, "slots": [
    {"start": "2026-06-10T09:00:00", "t": "2026-06-10T09:30:00", "soc_start": 40.0, "soc_end": 45.0, "pv_kwh": 0.5,
     "import_kwh": 0.0, "export_kwh": 0.0, "home_kwh": 0.25, "action": "self_consumption", "charge_kwh": 0.25}]}
DAILY = {"days": 30, "records": [
    {"date": f"2026-06-{d:02d}", "pv_kwh": d + 0.5, "home_kwh": 10.0, "grid_import_kwh": 1.0,
     "grid_export_kwh": 2.0, "tariff": "flux", "energy_partial": False, "energy_unknown": []} for d in range(1, 11)]}
# What a page gets that asks the old way: spaces, order and a trailing nought included.
OLD_TEXT = '{"timestamp":  "10:00:00", "battery": {"soc_pct": 50.0, "power_w": -4e2}, "a": [1,2 ], "z": 1.50}'


class Action:
    def __init__(self, body, headers=None):
        self.props = {"request_body": json.dumps(body), "headers": headers or {}}


class Sem:
    """Stands in for SigenEnergyManager: {path: a reply, its text, or a fault}."""
    def __init__(self, **replies):
        self.replies, self.asked, self.threads = replies, [], []

    def fetch(self, url):
        self.asked.append(url)
        self.threads.append(threading.current_thread().name)
        got = self.replies[re.sub(r"^.*/api/|\?.*$", "", url)]
        if isinstance(got, Exception):
            raise got
        if callable(got):
            return got()
        return got if isinstance(got, str) else json.dumps(got)


class TenOClock(datetime):
    @classmethod
    def now(cls, tz=None):
        return cls(2026, 6, 10, 10, 0)


@pytest.fixture
def house(tmp_path, monkeypatch):
    """(ask, plugin, battery manager): ask(path, **body) is (status, reply).
    It is always ten in the morning of 10 June there."""
    monkeypatch.setattr(ef, "datetime", TenOClock)
    monkeypatch.setattr(ef, "time", SimpleNamespace(time=lambda: TenOClock.now().timestamp()))
    p, sem = bare_plugin(), Sem(status=STATUS, history=HISTORY, daily=DAILY, plan={"madeAt": "2026-06-10T09:00:00Z"})
    p._refuse_reflector = lambda action: None
    p._sigen_available = lambda: True
    p._open_since_path = lambda: str(tmp_path / "open_since.json")
    p._sigen_fetch = sem.fetch
    p._savings_ask = lambda again: None         # what today is compared with is test_money_today.py's
    p._start_offpath_workers()

    def ask(path="status", again=True, once=False, **body):
        if again:                               # as if the last answer were 2.5 seconds old
            p._offpath()["cache"].clear()
        def one():
            return p.handleSigenApi(Action({"path": path, **body}))
        r = one() if once else answered(one)
        ask.text = r["content"]
        return r["status"], json.loads(r["content"])
    yield ask, p, sem
    p._stop_offpath_workers()


def unpacked(reply):
    return json.loads(gzip.decompress(base64.b64decode(reply["z"])))


class Page:
    """What a page does with the replies: the rule in energy_feed.py's own words."""
    def __init__(self):
        self.held, self.stamp = {}, ""

    def put(self, r):
        if not r.get("same"):
            self.held = r["data"] if r.get("whole") else {**self.held, **r["data"]}
            for name in r.get("gone", ()):
                self.held.pop(name, None)
        self.stamp = r["stamp"]


# ── the pages that ask the old way ────────────────────────────────────────

@pytest.mark.parametrize("path", ["status", "history", "daily", "plan"])
@pytest.mark.parametrize("extra", [{}, {"query": {}}, {"pack": True}])
def test_the_old_way_of_asking_gets_the_same_text_to_the_letter(house, path, extra):
    ask, _p, sem = house
    sem.replies[path] = OLD_TEXT
    assert ask(path, **extra)[0] == 200
    assert ask.text == OLD_TEXT


def test_the_old_reply_is_not_even_read(house):
    """What a page of today gets does not hang on whether it can be cut."""
    ask, p, sem = house
    sem.replies["status"] = '{"battery": NaN, broken'
    assert answered(lambda: p.handleSigenApi(Action({"path": "status"})))["content"] == '{"battery": NaN, broken'


# ── the status in parts ───────────────────────────────────────────────────

def test_live_is_the_whole_status_but_for_its_long_tables(house):
    ask, _p, _sem = house
    status, r = ask(part="live")
    assert status == 200 and r["whole"] is True
    want = copy.deepcopy(STATUS)
    for name, table in (("economics", "periods"), ("economics", "calendar_months"), ("octopus_sessions", "history")):
        del want[name][table]
    del want["economics"]["whole_house"]["series30"]
    first, today = r["data"].pop("first_forecast"), r["data"].pop("money_today")
    assert r["data"] == want
    assert r["data"]["economics"]["whole_house"] == {"today": {"electric_standing_gbp": 0.6},
                                                     "yesterday": {"import_kwh": 30.0, "export_kwh": 10.0}}
    assert first["hours"] == STATUS["hourly_forecast"], "and the two blocks that are the plugin's own"
    assert (today["date"], today["state"], today["better"]) == ("2026-06-10", "adding", None)


def test_in_the_first_two_minutes_of_a_day_todays_money_is_not_given(house, monkeypatch):
    """The battery manager's totals are yesterday's until its first reading after midnight."""
    ask, p, _sem = house
    p._savings_basis = {**SM.FAILED, "why": "no_prices", "ownStandingP": 60.0}
    states = []
    for minute in (0, 1, 2):
        class Then(datetime):
            @classmethod
            def now(cls, tz=None, at=minute):
                return cls(2026, 6, 10, 0, at)
        monkeypatch.setattr(ef, "datetime", Then)
        states.append(ask(part="live")[1]["data"]["money_today"]["state"])
    assert states == ["adding", "adding", "no_prices"]


@pytest.mark.parametrize("money", [None, [], "no", {}, {"whole_house": None}, {"whole_house": []}, {"whole_house": {}},
                                   {"whole_house": {"today": None, "yesterday": None}}, {"today": {"net_today_gbp": 1.0}}])
def test_a_house_whose_money_is_not_known_is_passed_on_as_it_came(house, money):
    """No Octopus account, an older version, or the first minutes after a start."""
    ask, _p, sem = house
    sem.replies["status"] = {**STATUS, "economics": money}
    assert ask(part="live")[1]["data"]["economics"] == money
    assert ask(part="economics")[1]["data"] == (money if isinstance(money, dict) else {})


@pytest.mark.parametrize("part", ["economics", "octopus_sessions"])
def test_a_large_block_comes_by_itself_and_whole(house, part):
    ask, _p, _sem = house
    assert ask(part=part)[1]["data"] == STATUS[part]


def test_the_figures_are_passed_on_as_they_came(house):
    """1 is not 1.0 and not true to a page, and 0.1 + 0.2 is not rounded."""
    ask, _p, sem = house
    sem.replies["status"] = {"a": {"i": 1, "f": 1.0, "t": True, "n": None, "long": 0.30000000000000004, "w": "\u00a35"},
                             "economics": {"today": {"x": 1e-07}}, "octopus_sessions": {}}
    ask(part="live")
    assert '"a":{"i":1,"f":1.0,"t":true,"n":null,"long":0.30000000000000004,"w":"\\u00a35"}' in ask.text
    assert '"economics":{"today":{"x":1e-07}}' in ask.text


def test_one_fetch_serves_every_part_and_is_cut_on_a_worker(house):
    ask, p, sem = house
    ask(part="live")
    ask(part="economics", again=False)
    ask(part="octopus_sessions", again=False)
    assert len(sem.asked) == 1
    assert sem.threads[0].startswith("dashboards-offpath-sigen")


def test_the_cutting_is_done_by_the_worker_too(house, monkeypatch):
    ask, _p, _sem = house
    where = []
    for name in ("cut_status", "cut"):
        real = getattr(ef, name)
        monkeypatch.setattr(ef, name, lambda *a, _real=real, **k:
                            where.append(threading.current_thread().name) or _real(*a, **k))
    ask(part="live"), ask("daily", have="")
    assert len(where) == 2 and all(n.startswith("dashboards-offpath-sigen") for n in where), where


# ── what has changed, and nothing else ────────────────────────────────────

def test_nothing_new_is_a_few_bytes(house):
    ask, _p, sem = house
    for body in ({"part": "live"}, {"part": "economics"}, {"part": "octopus_sessions"},
                 {"path": "history"}, {"path": "daily", "fields": ["pv_kwh"]}, {"path": "plan"}):
        stamp = ask(**{"have": "", **body})[1]["stamp"]
        ask(part="live")                                    # the status is fetched again in between
        r = ask(**{**body, "have": stamp})[1]
        assert set(r) == {"stamp", "same"} and r["same"] is True, body
        assert len(ask.text) < 60, ask.text


def test_only_the_blocks_that_moved_are_sent(house):
    ask, _p, sem = house
    stamp = ask(part="live")[1]["stamp"]
    sem.replies["status"] = {**STATUS, "timestamp": "10:00:05", "home": {"power_w": 1100}}
    r = ask(part="live", have=stamp)[1]
    assert r["data"] == {"timestamp": "10:00:05", "home": {"power_w": 1100}}
    assert "whole" not in r and "gone" not in r


def test_a_block_that_went_is_named(house):
    ask, _p, sem = house
    stamp = ask(part="live")[1]["stamp"]
    sem.replies["status"] = {k: v for k, v in STATUS.items() if k != "power_cut"}
    r = ask(part="live", have=stamp)[1]
    assert r["gone"] == ["power_cut"] and r["data"] == {}
    assert ask(part="live", have=r["stamp"])[1]["same"] is True, "and only once"


def test_a_part_that_comes_or_goes_altogether_is_sent_whole_with_its_word(house):
    """So that "not sent" does not stay beside figures that have come since,
    and is there when they have gone."""
    ask, _p, sem = house
    sem.replies["status"] = {**STATUS, "economics": None}
    r = ask(part="economics", have="")[1]
    assert r["whole"] is True and r["data"] == {} and r["without"] == ["economics"]
    assert ask(part="economics", have=r["stamp"])[1]["same"] is True, "still nothing: still nothing new"
    sem.replies["status"] = STATUS
    r = ask(part="economics", have=r["stamp"])[1]
    assert r["whole"] is True and r["data"] == STATUS["economics"] and "without" not in r
    sem.replies["status"] = {**STATUS, "economics": {}}
    r = ask(part="economics", have=r["stamp"])[1]
    assert r["whole"] is True and r["data"] == {} and r["without"] == ["economics"] and "gone" not in r


@pytest.mark.parametrize("spoil", [
    lambda s: "",
    lambda s: "nonsense",
    lambda s: s.replace(s.split(".")[0], "00000000"),       # before a restart of the plugin
    lambda s: s.replace("live", "economics"),               # another part's
    lambda s: s.rsplit(".", 1)[0] + ".999999",              # from the future
    lambda s: s + "0",
])
def test_a_stamp_that_is_not_this_parts_gets_the_whole(house, spoil):
    ask, _p, _sem = house
    stamp = ask(part="live")[1]["stamp"]
    r = ask(part="live", have=spoil(stamp))[1]
    assert r.get("whole") is True and r["data"]["battery"] == STATUS["battery"]


VALUES = (0, 0.0, False, None, 1, 1.0, True, "1", "", [], {}, [0], {"a": 0}, {"a": 0.0}, {"a": None})


def _some_status(rng, was):
    """The next status: a few blocks move, one may go and come back later."""
    new = dict(was)
    for name in ("home", "grid", "battery", "tariff", "vpp"):
        if rng.random() < 0.25:
            new[name] = rng.choice(VALUES)
        elif rng.random() < 0.08:
            new.pop(name, None)
    for name in ("economics", "octopus_sessions"):
        roll = rng.random()
        if roll < 0.06:
            new[name] = rng.choice((None, {}, [], "no"))
        elif roll < 0.3 or not isinstance(new.get(name), dict):
            new[name] = {t: rng.choice(VALUES) for t in ("today", "periods", "history", "upcoming") if rng.random() < 0.8}
    return new


@pytest.mark.parametrize("seed", range(6))
def test_a_page_that_follows_its_stamps_holds_what_a_whole_reply_says(seed):
    """Three hundred readings; pages that ask often, seldom or twice; a restart
    of the plugin half way. Whatever a page was sent, what it holds is the
    part, to the type of each figure."""
    rng = random.Random(seed)
    feed, status = ef.StatusFeed(), dict(STATUS)
    pages = [(part, Page()) for part in ef.PARTS for _ in range(3)]
    sent = whole = 0
    for turn in range(300):
        if turn == 150:
            feed = ef.StatusFeed()
        status, first = _some_status(rng, status), rng.choice((None, {"kwh": 1.0}))
        held = feed.take(json.loads(json.dumps(status)), first)
        want = {part: json.dumps(blocks, sort_keys=True) for part, blocks in ef.cut_status(status, first).items()}
        for i, (part, page) in enumerate(pages):
            if rng.random() < (1.0, 0.3, 0.03)[i % 3]:
                r = json.loads(held.answer(ef.Ask(part=part, have=page.stamp)))
                page.put(r)
                sent, whole = sent + 1, whole + (part == "live" and r.get("whole") is True)
                assert json.dumps(page.held, sort_keys=True) == want[part], (seed, turn, part, r)
    assert sent > 500 and whole <= 6, "and the live part is sent whole only at first and after the restart"


# ── days and half hours ───────────────────────────────────────────────────

def test_rows_have_the_columns_asked_for_and_their_time(house):
    ask, _p, _sem = house
    r = ask("history", fields=["pv_kwh", "home_kwh"])[1]
    assert r["data"] == {"hours": 24, "slots": [{"start": "2026-06-10T09:00:00", "t": "2026-06-10T09:30:00",
                                                 "pv_kwh": 0.5, "home_kwh": 0.25}]}
    r = ask("daily", fields=["pv_kwh"])[1]
    assert r["data"]["records"][0] == {"date": "2026-06-01", "pv_kwh": 1.5} and len(r["data"]["records"]) == 10


def test_a_page_that_names_no_columns_gets_them_all(house):
    ask, _p, _sem = house
    assert ask("history", have="")[1]["data"] == HISTORY
    assert ask("daily", have="")[1]["data"] == DAILY


@pytest.mark.parametrize("back,days,url", [
    ([[0, 6]], range(4, 11), "days=7"),
    ([[0, 1], [7, 8]], (2, 3, 9, 10), "days=9"),
    ([[3, 3]], (7,), "days=4"),
    ([[7, 13]], (1, 2, 3), "days=14"),
])
def test_back_is_so_many_days_back_from_the_newest_record(house, back, days, url):
    ask, _p, sem = house
    r = ask("daily", back=back, fields=["pv_kwh"], query={"days": 30})[1]
    assert [x["date"] for x in r["data"]["records"]] == [f"2026-06-{d:02d}" for d in days]
    assert sem.asked[-1].endswith("/daily?" + url), "and SigenEnergyManager is asked for no more than it takes"


def test_the_stamp_of_days_holds_across_a_restart_and_moves_with_any_figure():
    ask, now = ef.Ask(fields=("pv_kwh",)), 1781100000
    one = ef.cut("daily", DAILY, ask, now)
    assert ef.cut("daily", copy.deepcopy(DAILY), ask, now).stamp == one.stamp
    other = copy.deepcopy(DAILY)
    other["records"][3]["pv_kwh"] += 0.01
    assert ef.cut("daily", other, ask, now).stamp != one.stamp
    unasked = copy.deepcopy(DAILY)
    unasked["records"][3]["home_kwh"] += 1
    assert ef.cut("daily", unasked, ask, now).stamp == one.stamp, "a column the page does not have is no news"


def test_two_ways_of_asking_do_not_get_each_others_answer(house):
    ask, _p, _sem = house
    one = ask("daily", fields=["pv_kwh"])[1]
    two = ask("daily", fields=["home_kwh"], again=False)[1]
    three = ask("daily", fields=["pv_kwh"], back=[[0, 0]], again=False)[1]
    assert "home_kwh" in two["data"]["records"][0] and len(three["data"]["records"]) == 1
    assert len({one["stamp"], two["stamp"], three["stamp"]}) == 3


@pytest.mark.parametrize("body", [{"path": "daily", "fields": ["pv_kwh"]}, {"path": "history"}, {"path": "plan"}])
def test_two_pages_that_hold_different_stamps_share_one_fetch(house, body):
    ask, _p, sem = house
    stamp = ask(**body, have="")[1]["stamp"]
    assert ask(**body, have=stamp, again=False)[1]["same"] is True
    assert ask(**body, have="an older one", again=False)[1]["whole"] is True
    assert len(sem.asked) == 1


# ── packed ────────────────────────────────────────────────────────────────

@pytest.mark.parametrize("body", [{"part": "live"}, {"path": "daily", "fields": ["pv_kwh"]}])
def test_a_long_answer_is_packed_for_a_browser_that_can_unpack(house, body):
    ask, _p, sem = house
    sem.replies["status"] = {**STATUS, "tariff": {"name": "x" * 4000}}
    sem.replies["daily"] = {"days": 99, "records": [dict(DAILY["records"][0], date=f"2026-0{m}-{d:02d}")
                                                    for m in range(3, 7) for d in range(1, 29)]}
    clear = ask(**{"have": "", **body})[1]
    long_, small = len(ask.text), ask(pack=True, **{"have": "", **body})[1]
    assert "z" not in clear and len(ask.text) < long_ / 2
    assert set(small) == {"stamp", "whole", "z"}
    assert {**{k: small[k] for k in ("stamp", "whole")}, **unpacked(small)} == \
        {**clear, "stamp": small["stamp"]}


def test_a_short_answer_is_left_as_it_is(house):
    ask, _p, _sem = house
    assert ask("history", have="", pack=True)[1]["data"] == HISTORY


# ── an ask that makes no sense ────────────────────────────────────────────

@pytest.mark.parametrize("body", [
    {"path": "status", "have": ""}, {"path": "status", "part": "all"}, {"path": "status", "part": None, "have": "x"},
    {"path": "status", "part": ["live"]}, {"path": "history", "part": "live"}, {"path": "plan", "fields": ["a"]},
    {"path": "status", "part": "live", "fields": ["battery"]}, {"path": "history", "back": [[0, 6]]},
    {"path": "daily", "fields": "pv_kwh"}, {"path": "daily", "fields": []}, {"path": "daily", "fields": ["pv kwh"]},
    {"path": "daily", "fields": [1]}, {"path": "daily", "fields": ["a"] * 41}, {"path": "daily", "back": 7},
    {"path": "daily", "back": []}, {"path": "daily", "back": [7]}, {"path": "daily", "back": [[6, 0]]},
    {"path": "daily", "back": [[-1, 6]]}, {"path": "daily", "back": [[0, True]]}, {"path": "daily", "back": [[0, 1.5]]},
    {"path": "daily", "back": [[0, 99999]]}, {"path": "daily", "back": [[0, 1]] * 7},
])
def test_an_ask_that_makes_no_sense_is_told_so_and_asks_nobody(house, body):
    ask, _p, sem = house
    status, r = ask(**body)
    assert status == 400 and r["error"], (body, r)
    assert sem.asked == []


# ── other houses, and one that is in trouble ──────────────────────────────

@pytest.mark.parametrize("body", [{"part": "live"}, {"part": "economics"}, {"path": "history", "fields": ["pv_kwh"]},
                                  {"path": "daily", "back": [[0, 6]]}, {"path": "plan", "have": ""}])
def test_a_slow_one_is_said_at_once_and_a_stopped_one_too(house, body):
    ask, p, sem = house
    go = threading.Event()
    for path in sem.replies:
        sem.replies[path] = lambda: go.wait(8) and "{}"
    t0 = time.time()
    status, r = ask(once=True, **body)
    assert time.time() - t0 < 1.0
    assert status == 503 and r["pending"] is True and r["reason"] == "sigen_pending" and " " in r["error"]
    go.set()
    for path in sem.replies:
        sem.replies[path] = OSError("Connection refused")
    deadline = time.time() + 5
    while status != 502 and time.time() < deadline:
        time.sleep(0.02)
        status, r = ask(once=True, **body)
    assert status == 502 and " " in r["error"] and "Connection refused" in r["detail"]


def test_a_house_without_a_battery_manager_is_told_so_and_nobody_is_asked(house):
    ask, p, sem = house
    p._sigen_available = lambda: False
    status, r = ask(part="live")
    assert status == 503 and r["reason"] == "sem_absent" and "not installed" in r["error"] and "pending" not in r
    assert sem.asked == []


def test_an_older_one_without_the_path_is_said_in_words(house):
    """503 and not 404: Indigo's web server writes a warning for every 404 a
    plugin answers. And no "pending", or the page would ask for ever."""
    ask, _p, sem = house
    sem.replies["plan"] = OSError("HTTP Error 404: Not Found")
    status, r = ask("plan", have="")
    assert status == 503 and r["reason"] == "sem_older" and "version" in r["error"] and "pending" not in r
    status, r = ask("plan")
    assert status == 502, "a page of today is answered as it always was"


def test_an_older_one_without_the_columns_or_the_block_names_them(house):
    ask, _p, sem = house
    r = ask("history", fields=["pv_kwh", "discharge_kwh"])[1]
    assert r["without"] == ["discharge_kwh"] and "older version" in r["note"]
    assert "without" not in ask("history", fields=["pv_kwh", "charge_kwh"])[1]
    assert "without" not in ask("daily", back=[[90, 99]], fields=["nothing_here"])[1], "no days, so nothing to say"
    sem.replies["status"] = {"battery": {"soc_pct": 50.0}, "economics": None}
    for part in ("economics", "octopus_sessions"):
        status, r = ask(part=part)
        assert status == 200 and r["data"] == {} and r["without"] == [part] and "older version" in r["note"]
    r = ask(part="live")[1]
    assert r["data"].pop("money_today")["state"] == "adding"
    assert r["data"] == {"battery": {"soc_pct": 50.0}, "economics": None, "first_forecast": None}


@pytest.mark.parametrize("text", ["", "<html>", "[1]", "null", '{"error": "a fault"}', '{"battery": '])
def test_an_answer_that_holds_no_figures_is_a_fault_and_not_an_empty_house(house, text):
    ask, _p, sem = house
    sem.replies["status"] = sem.replies["daily"] = text
    assert ask(part="live")[0] == 502 and ask("daily", have="")[0] == 502


def test_a_figure_that_is_not_a_number_is_not_known_and_costs_no_other(house):
    ask, _p, sem = house
    sem.replies["status"] = '{"battery": {"soc_pct": NaN, "power_w": -400}, "home": {"power_w": Infinity}}'
    assert ask(part="live")[1]["data"]["battery"] == {"soc_pct": None, "power_w": -400}
    sem.replies["daily"] = '{"days": 1, "records": [{"date": "2026-06-10", "pv_kwh": NaN}]}'
    assert ask("daily", have="")[1]["data"]["records"] == [{"date": "2026-06-10", "pv_kwh": None}]


# ── who may ask ───────────────────────────────────────────────────────────

@pytest.mark.parametrize("body", [{"part": "live"}, {"path": "daily", "back": [[0, 6]]}, {"path": "plan", "have": ""}])
def test_the_reflector_is_refused_every_part_of_it(house, body):
    ask, p, sem = house
    del p._refuse_reflector                                 # the real one
    p.pluginPrefs, p.lan_ip, p._reflector_host = {"reflectorBlock": True}, "192.168.1.10", "myhouse.example.net"
    away = {"X-Forwarded-For": "51.0.0.1", "User-Agent": "Mozilla/5.0 (iPhone)"}
    r = p.handleSigenApi(Action({"path": "status", **body}, away))
    assert r["status"] == 403 and json.loads(r["content"])["reason"] == "reflector_blocked"
    assert sem.asked == []


def test_a_guest_is_not_given_any_of_it(house, monkeypatch):
    """A guest's screen has a token for the plugin's own web server, and that
    has no way to these replies."""
    import cameras_mixin
    _ask, p, sem = house
    p.cameras, p.guest_token, p.cfg_store, p.api_key = [], "guest-tok", {}, "k"
    p._cameras_can_stream = lambda: False
    p._client_trusted = p._proxy_host_allowed = lambda what: True
    p._activity = lambda m: None
    monkeypatch.setattr(cameras_mixin, "PROXY_PORT", 0)
    p._start_proxy()
    try:
        for way in ("sigenApi", "sigenApi/", "status", "energy"):
            c = http.client.HTTPConnection("127.0.0.1", p._proxy_server.server_address[1], timeout=5)
            c.request("GET", f"/guest/{way}?path=status&part=live", headers={"X-Guest-Token": "guest-tok"})
            r = c.getresponse()
            r.read()
            c.close()
            assert r.status == 404, way
    finally:
        p._stop_proxy()
    assert sem.asked == []
