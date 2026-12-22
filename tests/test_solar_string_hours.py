#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_solar_string_hours.py
# Description: Contract tests for Plugin._string_hours_payload — the pure half
#              of the solarStringHours endpoint (v2.79.0). Hour-bucket rows of
#              mean watts become the 24-entry per-string kWh list: mean power
#              over an hour IS that hour's kWh at /1000, the CURRENT hour
#              scales by its elapsed fraction, and an hour with no row stays
#              None so the page falls back to site totals rather than
#              inventing a silent [0,0,0,0].
# Author:      CliveS & Claude Fable 5
# Date:        13-08-2026
# Version:     1.0

from conftest import bare_plugin


def payload(rows, now_hour, now_frac):
    """-> (strings, site). Rows are (hb, w1, w2, w3, w4, site_w)."""
    return bare_plugin()._string_hours_payload(rows, now_hour, now_frac)


def test_completed_hour_mean_watts_become_kwh():
    strings, site = payload([(13, 2228.0, 2687.0, 3890.0, 1775.0, 10327.0)], 15, 0.5)
    assert strings[13] == [2.228, 2.687, 3.89, 1.775]
    assert site[13] == 10.327


def test_current_hour_scales_by_elapsed_fraction():
    strings, site = payload([(15, 2000.0, 1000.0, 3000.0, 500.0, 6400.0)], 15, 0.5)
    assert strings[15] == [1.0, 0.5, 1.5, 0.25]
    assert site[15] == 3.2


def test_hours_without_rows_stay_none_never_zeroed():
    strings, site = payload([(13, 1000.0, 1000.0, 1000.0, 1000.0, 4000.0)], 15, 0.25)
    assert strings[12] is None and strings[14] is None
    assert site[12] is None and site[14] is None
    assert strings[13] is not None and site[13] is not None


def test_site_survives_when_the_strings_are_not_logged():
    """The days before per-string logging began: NULL string columns, a real
    site figure. The hour must still draw — as a plain whole-system bar."""
    strings, site = payload([(9, None, None, None, None, 3100.0)], 15, 1.0)
    assert strings[9] is None
    assert site[9] == 3.1


def test_a_partly_null_string_row_yields_site_only():
    strings, site = payload([(13, None, 2000.0, None, 1000.0, 3000.0)], 15, 1.0)
    assert strings[13] is None          # never a half-invented stack
    assert site[13] == 3.0


def test_out_of_range_and_future_buckets_are_skipped():
    strings, site = payload([(-1, 1, 1, 1, 1, 1), (24, 1, 1, 1, 1, 1),
                             (16, 9999.0, 9999.0, 9999.0, 9999.0, 9999.0),  # after "now"
                             ("junk", 1, 1, 1, 1, 1)], 15, 0.5)
    assert all(h is None for h in strings)
    assert all(h is None for h in site)


def test_past_day_has_no_current_hour_scaling():
    strings, site = payload([(23, 1200.0, 0.0, 0.0, 0.0, 1200.0)], None, 0.0)
    assert strings[23] == [1.2, 0.0, 0.0, 0.0]
    assert site[23] == 1.2


def test_hour_frac_is_the_one_place_elapsed_time_is_decided():
    p = bare_plugin()
    assert p._hour_frac(10, 15, 0.5) == 1.0      # a finished hour
    assert p._hour_frac(15, 15, 0.5) == 0.5      # the current one
    assert p._hour_frac(16, 15, 0.5) is None     # hasn't started
    assert p._hour_frac(23, None, 0.0) == 1.0    # not today: all whole


# ---- an hour's height is what the meter went up by (F-028) ----------------
# The arrays' watts are measured before the inverter's losses, and their mean
# flattered the day. The day counter sets the height, the arrays only share it.

FOUR = (100.0, 300.0, 400.0, 200.0)


def metered(means, counter, hours_run=24, clock=lambda h: h):
    return bare_plugin()._metered_hours(means, counter, hours_run, clock)


def night_and(extra):
    """Inverter rows for every hour 0-10, plus `extra` hours."""
    return {h: FOUR for h in list(range(11)) + list(extra)}


def test_hour_is_the_counter_step_shared_by_the_arrays():
    strings, site = metered(night_and([]), {8: 0.02, 9: 0.13, 10: 0.54}, 11)
    assert site[7] == 0.0
    assert site[8:11] == [0.02, 0.11, 0.41]
    assert strings[10] == [0.041, 0.123, 0.164, 0.082]
    assert site[11] is None and strings[11] is None      # not run yet


def test_a_gap_is_unknown_and_so_is_the_hour_that_covers_it():
    _, site = metered(night_and([12, 13]),
                      {8: 0.02, 9: 0.13, 10: 0.54, 12: 1.36, 13: 1.50}, 14)
    assert site[11] is None
    assert site[12] is None          # its step covers two hours
    assert site[13] == 0.14


def test_a_gap_with_nothing_made_over_it_stays_nought():
    means = {h: FOUR for h in (0, 2, 3)}
    _, site = metered(means, {0: 0.0}, 4)
    assert site[:4] == [0.0, None, 0.0, 0.0]


def test_an_unchanged_counter_is_nought_and_a_fall_is_unknown():
    _, site = metered(night_and([]), {8: 0.5, 10: 0.3}, 11)
    assert site[9] == 0.0
    assert site[10] is None


def test_an_hour_that_made_nothing_shares_nothing():
    strings, site = metered({0: (0.0, 0.0, 0.0, 0.0)}, {}, 1)
    assert site[0] == 0.0
    assert strings[0] == [0.0, 0.0, 0.0, 0.0]


def test_no_string_means_still_gives_the_height():
    means = {0: (None, None, None, None), 1: (0.0, 0.0, 0.0, 0.0)}
    # (made something while the arrays read nought: no honest share)
    strings, site = metered(means, {0: 0.2, 1: 0.5}, 2)
    assert site[:2] == [0.2, 0.3]
    assert strings[:2] == [None, None]


def test_the_two_hours_that_share_a_clock_hour_are_added():
    means = {h: FOUR for h in range(4)}
    strings, site = metered(means, {1: 0.1, 2: 0.4, 3: 1.0}, 4,
                            clock=lambda h: h if h < 2 else h - 1)
    assert site[:3] == [0.0, 0.4, 0.6]
    assert strings[1] == [0.04, 0.12, 0.16, 0.08]


# The whole reader, on a small SQL Logger table.
def _reader(tmp_path, rows, counter=True):
    import sqlite3
    import time as _t
    from datetime import datetime, timezone
    from types import SimpleNamespace
    import history_db

    path = tmp_path / "h.sqlite"
    conn = sqlite3.connect(str(path))
    cols = ["pvpowerwatts", "pv1watts", "pv2watts", "pv3watts", "pv4watts"]
    if counter:
        cols.append("pvdailykwh")
    conn.execute('CREATE TABLE device_history_5 (id INTEGER PRIMARY KEY, ts TEXT, '
                 + ", ".join(f'"{c}" REAL' for c in cols) + ")")
    midnight = _t.mktime(datetime(2026, 6, 10).timetuple())
    for minute, values in rows:
        ts = datetime.fromtimestamp(midnight + minute * 60, timezone.utc)
        names = ", ".join(f'"{c}"' for c in values)
        conn.execute(f'INSERT INTO device_history_5 (ts, {names}) VALUES (?'
                     + ", ?" * len(values) + ")",
                     (ts.strftime("%Y-%m-%d %H:%M:%S"), *values.values()))
    conn.commit()
    conn.close()
    p = bare_plugin()
    hist = history_db.HistoryDB(sqlite_path=str(path))
    p._history = lambda: hist
    p._sigen_inverter = lambda: SimpleNamespace(id=5)
    return p._solar_string_hours("2026-06-10")


def _array_rows():
    """Every hour has a row; in hour 9 the arrays change once while the plant
    figure does not, which must still count in their shares."""
    rows = [(h * 60 + 1, {"pvpowerwatts": 0.0, "pv1watts": 0.0}) for h in range(9)]
    rows += [
        (540, {"pvpowerwatts": 500.0, "pv1watts": 300.0, "pv2watts": 100.0,
               "pv3watts": 0.0, "pv4watts": 0.0, "pvdailykwh": 0.1}),
        (570, {"pv1watts": 100.0, "pv2watts": 300.0, "pv3watts": 0.0,
               "pv4watts": 0.0}),
        (590, {"pvdailykwh": 0.5}),
    ]
    return rows


def test_reader_takes_the_height_from_the_meter(tmp_path):
    out = _reader(tmp_path, _array_rows())
    assert out["site"][9] == 0.5
    assert out["hours"][9] == [0.25, 0.25, 0.0, 0.0]
    assert out["site"][8] == 0.0
    assert out["site"][10] is None          # no row at all


def test_reader_without_a_meter_column_is_as_it_was(tmp_path):
    rows = [(m, {k: v for k, v in r.items() if k != "pvdailykwh"})
            for m, r in _array_rows() if set(r) != {"pvdailykwh"}]
    out = _reader(tmp_path, rows, counter=False)
    assert out["site"][9] == 0.5            # mean watts of the plant figure
    assert out["hours"][9] == [0.3, 0.1, 0.0, 0.0]
