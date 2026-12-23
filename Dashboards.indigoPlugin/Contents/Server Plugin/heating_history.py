#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    heating_history.py
# Description: Bounded, sparse heating history and recorded controller decisions.
# Author:      CliveS & Codex GPT-6, Claude Opus 5.6
# Date:        23-12-2026
# Version:     1.1

import math
import os
import re
from datetime import datetime, timedelta, timezone

FIELDS = ('temperatureinput1', 'temperature', 'setpointheat', 'hvacheaterison',
          'temperatureseenepoch', 'gatewaystatus', 'setpointsource', 'hvacoperationmode')
FLAGS = ('hvacheaterison', 'hvacoperationmode')
ROW_LIMIT = 30000
GAP_SECONDS = 10800


def _present(states, name):
    """The device's own figure for a column now, as the history has it, or None."""
    raw = states.get(name)
    if name in FLAGS and str(raw).lower() in ('true', 'false'):
        return int(str(raw).lower() == 'true')
    try:
        value = float(raw)
    except (TypeError, ValueError):
        return None
    if not math.isfinite(value):
        return None
    if name == 'hvacoperationmode':
        return int(value != 0)
    return value if name not in FLAGS or value in (0, 1) else None


def _to_the_last(rows, states, end):
    """Whether the device was recorded for as long as it was heard from. One that does
    not say when that was may have nothing new for half a day (a floor that is off)."""
    times = [int(row[0]) for row in rows if row[0] is not None]
    try:
        heard = float(states.get('temperatureseenepoch') or 0)
    except (TypeError, ValueError):
        heard = 0
    return bool(times) and max(times) >= (min(heard, end) - GAP_SECONDS if heard > 0 else end - 86400)


def read_history(owner, hist, conn, device_id, columns, hours, now=None, states=None):
    """No averaging of targets or booleans. Read only a bounded PK interval.

    Seven preceding days seed sparse states; missing seeds stay unknown. Row
    limits are explicit, not a silent claim to have covered the whole period.

    states: what the device has now, its names in lower case. A radiator that has
    not been touched for a week has no row for its setting or its heating in all of
    that time, because only changes are kept, and its page said that neither was
    known. When the device was being recorded all along (it has rows here, older
    ones, and one as late as it was last heard from), no change means that it stood
    then as it stands now. With SQL Logger stopped two days ago, a radiator set to
    21 since was given that for the whole week.
    """
    end = int(now if now is not None else datetime.now(timezone.utc).timestamp())
    start = end - int(min(168, hours) * 3600)
    floor = start - 7 * 86400
    table_name = f'device_history_{device_id}'
    table = hist.quote(table_name)
    fields = [name for name in FIELDS if name in columns]
    if not fields:
        raise ValueError('No heating or temperature readings have been recorded for this device')
    def stamp(epoch):
        return datetime.fromtimestamp(epoch, timezone.utc).strftime('%Y-%m-%d %H:%M:%S')
    # Fail closed on an unsuccessful PK probe; never fall back to a table scan.
    lo = owner._rowid_for_ts(conn, table_name, stamp(floor))
    hi = owner._rowid_for_ts(conn, table_name, stamp(end + 1))
    if lo is None or hi is None:
        return {'ok': True, 'start': start, 'end': end, 'series': {}, 'truncated': False,
                'gapSeconds': GAP_SECONDS, 'deviceId': device_id}
    selected = ', '.join(hist.quote(name) for name in fields)
    rows = conn.execute(f'SELECT {hist.epoch()}, {selected} FROM {table} '
                        'WHERE id >= ? AND id < ? ORDER BY id DESC LIMIT ?',
                        (lo, hi, ROW_LIMIT + 1))
    truncated = len(rows) > ROW_LIMIT
    rows = list(reversed(rows[:ROW_LIMIT]))
    series = {name: [] for name in fields}
    seeds = {}
    for row in rows:
        if row[0] is None:
            continue
        t = int(row[0])
        if not floor <= t <= end:
            continue
        for name, raw in zip(fields, row[1:]):
            if raw is None:  # SQL Logger writes only changes.
                continue
            value = raw
            if name not in ('gatewaystatus', 'setpointsource'):
                try:
                    if name in FLAGS and str(raw).lower() in ('true', 'false', 't', 'f'):
                        value = int(str(raw).lower() in ('true', 't'))
                    else:
                        value = float(raw)
                    if not math.isfinite(value):
                        value = None
                    if name == 'hvacheaterison' and value not in (0, 1):
                        value = None
                    if name == 'hvacoperationmode' and value is not None:
                        value = int(value != 0)      # off, or one of the ways of being on
                except (ValueError, TypeError):
                    value = None
            point = {'t': t, 'v': value}
            if t < start:
                seeds[name] = point
            else:
                series[name].append(point)
    for name, seed in seeds.items():
        series[name].insert(0, seed)
    # What one that is off, or was switched on and off, is set to is left alone: it warms nothing.
    still = [n for n in FLAGS + ('setpointheat',) if n in series and not series[n]]
    if still and states and not truncated and _to_the_last(rows, states, end) \
            and conn.execute(f'SELECT id FROM {table} WHERE id < ? ORDER BY id DESC LIMIT 1', (lo,)):
        # One that says whether it heats is no switch: "on" is only that it may.
        if _present(states, 'hvacheaterison') is not None and _present(states, 'hvacoperationmode'):
            still = [n for n in still if n != 'hvacoperationmode']
        if _present(states, 'hvacoperationmode') == 0 or len(series.get('hvacoperationmode', [])) > 1:
            still = [n for n in still if n == 'hvacoperationmode']
        for name in still:
            value = _present(states, name)
            if value is not None:
                series[name].append({'t': start, 'v': value})
    return {'ok': True, 'deviceId': device_id, 'start': start, 'end': end,
            'series': series, 'truncated': truncated, 'gapSeconds': GAP_SECONDS}


def _same(name):
    """A room's name as both spell it: the controller writes "Hall Bedroom", and the
    radiator system may have it as "Hall-Bedroom", whose page then gave no reasons."""
    return re.sub(r'[\s_-]+', ' ', str(name)).strip().casefold()


_LINE = re.compile(r'^\[(\d{2}:\d{2}:\d{2})\.\d+\]\s+(.+?)\s{2,}(?:\?\?|[-\d.]+) -> ([-\d.]+)\s{2,}(.+)$')


def decisions(log_dir, zone_name, start, end):
    """Return this zone's recorded decisions, never raw log text or guessed causes.

    These are requested targets, not proof the controller received a command.
    A repeated autumn wall-clock hour cannot identify an instant: omit those
    entries and say so rather than putting them on the wrong hour.
    """
    result, available, ambiguous, truncated, wanted = [], False, False, False, _same(zone_name)
    day = datetime.fromtimestamp(start).date()
    final = datetime.fromtimestamp(end).date()
    while day <= final:
        path = os.path.join(log_dir, f'changes_{day.isoformat()}.log')
        try:
            with open(path, 'rb') as stream:
                stream.seek(0, 2)
                size = stream.tell()
                tail = max(0, size - 524288)
                truncated |= bool(tail)
                stream.seek(tail)
                if tail:
                    stream.readline()
                text = stream.read(524288).decode('utf-8', errors='replace')
            available = True
        except FileNotFoundError:
            day += timedelta(days=1)
            continue
        for line in text.splitlines():
            match = _LINE.fullmatch(line)
            if not match or _same(match[2]) != wanted:
                continue
            dt = datetime.fromisoformat(f'{day.isoformat()}T{match[1]}')
            if dt.replace(fold=0).timestamp() != dt.replace(fold=1).timestamp():
                ambiguous = True
                continue
            t = int(dt.timestamp())
            if start <= t <= end:
                # Only the established reason after the separator is exposed.
                reason = match[4].partition(' - ')[2]
                if reason:
                    result.append({'t': t, 'target': float(match[3]), 'reason': reason[:180]})
        day += timedelta(days=1)
    return {'items': result, 'available': available, 'ambiguous': ambiguous, 'truncated': truncated}
