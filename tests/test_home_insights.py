#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_home_insights.py
# Description: Contract tests for the Home Insights evaluators (v2.42.0) — the
#              pure anomaly-vs-own-norm functions behind the hub Insights card:
#              battery trend projection, quiet-sensor detection (against this
#              time of day on the days before), room-temperature deviation,
#              on-longer-than-usual, and the per-day ON-minutes splitter.
# Author:      CliveS & Claude Fable 5
# Date:        23-12-2026
# Version:     1.1 (what is counted as checked; the rooms are in test_room_air.py)

from datetime import datetime, timedelta

import pytest
from conftest import bare_plugin


@pytest.fixture(scope="module")
def P():
    return bare_plugin()


# ── battery trend ────────────────────────────────────────────────────────────

NOW = datetime(2026, 3, 30, 14, 0).timestamp()


def _readings(*pairs):
    """(days_ago, pct) -> (epoch, pct), at noon on that day."""
    return [(datetime(2026, 3, 30, 12, 0).timestamp() - d * 86400, p) for d, p in pairs]


def test_battery_days_left_is_counted_from_the_day_the_fall_began(P):
    r = _readings((13, 100), (5, 99), (4, 95), (3, 88), (2, 79), (1, 74), (0, 69))
    t = P._battery_trend(r, NOW)
    assert str(t["began"]) == "2026-03-25" and t["days_left"] == 11
    ins = P._insight_battery_trend("Hall Sensor", 7, r, NOW, r[-1][1])
    assert ins["kind"] == "battery" and ins["level"] == "warn"
    assert ins["detail"] == "99% on 25 March, 69% now. About 11 days left at this rate."


def test_now_is_what_the_device_reads_and_the_days_use_the_middles(P):
    r = _readings((13, 100), (5, 99), (4, 95), (3, 88), (2, 79), (1, 74), (0, 69))
    ins = P._insight_battery_trend("Window", 7, r, NOW, 74)
    assert ins["detail"] == "99% on 25 March, 74% now. About 11 days left at this rate."
    # Back up to where the fall began: nothing to say about a fall.
    assert P._insight_battery_trend("Window", 7, r, NOW, 99) is None


def test_battery_that_moves_in_steps_gets_no_days(P):
    r = _readings((10, 50), (9, 20), (8, 50), (7, 50), (4, 20), (2, 50), (0, 20))
    assert P._insight_battery_trend("Valve", 7, r, NOW, r[-1][1]) is None


def test_one_big_step_gets_no_days(P):
    r = _readings((12, 100), (9, 100), (2, 80), (0, 80))
    assert P._battery_trend(r, NOW) is None


def test_a_step_from_a_reading_older_than_the_window_gets_no_days(P):
    at = lambda *a: datetime(*a).timestamp()
    r = [(at(2026, 11, 1, 12), 100), (at(2026, 12, 8, 21), 50)]
    for day in range(10, 15):
        assert P._battery_trend(r, at(2026, 12, day, 12)) is None
    # Three months at full, then one drop, as a valve really did it.
    r = [(at(2026, 9, 12, 16, 31), 100), (at(2026, 12, 8, 21, 32), 50)]
    for day in range(10, 15):
        assert P._battery_trend(r, at(2026, 12, day, 12)) is None


def test_a_new_battery_this_week_is_not_compared_with_the_old_one(P):
    r = _readings((12, 40), (3, 100), (2, 96), (1, 92), (0, 88))
    assert P._battery_trend(r, NOW)["days_left"] == 22


def test_battery_fall_of_under_three_days_gets_no_days(P):
    r = _readings((12, 100), (2, 100), (1, 92), (0, 84))
    assert P._battery_trend(r, NOW) is None


def test_a_new_battery_starts_the_count_again(P):
    r = _readings((20, 40), (12, 40), (11, 100), (6, 96), (4, 92), (2, 88), (0, 84))
    t = P._battery_trend(r, NOW)
    assert t["began_pct"] == 100 and str(t["began"]) == "2026-03-23"
    assert t["days_left"] == 36


def test_battery_slow_fall_is_ignored(P):
    r = _readings((10, 90), (7, 88), (4, 85), (0, 80))
    assert P._insight_battery_trend("X", 1, r, NOW, r[-1][1]) is None


def test_battery_far_from_empty_is_a_note_and_one_day_is_singular(P):
    r = _readings((8, 100), (6, 96), (4, 92), (2, 89), (0, 85))
    assert P._insight_battery_trend("X", 1, r, NOW, r[-1][1])["level"] == "note"
    r = _readings((4, 41), (3, 31), (2, 24), (1, 17), (0, 9))
    assert "About 1 day left" in P._insight_battery_trend("X", 1, r, NOW, r[-1][1])["detail"]


def test_under_a_days_fall_left_is_not_about_nought_days(P):
    r = _readings((6, 49), (5, 41), (4, 33), (3, 25), (2, 17), (1, 9), (0, 1))
    ins = P._insight_battery_trend("Valve", 7, r, NOW, 1)
    assert ins["detail"].endswith("1% now. Less than a day left at this rate.")


def test_a_quiet_day_holds_the_value_before_it(P):
    r = _readings((30, 100), (6, 92), (5, 87), (1, 80))
    t = P._battery_trend(r, NOW)
    assert str(t["began"]) == "2026-03-23" and t["now_pct"] == 80


def test_no_history_says_nothing(P):
    assert P._insight_battery_trend("X", 1, [], NOW, 50) is None


def _batteries_with(tmp_path, monkeypatch, **readings):
    """A Home Insights run over batteries alone: {name: [(days ago, pct)], oldest first}."""
    import json
    import sqlite3
    import time
    from datetime import timezone
    from types import SimpleNamespace
    import history_db
    import insights_mixin
    path = str(tmp_path / "h.sqlite")
    db = sqlite3.connect(path)
    devs = []
    for i, (name, rows) in enumerate(readings.items(), 5):
        db.execute(f'CREATE TABLE device_history_{i} (id INTEGER PRIMARY KEY, ts TIMESTAMP, "batterylevel" INTEGER)')
        for days, pct in rows:
            ts = datetime.fromtimestamp(time.time() - days * 86400 - 60, timezone.utc)
            db.execute(f'INSERT INTO device_history_{i} (ts, "batterylevel") VALUES (?, ?)',
                       (ts.strftime("%Y-%m-%d %H:%M:%S"), pct))
        devs.append(SimpleNamespace(id=i, name=name, enabled=True, errorState="",
                                    batteryLevel=74, states={}, pluginId="x"))
    db.commit()
    db.close()

    class _Devices(list):
        def __getitem__(self, i):
            return next(d for d in self if d.id == i)
    monkeypatch.setattr(insights_mixin.indigo, "devices", _Devices(devs))
    (tmp_path / "rooms.json").write_text(json.dumps({"rooms": {}}))
    plug = bare_plugin()
    plug._history = lambda: history_db.HistoryDB(sqlite_path=path)
    plug._public_dashboards_dir = lambda: str(tmp_path)
    return plug._home_insights()


def test_the_home_list_reads_the_battery_history(P, monkeypatch, tmp_path):
    out = _batteries_with(tmp_path, monkeypatch, Window=[
        (12, 100), (5, 99), (4, 95), (3, 88), (2, 79), (1, 74), (0, 69)])
    assert out["checked"]["batteries"] == 1
    assert [i["kind"] for i in out["insights"]] == ["battery"]
    assert ", 74% now." in out["insights"][0]["detail"]


def test_only_batteries_that_could_be_judged_are_counted(P, monkeypatch, tmp_path):
    out = _batteries_with(tmp_path, monkeypatch, Nothing=[], New=[(2, 100), (0, 90)], Steps=[(9, 50), (4, 20), (0, 20)],
                          Steady=[(20, 80)], Renewed=[(20, 80), (3, 30), (1, 100)], Slow=[(12, 90), (4, 85), (0, 80)])
    assert out["checked"]["batteries"] == 2 and out["insights"] == []          # Steady and Slow


# ── quiet sensor ─────────────────────────────────────────────────────────────

def test_a_sensor_that_has_always_noticed_something_by_now_warns(P):
    ins = P._insight_quiet_sensor("Kitchen PIR", 3, 0, [9, 7, 8, 8, 6])
    assert ins["kind"] == "quiet" and ins["level"] == "warn" and ins["deviceId"] == 3
    assert ins["detail"] == ("Nothing new today. By this time it has usually noticed something "
                             "about 8 times. It may be stuck or offline.")


def test_a_drive_that_sleeps_at_night_is_not_called_broken_in_the_morning(P):
    # Busy by day, and on most mornings nothing by now.
    assert P._insight_quiet_sensor("Drive", 3, 0, [0, 0, 1, 0, 0, 2]) is None
    # One quiet morning among busy ones is enough to say nothing.
    assert P._insight_quiet_sensor("Drive", 3, 0, [20, 20, 0, 20, 20, 20]) is None


def test_a_sensor_that_has_noticed_something_today_is_fine(P):
    assert P._insight_quiet_sensor("X", 3, 1, [9, 7, 8, 8, 6]) is None


def test_rarely_active_sensor_never_flags(P):
    assert P._insight_quiet_sensor("X", 3, 0, [1, 3, 2, 1, 2]) is None
    assert P._insight_quiet_sensor("X", 3, 0, [6, 6, 6, 6, 5]) is None      # 5.8, just under six
    assert P._insight_quiet_sensor("X", 3, 0, [6, 6, 6, 6, 6]) is not None


def _at(*a):
    return datetime(*a).timestamp()


def test_a_detection_counts_once_and_only_up_to_this_time_of_day(P):
    rows = [(_at(2026, 3, 9, 8, 0), 1), (_at(2026, 3, 9, 8, 1), 0),       # three days back: too old
            (_at(2026, 3, 10, 9, 0), 1), (_at(2026, 3, 10, 9, 0), 1),     # written twice
            (_at(2026, 3, 10, 9, 1), 0),
            (_at(2026, 3, 10, 12, 1), 1), (_at(2026, 3, 10, 12, 2), 0),   # later than noon
            (_at(2026, 3, 11, 12, 0), 1), (_at(2026, 3, 11, 12, 5), 0),   # noon itself
            (_at(2026, 3, 11, 23, 0), 1), (_at(2026, 3, 12, 0, 10), 0),   # held over midnight
            (_at(2026, 3, 12, 7, 0), "true"), (_at(2026, 3, 12, 7, 1), "false")]
    assert P._noticed_by_now(rows, _at(2026, 3, 12, 12, 0), 2) == (1, [1, 1])
    # The change back to off, today, is not something noticed today.
    assert P._noticed_by_now(rows[:-2], _at(2026, 3, 12, 12, 0), 2) == (0, [1, 1])


def test_the_day_the_clocks_change_is_compared_by_the_clock(P, monkeypatch):
    import time
    monkeypatch.setenv("TZ", "Europe/London")
    time.tzset()
    try:
        # 9:00 on the day before the clocks go back, against 8:30 the day after.
        rows = [(_at(2026, 10, 24, 9, 0), 1), (_at(2026, 10, 24, 9, 1), 0),
                (_at(2026, 10, 25, 8, 15), 1), (_at(2026, 10, 25, 8, 16), 0)]
        assert P._noticed_by_now(rows, _at(2026, 10, 26, 8, 30), 2) == (0, [1, 0])
    finally:
        monkeypatch.undo()
        time.tzset()


# ── room temperature ─────────────────────────────────────────────────────────

def test_room_much_colder_warns(P):
    ins = P._insight_room_temp("Living Room", temp_now=15.0, usual=19.5, samples=40)
    assert ins["level"] == "warn" and "colder" in ins["title"]


def test_room_slightly_warmer_notes(P):
    ins = P._insight_room_temp("Kitchen", temp_now=24.2, usual=21.5, samples=40)
    assert ins["level"] == "note" and "warmer" in ins["title"]


def test_room_within_norm_is_none(P):
    assert P._insight_room_temp("Hall", 20.0, 21.0, 40) is None


def test_room_too_few_samples_is_none(P):
    assert P._insight_room_temp("Hall", 15.0, 20.0, samples=5) is None


# ── on longer than usual ─────────────────────────────────────────────────────

def test_light_on_triple_norm_warns(P):
    ins = P._insight_on_too_long("Garage Light", 9, on_min_today=400.0,
                                 daily_avg_min=60.0)
    assert ins["kind"] == "onlong" and ins["level"] == "warn"


def test_light_double_norm_notes(P):
    ins = P._insight_on_too_long("Hall Lamp", 9, on_min_today=260.0,
                                 daily_avg_min=120.0)
    assert ins["level"] == "note"


def test_small_absolute_extra_is_ignored(P):
    # 10 min vs a 2-min norm is 5x but trivially small — the +90 guard holds.
    assert P._insight_on_too_long("X", 9, 10.0, 2.0) is None


def test_below_ratio_is_ignored(P):
    # +100 min but under 2x its (large) norm — normal heavy day.
    assert P._insight_on_too_long("X", 9, 700.0, 600.0) is None


def test_usually_off_device_on_for_hours_flags(P):
    ins = P._insight_on_too_long("Immersion", 9, on_min_today=200.0,
                                 daily_avg_min=0.0)
    assert ins is not None and ins["level"] == "warn"


# ── per-day ON-minutes splitter ──────────────────────────────────────────────

def test_active_minutes_simple_days(P):
    # Day 0: on 60-120 (60 min). Day 1: on 1500-1560 (60 min).
    rows = [(60.0, "true"), (120.0, "false"), (1500.0, "on"), (1560.0, "off")]
    assert P._active_minutes_per_day(0, rows, 2) == [60.0, 60.0]


def test_active_minutes_span_crosses_midnight(P):
    # On at 1380 (23:00 day 0), off at 1560 (02:00 day 1): 60 + 120.
    rows = [(1380.0, "1"), (1560.0, "0")]
    assert P._active_minutes_per_day(0, rows, 2) == [60.0, 120.0]


def test_active_minutes_carry_in_and_still_on(P):
    # Carry-in ON, off at 30; on again at 2820 and never off (2-day window).
    rows = [(30.0, "false"), (2820.0, "true")]
    assert P._active_minutes_per_day(1, rows, 2) == [30.0, 60.0]


def test_active_minutes_no_rows(P):
    assert P._active_minutes_per_day(0, [], 3) == [0.0, 0.0, 0.0]
    assert P._active_minutes_per_day(1, [], 2) == [1440.0, 1440.0]


# ── PK binary search (_rowid_for_ts) ─────────────────────────────────────────
# The load-bearing guard: every history read must be PK-ranged because the
# SQL Logger DB has no ts index and journal_mode=delete — a ts-filtered scan
# holds a read lock long enough to block the logger's writes (wedged IWS for
# ~3 min when first shipped without this).

import sqlite3


@pytest.fixture()
def gap_table(tmp_path):
    """A history table with GAPS in the rowids (deletes/prunes do this):
    ids 10,20,30,40,50 at hours 01:00..05:00."""
    conn = sqlite3.connect(str(tmp_path / "h.sqlite"))
    conn.execute("CREATE TABLE device_history_1 (id INTEGER PRIMARY KEY, ts TEXT, v TEXT)")
    for i, hr in [(10, 1), (20, 2), (30, 3), (40, 4), (50, 5)]:
        conn.execute("INSERT INTO device_history_1 (id, ts, v) VALUES (?, ?, ?)",
                     (i, f"2026-07-10 0{hr}:00:00", "x"))
    conn.commit()
    yield conn
    conn.close()


def test_rowid_exact_hit(P, gap_table):
    b = P._rowid_for_ts(gap_table, "device_history_1", "2026-07-10 03:00:00")
    rows = [r[0] for r in gap_table.execute(
        "SELECT id FROM device_history_1 WHERE id >= ?", (b,))]
    assert rows == [30, 40, 50]


def test_rowid_between_rows_is_a_valid_range_bound(P, gap_table):
    # Target between the 02:00 and 03:00 rows: whatever id comes back, the
    # range semantics must hold — id >= b selects exactly ts >= target.
    b = P._rowid_for_ts(gap_table, "device_history_1", "2026-07-10 02:30:00")
    rows = [r[0] for r in gap_table.execute(
        "SELECT id FROM device_history_1 WHERE id >= ?", (b,))]
    assert rows == [30, 40, 50]
    before = [r[0] for r in gap_table.execute(
        "SELECT id FROM device_history_1 WHERE id < ?", (b,))]
    assert before == [10, 20]


def test_rowid_before_all_rows(P, gap_table):
    b = P._rowid_for_ts(gap_table, "device_history_1", "2026-07-09 00:00:00")
    assert b == 10


def test_rowid_after_all_rows(P, gap_table):
    b = P._rowid_for_ts(gap_table, "device_history_1", "2026-07-11 00:00:00")
    rows = gap_table.execute(
        "SELECT count(*) FROM device_history_1 WHERE id >= ?", (b,)).fetchone()[0]
    assert rows == 0


def test_rowid_empty_table(P, tmp_path):
    conn = sqlite3.connect(str(tmp_path / "e.sqlite"))
    conn.execute("CREATE TABLE device_history_2 (id INTEGER PRIMARY KEY, ts TEXT)")
    assert P._rowid_for_ts(conn, "device_history_2", "2026-07-10 00:00:00") is None
    conn.close()


# ── days before the device existed ───────────────────────────────────────────

def test_whole_days_since_the_first_record(P):
    today = datetime(2026, 3, 30).date()
    at = lambda *a: datetime(*a).timestamp()
    assert P._whole_days_since(at(2026, 3, 27, 12), today, 7) is None      # 2 days
    assert P._whole_days_since(at(2026, 3, 24, 9), today, 14) == 5
    assert P._whole_days_since(at(2026, 3, 24, 0), today, 14) == 6
    assert P._whole_days_since(at(2026, 3, 25, 9), today, 14) is None      # 4 days
    assert P._whole_days_since(at(2026, 1, 1), today, 7) == 7
    assert P._whole_days_since(None, today, 7) is None


def test_no_norm_means_no_line(P):
    assert P._insight_on_too_long("X", 9, 1080.0, None) is None
    assert P._insight_quiet_sensor("X", 3, 0, []) is None


def _reply_with(tmp_path, monkeypatch, rows_by_dev, rooms):
    """A Home Insights run over a tiny SQL Logger. rows_by_dev: {id: [(datetime, on)]}."""
    import json
    import sqlite3
    from datetime import timezone
    from types import SimpleNamespace
    import history_db
    import insights_mixin
    path = str(tmp_path / "h.sqlite")
    db = sqlite3.connect(path)
    devs = []
    for dev_id, rows in rows_by_dev.items():
        db.execute(f'CREATE TABLE device_history_{dev_id} (id INTEGER PRIMARY KEY, ts TIMESTAMP, "onoffstate" INTEGER)')
        for when, on in sorted(rows):
            ts = datetime.fromtimestamp(when.timestamp(), timezone.utc)
            db.execute(f'INSERT INTO device_history_{dev_id} (ts, "onoffstate") VALUES (?, ?)',
                       (ts.strftime("%Y-%m-%d %H:%M:%S"), on))
        devs.append(SimpleNamespace(id=dev_id, name=f"Dev {dev_id}", enabled=True, errorState="",
                                    batteryLevel=None, states={}, pluginId="x", onState=True))
    db.commit()
    db.close()

    class _Devices(list):
        def __getitem__(self, i):
            return next(d for d in self if d.id == i)
    monkeypatch.setattr(insights_mixin.indigo, "devices", _Devices(devs))
    (tmp_path / "rooms.json").write_text(json.dumps({"rooms": rooms}))
    plug = bare_plugin()
    plug._history = lambda: history_db.HistoryDB(sqlite_path=path)
    plug._public_dashboards_dir = lambda: str(tmp_path)
    plug._device_name = lambda i: f"Dev {i}"
    return plug._home_insights()


def _history_with(*a):
    return _reply_with(*a)["insights"]


def _days_back(n, hour=0, minute=0):
    now = datetime.now()
    return datetime(now.year, now.month, now.day, hour, minute) - timedelta(days=n)


def test_a_plug_three_days_old_is_not_on_longer_than_usual(P, monkeypatch, tmp_path):
    # On since it was first recorded: against seven days that looked unusual.
    monkeypatch.setattr(_mixin(), "_INS_ON_MIN_EXTRA", -1e9)
    monkeypatch.setattr(_mixin(), "_INS_ON_RATIO", 0.0)
    rooms = {"r": {"lights": [5]}}
    assert _history_with(tmp_path, monkeypatch, {5: [(_days_back(3, 12), 1)]}, rooms) == []


def test_an_older_plugs_norm_uses_only_its_newest_whole_days(P, monkeypatch, tmp_path):
    # First recorded six days back at noon: five whole days, two hours on each.
    monkeypatch.setattr(_mixin(), "_INS_ON_MIN_EXTRA", -1e9)
    monkeypatch.setattr(_mixin(), "_INS_ON_RATIO", 0.0)
    rows = [(_days_back(6, 12), 0)]
    for d in range(1, 6):
        rows += [(_days_back(d, 1), 1), (_days_back(d, 3), 0)]
    rows.append((_days_back(0, 0), 1))
    out = _history_with(tmp_path, monkeypatch, {5: rows}, {"r": {"lights": [5]}})
    assert [i["kind"] for i in out] == ["onlong"]
    assert out[0]["detail"].endswith("its daily norm is 2.0h.")


def _clock(monkeypatch, *a):
    """The time of day the list is worked out at."""
    import time
    monkeypatch.setattr(time, "time", lambda: datetime(*a).timestamp())


def _noticed(day, *hours):
    """Rows of a sensor that notices something at these hours, for ten minutes."""
    return [r for h in hours for r in ((datetime(*day, h), 1), (datetime(*day, h, 10), 0))]


def test_a_new_sensors_usual_day_starts_at_its_first_record(P, monkeypatch, tmp_path):
    # Seven whole days of 30 by noon: over fourteen days that would read 15.
    _clock(monkeypatch, 2026, 3, 20, 12, 0)
    rows = [(datetime(2026, 3, d, 6, m), m % 2) for d in range(12, 20) for m in range(60)]
    out = _history_with(tmp_path, monkeypatch, {6: rows}, {"r": {"motion": [6]}})
    assert [i["kind"] for i in out] == ["quiet"]
    assert "about 30 times" in out[0]["detail"]


def test_a_sensor_under_five_days_old_is_not_judged(P, monkeypatch, tmp_path):
    _clock(monkeypatch, 2026, 3, 20, 12, 0)
    new = [(datetime(2026, 3, d, 6, m), m % 2) for d in range(16, 20) for m in range(60)]
    old = [(datetime(2026, 3, d, 6, m), m % 2) for d in range(12, 20) for m in range(60)]
    out = _history_with(tmp_path, monkeypatch, {6: new, 7: old}, {"r": {"motion": [6, 7]}})
    assert [i["deviceId"] for i in out] == [7]                         # and the next one still is


def test_only_what_has_a_usual_to_compare_with_is_counted(P, monkeypatch, tmp_path):
    # Home says "the usual behaviour of 1 device, 1 sensor": the new ones, and
    # one never recorded, were looked at and not judged.
    _clock(monkeypatch, 2026, 3, 20, 12, 0)
    new, old = [(datetime(2026, 3, 17), 0)], [(datetime(2026, 3, 1), 0)]
    rows = {4: [], 5: new, 6: old, 7: new, 8: old}
    out = _reply_with(tmp_path, monkeypatch, rows, {"r": {"motion": [4, 5, 6], "lights": [4, 7, 8]}})
    assert out["checked"] == {"batteries": 0, "sensors": 1, "rooms": 0, "devices": 1}


def test_the_drive_through_a_day(P, monkeypatch, tmp_path):
    # Eight times a day between nine and five, and once at two one night.
    rows = _noticed((2026, 3, 11), 2)
    for d in range(4, 20):
        rows += _noticed((2026, 3, d), 9, 10, 11, 12, 13, 14, 15, 16)
    rooms = {"r": {"motion": [6]}}
    said = {}
    for hour in (4, 7, 10, 13, 17):
        _clock(monkeypatch, 2026, 3, 20, hour, 20)
        (tmp_path / str(hour)).mkdir()
        said[hour] = [i["detail"] for i in _history_with(tmp_path / str(hour), monkeypatch, {6: rows}, rooms)]
    assert said[4] == said[7] == said[10] == said[13] == []            # five by 1:20pm: too few to judge
    assert len(said[17]) == 1 and "about 8 times" in said[17][0]
    _clock(monkeypatch, 2026, 3, 20, 17, 20)
    (tmp_path / "one").mkdir()
    assert _history_with(tmp_path / "one", monkeypatch, {6: rows + _noticed((2026, 3, 20), 9)}, rooms) == []


def _mixin():
    import insights_mixin
    return insights_mixin.InsightsMixin
