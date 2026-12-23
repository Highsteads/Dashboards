#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    relay_pulse.py
# Description: One press of a door that is a plain relay: on, a wait, off. The
#              page used to time this itself, so a phone locked in the middle of
#              a press left the relay on, and an "on" that failed read as
#              "Pulsed" (3.110.0). Knows nothing of Indigo: it is handed the
#              calls that switch and read a relay, and a clock, so the tests
#              run it without waiting.
# Author:      CliveS & Claude Opus 5.6
# Date:        23-12-2026
# Version:     1.0

import threading
import time

# What a press that went wrong says. The page shows these as they stand.
NOT_PRESSED = "The relay could not be switched on, so the door was not pressed."
NOT_SURE    = "The relay did not answer as it should, so the door may not have been pressed."
STILL_ON    = "The relay may still be on. Check it."


def some_only(took, asked):
    return f"Only {took} of the door's {asked} relays could be switched on."


class NotSent(Exception):
    """For turn_on to raise when the command certainly never left: the relay
    cannot have gone on, so there is nothing to switch off or to watch."""


class Press:
    """One press: what was asked, and how it is going. state is "working",
    "done" or "failed"; error is one of the sentences above, or ""."""
    __slots__ = ("number", "relays", "ms", "state", "error", "why")

    def __init__(self, number, relays, ms):
        self.number = number
        self.relays = tuple(relays)
        self.ms     = ms
        self.state  = "working"
        self.error  = ""
        self.why    = ""            # the server's own words for a refused command, for the log


class RelayPulses:
    """The presses under way, one worker thread to each.

    turn_on(relay) and turn_off(relay) raise when the command is refused, and
    turn_on raises NotSent when it can be sure that nothing was sent.
    reads_on(relay) is True, False, or None when the relay cannot be read; it
    may raise. report(press) is told of a press that failed, once, on its own
    thread."""

    STEP        = 0.25      # seconds between looks at a relay's own reading
    ASK_AGAIN   = 2.0       # a relay that still reads on is asked again after this
    ASK_REFUSED = 0.5       # and one whose "off" was refused after this
    NEVER_SEEN  = 3.0       # how long a relay that has not once read on is given to do so
    GIVE_UP     = 6.0       # after this it is said that it may still be on

    def __init__(self, turn_on, turn_off, reads_on=None, report=None,
                 wait=None, now=time.monotonic, spawn=None, first=0):
        self._turn_on  = turn_on
        self._turn_off = turn_off
        self._reads_on = reads_on or (lambda relay: None)
        self._report   = report or (lambda press: None)
        self._stopping = threading.Event()
        self._wait     = wait or self._stopping.wait      # so a stop ends every wait at once
        self._now      = now
        self._spawn    = spawn or self._thread
        self._lock     = threading.Lock()
        self._active   = {}         # relay -> the press working it
        self._last     = {}         # relay -> its latest press
        self._number   = int(first)

    @staticmethod
    def _thread(work):
        threading.Thread(target=work, name="dashboards-pulse", daemon=True).start()

    # -- asked from the request path: none of these waits for a relay ---------

    def press(self, relays, ms):
        """("started", press), ("busy", the press under way) or ("stopping", None)."""
        with self._lock:
            if self._stopping.is_set():
                return "stopping", None
            for relay in relays:
                if relay in self._active:
                    return "busy", self._active[relay]
            self._number += 1
            press = Press(self._number, relays, ms)
            for relay in press.relays:
                self._active[relay] = self._last[relay] = press
        try:
            self._spawn(lambda: self._run(press))
        except Exception as exc:
            # No worker, so nothing was sent; the door must not stay "busy".
            press.why = str(exc)
            self._finish(press, NOT_PRESSED)
            raise
        return "started", press

    def last(self, relay):
        """(number, state, error) of this relay's latest press since the plugin
        started, or None."""
        with self._lock:
            press = self._last.get(relay)
            return press and (press.number, press.state, press.error)

    def stop(self):
        """The plugin is stopping: every relay being held on is told to go off,
        here and now, on the caller's own thread. The worker's wait ends too
        and it sends the "off" once more, because its "on" may have been on the
        way when this was called. Nothing is pressed after this."""
        with self._lock:
            self._stopping.set()
            under_way = list(self._active)
        self._off(under_way)

    # -- on the worker --------------------------------------------------------

    def _run(self, press):
        error = STILL_ON
        try:
            error = self._work(press)
        except Exception as exc:
            # A fault of this code's own. The relay is still not left on.
            press.why = press.why or f"{type(exc).__name__}: {exc}"
            self._off(press.relays)
        finally:
            self._finish(press, error)

    def _finish(self, press, error):
        with self._lock:
            press.error = error
            press.state = "failed" if error else "done"
            for relay in press.relays:
                if self._active.get(relay) is press:
                    del self._active[relay]
        if error:
            try:
                self._report(press)
            except Exception:
                pass                # a log line must not cost the worker its end

    def _work(self, press):
        """On, the wait, off. Returns what went wrong, or ""."""
        relays, took, seen, answered = list(press.relays), [], set(), set()
        lost = False                # an "on" whose answer never came: it may have arrived
        for relay in press.relays:
            if self._stopping.is_set():
                break               # nothing more goes on while the plugin stops
            try:
                self._turn_on(relay)
                took.append(relay)
            except NotSent as exc:
                press.why = str(exc)
                relays.remove(relay)
            except Exception as exc:
                press.why, lost = str(exc), True
        if took:
            self._hold(press, relays, seen, answered)
        # Always, whatever became of the "on": it may have reached the relay
        # and only its answer been lost.
        if self._release(press, relays, took, seen, answered):
            return STILL_ON
        if self._stopping.is_set():
            return ""
        if not took:
            return NOT_SURE if seen or lost else NOT_PRESSED
        if len(took) < len(press.relays):
            return some_only(len(took), len(press.relays))
        if self._unseen(press, took, seen, answered):
            return NOT_SURE
        return ""

    def _hold(self, press, relays, seen, answered):
        """Wait out the time the relay is to be on. Its reading is looked at on
        the way, but never in the last stretch, so that a server slow to answer
        cannot make the press longer."""
        end = self._now() + press.ms / 1000.0
        while not self._stopping.is_set():
            left = end - self._now()
            if left <= 0:
                return
            self._wait(min(left, self.STEP))
            if end - self._now() > self.STEP:
                self._look(relays, seen, answered)

    def _release(self, press, relays, took, seen, answered):
        """Off, and make sure of it. True when a relay may still be on."""
        begun = asked = self._now()
        refused = self._off(relays, press)
        while True:
            if self._stopping.is_set():
                # No time to watch it. A refused "off" gets one more go.
                return bool(refused and self._off(refused, press))
            on, off = self._look(relays, seen, answered)
            # A refused "off" counts as still on, unless the relay was read as
            # on before and reads off now: then it went off all the same.
            on |= refused - (off & seen)
            past = self._now() - begun
            if on:
                if past >= self.GIVE_UP:
                    return True
                if self._now() - asked >= (self.ASK_REFUSED if refused else self.ASK_AGAIN):
                    refused = self._off(on, press)
                    asked = self._now()
            elif past >= self.NEVER_SEEN or not self._unseen(press, took, seen, answered):
                return False
            self._wait(self.STEP)

    def _off(self, relays, press=None):
        """Ask each relay to go off; the ones whose "off" was refused."""
        refused = set()
        for relay in relays:
            try:
                self._turn_off(relay)
            except Exception as exc:
                refused.add(relay)
                if press is not None:
                    press.why = str(exc)
        return refused

    def _look(self, relays, seen, answered):
        """(those that read on, those that read off) now. `seen` gathers every
        one that has read on during this press, `answered` every one that could
        be read at all."""
        on, off = set(), set()
        for relay in relays:
            try:
                reading = self._reads_on(relay)
            except Exception:
                reading = None
            if reading is not None:
                (on if reading else off).add(relay)
        seen |= on
        answered |= on | off
        return on, off

    def _unseen(self, press, took, seen, answered):
        """The relays that took their "on" and have not once read as on. A relay
        that cannot be read is not one of them, and nor is any relay when the
        press is over too quickly for a reading to be sure of catching it."""
        if press.ms < 2000 * self.STEP:
            return set()
        return {r for r in took if r in answered and r not in seen}
