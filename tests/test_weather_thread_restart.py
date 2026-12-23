#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_weather_thread_restart.py
# Description: The weather thread: never two of them, and quicker tries after a failed fetch
#              A Configure save that restarts the thread while a fetch is running
#              must not leave two polling OpenWeatherMap (v3.25.0): the old one
#              re-read self._weather_stop each loop, so it adopted the NEW Event
#              and never stopped. And a fetch that fails is tried again after 1,
#              2, 5 and 15 minutes (3.110.0, F-197), with one line in the log
#              when it starts to fail and one when it works again.
# Author:      CliveS & Claude Opus 5.5; Claude Opus 5.6 (1.1)
# Date:        23-12-2026
# Version:     1.1
import io
import json
import threading
import time
import urllib.error
import urllib.request

import pytest

from conftest import bare_plugin, load_plugin_module


def test_a_replaced_stop_event_still_stops_the_old_thread():
    p = bare_plugin()
    p._WEATHER_POLL_SECONDS = 0.01
    in_fetch = threading.Event()
    release = threading.Event()
    fetches = {"n": 0}

    def slow_fetch():
        fetches["n"] += 1
        in_fetch.set()
        release.wait(2)          # an OWM call still in flight

    p._fetch_and_write_weather = slow_fetch
    old_stop = threading.Event()
    p._weather_stop = old_stop
    t = threading.Thread(target=p._weather_thread_main, args=(old_stop,), daemon=True)
    t.start()
    assert in_fetch.wait(2)

    # What closedPrefsConfigUi does: stop (join times out mid-fetch), then
    # swap in a fresh Event for the new thread.
    old_stop.set()
    p._weather_stop = threading.Event()
    release.set()
    t.join(2)
    assert not t.is_alive(), "the old weather thread adopted the new Event and kept polling"
    time.sleep(0.05)
    assert fetches["n"] == 1


# ── After a failed fetch ─────────────────────────────────────────────────────

class Clock:
    """The thread's own stop Event, with the waiting done at once. `at` holds the
    minute of each try; it stops when the answers run out."""

    def __init__(self, answers):
        self.answers, self.minutes, self.at = list(answers), 0, []

    def is_set(self):
        return not self.answers

    def wait(self, seconds):
        self.minutes += seconds / 60
        return not self.answers

    def fetch(self):
        self.at.append(self.minutes)
        return self.answers.pop(0)


@pytest.fixture
def lines(monkeypatch):
    """What the thread wrote in the log: (level, words)."""
    said = []
    monkeypatch.setattr(load_plugin_module(), "log", lambda message, level="INFO": said.append((level, message)))
    return said


def _tries(answers):
    p, clock = bare_plugin(), Clock(answers)
    p._fetch_and_write_weather = clock.fetch
    p._weather_thread_main(clock)
    return clock.at


NO, YES = "no answer", None


def test_a_failed_fetch_is_tried_again_soon_and_then_hourly(lines):
    assert _tries([NO, NO, NO, NO, NO, NO, NO]) == [0, 1, 3, 8, 23, 83, 143]


def test_one_that_works_is_hourly_and_puts_the_tries_back(lines):
    assert _tries([YES, YES, YES]) == [0, 60, 120]
    # Down after two hours, back at the second try, down again later.
    assert _tries([YES, YES, NO, NO, YES, YES, NO, NO]) == [0, 60, 120, 121, 123, 183, 243, 244]


def test_the_log_hears_when_it_starts_and_when_it_works_again(lines):
    _tries([NO] * 9 + [YES, YES])
    assert [level for level, _ in lines] == ["WARNING", "INFO"]
    assert "no answer" in lines[0][1] and "tried again in 1, 2, 5 and 15 minutes, then every hour" in lines[0][1]
    assert "fetched again" in lines[1][1]
    lines.clear()
    _tries([YES] * 4)
    assert not lines, "a forecast that comes is nothing to write about"
    _tries([NO, YES, NO, YES])
    assert [level for level, _ in lines] == ["WARNING", "INFO"] * 2


class Reply(io.BytesIO):
    def __init__(self, body, status=200):
        super().__init__(body)
        self.status = status


def _fetch(monkeypatch, tmp_path, answer):
    """One real fetch, with OpenWeatherMap played by `answer` (what urlopen does)."""
    p = bare_plugin()
    p._owm_key, p._owm_lat, p._owm_lon = "MadeUpKey9", 51.5, -0.1
    p._public_dashboards_dir = lambda: str(tmp_path)
    monkeypatch.setattr(urllib.request, "urlopen", answer)
    return p._fetch_and_write_weather()


def _raises(exc):
    def urlopen(*a, **k):
        raise exc
    return urlopen


@pytest.mark.parametrize("answer, says", [
    (_raises(urllib.error.URLError("no route to host")), "no route to host"),
    (_raises(urllib.error.HTTPError("https://example.invalid/?appid=MadeUpKey9", 401, "Unauthorized", None, None)), "401"),
    (_raises(TimeoutError()), "TimeoutError"),
    (lambda *a, **k: Reply(b"{}"), "nothing to read"),
    (lambda *a, **k: Reply(b"busy", 503), "HTTP 503"),
    (lambda *a, **k: Reply(b"<html>"), "Expecting value"),
])
def test_a_fetch_that_fails_says_why_and_writes_nothing(monkeypatch, tmp_path, lines, answer, says):
    why = _fetch(monkeypatch, tmp_path, answer)
    assert says in why and "MadeUpKey9" not in why
    assert not list(tmp_path.iterdir()) and not lines, "the thread says it, once, not each fetch"


def test_a_fetch_that_works_says_nothing_and_is_written(monkeypatch, tmp_path, lines):
    body = {"current": {"uvi": 1}, "daily": [{"temp": {"min": 2, "max": 9}, "weather": [{"description": "light rain", "icon": "10d"}]}]}
    assert _fetch(monkeypatch, tmp_path, lambda *a, **k: Reply(json.dumps(body).encode())) is None
    assert json.loads((tmp_path / "weather.json").read_text())["today_summary"] == "Light Rain" and not lines
    # A folder that cannot be written to is a failure like any other.
    assert _fetch(monkeypatch, tmp_path / "gone", lambda *a, **k: Reply(json.dumps(body).encode()))
