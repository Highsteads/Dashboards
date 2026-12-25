#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_house_diary.py
# Description: The Diary on the Timeline page. It read the last 500 lines of the
#              log and did not say so, so by evening the morning was missing; one
#              garage trip filled eight rows; two plugins that speak for one lock
#              filled two rows for one use; and the lock's clock was listed as a
#              use (F-165, F-169). Every line in here is made up.
#
#              WHAT IS LOCKED HERE
#              1. A day's log file is read whole, whatever the size of a block,
#                 and a limit of size or of time leaves out the start of the day,
#                 never what has just happened.
#              2. The reply says how far back the list goes, and nothing when it
#                 is the whole day.
#              3. A garage door's row comes from the plugin that has the door, and
#                 says open, shut or stuck.
#              4. One use of a lock is one row, by whichever line names the door,
#                 and two uses are two, however close. Its clock is no row.
#              5. A row says what it counts for: an opening, an unlocking, a jam or
#                 nothing. A reminder that a door is open is no opening.
#              6. A day gone by can be asked for; a day with no log says so.
# Author:      CliveS & Claude Opus 5.6
# Date:        23-12-2026
# Version:     1.0

import json
import sys
import types
from datetime import date, datetime, timedelta
from pathlib import Path

import pytest
from conftest import bare_plugin, load_plugin_module

load_plugin_module()
import house_diary as H  # noqa: E402

DAY = date(2026, 3, 10)


def _at(hms, day=DAY):
    return datetime.combine(day, datetime.strptime(hms, "%H:%M:%S" if hms.count(":") == 2 else "%H:%M").time())


def _line(hms, source, message, day=DAY, ms=0):
    return f"{day} {hms if hms.count(':') == 2 else hms + ':00'}.{ms:03d}\t{source}\t{message}\n"


def _row(hms, source, message, day=DAY):
    return {"TimeStamp": _at(hms, day), "TypeStr": source, "Message": message, "TypeVal": 8}


def _rows(*lines, doors=lambda: (set(), {}), **kw):
    return H.entries([_row(*x) for x in lines], DAY, lambda msg, lock: msg, doors, **kw)[0]


# ---- the file ------------------------------------------------------------------------

LOG = (_line("00:00:01", "Application", 'Started plugin "Example 1.2.0"')
       + _line("06:10:00", "Heating", "the hall reads 18.2")
       + _line("06:12:00", "Hall Lock", "Door unlocked by hand – a line that goes on")
       + "\tin a second line with a tab in it\n"
       + "and a third\n"
       + _line("06:12:00", "Heating", "the hall reads 18.3", ms=400)
       + _line("21:30:05", "Hall Lock", "[21:30:05.120] Door locked by hand", ms=120))


def _file(tmp_path, text=LOG, day=DAY):
    logs = tmp_path / "Logs"
    logs.mkdir(exist_ok=True)
    (logs / f"{day} Events.txt").write_text(text, encoding="utf-8")
    return H.log_file(str(tmp_path), day)


@pytest.mark.parametrize("block", [1, 7, 40, 64, 111, 5000])
def test_the_whole_day_is_read_whatever_the_size_of_a_block(tmp_path, block):
    path = _file(tmp_path)
    rows, oldest, newest, whole = H.read_day(path, lambda src, msg: src == "Hall Lock", block=block)
    assert [(r["TypeStr"], r["Message"]) for r in rows] == [
        ("Hall Lock", "Door unlocked by hand – a line that goes on \tin a second line with a tab in it and a third"),
        ("Hall Lock", "[21:30:05.120] Door locked by hand")]
    assert rows[1]["TimeStamp"] == datetime(2026, 3, 10, 21, 30, 5, 120000)
    assert (oldest, newest, whole) == (_at("00:00:01"), rows[1]["TimeStamp"], True), \
        "the first and last line count though neither was asked for"


def test_a_limit_of_size_leaves_out_the_start_of_the_day(tmp_path):
    text = "".join(_line(f"{h:02d}:00:00", "Hall Lock", f"Door locked by hand {h}") for h in range(24))
    path = _file(tmp_path, text)
    each = len(text) // 24
    rows, oldest, newest, whole = H.read_day(path, lambda *_: True, most=each * 5 + 10, block=each * 2)
    assert whole is False
    assert [r["Message"].split()[-1] for r in rows] == ["19", "20", "21", "22", "23"]
    assert oldest == _at("19:00") and newest == _at("23:00"), "the line that was cut in two is not guessed at"


def test_a_limit_of_time_leaves_out_the_start_of_the_day(tmp_path):
    text = "".join(_line(f"{h:02d}:00:00", "Hall Lock", f"Door locked by hand {h}") for h in range(24))
    path, each = _file(tmp_path, text), len(text) // 24
    ticks = iter(range(100))
    rows, oldest, _, whole = H.read_day(path, lambda *_: True, seconds=3, block=each, clock=lambda: next(ticks))
    assert whole is False and rows[-1]["Message"].endswith(" 23")
    assert 1 <= len(rows) <= 5 and oldest == rows[0]["TimeStamp"]
    # However slow the Mac, the newest part is always read.
    late = iter([0, 1000, 2000])
    rows = H.read_day(path, lambda *_: True, seconds=3, block=each, clock=lambda: next(late))[0]
    assert rows and rows[-1]["Message"].endswith(" 23")


def test_the_limits_keep_the_one_thread_free():
    assert 4 * 1024 * 1024 <= H.LOG_BYTES <= 16 * 1024 * 1024, "the busiest day seen was 3.4 MB"
    assert 0 < H.LOG_SECONDS <= 1 and 100 <= H.ROWS_MOST <= 1000


def test_a_file_with_no_time_in_it_is_read_without_a_fault(tmp_path):
    assert H.read_day(_file(tmp_path, ""), lambda *_: True) == ([], None, None, True)
    assert H.read_day(_file(tmp_path, "no time here\nnor here\n"), lambda *_: True, block=5) == ([], None, None, True)
    odd = _line("06:00:00", "Hall Lock", "Door locked by hand") + "2026-13-45 99:00:00.000\tHall Lock\tDoor locked\n"
    assert len(H.read_day(_file(tmp_path, odd), lambda *_: True)[0]) == 1


# ---- which lines are rows -------------------------------------------------------------

@pytest.mark.parametrize("source,message,want", [
    ("Side Lock", "Porch: unlocked by hand at 8:58am.", "lock"),
    ("SmartLock", "Porch locked", "lock"),
    ("Auto Unlock", "Porch unlocked", "lock"),
    ("Side Lock", "Porch: the battery is low", "lock"),
    # The word lock in another word is no lock.
    ("World Clock", "It is now 9pm in Lima", None),
    ("Engine Block Heater", "Door locked", None),
    # Its clock, however it is said.
    ("Side Lock", "Setting lock time to 10/03/2026 0:30:0 (DD/MM/YYYY HH:MM:SS)", None),
    ("Side Lock", "Porch: the lock's clock was set to 12:30am.", None),
    ("Side Lock", "Porch: could not set the lock's clock after three tries.", None),
    ("Side Lock", "Porch: the time was set", None),
    ("Side Lock", "Porch: the relock time is 30 seconds", "lock"),
    ("Side Lock", "Porch: a code for Ann was set for the first time", "lock"),
    # One row for a restart, not its five lines, whatever the plugin is called.
    ("Application", 'Starting plugin "Leak Watch 1.0" (pid 7)', None),
    ("Application", 'Stopped plugin "Garage Doors 1.0"', None),
    ("Application", 'Reloading plugin "Smoke Alarm 1.0" using API v3.8', None),
    ("Application", 'Started plugin "Garage Doors 1.0"', "system"),
    ("Leak Watch", "Kitchen: a leak was found", "safety"),
    ("Device Activity Monitor", "Kitchen leak sensor CLEAR", None),
    ("Heat Planner", "[FLOOD-GATE ] solar 20 / need 10 -> no", None),
    ("Heating", "the hall reads 18.2", None),
])
def test_a_line_is_known_by_what_it_says(source, message, want):
    assert H.kind(source, message) == want


@pytest.mark.parametrize("message,done", [
    ("Left Door: Garage door is open.", "open"),
    ("Left Door: Garage door is open", "open"),
    ("Left Door: Garage door is open, as it was before its position was lost.", "still"),
    ("Left Door: Garage door has been open for 30 minutes. Nobody is home.", "still"),
    ("Left Door: Garage door is closed.", "shut"),
    ("Left Door: Garage door is stuck part-way, and it has not been seen shut for 20 minutes.", "stuck"),
    ("The garage door is now shut", "shut"),
    ('"Left Garage Door" is now closed', "shut"),
    ("Garage door opened at 9pm", "open"),
    ("Left garage door closed", "shut"),
    # On its way, worked, asked about or only spoken of: not where the door is.
    ("Left Door: Garage door is opening.", None),
    ("Left Door: Garage door is closing.", None),
    ("Left Door: Garage door is moving.", None),
    ("Left Door: Garage door position is unknown.", None),
    ("Left Door: pulsed the door relay (action:toggle)", None),
    ("Left Door: already closed, nothing to do", None),
    ("Left Door: Garage door is not open", None),
    ("Shutter Force Open", None),
    ("Garage Door Still Open", None),
    ("Garage door open button pressed", None),
    ('sent "Garage Door Opener" on', None),
    ("[Garage Door] Home asked to close: Garage Door Opener", None),
    ("Message sent, title: The garage door is open, body: It has been open for an hour", None),
    ("Message sent, title: All shut, body: Every window is shut and the garage door is closed", None),
    ("Rings: could not reach Garage Door Control, so it will be set later", None),
    ('Asked "When was the garage door last opened?"', None),
])
def test_a_garage_line_says_where_the_door_is(message, done):
    assert (H.kind("Garage Doors", message) == "garage") == (done is not None)
    if done:
        assert H._done("garage", message) == done


# ---- one garage trip --------------------------------------------------------------------

TRIP = [("10:51:02", "Garage Doors", "Left Door: pulsed the door relay (action:toggle)"),
        ("10:51:03", "Action Group", "Shutter Force Open"),
        ("10:51:04", "Garage Doors", "Left Door: Garage door is opening."),
        ("10:51:20", "Garage Doors", "Left Door: Garage door is open."),
        ("10:53:40", "Voice Bridge", "[Garage Door] Home asked to close: Garage Door Opener"),
        ("10:53:41", "Garage Doors", "Left Door: pulsed the door relay (action:close)"),
        ("10:53:43", "Garage Doors", "Left Door: Garage door is closing."),
        ("10:54:02", "Garage Doors", "Left Door: Garage door is closed."),
        ("10:54:05", "Script", "Garage door is closed, and the house is shut."),
        ("10:54:09", "Messages", "Message sent, title: Left home, body: The garage door is closed.")]


def test_one_garage_trip_is_two_rows():
    out = _rows(*TRIP, doors=lambda: ({"Garage Doors"}, {}))
    assert [(e["time"], e["src"], e["msg"], e["count"], e["cat"]) for e in out] == [
        ("10:54", "Garage Doors", "Left Door: Garage door is closed.", 1, "lock"),
        ("10:51", "Garage Doors", "Left Door: Garage door is open.", 1, "lock")]


def test_only_the_plugin_that_has_the_door_is_believed():
    line = ("10:54:05", "Script", "Garage door is closed, and the house is shut.")
    assert _rows(line, doors=lambda: ({"Garage Doors"}, {})) == []
    # Where no plugin is known to have one, the words alone decide.
    assert len(_rows(line, doors=lambda: (set(), {}))) == 1


def test_every_trip_of_the_day_has_its_own_row():
    trips = [(f"{h:02d}:00:00", "Garage Doors", "Left Door: Garage door is open.") for h in (7, 12, 18)]
    assert [(e["time"], e["count"]) for e in _rows(*trips)] == [("18:00", 1), ("12:00", 1), ("07:00", 1)]


def test_a_stuck_door_said_at_two_levels_is_one_row_and_two_doors_are_two():
    stuck = "Left Door: Garage door is stuck part-way."
    out = _rows(("10:51:20", "Garage Doors", stuck), ("10:51:20", "Garage Doors Warning", stuck))
    assert [(e["msg"], e["level"], e["count"]) for e in out] == [(stuck, "warn", 1)]
    both = _rows(("10:51:20", "Garage Doors", "Left Door: Garage door is open."),
                 ("10:51:21", "Garage Doors", "Right Door: Garage door is open."),
                 ("10:51:22", "Other Doors", "Far Door: Garage door is open."))
    assert len(both) == 3
    jammed = _rows(("10:51:20", "Garage Doors", stuck), ("10:51:21", "Garage Doors Warning", stuck.replace("Left", "Right")))
    assert len(jammed) == 2, "another door, though the words after its name are the same"


# ---- one use of a lock --------------------------------------------------------------------

LOCKS = lambda: (set(), {"Porch Lock Events": "12", "Side Lock Events": "13"})
USES = [("08:58:28", "Lock Manager", "Status: Door unlocked manually [Node: 12]"),
        ("08:58:29", "Side Lock", "Porch Lock Events: unlocked by hand at 8:58am."),
        ("08:58:35", "Lock Manager", "Status: Door re-locked automatically [Node: 12]"),
        ("08:58:36", "Side Lock", "Porch Lock Events: relocked itself at 8:58am.")]


def test_two_plugins_that_speak_of_one_use_fill_one_row():
    out = _rows(*USES, doors=LOCKS)
    assert [(e["src"], e["msg"], e["count"]) for e in out] == [
        ("Side Lock", "Porch Lock Events: relocked itself at 8:58am.", 1),
        ("Side Lock", "Porch Lock Events: unlocked by hand at 8:58am.", 1)], "the line that names its door is shown"


def test_the_line_that_names_its_door_is_shown_whichever_came_first():
    turned = [USES[1], ("08:58:30", *USES[0][1:])]
    out = _rows(*turned, doors=LOCKS)
    assert [(e["src"], e["time"]) for e in out] == [("Side Lock", "08:58")]
    # Neither names one: the first, and still one row.
    out = _rows(*USES[:2], doors=lambda: (set(), {}))
    assert [e["src"] for e in out] == ["Lock Manager"]


def test_two_uses_close_together_stay_two():
    again = [(f"08:58:{int(t[-2:]) + 12:02d}", s, m) for t, s, m in USES]
    out = _rows(*USES, *again, doors=LOCKS)
    # Same words, same minute: one row that says twice. Nothing is swallowed.
    assert [(e["msg"].split()[3], e["count"]) for e in out] == [("relocked", 2), ("unlocked", 2)]
    # Told by one plugin only, and then by the other half a minute later.
    apart = [USES[0], ("08:59:10", *USES[1][1:])]
    assert len(_rows(*apart, doors=LOCKS)) == 2


def test_a_jam_is_never_another_plugins_word_for_locked():
    jam = ("08:58:30", "Side Lock", "Porch Lock Events: jammed at 8:58am, so the door may not be locked.")
    out = _rows(("08:58:29", "Lock Manager", "Status: Door locked manually [Node: 12]"), jam, doors=LOCKS)
    assert [e["src"] for e in out] == ["Side Lock", "Lock Manager"], "it is not to be lost in the row that says locked"
    out = _rows(("08:58:29", "Lock Manager", "Status: Door lock jammed [Node: 12]"), jam, doors=LOCKS)
    assert [e["src"] for e in out] == ["Side Lock"], "two words for the one jam are one row"


def test_two_locks_worked_together_are_two_rows():
    out = _rows(("22:00:00", "Lock Manager", "Status: Door locked by Indigo [Node: 12]"),
                ("22:00:00", "Lock Manager", "Status: Door locked by Indigo [Node: 13]"),
                ("22:00:01", "Side Lock", "Side Lock Events: locked from Indigo at 10pm."),
                ("22:00:02", "Side Lock", "Porch Lock Events: locked from Indigo at 10pm."), doors=LOCKS)
    assert sorted(e["msg"].split(" Lock ")[0] for e in out) == ["Porch", "Side"]
    # One plugin tells only of the one door, the other only of the other.
    out = _rows(("22:00:00", "Lock Manager", "Status: Door locked by Indigo [Node: 12]"),
                ("22:00:01", "Side Lock", "Side Lock Events: locked from Indigo at 10pm."), doors=LOCKS)
    assert len(out) == 2, "node 12 is not the Side Lock"


def test_an_unlocking_and_a_locking_are_never_one():
    out = _rows(("08:58:28", "Lock Manager", "Status: Door unlocked manually [Node: 12]"),
                ("08:58:30", "Side Lock", "Porch Lock Events: locked by hand at 8:58am."), doors=LOCKS)
    assert len(out) == 2
    out = _rows(("08:58:28", "Lock Manager", "Status: Door locked manually [Node: 12]"),
                ("08:58:30", "Side Lock", "Porch Lock Events: was locked by hand but did not lock fully."), doors=LOCKS)
    assert len(out) == 2, "a lock that did not take is news of its own"


def test_what_a_lock_answers_is_not_a_use_of_it():
    asked = [(f"0{h}:00:00", "Lock Manager", "Status: Door is locked [Node: 12]") for h in (7, 8, 9)]
    assert [(e["time"], e["count"]) for e in _rows(*asked)] == [("09:00", 3)]


SAID = json.loads((Path(__file__).parent / "lib" / "diary_lines.json").read_text(encoding="utf-8"))


@pytest.mark.parametrize("line", SAID, ids=lambda x: x["msg"][:50])
def test_a_row_says_what_it_counts_for(line):
    """The page counts by this alone. tests/test_look_history.mjs holds the page's
    own rule, for an older plugin that does not send it, to the same lines."""
    assert [e["done"] for e in _rows(("08:58:00", line["src"], line["msg"]))] == [line["done"]]


def test_a_reminder_that_a_door_is_open_is_a_row_and_no_opening():
    out = _rows(("10:00:00", "Garage Doors", "Left Door: Garage door is open."),
                ("10:15:00", "Garage Doors Warning", "Left Door: Garage door has been open for 15 minutes."),
                ("10:15:10", "Garage Doors", "Left Door: Garage door is open."))
    assert [(e["time"], e["done"]) for e in out] == [("10:15", "open"), ("10:15", "none"), ("10:00", "open")]
    assert [e["done"] for e in _rows(("11:41:00", "Leak Watch", "Leak Watch started, watching 1 leak sensor"))] == ["none"]


def test_the_clock_of_a_lock_is_no_row():
    assert _rows(("00:30:00", "Lock Manager", "Setting lock time to 10/03/2026 0:30:0 (UK format)"),
                 ("00:30:09", "Side Lock", "Porch Lock Events: the lock's clock was set to 12:30am.")) == []


def test_a_list_too_long_keeps_the_newest():
    lines = [(f"{h:02d}:{m:02d}", "Hall Lock", "Door locked by hand") for h in range(24) for m in range(0, 60, 10)]
    out, cut = H.entries([_row(*x) for x in lines], DAY, lambda m, k: m, most=5)
    assert cut is True and [e["time"] for e in out] == ["23:50", "23:40", "23:30", "23:20", "23:10"]
    assert H.entries([_row(*x) for x in lines[:5]], DAY, lambda m, k: m, most=5)[1] is False


# ---- the plugin's reply ---------------------------------------------------------------------

def _dev(name, plugin, kind, address="", **states):
    return types.SimpleNamespace(name=name, pluginId=plugin, deviceTypeId=kind, address=address, states=states,
                                 subType="")


@pytest.fixture
def house(monkeypatch, tmp_path):
    ind = sys.modules["indigo"]
    listed = []
    server = types.SimpleNamespace(
        getEventLogList=lambda **kw: listed, getInstallFolderPath=lambda: str(tmp_path),
        getPlugin=lambda pid: types.SimpleNamespace(pluginDisplayName={"g.doors": "Garage Doors",
                                                                       "a.wash": "Appliances"}.get(pid, "")))
    monkeypatch.setattr(ind, "server", server)
    monkeypatch.setattr(ind, "devices", [
        _dev("Left Door", "g.doors", "garageDoor", doorState="closed"),
        _dev("Washer", "a.wash", "washer", doorState="closed"),
        _dev("Porch Lock Events", "s.lock", "zwaveLock", "12", lockState="locked")])
    p = bare_plugin()
    p._refuse_reflector = lambda action: None
    p._activity_automation = lambda: {}
    p._evo_reply = lambda obj, status=200: {"status": status, "obj": obj}
    return types.SimpleNamespace(p=p, listed=listed, folder=tmp_path, server=server)


def _ask(house, **body):
    return house.p.handleActivityFeed(types.SimpleNamespace(props={"request_body": json.dumps(body)}))


def test_the_whole_of_today_is_read_and_nothing_is_said_of_how_far_back(house):
    today = date.today()
    _file(house.folder, _line("00:00:02", "Hall Lock", "Door unlocked by hand", today)
          + _line("00:00:03", "Heating", "the hall reads 18.2", today), today)
    house.listed[:] = [_row("00:00:03", "Heating", "the hall reads 18.2", today)]
    out = _ask(house)["obj"]
    assert [(e["time"], e["msg"]) for e in out["diary"]] == [("00:00", "Door unlocked by hand")]
    assert (out["diaryDay"], out["diaryFrom"]) == (str(today), "")
    assert out["diarySince"] == _at("00:00:02", today).timestamp()


def test_lines_from_before_midnight_stay_and_the_reply_says_how_far_back_they_go(house):
    today, last = date.today(), date.today() - timedelta(days=1)
    _file(house.folder, _line("00:00:02", "Hall Lock", "Door unlocked by hand", today), today)
    house.listed[:] = [_row("22:15", "Heating", "the hall reads 18.2", last),
                       _row("23:10", "Hall Lock", "Door locked by hand", last),
                       _row("00:00:02", "Hall Lock", "Door unlocked by hand", today)]
    out = _ask(house)["obj"]
    day = f"{last:%a}"
    assert [e["time"] for e in out["diary"]] == ["00:00", f"{day} 23:10"], "a line in both is one row"
    assert out["diaryFrom"] == f"{day} 22:15"


def test_a_line_newer_than_the_file_is_there_too(house):
    today = date.today()
    _file(house.folder, _line("00:00:02", "Hall Lock", "Door unlocked by hand", today), today)
    house.listed[:] = [_row("00:00:02", "Hall Lock", "Door unlocked by hand", today),
                       _row("00:00:40", "Hall Lock", "Door locked by hand", today)]
    assert [e["msg"] for e in _ask(house)["obj"]["diary"]] == ["Door locked by hand", "Door unlocked by hand"]


def test_a_file_cut_short_says_where_it_begins(house, monkeypatch):
    today = date.today()
    _file(house.folder, "".join(_line(f"00:00:{s:02d}", "Hall Lock", "Door locked by hand", today)
                                for s in range(40)), today)
    whole = H.read_day
    monkeypatch.setattr(H, "read_day", lambda path, wanted: whole(path, wanted, most=200, block=100))
    out = _ask(house)["obj"]
    assert out["diaryFrom"] == "00:00" and out["diarySince"] > _at("00:00:30", today).timestamp()


def test_a_list_cut_short_goes_back_to_its_last_row(house, monkeypatch):
    today = date.today()
    _file(house.folder, _line("00:00:01", "Heating", "the hall reads 18.2", today)
          + "".join(_line(f"00:0{m}:00", "Hall Lock", "Door locked by hand", today) for m in range(1, 9)), today)
    monkeypatch.setattr(H.entries, "__defaults__", (H.entries.__defaults__[0], 3))
    out = _ask(house)["obj"]
    assert [e["time"] for e in out["diary"]] == ["00:08", "00:07", "00:06"]
    assert out["diaryFrom"] == "00:06" and out["diarySince"] == _at("00:06", today).timestamp()


def test_without_the_file_the_last_lines_of_the_log_serve(house):
    today = date.today()
    house.listed[:] = [_row("00:00:05", "Heating", "the hall reads 18.2", today),
                       _row("00:00:09", "Hall Lock", "Door locked by hand", today)]
    out = _ask(house)["obj"]
    assert [e["msg"] for e in out["diary"]] == ["Door locked by hand"]
    assert out["diaryFrom"] == "00:00" and out["diarySince"] == _at("00:00:05", today).timestamp()
    house.listed.clear()
    out = _ask(house)["obj"]
    assert (out["diary"], out["diaryFrom"], out["diarySince"]) == ([], "", None)


def test_a_day_gone_by_is_read_from_its_own_file_alone(house):
    _file(house.folder)
    house.listed[:] = [_row("00:00:09", "Hall Lock", "Door jammed", date.today())]
    out = _ask(house, date=str(DAY))["obj"]
    assert [(e["time"], e["src"]) for e in out["diary"]] == [("21:30", "Hall Lock"), ("06:12", "Hall Lock"),
                                                            ("00:00", "Application")]
    assert (out["diaryDay"], out["diaryFrom"]) == (str(DAY), "")


@pytest.mark.parametrize("asked,says", [
    ("yesterday", "date must be YYYY-MM-DD"),
    ("../../secrets", "date must be YYYY-MM-DD"),
    (str(date.today() + timedelta(days=2)), "that day has not started at the house yet"),
    ("2001-01-01", "no log is kept for that day")])
def test_a_day_that_cannot_be_read_says_why(house, asked, says):
    reply = _ask(house, date=asked)
    assert (reply["status"], reply["obj"]) == (400, {"ok": False, "error": says})


def test_the_doors_are_the_houses_own_and_are_asked_for_once(house):
    assert house.p._diary_doors() == ({"Garage Doors"}, {"Porch Lock Events": "12"}), \
        "a washing machine has a doorState too"
    sys.modules["indigo"].devices.clear()
    assert house.p._diary_doors()[0] == {"Garage Doors"}, "kept for ten minutes"


def test_the_garage_and_the_lock_through_the_plugin(house):
    _file(house.folder, "".join(_line(*x) for x in [*USES, *TRIP]))
    out = _ask(house, date=str(DAY))["obj"]["diary"]
    assert [(e["time"], e["msg"]) for e in out] == [
        ("10:54", "Left Door: Garage door is closed."), ("10:51", "Left Door: Garage door is open."),
        ("08:58", "Porch Lock Events: relocked itself at 8:58am."),
        ("08:58", "Porch Lock Events: unlocked by hand at 8:58am.")]


def test_a_fault_in_the_events_leaves_the_automation_list(house):
    house.p._activity_automation = lambda: {"next": [1]}
    house.p._activity_events = lambda day: 1 / 0
    out = _ask(house)["obj"]
    assert out["ok"] is True and out["diary"] == [] and out["automation"] == {"next": [1]}


def test_a_message_cut_short_ends_with_a_whole_word():
    p = bare_plugin()
    assert p._activity_clip("a short one", 20) == "a short one"
    assert p._activity_clip("check that the wording is right", 22) == "check that the …"
    assert p._activity_clip("check that the wording is right", 16) == "check that the …"
    assert p._activity_clip("x" * 40, 20) == "x" * 18 + " …"
    assert all(len(p._activity_clip("some words of a long message " * 9, n)) <= n for n in range(12, 230))
