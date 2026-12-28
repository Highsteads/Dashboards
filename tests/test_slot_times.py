#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_slot_times.py
# Description: savings_model.slot_epoch turns a half hour's local time into an
#              epoch, tens of thousands of times for one Money reply. It must
#              give the epochs it always gave, in this machine's own zone
#              whatever that is, and must not look the zone's rules up afresh
#              for each one (astimezone() on a plain time did).
# Author:      CliveS & Claude Opus 5.6
# Date:        28-12-2026
# Version:     1.0

import os
import time
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

import pytest
from conftest import load_plugin_module

ZONES = ("Europe/London", "America/New_York", "Australia/Lord_Howe", "Asia/Kolkata")


def slot_epoch():
    load_plugin_module()                    # puts Server Plugin on sys.path
    import savings_model
    return savings_model.slot_epoch


@pytest.fixture
def machine_in():
    """Puts this process in another zone, and back again."""
    before = os.environ.get("TZ")

    def move(zone):
        os.environ["TZ"] = zone
        time.tzset()
    yield move
    if before is None:
        os.environ.pop("TZ", None)
    else:
        os.environ["TZ"] = before
    time.tzset()


@pytest.mark.parametrize("zone", ZONES)
def test_every_half_hour_of_a_year_is_the_epoch_it_was(machine_in, zone):
    """Both clock changes are in it: the hour that is missing, and the hour that
    comes twice, in its first pass and its second."""
    machine_in(zone)
    f, at = slot_epoch(), datetime(2026, 1, 1)
    while at < datetime(2027, 1, 1):
        text = at.isoformat()
        assert f(text) == at.astimezone().timestamp() == at.replace(tzinfo=ZoneInfo(zone)).timestamp(), text
        for fold in (0, 1):                 # each pass, named by its offset
            real = at.replace(tzinfo=ZoneInfo(zone), fold=fold)
            assert f(real.isoformat()) == real.timestamp(), (text, fold)
        at += timedelta(minutes=30)


@pytest.mark.parametrize("zone, text, utc", [
    ("Europe/London", "2026-10-25T00:30:00", "2026-10-24T23:30:00"),
    ("Europe/London", "2026-10-25T01:30:00", "2026-10-25T00:30:00"),        # comes twice: the first
    ("Europe/London", "2026-10-25T02:00:00", "2026-10-25T02:00:00"),
    ("Europe/London", "2026-03-29T01:30:00", "2026-03-29T01:30:00"),        # never on a clock
    ("America/New_York", "2026-11-01T01:30:00", "2026-11-01T05:30:00"),     # comes twice: the first
    ("America/New_York", "2026-07-01T12:00:00", "2026-07-01T16:00:00"),
])
def test_the_clock_changes_worked_by_hand(machine_in, zone, text, utc):
    machine_in(zone)
    assert slot_epoch()(text) == datetime.fromisoformat(utc).replace(tzinfo=timezone.utc).timestamp()


def test_a_zone_that_is_given_wins_over_the_machines(machine_in):
    machine_in("America/New_York")
    assert slot_epoch()("2026-07-01T12:00:00", ZoneInfo("Europe/London")) == \
        datetime(2026, 7, 1, 11, tzinfo=timezone.utc).timestamp()


def test_the_zone_is_not_worked_out_afresh_for_each_time(monkeypatch):
    f = slot_epoch()
    import savings_model

    class NoLookUp(datetime):
        def astimezone(self, tz=None):
            raise AssertionError("astimezone() makes a new zone for every half hour")
    monkeypatch.setattr(savings_model, "datetime", NoLookUp)
    assert f("2026-07-01T12:00:00") == datetime(2026, 7, 1, 12).timestamp()
