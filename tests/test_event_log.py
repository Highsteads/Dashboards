#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_event_log.py
# Description: The Event log page's server side (3.117.0): a day's log read
#              backwards a page at a time gives every line once, whatever the
#              size of a block; the count goes on from where it was; a hidden
#              source never hides its errors; and a door code is masked and
#              cannot be found by searching for it.
# Author:      CliveS & Claude Opus 5.6
# Date:        26-12-2026
# Version:     1.0

import json
import os
import xml.etree.ElementTree as ET
from datetime import datetime
from types import SimpleNamespace

import pytest
from conftest import load_plugin_module

plugin_module = load_plugin_module()
import event_log as E   # noqa: E402

SP = os.path.dirname(E.__file__)

DAY = "2026-12-26"
plain = lambda text, src: text


def line(clock, src, text):
    return f"{DAY} {clock}.123\t{src}\t{text}\n"


LINES = [
    line("00:00:05", "Schedule", "Night"),
    line("06:10:00", "Z-Wave", 'sent "Hall Lamp" on'),
    line("06:10:01", "Web Server Error", "message handler failed\n  a second line of it\n\tand a third"),
    line("09:15:00", "Script", "[09:15:00.002] Kitchen Light turned on, 21\u00b0"),
    line("09:15:00", "Z-Wave Warning", "Hall Lamp did not answer"),
    line("21:11:19", "Warning", "the server's own"),
    line("21:12:00", "Z-Wave Lock", "Unlocked with PIN 4471"),
]


@pytest.fixture(autouse=True)
def settled(monkeypatch):
    monkeypatch.setattr(E, "SETTLE_S", 0)


@pytest.fixture
def log(tmp_path):
    p = tmp_path / f"{DAY} Events.txt"
    p.write_text("".join(LINES), encoding="utf-8")
    return str(p)


def add(path, *lines):
    with open(path, "a", encoding="utf-8") as fh:
        fh.write("".join(lines))


def test_newest_first_with_who_and_how_bad(log):
    got, oldest, more = E.rows(log, plain)
    assert [r["time"] for r in got] == ["21:12:00", "21:11:19", "09:15:00", "09:15:00", "06:10:01", "06:10:00", "00:00:05"]
    assert [(r["source"], r["level"]) for r in got][1:5] == [
        ("Indigo Server", "warning"), ("Z-Wave", "warning"), ("Script", ""), ("Web Server", "error")]
    assert got[3]["text"] == "Kitchen Light turned on, 21\u00b0"
    assert got[4]["text"] == "message handler failed\n  a second line of it\n\tand a third"
    assert (oldest, more) == (0, False)


@pytest.mark.parametrize("block", [1, 7, 40, 64, 101, 5000])
@pytest.mark.parametrize("most", [1, 2, 3, 50])
def test_pages_join_up_whatever_the_block(log, block, most):
    whole, high = [], None
    for _ in range(50):
        got, high, more = E.rows(log, plain, high=high, most=most, block=block)
        whole += got
        if not more:
            break
    assert whole == E.rows(log, plain)[0]


def test_a_look_that_runs_out_of_time_goes_on_where_it_stopped(log):
    ticks = iter(range(10 ** 6))
    whole, high = [], None
    for _ in range(500):
        got, high, more = E.rows(log, plain, high=high, block=30, seconds=3, clock=lambda: next(ticks))
        whole += got
        if not more:
            break
    assert whole == E.rows(log, plain)[0]


def test_a_line_longer_than_the_time_allows_is_still_got_past(tmp_path):
    p = tmp_path / "x"
    p.write_text(line("01:00:00", "Script", "first") + line("02:00:00", "Script", "long " * 400) + line("03:00:00", "Script", "last"), encoding="utf-8")
    ticks = iter(range(10 ** 6))
    seen, high = [], None
    for _ in range(60):
        got, high, more = E.rows(str(p), plain, high=high, block=100, seconds=2, clock=lambda: next(ticks))
        seen += got
        if not more:
            break
    assert [r["time"] for r in seen] == ["03:00:00", "02:00:00", "01:00:00"]


def test_choosing_lines(log):
    pick = lambda **k: [r["time"] for r in E.rows(log, plain, **k)[0]]
    assert pick(bad=True) == ["21:11:19", "09:15:00", "06:10:01"]
    assert pick(hide=["Z-Wave"]) == ["21:12:00", "21:11:19", "09:15:00", "09:15:00", "06:10:01", "00:00:05"]
    assert pick(words="lamp  HALL") == ["09:15:00", "06:10:00"]
    assert pick(words="z-wave warning") == []            # the level is no part of the name
    assert pick(words="nothing like it") == []


def test_a_long_message_is_cut_and_says_so(tmp_path):
    p = tmp_path / "x"
    p.write_text(line("01:00:00", "Script", "\u00b0" * 3000), encoding="utf-8")
    text = E.rows(str(p), plain)[0][0]["text"]
    assert text.endswith("\u00b0 \u2026") and len(text) == E.MESSAGE_MOST + 2


def test_the_count_goes_on_from_where_it_was(log):
    one = E.tally(log)
    assert (one["lines"], one["errors"], one["warnings"], one["last"]) == (7, 1, 2, ("21:11:19", "Indigo Server", "warning"))
    assert one["sources"] == {"Schedule": 1, "Z-Wave": 2, "Web Server": 1, "Script": 1, "Indigo Server": 1, "Z-Wave Lock": 1}
    add(log, line("22:00:00", "Script Error", "oh"), f"{DAY} 22:00:01.000\tScr")
    two = E.tally(log, one)
    assert (two["lines"], two["errors"], two["last"][0]) == (8, 2, "22:00:00")
    assert one["lines"] == 7 and one["sources"]["Script"] == 1      # what was kept is not written over
    add(log, "ipt\tdone\n")
    again = E.tally(log, two)
    assert again["lines"] == 9 and dict(again, path="") == dict(E.tally(log), path="")


def test_the_count_in_pieces_is_the_count(log):
    kept, whole = None, E.tally(log)
    for _ in range(50):
        kept = E.tally(log, kept, most=130)
        if kept["whole"]:
            break
    assert kept == whole


def test_a_shorter_file_is_counted_afresh(log):
    kept = E.tally(log)
    with open(log, "w", encoding="utf-8") as fh:
        fh.write(LINES[0])
    assert E.tally(log, kept)["lines"] == 1


def test_what_is_new_is_sent_alone(log):
    first, kept = E.reply(log, DAY, {}, plain)
    assert first["fresh"] and len(first["rows"]) == 7 and not first["more"]
    ask = {"day": DAY, "from": first["end"]}
    none, kept = E.reply(log, DAY, ask, plain, kept)
    assert (none["rows"], none["fresh"], none["end"]) == ([], False, first["end"])
    add(log, line("22:00:00", "Script", "one"), line("22:00:01", "Script", "two"))
    new, kept = E.reply(log, DAY, ask, plain, kept)
    assert [r["text"] for r in new["rows"]] == ["two", "one"] and not new["fresh"] and new["lines"] == 9


def test_too_much_at_once_comes_afresh_and_the_rest_can_be_asked_for(log):
    first, kept = E.reply(log, DAY, {}, plain)
    add(log, *[line("22:00:00", "Script", f"n{i}") for i in range(E.ROWS_MOST + 20)])
    new, kept = E.reply(log, DAY, {"day": DAY, "from": first["end"]}, plain, kept)
    assert new["fresh"] and new["more"] and len(new["rows"]) == E.ROWS_MOST
    older, _ = E.reply(log, DAY, {"day": DAY, "before": new["oldest"]}, plain, kept)
    assert [r["text"] for r in older["rows"]][:20] == [f"n{i}" for i in range(19, -1, -1)]
    assert len(older["rows"]) == 27 and not older["more"]


@pytest.mark.parametrize("asked", [
    {"day": "2026-12-25", "from": 50}, {"day": DAY, "from": 10 ** 9}, {"day": DAY, "from": "5"}, {"day": DAY, "from": True},
    {"day": DAY, "from": -4}, {"day": DAY, "before": None}, {"hide": "Script"}, {"bad": "yes"}, {"words": 5 - 5}])
def test_a_question_that_makes_no_sense_gets_the_newest(log, asked):
    out, _ = E.reply(log, DAY, asked, plain)
    assert out["fresh"] and len(out["rows"]) == 7


def test_a_line_being_written_waits_for_the_rest_of_it(log, monkeypatch):
    first, kept = E.reply(log, DAY, {}, plain)
    monkeypatch.setattr(E, "SETTLE_S", 60)
    add(log, line("22:00:00", "Script", "one"), line("22:00:01", "Script Error", "Traceback"))
    new, kept = E.reply(log, DAY, {"day": DAY, "from": first["end"]}, plain, kept)
    assert [r["text"] for r in new["rows"]] == ["one"] and new["lines"] == 8
    add(log, "ValueError: the reason\n")
    monkeypatch.setattr(E, "SETTLE_S", 0)
    new, kept = E.reply(log, DAY, {"day": DAY, "from": new["end"]}, plain, kept)
    assert [r["text"] for r in new["rows"]] == ["Traceback\nValueError: the reason"] and new["errors"] == 2


def test_a_line_beyond_all_reason_is_got_past(tmp_path, monkeypatch):
    monkeypatch.setattr(E, "LINE_MOST", 500)
    p = tmp_path / "x"
    p.write_text(line("01:00:00", "Script", "first") + line("02:00:00", "Script", "y" * 5000) + line("03:00:00", "Script", "last"), encoding="utf-8")
    assert [r["time"] for r in E.rows(str(p), plain, block=100)[0]] == ["03:00:00", "02:00:00", "01:00:00"]


def test_a_log_kept_somewhere_else_is_not_a_quiet_day(tmp_path):
    with pytest.raises(FileNotFoundError):
        E.reply(str(tmp_path / f"{DAY} Events.txt"), DAY, {}, plain)


def test_the_first_minute_of_a_day_has_no_file(tmp_path):
    (tmp_path / "2026-12-25 Events.txt").write_text("x")
    out, kept = E.reply(str(tmp_path / f"{DAY} Events.txt"), DAY, {"day": "2026-12-25", "from": 9}, plain, {"path": "old"})
    assert out["ok"] and out["fresh"] and out["rows"] == [] and out["lines"] == 0 and kept is None


# ---- the handler -----------------------------------------------------------

@pytest.fixture
def house(log, tmp_path, monkeypatch):
    logs = tmp_path / "Logs"
    logs.mkdir()
    today = datetime.now().date()
    (logs / f"{today:%Y-%m-%d} Events.txt").write_text(open(log, encoding="utf-8").read(), encoding="utf-8")
    P = plugin_module.Plugin
    monkeypatch.setattr(plugin_module.indigo.server, "getInstallFolderPath", lambda: str(tmp_path), raising=False)
    me = SimpleNamespace(logger=SimpleNamespace(warning=lambda *a: said.append(a)), _line_shown=P._line_shown)
    said = me.said = []
    me._request_body = lambda action, **k: (action, None)
    me._evo_reply = lambda body, status=200: json.loads(json.dumps(body))
    me.ask = lambda **k: P.handleEventLog(me, k)
    return me


def test_a_door_code_is_masked_and_cannot_be_searched_for(house):
    assert "4471" not in json.dumps(house.ask())
    assert house.ask(words="4471")["rows"] == [] and len(house.ask(words="unlocked")["rows"]) == 1


@pytest.mark.parametrize("label", ["Cleaner 4471", "4471", "spare 44 71", "4-4-7-1 back door"])
def test_a_code_in_a_door_code_triggers_name_is_masked(house, label):
    today = datetime.now().date()
    path = plugin_module.house_diary.log_file(plugin_module.indigo.server.getInstallFolderPath(), today)
    add(path, f"{today} 23:00:00.000\tTrigger\tLock Someone Front Door Unlock Code (12) {label}\n")
    text = house.ask(words="someone")["rows"][0]["text"]
    assert "Unlock Code (12)" in text and "****" in text and not set("4") & set(text), text


def test_a_login_where_a_line_is_cut_is_still_masked(house):
    today = datetime.now().date()
    path = plugin_module.house_diary.log_file(plugin_module.indigo.server.getInstallFolderPath(), today)
    for n in range(20):
        add(path, f"{today} 23:00:00.000\tScript\tlongone " + "a " * ((E.MESSAGE_MOST - 40) // 2 + n) + "rtsp://admin:hunter2secret@192.168.1.9/x and more\n")
    got = house.ask(words="longone")["rows"]
    assert len(got) == 20 and "hunter" not in json.dumps(got)


def test_the_count_is_kept_between_questions(house):
    house.ask()
    assert house._event_log_count["lines"] == 7


def test_a_log_that_cannot_be_read_says_so_and_no_more(house, monkeypatch):
    def broken(*a, **k):
        raise PermissionError("/a/private/path")
    monkeypatch.setattr(plugin_module.event_log, "reply", broken)
    house.ask()
    out = house.ask()
    assert out == {"ok": False, "error": "today's log could not be read"} and len(house.said) == 1


def test_the_action_is_hidden_and_names_the_handler():
    root = ET.parse(os.path.join(SP, "Actions.xml")).getroot()
    act = [a for a in root.findall("Action") if a.get("id") == "eventLog"]
    assert len(act) == 1 and act[0].get("uiPath") == "hidden" and act[0].findtext("CallbackMethod") == "handleEventLog"
