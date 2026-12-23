#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_relay_pulse.py
# Description: relay_pulse.py, one press of a door that is a plain relay
#              (3.110.0): on, the time set for it, off, whoever asked and
#              whatever they did next. The clock here only moves when the code
#              waits, so nothing sleeps.
# Author:      CliveS & Claude Opus 5.6
# Date:        23-12-2026
# Version:     1.0

import threading

import pytest

from conftest import load_plugin_module

load_plugin_module()                    # puts Server Plugin on the path
import relay_pulse as rp                # noqa: E402

DOOR, OTHER = 11, 12


class House:
    """Relays that show what they were told a moment later, and the clock."""

    def __init__(self, echo=0.1):
        self.t, self.echo = 100.0, echo
        self.sent = []                  # (time since the start, "on" or "off", relay)
        self.reads = {DOOR: False, OTHER: False}
        self.events = []                # [when, what to do]
        self.no_on, self.no_off = {}, {}        # relay -> how many times to refuse, None for always
        self.deaf_on, self.deaf_off = set(), set()      # takes the command and does nothing
        self.told = []

    def now(self):
        return self.t

    def at(self, seconds, do):
        self.events.append([self.t + seconds, do])

    def wait(self, seconds):
        assert seconds > 0, "a wait of nothing would go round for ever"
        end = self.t + seconds
        while True:
            due = sorted((e for e in self.events if e[0] <= end), key=lambda e: e[0])
            if not due:
                break
            self.events.remove(due[0])
            self.t = max(self.t, due[0][0])
            due[0][1]()
        self.t = end

    def _tell(self, what, relay, refuse, deaf):
        self.sent.append((round(self.t - 100.0, 3), what, relay))
        left = refuse.get(relay, 0)
        if left is None or left > 0:
            if left:
                refuse[relay] = left - 1
            raise RuntimeError(f"no {what} for you")
        if relay not in deaf:
            self.at(self.echo, lambda: self.reads.__setitem__(relay, what == "on"))

    def on(self, relay):
        self._tell("on", relay, self.no_on, self.deaf_on)

    def off(self, relay):
        self._tell("off", relay, self.no_off, self.deaf_off)

    def reading(self, relay):
        return self.reads[relay]


def box(house, spawn=None, **kw):
    return rp.RelayPulses(house.on, house.off, house.reading,
                          lambda press: house.told.append((press.number, press.error, press.why)),
                          wait=house.wait, now=house.now, spawn=spawn or (lambda work: work()), **kw)


def outs(house, relay=DOOR):
    return [(t, what) for t, what, r in house.sent if r == relay]


# -- a press that goes as it should ---------------------------------------------

@pytest.mark.parametrize("ms", [200, 500, 1500, 1700, 4000])
def test_on_then_the_time_set_then_off_and_nothing_else(ms):
    h = House()
    b = box(h, first=40)
    state, press = b.press([DOOR], ms)
    assert (state, press.number, press.ms) == ("started", 41, ms)
    assert outs(h) == [(0.0, "on"), (ms / 1000, "off")]
    assert b.last(DOOR) == (41, "done", "")
    assert not h.told, "a press that went well is not reported"
    assert h.reads[DOOR] is False


def test_the_caller_is_answered_before_anything_is_sent():
    h, waiting = House(), []
    b = box(h, spawn=waiting.append)
    state, press = b.press([DOOR], 1500)
    assert state == "started" and not h.sent, "the request path must not wait for a relay"
    assert b.last(DOOR) == (press.number, "working", "")
    waiting.pop()()
    assert [what for _, what in outs(h)] == ["on", "off"]
    assert b.last(DOOR)[1] == "done"


def test_a_second_press_while_one_is_under_way_changes_nothing():
    h, waiting = House(), []
    b = box(h, spawn=waiting.append)
    _, first = b.press([DOOR], 1500)
    seen = []
    h.at(0.7, lambda: seen.append(b.press([DOOR], 9000)))
    waiting.pop()()
    assert seen == [("busy", first)]
    assert not waiting, "no second worker"
    assert outs(h) == [(0.0, "on"), (1.5, "off")], "nor is the first press made longer"
    # Once it is over the door can be pressed again, under a number of its own.
    state, second = b.press([DOOR], 1500)
    assert state == "started" and second.number == first.number + 1


def test_two_doors_do_not_wait_for_each_other_but_one_relay_is_pressed_once():
    h, waiting = House(), []
    b = box(h, spawn=waiting.append)
    _, one = b.press([DOOR], 1500)
    assert b.press([OTHER], 1500)[0] == "started"
    assert b.press([OTHER, DOOR], 1500)[0] == "busy"
    assert len(waiting) == 2
    waiting.pop(0)()
    assert b.last(DOOR)[1] == "done" and b.last(OTHER)[1] == "working"
    assert b.press([DOOR], 1500)[0] == "started", "a busy neighbour does not hold this door"
    assert one.state == "done"


def test_every_relay_of_a_door_goes_on_and_off():
    h = House()
    box(h).press([DOOR, OTHER], 1000)
    assert h.sent == [(0.0, "on", DOOR), (0.0, "on", OTHER), (1.0, "off", DOOR), (1.0, "off", OTHER)]


def test_a_reading_that_is_slow_to_change_is_waited_for_not_asked_again():
    h = House(echo=1.2)
    b = box(h)
    b.press([DOOR], 1500)
    assert outs(h) == [(0.0, "on"), (1.5, "off")]
    assert b.last(DOOR)[1:] == ("done", "")


def test_looking_at_the_relay_never_makes_the_press_longer():
    h = House()

    def slow(relay):
        h.wait(0.2)                     # a server that takes its time to answer
        return h.reads[relay]
    b = rp.RelayPulses(h.on, h.off, slow, wait=h.wait, now=h.now, spawn=lambda work: work())
    b.press([DOOR], 1500)
    assert outs(h) == [(0.0, "on"), (1.5, "off")]


# -- the "on" goes wrong ----------------------------------------------------------

def test_an_on_that_is_refused_is_said_and_the_relay_is_still_told_to_go_off():
    h = House()
    h.no_on[DOOR] = None
    b = box(h, first=6)
    b.press([DOOR], 1500)
    assert outs(h) == [(0.0, "on"), (0.0, "off")], "it may have reached the relay all the same"
    assert b.last(DOOR) == (7, "failed", rp.NOT_SURE), "only its answer may have been lost"
    assert h.told == [(7, rp.NOT_SURE, "no on for you")]


def test_an_on_that_never_left_is_followed_by_nothing():
    h = House()

    def on(relay):
        raise rp.NotSent("its plugin is not running")
    b = rp.RelayPulses(on, h.off, h.reading, lambda p: h.told.append(p.why), wait=h.wait, now=h.now,
                       spawn=lambda work: work())
    b.press([DOOR], 1500)
    assert not h.sent
    assert b.last(DOOR)[1:] == ("failed", rp.NOT_PRESSED)
    assert h.told == ["its plugin is not running"]


def test_an_on_that_was_refused_and_came_on_all_the_same_is_not_called_not_pressed():
    h = House()
    h.no_on[DOOR] = None
    h.reads[DOOR] = True                # it had gone on; only the answer was lost
    b = box(h)
    b.press([DOOR], 1500)
    assert b.last(DOOR)[1:] == ("failed", rp.NOT_SURE)
    assert h.reads[DOOR] is False


def test_a_relay_that_never_shows_as_on_is_not_called_pressed():
    h = House()
    h.deaf_on.add(DOOR)
    b = box(h)
    b.press([DOOR], 1500)
    assert b.last(DOOR)[1:] == ("failed", rp.NOT_SURE)
    assert outs(h) == [(0.0, "on"), (1.5, "off")]
    assert 1.5 + b.NEVER_SEEN <= h.t - 100.0 < 1.5 + b.NEVER_SEEN + 2 * b.STEP


@pytest.mark.parametrize("why", ["cannot be read", "raises", "pressed too briefly to catch"])
def test_a_relay_nobody_can_judge_is_given_the_benefit(why):
    h = House()
    h.deaf_on.add(DOOR)

    def unreadable(relay):
        if why == "raises":
            raise KeyError(relay)
        return None
    b = rp.RelayPulses(h.on, h.off, h.reading if "briefly" in why else unreadable,
                       wait=h.wait, now=h.now, spawn=lambda work: work())
    b.press([DOOR], 400 if "briefly" in why else 1500)
    assert b.last(DOOR)[1:] == ("done", "")


def test_one_of_two_relays_that_would_not_go_on_is_said():
    h = House()
    h.no_on[OTHER] = None
    b = box(h)
    b.press([DOOR, OTHER], 1000)
    assert b.last(DOOR)[1:] == ("failed", "Only 1 of the door's 2 relays could be switched on.")
    assert outs(h) == [(0.0, "on"), (1.0, "off")], "the one that works is pressed for its time"
    assert (1.0, "off", OTHER) in h.sent


# -- the "off" goes wrong ---------------------------------------------------------

def test_an_off_that_is_refused_is_asked_again_at_once():
    h = House()
    h.no_off[DOOR] = 2
    b = box(h)
    b.press([DOOR], 1500)
    assert outs(h) == [(0.0, "on"), (1.5, "off"), (2.0, "off"), (2.5, "off")]
    assert b.last(DOOR)[1:] == ("done", "")
    assert not h.told


@pytest.mark.parametrize("how", ["refused", "taken and not done"])
def test_a_relay_that_will_not_go_off_is_said_within_the_time_the_page_asks_for(how):
    h = House()
    if how == "refused":
        h.no_off[DOOR] = None
    else:
        h.deaf_off.add(DOOR)
    b = box(h, first=2)
    b.press([DOOR], 1500)
    assert b.last(DOOR) == (3, "failed", rp.STILL_ON)
    assert len(outs(h)) >= 4, "asked twice more at the least"
    assert [t for t, _, _ in h.told] == [3], "said once"
    assert h.t - 100.0 < 1.5 + 8, "the page stops asking ten seconds after the time is up"


def test_a_refused_off_is_forgiven_when_the_relay_is_seen_to_go_off():
    h = House()

    def off(relay):                     # it goes off, and its answer is lost every time
        h.off(relay)
        raise RuntimeError("no answer")
    b = rp.RelayPulses(h.on, off, h.reading, lambda p: h.told.append(p.error), wait=h.wait, now=h.now,
                       spawn=lambda work: work())
    b.press([DOOR], 1500)
    assert b.last(DOOR)[1:] == ("done", "") and not h.told


def test_a_refused_off_is_not_forgiven_when_the_relay_was_never_seen_on():
    h = House()
    h.deaf_on.add(DOOR)                 # taken, and its reading never moved
    h.no_off[DOOR] = None
    b = box(h)
    b.press([DOOR], 1500)
    assert b.last(DOOR)[1:] == ("failed", rp.STILL_ON), "a reading that never moved proves nothing"


# -- the plugin stops in the middle -----------------------------------------------

def test_a_stop_before_the_worker_has_begun_sends_no_on():
    h, waiting = House(), []
    b = box(h, spawn=waiting.append)
    b.press([DOOR, OTHER], 1500)
    b.stop()
    waiting.pop()()
    assert h.sent and all(what == "off" for _, what, _ in h.sent), "the door would open with nobody left to end it"
    assert not any(h.reads.values())


def test_a_stop_in_the_middle_sends_the_off_there_and_then():
    h, waiting = House(), []
    b = box(h, spawn=waiting.append)
    b.press([DOOR], 1500)
    sent_by_stop = []

    def stop():
        before = len(h.sent)
        b.stop()
        sent_by_stop.extend(h.sent[before:])
    h.at(0.4, stop)
    waiting.pop()()
    assert sent_by_stop == [(0.4, "off", DOOR)], "not left to the worker, which may never run again"
    assert h.t - 100.0 <= 0.5, "and the worker does not wait out the press"
    assert all(what == "off" for _, what in outs(h)[1:])
    assert b.press([DOOR], 1500) == ("stopping", None)
    assert b.last(DOOR)[1:] == ("done", ""), "a press cut short by a restart is no fault to report"


def test_an_on_that_was_on_its_way_when_the_stop_came_is_undone():
    h, waiting = House(), []
    holder = {}

    def on(relay):
        holder["b"].stop()              # the stop, and its "off", get there first
        h.on(relay)
    b = holder["b"] = rp.RelayPulses(on, h.off, h.reading, wait=h.wait, now=h.now, spawn=waiting.append)
    b.press([DOOR, OTHER], 1500)
    waiting.pop()()
    assert outs(h) == [(0.0, "off"), (0.0, "on"), (0.0, "off")], "the last word is off"
    assert not any(what == "on" for _, what in outs(h, OTHER)), "and no other relay goes on after it"


def test_an_off_refused_at_the_stop_gets_one_more_go_and_is_then_said():
    h, waiting = House(), []
    h.no_off[DOOR] = None
    b = box(h, spawn=waiting.append)
    b.press([DOOR], 1500)
    h.at(0.4, b.stop)
    waiting.pop()()
    assert len(outs(h)) == 4            # on, the stop's own off, the worker's two
    assert b.last(DOOR)[1:] == ("failed", rp.STILL_ON) and len(h.told) == 1
    assert h.t - 100.0 <= 0.5


def test_a_stop_with_nothing_under_way_sends_nothing():
    h = House()
    b = box(h)
    b.press([DOOR], 1500)
    before = len(h.sent)
    b.stop()
    b.stop()
    assert len(h.sent) == before


# -- the code itself goes wrong -----------------------------------------------------

def test_no_worker_to_be_had_leaves_the_door_free():
    h = House()

    def none(work):
        raise RuntimeError("can't start new thread")
    b = box(h, spawn=none)
    with pytest.raises(RuntimeError):
        b.press([DOOR], 1500)
    assert b.last(DOOR)[1:] == ("failed", rp.NOT_PRESSED) and not h.sent
    b._spawn = lambda work: work()
    assert b.press([DOOR], 1500)[0] == "started", "it must not say busy for ever"


def test_a_fault_in_the_worker_still_puts_the_relay_off_and_frees_the_door():
    h = House()
    b = box(h)
    b._hold = lambda *a: 1 / 0
    b.press([DOOR], 1500)
    assert outs(h) == [(0.0, "on"), (0.0, "off")]
    assert b.last(DOOR)[1:] == ("failed", rp.STILL_ON)
    assert "ZeroDivisionError" in h.told[0][2]
    del b._hold
    assert b.press([DOOR], 1500)[0] == "started"


def test_a_report_that_fails_costs_nothing():
    h = House()
    h.no_on[DOOR] = None
    b = rp.RelayPulses(h.on, h.off, h.reading, lambda p: 1 / 0, wait=h.wait, now=h.now, spawn=lambda w: w())
    b.press([DOOR], 1500)
    assert b.last(DOOR)[1:] == ("failed", rp.NOT_SURE)


# -- with a real thread and the real wait, and no sleeping ----------------------------

def test_the_real_worker_ends_its_wait_the_moment_the_plugin_stops():
    is_on, ended, worker = threading.Event(), threading.Event(), []
    sent = []

    def on(relay):
        worker.append(threading.current_thread())
        sent.append(("on", threading.current_thread().name))
        is_on.set()

    def off(relay):
        sent.append(("off", threading.current_thread().name))
        if threading.current_thread() in worker:
            ended.set()
    b = rp.RelayPulses(on, off)
    assert b.press([DOOR], 10 * 60 * 1000)[0] == "started"      # ten minutes, if it were waited out
    assert is_on.wait(5)
    b.stop()
    assert ("off", threading.current_thread().name) in sent, "sent before stop() came back"
    assert ended.wait(5), "the worker was still waiting"
    assert worker[0].daemon and worker[0].name == "dashboards-pulse"
    worker[0].join(5)
    assert not worker[0].is_alive() and sent[-1][0] == "off"
