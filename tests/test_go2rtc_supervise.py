#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_go2rtc_supervise.py
# Description: The go2rtc supervisor must keep trying after a FAILED restart.
#              Until 2.95.1 a supervised restart that failed to bind (the old
#              instance still held the port for a moment) left the process
#              handle None, and the next sweep read None as "never started —
#              no cameras" and returned. One unlucky restart switched
#              supervision off for good: every camera function dead until a
#              manual plugin restart, which is the exact failure the
#              supervisor was written to remove.
#              From 1.1 (F-136): one that dies soon after each start is not
#              started every half minute for ever. The short wait comes back
#              after ten good minutes, and the fifth short run in a row is one
#              plain error, shown on the Health page, with nothing after it.
# Author:      CliveS & Claude Fable 5.1; Claude Opus 5.6 (1.1)
# Date:        23-12-2026
# Version:     1.1

from conftest import bare_plugin, load_plugin_module


class _Proc:
    def __init__(self, rc=None, pid=4242):
        self._rc = rc
        self.pid = pid
        self.returncode = rc

    def poll(self):
        return self._rc


def _sup(monkeypatch, wanted, proc, t=1000.0):
    plugin = load_plugin_module()
    p = bare_plugin()
    p._go2rtc_proc = proc
    p._go2rtc_wanted = wanted
    starts = []
    p._start_go2rtc = lambda: starts.append(1)
    p._stamp_go2rtc_log = lambda *a, **k: None
    monkeypatch.setattr(plugin.time, "time", lambda: t)
    import cameras_mixin
    monkeypatch.setattr(cameras_mixin, "log", lambda *a, **k: None)
    return p, starts


def test_healthy_process_is_left_alone(monkeypatch):
    p, starts = _sup(monkeypatch, True, _Proc(rc=None))
    p._supervise_go2rtc()
    assert starts == []


def test_never_started_is_not_supervised(monkeypatch):
    p, starts = _sup(monkeypatch, False, None)
    p._supervise_go2rtc()
    assert starts == []


def test_exited_process_is_restarted(monkeypatch):
    p, starts = _sup(monkeypatch, True, _Proc(rc=1))
    p._supervise_go2rtc()
    assert starts == [1]


def test_failed_restart_is_retried_not_forgotten(monkeypatch):
    """The regression: wanted, handle None (a start failed) -> retry under
    backoff, never the 'never started' exit."""
    p, starts = _sup(monkeypatch, True, None)
    p._supervise_go2rtc()
    assert starts == [1], "a wanted-but-absent go2rtc must be restarted"


def test_backoff_holds_between_retries(monkeypatch):
    plugin = load_plugin_module()
    p, starts = _sup(monkeypatch, True, None, t=1000.0)
    p._supervise_go2rtc()                      # first retry at t=1000, backoff 30
    monkeypatch.setattr(plugin.time, "time", lambda: 1010.0)
    p._supervise_go2rtc()                      # inside the backoff window
    assert starts == [1]
    monkeypatch.setattr(plugin.time, "time", lambda: 1031.0)
    p._supervise_go2rtc()                      # window elapsed
    assert starts == [1, 1]


# ── one that does not stay up (F-136, 3.110.0) ─────────────────────────────

HOUR = 3600
FOREVER = 10 ** 9


class _Mortal:
    """A streamer that is up for `lives` seconds of the test's own clock."""

    def __init__(self, clock, lives):
        self.clock, self.until, self.pid, self.returncode = clock, clock[0] + lives, 4242, None

    def poll(self):
        self.returncode = None if self.clock[0] < self.until else 1
        return self.returncode


class _House:
    """The supervisor's sweep every 30 s, over a streamer that stays up as long
    after each start as `lives` says: one figure for each start, the last one
    for all the rest, None for a start that fails at once."""

    def __init__(self, monkeypatch, *lives):
        import cameras_mixin
        plugin = load_plugin_module()
        self.lives, self.clock, self.starts, self.lines = lives, [1000.0], [], []
        monkeypatch.setattr(plugin.time, "time", lambda: self.clock[0])
        monkeypatch.setattr(cameras_mixin, "log",
                            lambda m, level="INFO": self.lines.append((level, m)))
        self.p = p = bare_plugin()
        p.cameras, p._go2rtc_wanted = [{"name": "Gate"}], True
        p._go2rtc_log_path = lambda: "/made-up/go2rtc.log"
        p._start_go2rtc = self.start
        self.start()                       # the plugin's own start, at boot

    def start(self):
        lives = self.lives[min(len(self.starts), len(self.lives) - 1)]
        self.starts.append(self.clock[0])
        self.p._go2rtc_proc = None if lives is None else _Mortal(self.clock, lives)

    def run(self, seconds):
        for _ in range(int(seconds // 30)):
            self.clock[0] += 30
            self.p._supervise_go2rtc()
        return self

    def said(self, level):
        return [m for lvl, m in self.lines if lvl == level]

    def waits(self):
        return [round(b - a) for a, b in zip(self.starts, self.starts[1:])]

    def on_health(self):
        return self.p._service_health()["go2rtc_failing"]


def test_one_that_dies_after_each_start_is_left_longer_each_time(monkeypatch):
    house = _House(monkeypatch, 5).run(HOUR)
    assert house.waits() == [30, 30, 60, 120, 240, 480, 600, 600, 600, 600]    # 120 starts an hour before


def test_the_fifth_short_run_is_one_plain_error_and_then_the_log_is_quiet(monkeypatch):
    house = _House(monkeypatch, 5).run(240)
    assert len(house.starts) == 5 and not house.said("ERROR") and not house.on_health()
    house.run(240)
    assert len(house.said("ERROR")) == 1 and house.on_health()
    words = house.said("ERROR")[0]
    assert "keeps stopping" in words and "/made-up/go2rtc.log" in words and "\n" not in words
    before = list(house.lines)
    house.run(48 * HOUR)
    assert house.lines == before, "two days of tries, and not a line more"
    assert len(house.said("WARNING")) == 4 and len(house.starts) > 280, "it goes on trying"


def test_a_start_that_fails_at_once_is_a_short_run_too(monkeypatch):
    house = _House(monkeypatch, None).run(HOUR)
    assert house.waits() == [30, 30, 60, 120, 240, 480, 600, 600, 600, 600]
    assert len(house.said("ERROR")) == 1 and len(house.said("WARNING")) == 4 and house.on_health()


def test_nine_minutes_is_a_short_run_and_eleven_is_not(monkeypatch):
    short = _House(monkeypatch, 9 * 60).run(6 * HOUR)
    assert len(short.said("ERROR")) == 1 and short.on_health()
    long = _House(monkeypatch, 11 * 60).run(6 * HOUR)
    assert not long.said("ERROR") and not long.on_health()
    assert set(long.waits()) == {11 * 60}, "after a good run it is started again at the next look"
    assert len(long.said("WARNING")) == len(long.waits()), "and each stop is in the log"


def test_a_good_run_brings_the_short_wait_back_and_a_short_one_does_not(monkeypatch):
    house = _House(monkeypatch, 5, 5, 5, 5, 20 * 60, 5, 5, FOREVER).run(2 * HOUR)
    # four short runs, a good one, and then the waits start from the beginning
    assert house.waits() == [30, 30, 60, 120, 20 * 60, 30, 60]
    assert not house.said("ERROR"), "four, and then two: never five in a row"


def test_when_it_stays_up_the_log_says_so_once_and_health_is_clear(monkeypatch):
    house = _House(monkeypatch, *[5] * 6, FOREVER).run(960)
    assert house.p._go2rtc_proc.poll() is None and house.on_health(), "up, but not for long yet"
    assert not house.said("INFO")
    house.run(5 * 60)
    assert house.on_health()
    house.run(5 * 60 + 30)
    assert not house.on_health() and len(house.said("INFO")) == 1
    house.run(24 * HOUR)
    assert len(house.said("INFO")) == 1, "said once"


def test_the_next_trouble_after_that_is_told_from_the_beginning(monkeypatch):
    house = _House(monkeypatch, *[5] * 6, 20 * 60, 5).run(2 * HOUR)
    assert len(house.said("ERROR")) == 2 and house.on_health()


def test_one_crash_in_a_good_day_is_a_warning_and_no_more(monkeypatch):
    house = _House(monkeypatch, 5 * HOUR, FOREVER).run(24 * HOUR)
    assert house.waits() == [5 * HOUR]
    assert [lvl for lvl, _ in house.lines] == ["WARNING"] and not house.on_health()


def test_what_a_failed_start_says_grows_quieter(monkeypatch):
    """The one-second look after a start: an error the first time, a warning
    while it is being tried again, and once the log has the plain error a
    debug line."""
    house = _House(monkeypatch, 5)
    p = house.p
    monkeypatch.setattr(load_plugin_module().time, "sleep", lambda s: None)
    p._cam_pool_closed = False

    def looks():
        house.lines.clear()
        p._go2rtc_proc = _Proc(rc=1)
        assert p._go2rtc_settle_check() is False
        return [lvl for lvl, m in house.lines if "Exited immediately" in m]
    assert looks() == ["ERROR"]
    house.run(60)
    assert looks() == ["WARNING"]
    house.run(HOUR)
    p.logger.debug.reset_mock()
    assert looks() == []
    assert "Exited immediately" in p.logger.debug.call_args[0][0]


def test_the_setup_check_does_not_pass_one_that_keeps_stopping(monkeypatch):
    house = _House(monkeypatch, 5, 5, 5, 5, 5, FOREVER)
    p = house.p
    p._camera_state = p._public_dashboards_dir = p._config_js_path = p._stamp_path = lambda: ""
    p.api_url = p.api_key = p.cam_user = p.cam_pass = ""

    def verdict():
        return next(row for row in p._setup_checks() if row[0] == "go2rtc running")
    house.run(510)
    assert p._go2rtc_proc.poll() is None, "up at this moment"
    assert verdict()[1] is False and "keeps stopping" in verdict()[2]
    house.run(660)
    assert verdict()[1] is True and "keeps stopping" not in verdict()[2]
