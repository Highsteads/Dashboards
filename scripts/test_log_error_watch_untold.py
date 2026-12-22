#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_log_error_watch_untold.py
# Description: Log_Error_Watch 2.8: no error is left unsaid. Through the real main(), with the
#              rig of test_log_error_watch_cause_read.py (a stub Indigo, a fixed clock and a
#              temporary folder; nothing is sent). (1) The window reaches back to the last run.
#              (2) An error on record that nobody was told of is told. (3) A lost state file is
#              not a first run, and an odd record in it stops nothing. (4) A name made afresh at
#              every run is no part of a fault's name. (5) Two errors with one complaint about
#              two things are two. (6) A command lost to a plugin that is not running is told.
#              (7) A slip in the settings file neither stops the watch nor lets a password out.
#              (8) What a fault is called. (9) An alert that could not be sent is told when one
#              can. (10) Without an email the push tells only what it names. (11) A log that
#              cannot be read is no good run. (12) The email quotes the whole line, in plain
#              characters. (13) The watch's own lines are plain too, and give no password away.
#              (14) A slip in the house's own rules file costs the rule it is in and no more.
#              (15) A house says how long after a restart its web server may still fail.
#              Made-up rules, lines and passwords only, so it can ship beside the script.
# Author:      CliveS & Claude Opus 5.6
# Date:        22-12-2026
# Version:     1.0

import ast
import builtins
import io
import json
import os
import sys
import types
from datetime import datetime as real_datetime, timedelta

import pytest

from test_log_error_watch_cause_read import _SCRIPT, T0, Watch

GATEWAY = "the heating gateway does not answer"


class Told(Watch):
    """The rig, keeping what the push and the email said as well as the title, and with the
    watch's own lines going back into the log it reads, as the server has them."""

    def __init__(self, tmp_path, rules=""):
        super().__init__(tmp_path, rules)
        self.bodies, self.mails = [], []
        self.push_goes = self.mail_goes = True       # self.deliver False stops both
        self.w.send_pushover = self._push
        self.w.send_email = self._mail
        said = self.w.indigo.server.log

        def log(msg, *a, **k):
            said(msg, *a, **k)
            level = {self.w.logging.ERROR: ("Runner Error", 1),
                     self.w.logging.WARNING: ("Runner Warning", 3)}.get(k.get("level"), ("Runner", 8))
            self.rows.append({"TimeStamp": self.clock.fixed, "TypeStr": level[0],
                              "TypeVal": level[1], "Message": str(msg)})
        self.w.indigo.server.log = log

    def _push(self, title, body, priority=0):
        self.sends.append(title)
        self.bodies.append(body)
        return self.deliver and self.push_goes

    def _mail(self, recipient, subject, body):
        if recipient:                      # none while the settings file cannot be read
            self.mails.append(body)
        return bool(recipient) and self.deliver and self.mail_goes

    def rules(self, text):
        with open(self.w.LOCAL_RULES_PATH, "w", encoding="utf-8") as fh:
            fh.write(text)

    def state(self):
        with open(self.w.STATE_PATH, encoding="utf-8") as fh:
            return json.load(fh)

    def write_state(self, state):
        with open(self.w.STATE_PATH, "w", encoding="utf-8") as fh:
            fh.write(state if isinstance(state, str) else json.dumps(state))

    def errors_logged(self):
        return [m for m, lvl in self.levels if lvl == self.w.logging.ERROR]

    def run_at(self, *when):
        return self.run((real_datetime(*when) - T0).total_seconds() / 60)

    def add_at(self, source, message, *when):
        self.add((real_datetime(*when) - T0).total_seconds() / 60, source, message)


@pytest.fixture
def watch(tmp_path):
    w = Told(tmp_path)
    w.add(-60 * 24 * 40, "Application", "an old row, so that the buffer reaches back")
    return w


# ---- (1) the window reaches back to the last run -------------------------------------------

@pytest.mark.parametrize("written_by", ["this version", "2.7"])
def test_an_error_logged_before_a_long_stoppage_is_told_by_the_next_run(watch, written_by):
    """Run at noon, error at 1pm, nothing runs until 4pm."""
    assert watch.run(0) == []
    if written_by == "2.7":                        # its state file has last_run alone
        state = watch.state()
        state.pop("last_full_run", None)
        watch.write_state(state)
    watch.add(60, "Gateway Error", GATEWAY)
    assert len(watch.run(240)) == 1
    assert GATEWAY in watch.bodies[0]
    assert len(watch.run(300)) == 1


def test_an_error_before_the_clocks_go_forward_is_told(watch):
    """29 March 2026: the run after 12:50am is at 2:50am, an hour later by the sun. The window
    goes by the clock on the wall, so an hour and a half of it was half an hour."""
    watch.run_at(2026, 3, 29, 0, 50)
    watch.add_at("Gateway Error", GATEWAY, 2026, 3, 29, 0, 55)
    assert len(watch.run_at(2026, 3, 29, 2, 50)) == 1


def test_what_the_last_run_told_is_not_told_or_counted_again(watch):
    """The longer window starts half an hour before the last run, so it reads its lines again."""
    watch.add(-10, "Gateway Error", GATEWAY)
    assert len(watch.run(0)) == 1
    assert len(watch.run(240)) == 1
    assert watch.record("Gateway", GATEWAY)["count"] == 1


def test_a_stoppage_of_days_is_read_back_over_one_day(watch):
    watch.run(-5 * 1440)
    watch.add(-30 * 60, "Gateway Error", "thirty hours old")
    watch.add(-20 * 60, "Gateway Error", GATEWAY)
    watch.run(0)
    assert [r["message"] for r in watch.signatures().values()] == [GATEWAY]


@pytest.mark.parametrize("last_run", [None, "", "yesterday", 17, "2026-03-03 12:00:01"],
                         ids=["none", "blank", "words", "a number", "still to come"])
def test_a_last_run_that_says_nothing_leaves_the_usual_window(watch, last_run):
    """A state file with no time in it, or a clock put back since, must not stop the run."""
    for field in ("last_run", "last_full_run"):
        watch.write_state({"version": 1, "seeded_at": "2026-01-01 00:00:00",
                           "signatures": {}, field: last_run})
        watch.rows = watch.rows[:1]
        watch.add(-100, "Gateway Error", "older than an hour and a half")
        watch.add(-80, "Gateway Error", GATEWAY)
        watch.run(0)
        assert [r["message"] for r in watch.signatures().values()] == [GATEWAY], field


@pytest.mark.parametrize("next_run", [60, 240], ids=["an hour on", "four hours on"])
def test_every_run_reads_from_half_an_hour_before_the_last_one(watch, next_run):
    watch.run(0)
    watch.add(-31, "Gateway Error", "put into the log late, and too long before")
    watch.add(-29, "Gateway Error", GATEWAY)
    watch.run(next_run)
    assert [r["message"] for r in watch.signatures().values()] == [GATEWAY]


def test_rows_in_hand_are_kept_when_the_buffer_starts_inside_the_window(watch):
    """After a server start the buffer begins part way through the window. With no dated file to
    be had, what it does hold was thrown away and nothing was told."""
    watch.add(-10, "Gateway Error", GATEWAY)
    watch.buffer_from = T0 - timedelta(minutes=40)
    assert len(watch.run(0)) == 1


def test_buffer_and_files_together_give_each_line_once(watch):
    """The files hold milliseconds. The line the buffer starts with is in both."""
    watch.add(-60, "Gateway Error", "the first fault")
    watch.add(-40 + 0.000456 / 60, "Gateway Error", GATEWAY)      # 0.456 ms past
    watch.add(-20, "Gateway Error", GATEWAY)
    watch.write_dated_files()
    watch.buffer_from = T0 - timedelta(minutes=40)
    watch.run(0)
    assert {r["message"]: r["count"] for r in watch.signatures().values()} == {
        "the first fault": 1, GATEWAY: 2}


# ---- the email names the day ----------------------------------------------------------------

def test_just_after_midnight_the_email_names_both_days(watch):
    watch.add_at("Gateway Error", GATEWAY, 2026, 12, 14, 23, 55)
    watch.add_at("Gateway Error", GATEWAY, 2026, 12, 15, 0, 5)
    watch.add_at("Meter Error", "no reading", 2026, 12, 14, 23, 50)
    watch.run_at(2026, 12, 15, 0, 20)
    mail = watch.mails[0]
    assert "between 10:50pm on 14 December and 12:20am on 15 December." in mail
    assert ("Gateway, logged twice between 11:55pm on 14 December and 12:05am on 15 December:"
            in mail)
    assert "Meter, logged once at 11:50pm on 14 December:" in mail


def test_inside_one_day_the_email_reads_as_it_did(watch):
    for minutes in (-50, -10):
        watch.add(minutes, "Gateway Error", GATEWAY)
    watch.add(-20, "Meter Error", "no reading")
    watch.run(0)
    mail = watch.mails[0]
    assert "log shows two new errors between 10:30am and 12pm on 3 March." in mail
    assert "Gateway, logged twice between 11:10am and 11:50am:" in mail
    assert "Meter, logged once at 11:40am:" in mail


def test_the_same_time_on_two_days_is_two_times(watch):
    watch.run_at(2026, 12, 14, 9, 10)
    watch.add_at("Gateway Error", GATEWAY, 2026, 12, 14, 9, 30)
    watch.add_at("Gateway Error", GATEWAY, 2026, 12, 15, 9, 30)
    watch.run_at(2026, 12, 15, 9, 30)
    assert "logged twice between 9:30am on 14 December and 9:30am on 15 December:" in \
        watch.mails[0]


# ---- (2) an error on record that nobody was told of ------------------------------------------

def every_three_hours(watch, source, message, start=180, days=2):
    """The fault goes on for `days`; the watch runs an hour after each. The pushes so far."""
    for minutes in range(start, start + days * 1440, 180):
        watch.add(minutes, source, message)
        watch.run(minutes + 60)
    return watch.sends


def test_a_fault_answered_the_first_time_and_not_since_is_told(watch):
    watch.rules("RECOVERS = [('Radio', r'^poll of Porch failed$', r'^Porch answered$', 5)]\n")
    watch.add(-10, "Radio Error", "poll of Porch failed")
    watch.add(-10 + 1 / 60, "Radio", "Porch answered")
    assert watch.run(0) == []
    assert watch.record("Radio", "poll of Porch failed")["recovered"]
    sends = every_three_hours(watch, "Radio Error", "poll of Porch failed")
    assert sends[0] == "Indigo log: one new error from Radio"
    # ...and after that it is an alerted fault like any other: once a day.
    assert len(sends) == 2


def test_a_line_that_was_a_warning_and_is_now_an_error_is_told(watch):
    watch.add(-10, "Gateway Warning", GATEWAY)
    assert watch.run(0) == []
    assert every_three_hours(watch, "Gateway Error", GATEWAY)[0] == \
        "Indigo log: one new error from Gateway"


def test_a_fault_whose_mute_is_taken_out_is_told(watch):
    watch.rules(f"MUTED = [('Gateway', r'{GATEWAY}')]\n")
    watch.add(-10, "Gateway Error", GATEWAY)
    assert watch.run(0) == []
    watch.rules("")
    assert every_three_hours(watch, "Gateway Error", GATEWAY)[0] == \
        "Indigo log: one new error from Gateway"


def test_an_untold_fault_seen_again_with_nothing_fresh_is_not_told(watch):
    """The mute goes, and the next run still sees the line that was muted when it came."""
    watch.rules(f"MUTED = [('Gateway', r'{GATEWAY}')]\n")
    watch.add(-10, "Gateway Error", GATEWAY)
    watch.run(0)
    watch.rules("")
    assert watch.run(60) == []


# ---- (3) the first run, and a lost state file --------------------------------------------------

def forget(watch):
    os.remove(watch.w.STATE_PATH)


def ledger(watch):
    path = os.path.join(os.path.dirname(watch.w.STATE_PATH), "error_triage_state.json")
    with open(path, "w", encoding="utf-8") as fh:
        json.dump({"entries": {}}, fh)
    return path


def test_the_very_first_run_tells_nobody_and_nor_do_the_ones_after(watch):
    """What was failing before the watch was put in is background, for as long as it goes on."""
    forget(watch)
    watch.add(-10, "Gateway Error", GATEWAY)
    assert watch.run(0) == []
    assert any("nothing alerted on a first run" in m for m in watch.logged)
    assert every_three_hours(watch, "Gateway Error", GATEWAY) == []
    assert watch.record("Gateway", GATEWAY)["baseline"] is True
    watch.add(3000, "Gateway Error", "something that was not there before")
    assert len(watch.run(3010)) == 1


def test_only_what_the_first_run_would_have_told_is_background(watch):
    """A mute held one back and the other was only a warning: neither is an error it found."""
    forget(watch)
    watch.rules(f"MUTED = [('Gateway', r'{GATEWAY}')]\n")
    watch.add(-10, "Gateway Error", GATEWAY)
    watch.add(-9, "Boiler Warning", "the boiler is locked out")
    watch.run(0)
    watch.rules("")
    watch.add(50, "Gateway Error", GATEWAY)
    watch.add(51, "Boiler Error", "the boiler is locked out")
    assert watch.run(60) == ["Indigo log: two new errors"]


def test_what_an_older_version_found_on_its_first_run_stays_background(watch):
    """2.7 marked nothing, so it goes by the dates: an error no newer than that first run is
    background still. A warning of that date is not, nor an error a mute held back since."""
    forget(watch)
    watch.rules("MUTED = [('Boiler', r'locked out')]\n")
    watch.add(-10, "Gateway Error", GATEWAY)
    watch.add(-9, "Meter Warning", "the meter is slow to answer")
    watch.run(0)
    watch.add(50, "Boiler Error", "the boiler is locked out")
    assert watch.run(60) == []
    state = watch.state()
    state.pop("last_full_run", None)
    for record in state["signatures"].values():
        record.pop("baseline", None)
    watch.write_state(state)
    watch.rules("")
    watch.add(110, "Gateway Error", GATEWAY)
    watch.add(111, "Meter Error", "the meter is slow to answer")
    watch.add(112, "Boiler Error", "the boiler is locked out")
    assert watch.run(120) == ["Indigo log: two new errors"]
    assert GATEWAY not in watch.bodies[0]
    assert len(every_three_hours(watch, "Gateway Error", GATEWAY)) == 1


def cut_short(watch):
    with open(watch.w.STATE_PATH, encoding="utf-8") as fh:
        text = fh.read()
    watch.write_state(text[:len(text) // 2])


def gone_with_a_ledger(watch):
    ledger(watch)
    forget(watch)


def gone_after_a_damaged_one(watch):
    with open(watch.w.STATE_PATH + ".corrupt-20260101-000000", "w", encoding="utf-8") as fh:
        fh.write("{")
    forget(watch)


def without_its_date(watch):
    state = watch.state()
    state.pop("seeded_at")
    watch.write_state(state)


def empty_of_everything(watch):
    watch.write_state({"version": 1, "seeded_at": None, "signatures": {}})


@pytest.mark.parametrize("lose", [cut_short, gone_with_a_ledger, gone_after_a_damaged_one,
                                  without_its_date, empty_of_everything])
def test_a_fault_that_begins_as_the_state_file_is_lost_is_told(watch, lose):
    """The heating gateway fails, every five hours for three days, just as the file goes."""
    watch.run(-60)
    lose(watch)
    for minutes in range(-10, 3 * 1440, 300):
        watch.add(minutes, "Gateway Error", GATEWAY)
        watch.run(minutes + 10)
    naming = [b for b in watch.bodies if GATEWAY in b]
    assert naming, "nothing named the gateway"
    assert len(naming) == 3, "told once, then once a day"


def test_a_state_file_that_has_gone_is_mentioned_and_a_first_run_is_not(watch):
    """At Warning: it needs nobody, but it is why an old error is told again."""
    def said():
        return [lvl for m, lvl in watch.levels if "its state file is gone" in m]
    gone_with_a_ledger(watch)
    watch.run(0)
    assert said() == [watch.w.logging.WARNING]
    watch.run(60)
    assert len(said()) == 1
    os.remove(ledger(watch))
    forget(watch)
    watch.run(120)
    assert len(said()) == 1


def test_a_damaged_state_file_is_told_by_the_run_that_finds_it(watch):
    """Reading it before the log means its own line is in the log this run reads."""
    watch.write_state('{"signatures": {"a')
    watch.run(0)
    assert len(watch.errors_logged()) == 1
    assert "state file" in watch.bodies[0]
    kept = [n for n in os.listdir(os.path.dirname(watch.w.STATE_PATH)) if ".corrupt-" in n]
    assert len(kept) == 1 and kept[0] in watch.errors_logged()[0]


@pytest.mark.parametrize("written_by", ["this version", "2.7"])
def test_one_record_that_is_not_one_does_not_stop_the_watch(watch, written_by):
    watch.add(-70, "Boiler Error", "the boiler is locked out")
    assert len(watch.run(-60)) == 1
    state = watch.state()
    state["signatures"]["Meter|odd"] = "just text"
    if written_by == "2.7":
        state.pop("last_full_run")
    watch.write_state(state)
    watch.add(-20, "Boiler Error", "the boiler is locked out")
    watch.add(-10, "Gateway Error", GATEWAY)
    assert len(watch.run(0)) == 2 and GATEWAY in watch.bodies[1]
    assert "boiler" not in watch.bodies[1], "the records beside it are as good as ever"
    assert {r["source"] for r in watch.signatures().values()} == {"Boiler", "Gateway"}


def test_a_folder_that_cannot_be_listed_is_not_taken_for_a_first_run(watch, monkeypatch):
    forget(watch)
    path, no_ledger = watch.w.STATE_PATH, watch.w.STATE_PATH + ".none"
    assert watch.w.first_run(path, no_ledger) is True

    def refused(_folder):
        raise PermissionError("no")
    monkeypatch.setattr(os, "listdir", refused)
    assert watch.w.first_run(path, no_ledger) is False


# ---- (4) a name made afresh at every run -------------------------------------------------------

STEP = 'schedule "Restart" script error in file step-{0}.py:'
VARYING = "VARYING_NAMES = [r'\\bstep-[a-z0-9_]+\\.py\\b']\n"


def failure(watch, minutes, name, says="module 'widget' has no attribute 'turn'"):
    """As the server logs it (04-12-2026): three rows a millisecond apart."""
    for n, text in enumerate((STEP.format(name), says,
                              "Exception Traceback (most recent call shown last):\n\n"
                              f"     step-{name}.py, line 3, at top level\n"
                              "     File '<string>', line 198, in <module>\n"
                              f"AttributeError: {says}")):
        watch.add(minutes + n * 0.001 / 60, "Script Error", text)


def test_one_failing_script_is_one_fault_whatever_its_file_is_called(watch):
    watch.rules(VARYING)
    failure(watch, -10, "q1f782xk")
    failure(watch, -9.5, "_mpyaybx")
    assert watch.run(0) == ["Indigo log: one new error from a script"]
    assert "logged a new error twice" in watch.bodies[0]
    assert "step-_mpyaybx.py" in watch.mails[0], "the words keep the file's real name"
    for minutes, name in ((20, "aaaaaaaa"), (80, "b2b2b2b2"), (140, "cccc3ccc")):
        failure(watch, minutes, name)
        assert len(watch.run(minutes + 10)) == 1
    assert len(watch.signatures()) == 1
    assert list(watch.signatures().values())[0]["count"] == 5


def test_two_different_failures_of_it_are_still_two(watch):
    watch.rules(VARYING)
    failure(watch, -10, "q1f782xk")
    failure(watch, -9, "_mpyaybx", "'other'")
    watch.run(0)
    assert len(watch.signatures()) == 2


@pytest.mark.parametrize("where", ["the local rules file", "the script's own list"])
def test_a_pattern_that_is_not_one_folds_nothing_and_stops_nothing(watch, where):
    if where == "the local rules file":
        watch.rules("VARYING_NAMES = [r'step-(', 7, None]\n")
    else:
        watch.w.VARYING_NAMES = [r"step-(", 7, None]
    failure(watch, -10, "q1f782xk")
    assert len(watch.run(0)) == 1


# ---- (5) one complaint about two things ---------------------------------------------------------

CAMERA = "{0}: no answer on port 80 (wrong address, credentials, or camera down)"


def test_a_second_camera_failing_beside_a_known_one_is_told(watch):
    watch.add(-60, "Cameras Error", CAMERA.format("Back Door Person"))
    assert len(watch.run(-50)) == 1
    watch.add(-10, "Cameras Error", CAMERA.format("Back Door Person"))
    watch.add(-10 + 0.005 / 60, "Cameras Error", CAMERA.format("Back Door Vehicle"))
    assert len(watch.run(0)) == 2
    assert "Back Door Vehicle: no answer" in watch.bodies[1]
    assert sorted(r["message"].split(":")[0] for r in watch.signatures().values()) == [
        "Back Door Person", "Back Door Vehicle"]


def test_a_third_line_is_compared_with_the_one_that_opened_the_record(watch):
    """The first camera's own tail comes between the two, and the log began with another fault."""
    watch.add(-20, "Cameras Error", "Porch Camera: its lens is dirty")
    for n, text in enumerate((CAMERA.format("Left"), "this can be caused by a power cut",
                              CAMERA.format("Right"))):
        watch.add(-10 + n * 0.001 / 60, "Cameras Error", text)
    watch.run(0)
    assert sorted(r["message"] for r in watch.signatures().values()) == [
        CAMERA.format("Left") + " this can be caused by a power cut",
        "Porch Camera: its lens is dirty", CAMERA.format("Right")]


@pytest.mark.parametrize("rows", [
    [STEP.format("q1f782xk"), "NameError: name 'x' is not defined",
     "Traceback (most recent call last): line 4"],
    ["Hall Plug: failed to send off to", "Hall Plug: [Errno 65] No route to host"],
    ["the reader stopped", "the reader started again"],
], ids=["a script's error", "a device and its reason", "no colon at all"])
def test_a_message_that_came_in_pieces_is_still_one(watch, rows):
    for n, text in enumerate(rows):
        watch.add(-10 + n * 0.001 / 60, "Tester Error", text)
    watch.run(0)
    assert [r["message"] for r in watch.signatures().values()] == [" ".join(rows)]


def test_warnings_are_joined_as_they_were(watch):
    """They are shown and never sent, so there is nothing to miss."""
    for n, name in enumerate(("Left", "Right")):
        watch.add(-10 + n * 0.001 / 60, "Cameras Warning", CAMERA.format(name))
    watch.run(0)
    assert len(watch.signatures()) == 1


# ---- (6) a command lost to a plugin that is not running -------------------------------------------

LOST = "unable to execute action -- device plugin {0} not running"
SECOND = 1 / 60


@pytest.mark.parametrize("ago, line, told", [
    (6, 'Starting plugin "Lamp Bridge 1.2.0" (pid 77)', False),
    (30, 'Stopping plugin "Lamp Bridge 1.2.0" (pid 77)', False),
    (180, 'Starting plugin "Lamp Bridge 1.2.0" (pid 77)', True),
    (6, 'Starting plugin "Plug Bridge 1.2.0" (pid 78)', True),
    (6, 'Starting plugin "Lamp Bridge Extra 1.2.0" (pid 79)', True),
    (6, 'Lamp Bridge 1.2.0 has nothing to say', True),
], ids=["it had just started", "it had just stopped", "it started three minutes ago",
        "another one had just started", "one with a longer name had", "nothing had"])
def test_a_lost_command_is_told_unless_its_own_plugin_was_restarting(watch, ago, line, told):
    watch.add(-10 - ago * SECOND, "Application", line)
    watch.add(-10, "Error", LOST.format("Lamp Bridge"))
    assert len(watch.run(0)) == told
    if told:
        assert "device plugin Lamp Bridge not running" in watch.bodies[0]


def test_a_server_start_excuses_the_commands_it_lost(watch):
    """As it is logged: 'Loading' and 'Starting' come milliseconds apart and are read as one line."""
    for n, name in enumerate(("Lamp Bridge", "Plug Bridge")):
        watch.add(-10 + n * 0.1 * SECOND, "Application", f'Loading plugin "{name} 1.2.0" using API v3.0')
        watch.add(-10 + (n * 0.1 + 0.005) * SECOND, "Application", f'Starting plugin "{name} 1.2.0" (pid 7)')
    for n, name in enumerate(("Lamp Bridge", "Lamp Bridge", "Plug Bridge")):
        watch.add(-10 + (2 + n * 0.002) * SECOND, "Error", LOST.format(name))
    assert watch.run(0) == []
    assert {r["message"]: r["count"] for r in watch.signatures().values()} == {
        LOST.format("Lamp Bridge"): 2, LOST.format("Plug Bridge"): 1}


def test_two_plugins_that_are_down_are_two_faults(watch):
    """The second would otherwise be a day waiting, as the first one's fault come again."""
    watch.add(-10, "Error", LOST.format("Lamp Bridge"))
    watch.add(-10 + 0.003 * SECOND, "Error", LOST.format("Plug Bridge"))
    assert watch.run(0) == ["Indigo log: two new errors"]
    watch.add(100, "Error", LOST.format("Fan Bridge"))
    assert len(watch.run(120)) == 2
    assert "Fan Bridge" in watch.bodies[1]


# ---- (7) a slip in the settings file ---------------------------------------------------------------

PASSWORD = "made_up_pw_4711"
GOOD = f'DIGEST_EMAIL = "somebody@example.com"\nDOOR_PASSWORD = "{PASSWORD}"\nLAST = 1\n'
SLIPS = {
    "a missing quote": (GOOD.replace(f'{PASSWORD}"', PASSWORD), "SyntaxError at line 2"),
    "a value without quotes": (GOOD.replace(f'"{PASSWORD}"', PASSWORD), "NameError"),
}
_ROOT = "/Library/Application Support/Perceptive Automation"


@pytest.fixture
def settings(tmp_path, monkeypatch):
    """A made-up IndigoSecrets.py that the script finds before any other. Returns the function
    that writes it."""
    folder = tmp_path / "settings"
    folder.mkdir()
    # The script puts the real folder in front of the path unless it is there already.
    rest = [p for p in sys.path if p not in (_ROOT, str(folder))]
    monkeypatch.setattr(sys, "path", [str(folder), _ROOT] + rest)
    standing_in = sys.modules["IndigoSecrets"]

    def write(text):
        (folder / "IndigoSecrets.py").write_text(text, encoding="utf-8")
        sys.modules.pop("IndigoSecrets", None)
    yield write
    sys.modules["IndigoSecrets"] = standing_in


def load_again(watch):
    """The script as its runner has it at each run: read afresh, settings file and all."""
    before, fresh = watch.w, types.ModuleType("log_error_watch_again")
    fresh.__dict__["indigo"] = before.indigo
    builtins._log_error_watch_core_only = True
    try:
        with io.open(_SCRIPT, encoding="utf-8") as fh:
            exec(compile(fh.read(), _SCRIPT, "exec"), fresh.__dict__)
    finally:
        builtins._log_error_watch_core_only = False
        sys.modules.pop("IndigoSecrets", None)
    for name in ("datetime", "send_pushover", "send_email", "STATE_PATH", "LOCAL_RULES_PATH"):
        setattr(fresh, name, getattr(before, name))
    watch.w = fresh


def everything_said(watch):
    """All that the watch pushed, mailed, logged and stored."""
    with open(watch.w.STATE_PATH, encoding="utf-8") as fh:
        stored = fh.read()
    return "\n".join(watch.sends + watch.bodies + watch.mails + watch.logged + [stored])


@pytest.mark.parametrize("slip", list(SLIPS))
def test_a_slip_in_the_settings_file_does_not_stop_the_watch_or_let_a_password_out(
        watch, settings, slip):
    text, named = SLIPS[slip]
    settings(text)
    load_again(watch)
    # What another script's failure looks like in the log while the file is wrong.
    watch.add(-20, "Script Error", f"Porch_Light: name '{PASSWORD}' is not defined")
    watch.add(-15, "Meter Warning", f"login refused for '{PASSWORD}'")
    watch.add(-10, "Gateway Error", GATEWAY)
    assert len(watch.run(0)) == 1

    own = watch.errors_logged()
    assert len(own) == 1 and f"IndigoSecrets.py could not be read ({named})" in own[0]
    body = watch.bodies[0]
    assert named in body
    assert "A script has logged a new error once. Its words are left out" in body
    assert "Gateway has logged a new error once. Its words are left out" in body
    assert PASSWORD not in everything_said(watch)
    assert watch.mails == []                       # the address is in the same file
    assert {r["source"] for r in watch.signatures().values()} == {
        "Runner", "Script", "Gateway"}, "a warning is not sent, so it waits for its words"

    # Put right, the same lines are told in their own words, with the password blanked.
    settings(GOOD)
    load_again(watch)
    watch.run(60)
    assert "Porch_Light: name '<redacted>' is not defined" in watch.bodies[1]
    assert GATEWAY in watch.bodies[1]
    assert PASSWORD not in everything_said(watch)
    assert not [k for k in watch.signatures() if "left out" in k]


@pytest.mark.parametrize("between, says", [
    (", tried three times, so the last known temperatures are kept", "'reader:<redacted>'"),
    ("", "Its words are left out"),
], ids=["past the part that names it", "in the part that names it"])
def test_a_fault_on_record_met_again_during_a_slip_gives_no_password_away(
        watch, settings, between, says):
    """On record, blanked, from a run that had the file. During the slip its line comes again:
    where the password is not in the fault's name, the stored words are used."""
    line = f"{GATEWAY}{between}: login 'reader:{PASSWORD}'"
    settings(GOOD)
    load_again(watch)
    watch.add(-70, "Gateway Error", line)
    watch.run(-60)
    settings(SLIPS["a missing quote"][0])
    load_again(watch)
    for minutes in (1430, 1440):
        watch.add(minutes, "Gateway Error", line)
    watch.run(1445)
    assert says in watch.bodies[-1]
    assert [r["count"] for r in watch.signatures().values()
            if r["source"] == "Gateway"] == ([3] if between else [1, 2])
    assert PASSWORD not in everything_said(watch)


def test_the_words_come_back_for_all_of_a_long_slip(watch, settings):
    """Two faults of one plugin while the file is wrong for five hours. The second cannot be
    told apart from the first then; the first run with the file back tells both."""
    settings(SLIPS["a missing quote"][0])
    load_again(watch)
    watch.run(0)
    watch.add(50, "Gateway Error", GATEWAY)
    assert len(watch.run(60)) == 2
    watch.add(110, "Gateway Error", "the boiler is locked out")
    for minutes in (120, 180, 240, 300):
        assert len(watch.run(minutes)) == 2, minutes
    settings(GOOD)
    load_again(watch)
    assert len(watch.run(360)) == 3
    assert GATEWAY in watch.bodies[2] and "the boiler is locked out" in watch.bodies[2]
    assert len(watch.run(420)) == 3


def test_two_faults_of_one_source_during_a_slip_are_counted_together(watch, settings):
    settings(SLIPS["a missing quote"][0])
    load_again(watch)
    watch.add(-30, "Gateway Error", GATEWAY)
    watch.add(-20, "Gateway Error", GATEWAY)
    watch.add(-10, "Gateway Error", "the boiler is locked out")
    watch.run(0)
    assert "Gateway has logged a new error three times. Its words" in watch.bodies[0]

    def record():
        return [r for r in watch.signatures().values() if r["source"] == "Gateway"]
    assert len(record()) == 1
    assert (record()[0]["count"], record()[0]["first_seen"], record()[0]["last_seen"]) == (
        3, "2026-03-03 11:30:00", "2026-03-03 11:50:00")
    watch.add(30, "Gateway Error", "the boiler is locked out")
    watch.add(40, "Gateway Error", GATEWAY)
    watch.run(60)
    assert record()[0]["count"] == 5


def test_an_error_with_its_cause_is_not_told_during_a_slip_either(watch, settings):
    """Until one comes with no cause. Then both count, for nobody was told of the first."""
    watch.rules("EXPLAINED_BY = [('Gateway', r'does not answer', 'Gateway', r'^restarting$', 60, 'a restart')]\n")
    settings(SLIPS["a missing quote"][0])
    load_again(watch)
    assert len(watch.run(-60)) == 1, "the slip itself"
    watch.add(-10.5, "Gateway", "restarting")
    watch.add(-10, "Gateway Error", GATEWAY)
    assert len(watch.run(0)) == len(watch.run(60)) == 1
    watch.add(110, "Gateway Error", GATEWAY)
    assert len(watch.run(120)) == 2
    assert "Gateway has logged a new error twice. Its words are left out" in watch.bodies[1]


def test_what_a_run_without_the_settings_file_may_say(watch):
    """The parts main() cannot easily be brought to: another script's line about the settings
    file that quotes more than it should, and a muted line whose own push did not go."""
    w = watch.w
    rows = [{"TimeStamp": T0, "TypeStr": src, "TypeVal": 1, "Message": text} for src, text in (
        ("Script Error", f"IndigoSecrets.py could not be read: name '{PASSWORD}' is not defined"),
        ("Meter Error", "no reading (Pushover NOT sent)"),
        ("Clock Error", "the clock is slow"))]
    current = w.collapse(w.merge_continuations(rows), [("Meter", "no reading"), ("Clock", "slow")])
    left = w.leave_out_words(current, {}, "this watch's own line")
    assert {k: e["message"] for k, e in left.items()} == {
        w.SETTINGS_KEY: "this watch's own line",
        "Meter" + w.WORDS_LEFT_OUT_KEY: w.WORDS_LEFT_OUT}
    new, _ = w.decide(left, {}, T0)
    assert len(new) == 2


def test_a_line_about_the_settings_file_whose_push_failed_keeps_its_own_name(watch):
    text = "IndigoSecrets.py could not be read (SyntaxError at line 12)"
    assert watch.w.signature("Script", text) == watch.w.SETTINGS_KEY
    assert watch.w.PUSH_FAILED_KEY in watch.w.signature("Script", text + " (Pushover NOT sent)")


def test_every_scripts_line_about_the_settings_file_is_one_fault(watch):
    """Each script that reads the file says so in its own words. The slip came and went between
    two runs of the watch, so it never met the file itself."""
    for n, (source, text) in enumerate((
            ("Script Error", "IndigoSecrets.py could not be read (SyntaxError at line 12), so "
                             "any message goes to the plugin's default user"),
            ("Runner Error", "The settings file IndigoSecrets.py could not be read (SyntaxError "
                             "at line 12). Battery messages go elsewhere until it is put right."),
            ("Runner Error", "Phone Watch: IndigoSecrets.py could not be read (SyntaxError, "
                             "line 12), so nothing can ask the phone to reconnect"))):
        watch.add(-30 + n, source, text)
    assert watch.run(0) == ["Indigo log: one new error from Runner"] or \
        watch.sends == ["Indigo log: one new error from a script"]
    assert "three times" in watch.bodies[0]
    assert list(watch.signatures()) == [watch.w.SETTINGS_KEY]


def test_a_missing_settings_file_is_as_it_was(watch, settings, tmp_path, monkeypatch):
    """Nobody has to have one: no line about it, and errors are told in their own words."""
    settings(GOOD)
    os.remove(tmp_path / "settings" / "IndigoSecrets.py")
    # Nor may the search go on to the real one, which conftest refuses anyway.
    finder = types.SimpleNamespace(find_spec=lambda name, path=None, target=None: _absent(name))
    monkeypatch.setattr(sys, "meta_path", [finder] + sys.meta_path)
    load_again(watch)
    watch.add(-10, "Gateway Error", GATEWAY)
    watch.run(0)
    assert watch.errors_logged() == []
    assert GATEWAY in watch.bodies[0]


def _absent(name):
    if name == "IndigoSecrets":
        raise ModuleNotFoundError("No module named 'IndigoSecrets'", name=name)
    return None


# ---- (8) what a fault is called ----------------------------------------------------------------------

def test_a_wrapped_line_has_one_name_in_memory_and_in_the_dated_file(watch):
    """In memory it has its line breaks and indents, in the file single blanks. The first run
    after a server start reads the file, and told the same fault again as a new one."""
    watch.add(-10, "Widget Error", "Error in plugin execution start:\n\n"
                                   '  File "plugin.py", line 5, in start\n'
                                   "    self.widget.turn()\nAttributeError: no such widget")
    assert len(watch.run(0)) == 1
    watch.write_dated_files()
    watch.buffer_from = T0 + timedelta(minutes=5)          # the server started again then
    watch.add(6, "Application", "the server has started")
    assert len(watch.run(60)) == 1
    assert [r["count"] for r in watch.signatures().values()] == [1]


ROOM = "Cannot set the valve of '{0} Radiator' - it does not answer"


def test_two_rooms_that_differ_by_a_number_are_two_faults(watch):
    watch.add(-60, "Heating Error", ROOM.format("Bedroom 1"))
    assert len(watch.run(-50)) == 1
    watch.add(-10, "Heating Error", ROOM.format("Bedroom 1"))
    watch.add(-10 + 0.005 / 60, "Heating Error", ROOM.format("Bedroom 2"))
    assert len(watch.run(0)) == 2
    assert "'Bedroom 2 Radiator'" in watch.bodies[1]
    assert "'Bedroom 1 Radiator'" not in watch.bodies[1]


@pytest.mark.parametrize("one, other, faults", [
    ('send "Hall Repeater 1" off failed', 'send "Hall Repeater 12" off failed', 2),
    ("no reply from regs 30220-30223", "no reply from regs 30216-30219", 1),
    ("no reply from register 5", "no reply from register 6", 1),
    ("'Meter 1234567' is not known", "'Meter 1234568' is not known", 1),
    ("the 'camera2' stream has stopped", "the 'camera3' stream has stopped", 1),
    ("'Read 5 of 12 rows' at 8am", "'Read 5 of 12 rows' at 9am", 1),
    ("the job failed: File 'a.py', line 5, in run File 'b.py'",
     "the job failed: File 'a.py', line 7, in run File 'b.py'", 1),
    ("the job failed: 'code'in file 5 'text'", "the job failed: 'code'in file 7 'text'", 1),
], ids=["a name's number", "registers", "a number in no name", "a serial number",
        "a number that is no word", "a number outside the name", "between two names",
        "between two names, with no blank"])
def test_which_numbers_are_part_of_a_faults_name(watch, one, other, faults):
    assert len({watch.w.signature("Tester", text) for text in (one, other)}) == faults


# ---- (9) an alert that could not be sent ---------------------------------------------------------------

def naming(texts, words=GATEWAY):
    return [t for t in texts if words in t]


def cannot_send(watch, *minutes):
    """The runs at these minutes, with neither sender working; then both work again."""
    watch.deliver = False
    for m in minutes:
        watch.run(m)
    watch.deliver = True
    for said in (watch.sends, watch.bodies, watch.mails):
        said.clear()


@pytest.mark.parametrize("runs", [1, 2, 3, 30], ids="{} without a sender".format)
def test_an_alert_that_could_not_go_is_told_once_when_it_can(watch, runs):
    """The fault came once. After two hours no window holds it, and nobody was ever told."""
    watch.add(-10, "Gateway Error", GATEWAY)
    cannot_send(watch, *(60 * n for n in range(runs)))
    assert sum("both Pushover and email failed" in e for e in watch.errors_logged()) == runs
    later = 60 * runs
    watch.run(later)
    assert len(naming(watch.bodies)) == len(naming(watch.mails)) == 1
    assert "Gateway has logged a new error once. It says: " + GATEWAY in watch.bodies[0]
    assert "Gateway, logged once at 11:50am" in watch.mails[0]
    record = watch.record("Gateway", GATEWAY)
    assert record["alerted_at"] and not record["pending"] and record["count_at_alert"] == 1
    for minutes in (60, 120, 3000):
        watch.run(later + minutes)
    assert len(naming(watch.bodies)) == 1


def test_what_came_while_nothing_could_go_is_counted_and_timed(watch):
    """Twice before the first run that could not send, twice more before the second. It was seen
    before all that, with a cause that excused it: those three are not part of the news."""
    watch.rules("EXPLAINED_BY = [('Gateway', r'does not answer', 'Gateway', r'^restarting$', 60, 'a restart')]\n")
    for minutes in (-300, -299, -298):
        watch.add(minutes - 0.5, "Gateway", "restarting")
        watch.add(minutes, "Gateway Error", GATEWAY)
    assert watch.run(-290) == []
    for minutes in (-20, -10, 30, 40):
        watch.add(minutes, "Gateway Error", GATEWAY)
    cannot_send(watch, 0, 60, 120)
    watch.run(180)
    assert "Gateway has logged a new error four times." in watch.bodies[0]
    assert "Gateway, logged four times between 11:40am and 12:40pm:" in watch.mails[0]
    assert "between 11:40am and 3pm on 3 March." in watch.mails[0]


STILL = "Gateway is still logging an error that has not been resolved, {0} since the last alert."


@pytest.mark.parametrize("retry", [60, 240], ids=["still in the window", "long past it"])
@pytest.mark.parametrize("again, says, when, start", [
    ([1500], "An error from Gateway has happened again once since the last alert.",
     "logged once at 1pm:", "1pm"),
    ([1490, 1500, 1505], STILL.format("three times"), "logged three times between 12:50pm and 1:05pm:",
     "12:50pm"),
    ([300, 1500], STILL.format("twice"), "logged once at 1pm:", "1pm"),
], ids=["once", "three times", "twice, one of them seen the day before"])
def test_a_fault_told_before_is_not_called_new_by_the_retry(watch, again, says, when, start, retry):
    watch.add(-10, "Gateway Error", GATEWAY)
    watch.run(0)
    for minutes in again:
        watch.add(minutes, "Gateway Error", GATEWAY)
    watch.run(310)
    cannot_send(watch, *range(1510, 1510 + retry, 60))
    watch.run(1510 + retry)
    assert says in watch.bodies[0]
    if retry > 60:
        assert f"Gateway, {when}" in watch.mails[0]
        assert f"between {start} and 5:10pm on 4 March" in watch.mails[0]


def test_a_second_wait_has_its_own_count_and_times(watch):
    """Told at last, and two days later there is again nothing to send it with."""
    watch.add(-10, "Gateway Error", GATEWAY)
    cannot_send(watch, 0, 60, 120)
    watch.run(180)
    noon = 2 * 1440
    for minutes in (noon - 20, noon - 10):
        watch.add(minutes, "Gateway Error", GATEWAY)
    cannot_send(watch, noon, noon + 60, noon + 120)
    watch.run(noon + 180)
    assert "Gateway, logged twice between 11:40am and 11:50am:" in watch.mails[0]
    assert "between 11:40am and 3pm on 5 March" in watch.mails[0]


def test_a_retry_does_not_wait_for_the_next_reminder(watch):
    """A fault that is back after a quiet half day, where the settings call that long: told at the
    next run that can, though the last alert was less than a day ago."""
    watch.w.QUIET_HOURS = 12
    watch.add(-10, "Gateway Error", GATEWAY)
    watch.run(0)
    watch.add(800, "Gateway Error", GATEWAY)
    cannot_send(watch, 810)
    watch.run(870)
    assert "An error from Gateway has happened again once since the last alert." in watch.bodies[0]


def test_a_mute_or_an_acceptance_made_since_ends_it(watch):
    for name in ("Gateway", "Boiler", "Meter"):
        watch.add(-10, f"{name} Error", f"{name}: no answer")
    watch.add(-9, "Meter Error", "no reading (Pushover NOT sent)")
    cannot_send(watch, 0, 60, 120)
    watch.rules("MUTED = [('Gateway', r'no answer'), ('Meter', r'no reading')]\n")
    watch.w.ACCEPTED_MAY_QUIET = [("Boiler", r"no answer")]
    accepted = {watch.w.signature(n, f"{n}: no answer"): {
        "verdict": "accepted", "decided_at": "2026-03-03 14:30:00"} for n in ("Boiler", "Meter")}
    with open(ledger(watch), "w", encoding="utf-8") as fh:
        json.dump({"entries": accepted}, fh)
    watch.run(180)
    assert "Meter: no answer" in watch.bodies[0], "accepted, but no rule lets that quieten it"
    assert "no reading (Pushover NOT sent)" in watch.bodies[0], "never muted"
    assert "Gateway" not in watch.bodies[0] and "Boiler" not in watch.bodies[0]
    assert not [r for r in watch.signatures().values() if r["pending"]]


def test_an_alert_that_a_rule_may_quieten_is_told_when_nobody_has_accepted_it(watch):
    watch.w.ACCEPTED_MAY_QUIET = [("Gateway", r"does not answer")]
    watch.add(-10, "Gateway Error", GATEWAY)
    cannot_send(watch, 0, 60, 120)
    watch.run(180)
    assert len(naming(watch.bodies)) == 1


# ---- (10) no email to send the reader to ------------------------------------------------------------------

FAULTS = [f"the {n} lamp has failed" for n in ("hall", "loft", "shed", "attic", "porch", "cellar")]


def add_faults(watch, minutes=-10):
    for n, text in enumerate(FAULTS):
        watch.add(minutes + n / 60, f"Lamp {n} Error", text)


def told_in(body):
    return [t for t in FAULTS if t in body]


def test_without_an_email_the_push_tells_what_it_names_and_the_rest_next_time(watch):
    add_faults(watch)
    watch.mail_goes = False
    watch.run(0)
    first = told_in(watch.bodies[0])
    assert len(first) == 4
    assert watch.bodies[0].endswith("\nThe rest will follow at the next check.")
    assert sorted(r["message"] for r in watch.signatures().values() if r["pending"]) == sorted(
        set(FAULTS) - set(first))
    watch.run(60)
    assert sorted(first + told_in(watch.bodies[1])) == sorted(FAULTS)
    assert "email" not in "".join(watch.bodies) and "follow" not in watch.bodies[1]
    assert len(watch.run(120)) == 2


def test_what_the_length_left_out_of_the_push_is_not_told_either(watch):
    """Four fit by number, but not in the 1,024 characters."""
    texts = [f"the {n} lamp " + "flickers and " * 20 + "fails" for n in ("hall", "loft", "shed", "attic")]
    for n, text in enumerate(texts):
        watch.add(-10 + n, f"Lamp {n} Error", text)
    watch.mail_goes = False
    watch.run(0)
    named = [t for t in texts if t[:60] in watch.bodies[0]]
    assert 0 < len(named) < 4 and len(watch.bodies[0]) <= 1024
    assert sorted(r["message"][:20] for r in watch.signatures().values() if r["pending"]) == sorted(
        t[:20] for t in texts if t not in named)


def test_one_sentence_too_long_for_a_push_is_told_and_not_repeated(watch):
    watch.w.PUSHOVER_BODY_MAX = 120
    watch.mail_goes = False
    watch.add(-10, "Gateway Error", GATEWAY + " and has not since yesterday morning")
    watch.run(0)
    assert "The rest will follow" in watch.bodies[0]
    assert len(watch.run(60)) == 1


def test_a_reminder_left_out_of_the_push_is_a_reminder_still(watch):
    """All six told by email and push. A day on they are still failing, and the email does not go."""
    add_faults(watch)
    watch.run(0)
    add_faults(watch, 700)
    assert len(watch.run(710)) == 1, "a day has not gone by yet"
    for minutes in (1490, 1500):
        add_faults(watch, minutes)
    watch.add(1505, "Gateway Error", GATEWAY)
    watch.mail_goes = False
    watch.run(1510)
    assert GATEWAY in watch.bodies[1], "what is new comes first"
    named = told_in(watch.bodies[1])
    assert len(named) == 3
    assert {r["message"] for r in watch.signatures().values() if r["pending"]} == set(FAULTS) - set(named)
    watch.run(1570)
    assert sorted(named + told_in(watch.bodies[2])) == sorted(FAULTS)
    assert watch.sends[2] == "Indigo log: three errors still unresolved"


def test_what_has_waited_longest_is_told_first(watch):
    """No email all day, and at one check no push either. Then four new faults come at once."""
    watch.mail_goes = False
    add_faults(watch)
    watch.run(0)
    left = set(FAULTS) - set(told_in(watch.bodies[0]))
    watch.push_goes = False
    watch.run(60)
    watch.push_goes = True
    for name in ("Attic", "Boiler", "Cellar", "Door"):
        watch.add(110, f"{name} Error", f"{name}: no reading")
    watch.run(120)
    assert len(left) == 2 and set(told_in(watch.bodies[2])) == left
    assert watch.bodies[2].count("no reading") == 2, "with room for two of the new ones"


def test_an_email_that_went_tells_all_whatever_became_of_the_push(watch):
    add_faults(watch)
    watch.push_goes = False
    watch.run(0)
    assert watch.bodies[0].endswith("The rest is in your email.")
    assert len(told_in(watch.mails[0])) == 6
    assert len(watch.run(60)) == 1


def test_a_push_never_points_to_an_email_that_has_no_address(watch, settings):
    """The address is in the settings file, so a slip there takes the email away."""
    settings(SLIPS["a missing quote"][0])
    load_again(watch)
    add_faults(watch)
    watch.run(0)
    assert watch.mails == [] and "email" not in watch.bodies[0].split("Runner")[0]
    assert watch.bodies[0].endswith("The rest will follow at the next check.")


# ---- (11) a log that cannot be read ------------------------------------------------------------------------

def test_a_run_that_could_read_nothing_is_not_a_good_one(watch):
    """Neither the memory nor a dated file gives a line. The date of the last good run is what the
    watch on this watch goes by, so it has to stay."""
    watch.run(0)
    watch.add(20, "Gateway Error", GATEWAY)
    watch.buffer_from = T0 + timedelta(days=1)
    for minutes in (60, 120):
        watch.run(minutes)
    assert watch.state()["last_run"] == "2026-03-03 12:00:00"
    own = watch.errors_logged()
    assert len(own) == 2 and "this run has checked nothing" in own[0]
    assert watch.sends == []
    watch.buffer_from = None
    watch.run(180)
    assert len(naming(watch.bodies)) == 1
    assert watch.state()["last_run"] == "2026-03-03 15:00:00"


def test_a_quiet_log_is_a_good_run(watch):
    """The memory reaches back past the window and holds nothing since: nothing is wrong."""
    watch.run(0)
    assert watch.state()["last_run"] == "2026-03-03 12:00:00"
    assert watch.levels == [] or {lvl for _m, lvl in watch.levels} == {watch.w.logging.INFO}


# ---- (12) what the email quotes ------------------------------------------------------------------------------

TRACEBACK = ("Error in plugin execution start:\n\n"
             + "".join(f'  File "plugin.py", line {n}, in step_{n}\n    self.step_{n + 1}()\n'
                       for n in range(1, 12))
             + "AttributeError: 'NoneType' object has no attribute 'turn'")


def test_the_email_gives_the_whole_of_a_long_error(watch):
    assert 600 < len(TRACEBACK) < 800
    watch.add(-20, "Widget Error", TRACEBACK.replace("NoneType", "Wheel"))
    watch.add(-10, "Widget Error", TRACEBACK)
    watch.run(0)
    for line in TRACEBACK.splitlines():
        assert not line or f"    {line}\n" in watch.mails[0], "of the newest of the two"
    state = watch.state()
    assert [len(r["message"]) for r in state["signatures"].values()] == [300]
    assert [len(r["message"]) for r in state["feed"]["rows"]] == [300]
    assert "AttributeError" not in json.dumps(state)


def test_a_very_long_error_keeps_its_start_and_its_end_and_says_what_is_gone(watch):
    text = "Error in plugin execution start: " + "0123456789 " * 1000 + "AttributeError: no wheel"
    watch.add(-10, "Widget Error", text)
    watch.run(0)
    quoted = watch.mails[0].split("The log line itself:")[1]
    assert "Error in plugin execution start: 0123" in quoted
    assert "AttributeError: no wheel\n" in quoted
    assert f"({len(text) - 4000} characters left out)" in quoted
    assert 4000 < len(quoted) < 4200


def test_words_from_the_state_file_say_that_they_are_cut(watch):
    watch.add(-10, "Widget Error", TRACEBACK)
    cannot_send(watch, 0, 60, 120)
    watch.run(180)
    quoted = watch.mails[0].split("The log line itself:")[-1].split("The log lines themselves:")[-1]
    assert "Error in plugin execution start:" in quoted
    assert "AttributeError" not in quoted and " ..." in quoted


def test_a_slip_in_the_settings_file_keeps_the_whole_line_out_too(watch, settings):
    """There is an address this time, so an email goes: it may hold no unchecked words."""
    settings(SLIPS["a missing quote"][0])
    load_again(watch)
    watch.w.LOG_WATCH_EMAIL = "somebody@example.com"
    watch.add(-60, "Gateway Error", f"{GATEWAY}, tried three times, so its last readings are kept: '{PASSWORD}'")
    watch.add(-10, "Gateway Error", f"{GATEWAY}, tried three times, so its last readings are kept: '{PASSWORD}'")
    watch.add(-5, "Script Error", f"IndigoSecrets.py could not be read: name '{PASSWORD}' is not defined")
    watch.run(0)
    assert len(watch.mails) == 1 and "Its words are left out" in watch.mails[0]
    assert PASSWORD not in everything_said(watch)


def test_push_and_email_give_the_same_plain_text_with_the_pound_sign(watch):
    odd = "the meter \u2014 now 21.5\xb0C, was 9\xb0 \u2014 cost \u00a32.61\u2026 na\xefve"
    plain = "the meter - now 21.5 degrees C, was 9 degrees - cost \u00a32.61... na?ve"
    watch.add(-10, "Gateway Error", odd)
    watch.run(0)
    assert f"It says: {plain}." in watch.bodies[0]
    assert f"\n    {plain}\n" in watch.mails[0]
    assert (watch.mails[0] + watch.sends[0]).replace("\u00a3", "").isascii()


# ---- (13) what the watch itself logs -----------------------------------------------------------------------------

ODD   = "pas de r\u00e9ponse \u2014 \u201cnon\u201d, 21\u00b0C, \u00a35"
PLAIN = 'pas de r?ponse - "non", 21 degrees C, \u00a35'


def test_a_line_that_quotes_an_exception_is_plain_and_gives_no_password_away(watch):
    """The rules file and both senders fail, each in characters and with words of its own."""
    def refuse(*_args, **_kwargs):
        raise RuntimeError(f"{ODD}, key {PASSWORD}")
    w, server = watch.w, watch.w.indigo.server
    w.send_pushover, w.send_email = watch.senders
    w.SECRET_VALUES, w.DIGEST_EMAIL = (PASSWORD,), "somebody@example.com"
    server.getPlugin = lambda _id: types.SimpleNamespace(
        isEnabled=lambda: True, isRunning=lambda: True, executeAction=refuse)
    server.sendEmailTo = refuse
    watch.rules(f"raise RuntimeError('{ODD}, key {PASSWORD}')")
    watch.add(-10, "Gateway Error", GATEWAY)
    watch.run(0)
    said = [m.split("] ", 1)[1] for m in watch.logged]
    words = f"{PLAIN}, key <redacted>"
    assert f"Pushover error: {words}" in said
    assert f"Log Error Watch: email to somebody@example.com failed ({words})" in said
    assert [m for m in said if f"could not be read (RuntimeError: {words})" in m]
    assert PASSWORD not in everything_said(watch)
    w.log("Log Error Watch FAILED:\n  line 1")
    assert watch.logged[-1].endswith("] Log Error Watch FAILED:\n  line 1"), "in its own lines"


def test_the_scripts_own_words_are_plain_ascii_in_its_source():
    with io.open(_SCRIPT, encoding="utf-8") as fh:
        tree = ast.parse(fh.read())
    logged = [text for call in ast.walk(tree)
              if isinstance(call, ast.Call) and getattr(call.func, "id", "") == "log"
              for text in ast.walk(call)
              if isinstance(text, ast.Constant) and isinstance(text.value, str)]
    assert len(logged) > 20
    assert [f"line {t.lineno}: {t.value}" for t in logged if not t.value.isascii()] == []


# ---- (14) a slip in the house's own rules file -----------------------------------------------------------------------

HOUSE_RULES = """
SERVER_NAMES = [{SERVER_NAMES}'Homestead']
TEST_MARKERS = [{TEST_MARKERS}'zzMadeUp']
MUTED        = [{MUTED}('Kettle', r'^descale me$')]
RECOVERS     = [{RECOVERS}('Radio', r'^no answer from', r'^answer from', 30)]
EXPLAINED_BY = [{EXPLAINED_BY}('Meter', r'^known nuisance$', 'Meter', r'^known cause$', 600, 'work')]
"""


@pytest.mark.parametrize("rule, slip", [
    ("EXPLAINED_BY", "('Gateway', r'answer', 'Gateway', r'^asked', '600', 'asked')"),
    ("EXPLAINED_BY", "('Gateway', r'answer', 'Gateway', r'^asked', None, 'asked')"),
    ("EXPLAINED_BY", "('Gateway', r'answer', 'Gateway', r'^asked', 600)"),
    ("RECOVERS", "('Gateway', r'answer', r'^asked', '30')"),
    ("RECOVERS", "('Gateway', r'answer', r'^asked')"),
    ("MUTED", "('Gateway' r'answer')"),                  # the comma left out
    ("MUTED", "('Gateway',)"),
    ("MUTED", "('Gateway', r'answer', 'not needed')"),
    ("TEST_MARKERS", "None"),
    ("TEST_MARKERS", "7"),
    ("TEST_MARKERS", "''"),                              # which every line begins with
    ("SERVER_NAMES", "None"),
])
def test_a_slip_in_a_rule_costs_that_rule_alone(watch, rule, slip):
    slips = dict.fromkeys(watch.w.LOCAL_RULE_NAMES, "")
    slips[rule] = slip + ", "
    watch.rules(HOUSE_RULES.format(**slips))
    for minutes, source, message in (
            (-20, "Gateway", "asked"), (-15, "Gateway Error", GATEWAY), (-10, "Gateway", "asked"),
            (-9, "Meter", "known cause"), (-8, "Meter Error", "known nuisance"),
            (-7, "Kettle Error", "descale me"), (-6, "Tester Error", "zzMadeUp went wrong"),
            (-5, "Radio Error", 'no answer from "Hall"'), (-4.9, "Radio", 'answer from "Hall"')):
        watch.add(minutes, source, message)
    assert watch.run(0) == ["Homestead log: one new error from Gateway"]
    assert GATEWAY in watch.bodies[0]
    assert [m.split("] ", 1)[1] for m, level in watch.levels
            if level == watch.w.logging.WARNING] == [
        f"Log Error Watch: local_rules.py has a slip in {rule} entry 1, so that is left out and "
        "the rest is in use"]


def test_a_rules_file_that_will_not_load_leaves_the_scripts_own_rules(watch):
    """As it was: one WARNING, and the watch runs on without the file."""
    watch.rules("MUTED = [('Gateway', r'answer')\n")
    watch.add(-10, "Gateway Error", GATEWAY)
    assert len(watch.run(0)) == 1
    said, = [m for m, level in watch.levels if level == watch.w.logging.WARNING]
    assert "local_rules.py could not be read (SyntaxError" in said
    assert said.endswith(", so its extra rules are not in use this run")


# ---- (15) how long after a restart the web server may still fail -------------------------------------------------------

@pytest.mark.parametrize("rules, seconds_after, told", [
    ("", 90, False),                                     # the script's own 310
    ("", 320, True),
    ("WEDGE_SECONDS = 60", 20, False),
    ("WEDGE_SECONDS = 60", 90, True),
    ("WEDGE_SECONDS = 600", 500, False),
    ("WEDGE_SECONDS = '60'", 90, False),                 # a slip: the script's own stands
])
def test_a_house_says_how_long_a_restart_excuses_a_web_server_error(
        watch, rules, seconds_after, told):
    watch.rules(rules + "\n")
    watch.add(-10 - seconds_after / 60, "Application", 'Stopping plugin "Widgets 1.0 (pid 5)"')
    watch.add(-10, "Web Server Error", "message handler failed: plugin with id 'w' is disabled")
    assert bool(watch.run(0)) is told


def test_the_restart_is_looked_for_as_far_back_as_the_house_says(watch):
    """The error is just inside the window and the restart well before it."""
    watch.rules("WEDGE_SECONDS = 3600\n")
    watch.add(-135, "Application", 'Stopping plugin "Widgets 1.0 (pid 5)"')
    watch.add(-85, "Web Server Error", "message handler failed: plugin with id 'w' is disabled")
    assert watch.run(0) == []


# ---- (16) a script's own message that did not go -------------------------------------------------------------------------

def test_a_push_that_failed_is_told_and_then_once_a_day_like_any_error(watch):
    """No mute or acceptance holds it back, but it keeps the once-a-day rule."""
    text = "the garage is open (Pushover NOT sent)"
    watch.rules("MUTED = [('Script', r'garage')]\n")
    watch.add(-10, "Script Error", text)
    assert len(watch.run(0)) == 1
    watch.add(590, "Script Error", text)
    assert len(watch.run(600)) == 1
    watch.add(1490, "Script Error", text)
    assert len(watch.run(1500)) == 2
