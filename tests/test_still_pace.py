#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_still_pace.py
# Description: The camera stills keep to every CAMERA_POLL_SECONDS (3.122.1).
#              Each pass used to work out its own wait, so whatever a wait ran
#              over was added to the next picture: 2.45 s between stills,
#              measured on a quiet Mac on 01-01-2027, and 3 s on a busy one.
#              The loop runs here on a clock of its own, with waits that run
#              over as the real ones did.
# Author:      CliveS & Claude Opus 5.6
# Date:        01-01-2027
# Version:     1.0

import itertools
import threading
import types
from unittest.mock import MagicMock

import pytest

from conftest import bare_plugin, load_plugin_module

HOSTS = ["192.0.2.5", "192.0.2.6", "192.0.2.7"]


def _run(monkeypatch, over, work=(0.02,), passes=60, clock_jump=None, cameras=True, stall=(0.0,)):
    """Run the real loop for some passes. `over` is what each wait runs over
    by, `work` how long each pass takes, `stall` how long go2rtc takes to say how it is. Returns the times each camera was
    asked for a still, and the times the passes began."""
    plugin = load_plugin_module()
    import cameras_mixin
    now = {"mono": 1000.0, "wall": 1_800_000_000.0}

    def on(s):
        now["mono"] += s
        now["wall"] += s
    clock = types.SimpleNamespace(time=lambda: now["wall"], monotonic=lambda: now["mono"], sleep=on)
    monkeypatch.setattr(plugin, "time", clock)
    monkeypatch.setattr(cameras_mixin, "time", clock)
    p = bare_plugin()
    p.cam_user, p.cam_pass = "u", "p"
    p.cameras = [{"host": h, "name": h} for h in HOSTS]
    p._cameras_can_stream = lambda: cameras
    p._cam_state, p._cam_inflight, p._cam_inflight_lock = {}, set(), threading.Lock()
    p._cam_watch = lambda: {h: float("inf") for h in HOSTS}
    for name in ("_build_rooms_json", "_build_scenes_json", "_cleanup_setup_links", "_prune_change_ledger",
                 "_refresh_feature_flags", "_energy_tick", "_savings_tick", "_sample_this_mac", "_supervise_go2rtc",
                 "_write_streams_json", "_fetch_go2rtc_streams", "_activity"):
        setattr(p, name, MagicMock())
    stalls = itertools.cycle(stall)
    p._fetch_go2rtc_streams = lambda: on(next(stalls))
    p._build_rooms_json = lambda: begun.append(now["mono"]) if not cameras else None
    p._scripts_elsewhere = True
    p._note_ticker = lambda *a, **k: True
    asked, begun, works, overs = {h: [] for h in HOSTS}, [], itertools.cycle(work), itertools.cycle(over)

    class Pool:
        def submit(self, _fn, cam):
            asked[cam["host"]].append(now["mono"])
            p._cam_inflight.discard(cam["host"])
    p._snapshot_pool = lambda: Pool()
    real = p._poll_cameras_once

    waits = [0]

    def one_pass():
        begun.append(now["mono"])
        real()
        on(next(works))
    p._poll_cameras_once = one_pass

    def wait(s):
        assert s >= 0.0999, "the loop must always wait a little"
        waits[0] += 1
        if len(begun) >= passes or waits[0] >= 200:
            raise p.StopThread()
        on(s + next(overs))
        if clock_jump and len(begun) == 10:
            now["wall"] += clock_jump
    p.sleep = wait
    failed = []
    p.logger = MagicMock()
    monkeypatch.setattr(plugin, "log", lambda m, **k: failed.append(m))
    p.runConcurrentThread()
    assert not [m for m in failed if "failed" in m], "the pass itself must work, or this proves nothing"
    return asked, begun


# What one wait may run over by, and the next not at all.
UNEVEN = [(1.2, 0.1), (1.3, 0.1, 0.1, 0.1, 0.1), (0.0, 1.5, 0.3, 0.9, 0.0, 2.0, 0.6), (3.0, 0.0)]


def _gaps(ts):
    return [b - a for a, b in zip(ts, ts[1:])]


def _mean(ts):
    return (ts[-1] - ts[0]) / (len(ts) - 1)


@pytest.mark.parametrize("over", [(0.0,), (0.03,), (0.45,), (1.0,), (1.3,), (0.07, 0.8, 0.45, 0.3, 0.6)])
def test_a_still_comes_every_two_seconds_though_the_waits_run_over(monkeypatch, over):
    asked, begun = _run(monkeypatch, over, work=(0.02, 0.2, 0.05))
    for host in HOSTS:
        assert len(asked[host]) == len(begun), "a camera missed its turn"
        assert _mean(asked[host]) == pytest.approx(2.0, abs=0.03)


def test_after_a_long_pass_it_goes_on_from_there_and_does_not_hurry(monkeypatch):
    _, begun = _run(monkeypatch, (0.0,), work=(0.02,) * 9 + (7.0,), passes=30)
    gaps = _gaps(begun)
    assert gaps[9] == pytest.approx(7.1), "the next pass follows the long one"
    assert all(g == pytest.approx(2.0) for g in gaps[10:19]), "and no pass is made up"


@pytest.mark.parametrize("jump", [3600.0, 0.4, -0.4])
def test_a_clock_put_right_does_not_change_the_pace(monkeypatch, jump):
    _, begun = _run(monkeypatch, (0.1,), clock_jump=jump, passes=30)
    assert _mean(begun) == pytest.approx(2.0, abs=0.03)


@pytest.mark.parametrize("over", UNEVEN)
def test_no_camera_misses_its_turn_when_the_waits_are_uneven(monkeypatch, over):
    asked, begun = _run(monkeypatch, over)
    for host in HOSTS:
        assert len(asked[host]) == len(begun), "a camera missed its turn"
        assert max(_gaps(asked[host])) <= 2.0 + max(over) + 0.15
        assert min(_gaps(asked[host])) >= 0.599, "and none is asked twice in a moment"
        assert _mean(asked[host]) < 2.0 + sum(over) / len(over), "better than making nothing up"


def test_a_slow_answer_from_go2rtc_does_not_make_the_next_pass_look_too_soon(monkeypatch):
    """The pictures here are ready at once. One still being fetched is left alone, as it always was."""
    asked, begun = _run(monkeypatch, (0.1,), stall=(1.9, 0.0))
    assert all(len(asked[h]) == len(begun) for h in HOSTS)


@pytest.mark.parametrize("over", [(0.45,), (0.02, 0.1, 0.05), (0.9, 0.1, 0.5)])
def test_with_no_cameras_the_half_minute_jobs_run_at_every_pass(monkeypatch, over):
    """They run when MORE than 30 s have gone by, and a pass is every 30 s."""
    _, ran = _run(monkeypatch, over, cameras=False, passes=10 ** 6, clock_jump=None)
    assert len(ran) > 20
    assert max(_gaps(ran[1:])) < 31.5
