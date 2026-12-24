#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    device_cost.py
# Description: What one plug-metered device costs to run. Pure - no Indigo, no
#              database - so the tests check the arithmetic directly. Used by
#              the Air page (3.63.0) for the purifier's plug, and by the Plugs
#              page (3.69.0) for every plug that measures its own energy.
# Author:      CliveS & Claude Opus 5.6
# Date:        24-12-2026
# Version:     1.3
#
# Also here: which meter is fed by which (meterFedBy), so a total counts the
# same electricity once.
#
# 1.1 (08-11-2026): a small step back in a reading is jitter, not a restart
#     (is_restart) - the Air page's "today" was counting the day again at each
#     one. Also meter_for (which state a device counts energy in),
#     counter_slices (a counter that only goes up), daily_kwh, rate_for_day
#     (the cheap rate that was published for a given day) and money_words.
#
# PRICED AT THE CHEAP RATE ONLY (CliveS, 24-10-2026): "we should only be using
# battery which is charged at the low rate, then use the 2-5am Flux amount only
# for the cost". The house runs from a battery filled in Flux's cheap window,
# so every kWh the device uses is priced at that window's rate, whenever it
# was used. The rate is the LOWEST of today's published spans
# (SigenEnergyManager's elec_rates_today_json, Octopus's own UTC spans), so it
# follows Octopus if the price or the hours move.

import json
from datetime import datetime

DAY_MINUTES = 1440


def _local_minute(dt):
    local = dt.astimezone()                      # the host's zone, with its DST
    return local.hour * 60 + local.minute


def cheap_rate(rates_json):
    """(pence, start_minute, end_minute) of the cheapest published span, in
    local time of day, or None when nothing usable is published."""
    try:
        spans = json.loads(rates_json) if isinstance(rates_json, str) else list(rates_json or [])
    except (TypeError, ValueError):
        return None
    best = None
    for span in spans:
        try:
            start = datetime.fromisoformat(str(span["valid_from"]).replace("Z", "+00:00"))
            end = datetime.fromisoformat(str(span["valid_to"]).replace("Z", "+00:00"))
            pence = float(span["value_inc_vat"])
        except (KeyError, TypeError, ValueError):
            continue
        if end <= start or pence < 0:
            continue
        if best is None or pence < best[0]:
            best = (pence, _local_minute(start), _local_minute(end))
    return best


def rate_kind(rates_json):
    """What a page may say of the cheapest price: "one" where the day has one
    price, "halfhour" where the cheapest is one half hour of many (Agile), so
    that nothing much was bought at it, else "few"; "" with nothing published."""
    try:
        spans = json.loads(rates_json) if isinstance(rates_json, str) else list(rates_json or [])
        prices = [float(s["value_inc_vat"]) for s in spans]
    except (KeyError, TypeError, ValueError):
        return ""
    if not prices:
        return ""
    if len(set(prices)) == 1:
        return "one"
    return "halfhour" if len(prices) > 12 else "few"


# A reading this much lower than the one before is the counter starting
# again. Anything smaller is jitter: a Shelly's energyKwhToday steps back by
# a few watt-hours about 50 times a day (two reports crossing, measured on
# the dehumidifier plug 08-11-2026), and counting each of those as a restart
# added the whole day again every time - 62 kWh for a plug that used 2.4.
RESTART_FRACTION = 0.5      # the new reading is under half the old one
RESTART_MIN_KWH = 0.01
PLACEHOLDER_SECONDS = 120   # a new device's 0.0 counter, replaced by its first real report within this long      # and at least 10 Wh lower


def is_restart(prev, kwh):
    """True when a lower reading is the counter starting again, not jitter."""
    return kwh < prev * RESTART_FRACTION and prev - kwh >= RESTART_MIN_KWH


# No meter on a 100 A supply can pass more than this. A slice above it is not
# use: it is a reading that came back after a zero, or a count that changed
# unit, and it becomes the new starting line instead (review 26-11-2026: one
# such reading booked a plug's whole lifetime total to a single day).
MAX_KW = 25.0
CAP_FLOOR_KWH = 0.05


def plausible(used, seconds):
    """False when `used` kWh could not have passed in `seconds`."""
    try:
        seconds = max(float(seconds), 60.0)
    except (TypeError, ValueError):
        seconds = 60.0
    return used <= MAX_KW * seconds / 3600.0 + CAP_FLOOR_KWH


def rescaled(prev, kwh):
    """True when a reading is the count before it in another unit: Wh then
    kWh, or the reverse. A newly paired Zigbee plug reports 3596 and, once
    it is configured, 3.6: the same energy, and none of it used in between.
    Read as a restart, the 3.6 was counted as a day's use (24-11-2026)."""
    if prev <= 0 or kwh <= 0:
        return False
    big, small = (prev, kwh) if prev > kwh else (kwh, prev)
    return abs(big / 1000.0 - small) <= max(0.011, small * 0.005)


def kwh_slices(rows):
    """[(epoch, kwh)] used between readings, from [(epoch, energy today)]
    rows in time order. The counter starts again from 0 at local midnight,
    so the first reading on a new day, or one well below the one before
    (is_restart), is energy since that restart - which also covers a gap in
    the readings over midnight, where the next day's figure must not be read
    as one slice. A small step back is jitter: it is ignored, and the higher
    reading stays the one to count on from, so the climb back is not counted
    twice."""
    out = []
    prev = None
    prev_day = None
    prev_epoch = None
    for epoch, kwh in rows:
        try:
            kwh = float(kwh)
            day = datetime.fromtimestamp(int(epoch)).date()
        except (TypeError, ValueError, OverflowError, OSError):
            continue
        if kwh != kwh or kwh < 0:                 # NaN, or nonsense
            continue
        if prev is None:
            prev, prev_day, prev_epoch = kwh, day, int(epoch)
            continue
        if day != prev_day or is_restart(prev, kwh):
            used, prev = kwh, kwh
        elif kwh < prev:
            used = 0                              # jitter: keep the higher reading
        else:
            used, prev = kwh - prev, kwh
        # More than the supply could carry since the last reading is not use.
        # A new day's first reading is energy since midnight, so it is judged
        # against the time since midnight or the last reading, whichever is longer.
        since = int(epoch) - prev_epoch
        if day != prev_day:
            midnight = datetime(day.year, day.month, day.day).timestamp()
            since = max(since, int(epoch) - midnight)
        if used > 0 and not plausible(used, since):
            used = 0
        prev_day, prev_epoch = day, int(epoch)
        if used > 0:
            out.append((int(epoch), used))
    return out


def first_reading_slice(rows, not_before):
    """(epoch, kwh) for the first reading in `rows`, when it falls at or after
    `not_before` and so has no reading before it to be measured from; else None.

    The counter is a day's running total, so a first reading of 0.8 at ten in
    the morning is 0.8 kWh used since that midnight. kwh_slices has nothing to
    subtract it from and drops it, which lost a new plug's first day, or a
    day's use up to the first reading after the SQL Logger had been off
    (3.73.13). A reading from before `not_before` is only the starting line.
    One that could not have passed since midnight (a lifetime total, or a
    count in another unit) is not use and is left out."""
    for epoch, kwh in rows:
        try:
            kwh = float(kwh)
            epoch = int(epoch)
            midnight = datetime.fromtimestamp(epoch).replace(hour=0, minute=0, second=0, microsecond=0)
        except (TypeError, ValueError, OverflowError, OSError):
            continue
        if kwh != kwh or kwh < 0:
            continue
        if epoch < not_before or kwh <= 0:
            return None
        if not plausible(kwh, epoch - midnight.timestamp()):
            return None
        return (epoch, round(kwh, 4))
    return None


def kwh_between(slices, since_epoch, until_epoch=None):
    """kWh used in [since_epoch, until_epoch)."""
    return round(sum(used for epoch, used in slices
                     if epoch >= since_epoch and (until_epoch is None or epoch < until_epoch)), 4)


def cost_pence(kwh, rate):
    """Pence for kWh at the rate, or None when no rate is known."""
    if rate is None or kwh is None:
        return None
    return round(float(kwh) * float(rate), 2)


def clock_words(minute):
    """2am, 4:30pm."""
    h = (int(minute) // 60) % 24
    m = int(minute) % 60
    suffix = "am" if h < 12 else "pm"
    h12 = h % 12 or 12
    return f"{h12}{suffix}" if m == 0 else f"{h12}:{m:02d}{suffix}"


def rate_words(cheap):
    """'15.5p a unit, the 2am to 5am rate' - what the page says it used."""
    if not cheap:
        return ""
    pence, a, b = cheap
    return f"{pence:.1f}p a unit, the {clock_words(a)} to {clock_words(b)} rate"


# ---- the Plugs page (1.1) ------------------------------------------------

# How each kind of plug reports its energy. "daily" counts from 0 each local
# midnight (ShellyDirect's energyKwhToday); "lifetime" only goes up, apart
# from a reset (a Zigbee plug's energy, an ESPHome monitor's totalEnergy).
# The column is the SQL Logger's lower-case name for the state.
SHELLY_PLUGIN = "com.clives.indigoplugin.shellydirect"
Z2M_PLUGIN = "com.clives.indigoplugin.z2mbridge"
ESPHOME_PLUGIN = "com.clives.indigoplugin.esphomebridge"


def _shelly_has_no_meter(type_id, props):
    """A ShellyDirect relay with no power monitoring (has_pm false) still has
    the metering states Devices.xml declares for every relay, never written.
    Only relays: ShellyDirect writes an energy meter's states whatever its
    has_pm says, and its catalogue has has_pm false for several of them.
    A device with no has_pm counts as metered, as ShellyDirect reads it."""
    if type_id != "shellyRelay":
        return False
    return str((props or {}).get("has_pm", True)).strip().lower() == "false"


def meter_for(plugin_id, state_keys, type_id="", props=None, switch=False):
    """(state, column, kind) for a device that measures its own energy, or
    None. state_keys is the device's states, or just their names; type_id and
    props (the owning plugin's) tell an unmetered Shelly relay apart. switch
    says the device is a relay or a dimmer: one of those counts with Indigo's
    own lifetime counter, whoever owns it (a Z-Wave plug, which was left off
    the page). Any other kind of device with that counter is a whole-house or
    circuit meter, not a plug."""
    keys = set(state_keys or ())
    unmetered_shelly = plugin_id == SHELLY_PLUGIN and _shelly_has_no_meter(type_id, props)
    if plugin_id == SHELLY_PLUGIN and "energyKwhToday" in keys and not unmetered_shelly:
        return ("energyKwhToday", "energykwhtoday", "daily")
    if plugin_id == Z2M_PLUGIN and "energy" in keys:
        return ("energy", "energy", "lifetime")
    if plugin_id == ESPHOME_PLUGIN and "totalEnergy" in keys:
        return ("totalEnergy", "totalenergy", "lifetime")
    if switch and "accumEnergyTotal" in keys and not unmetered_shelly:
        return ("accumEnergyTotal", "accumenergytotal", "lifetime")
    return None


# ---- one meter fed by another --------------------------------------------
# A plug plugged into another plug is measured twice: once by itself and once
# inside the one that feeds it. Settings says which (meterFedBy), and every
# total then counts that electricity once (counted_once).

FED_BY_MAX = 100


def _device_id(value):
    """A whole device id above zero, or None."""
    if isinstance(value, str):
        text = value.strip()
        if not (text.isascii() and text.isdigit() and len(text) <= 19):
            return None
        value = int(text)
    if isinstance(value, bool) or not isinstance(value, int):
        return None
    return value if 0 < value < 2 ** 63 else None


def _on_a_circle(links):
    """The ids in {child: parent} that end up feeding themselves."""
    looped = set()
    for start in links:
        path, seen, cur = [], {}, start
        while cur in links and cur not in seen:
            seen[cur] = len(path)
            path.append(cur)
            cur = links[cur]
        if cur in seen:
            looped.update(path[seen[cur]:])
    return looped


def clean_fed_by(raw):
    """({"<child id>": parent id} or None, error) for a Settings save. None
    with no error means nothing is marked, which removes the setting."""
    if raw is None:
        return None, ""
    if not isinstance(raw, dict):
        return None, "meterFedBy must be an object"
    if len(raw) > FED_BY_MAX:
        return None, f"meterFedBy may hold at most {FED_BY_MAX} meters"
    links = {}
    for child, parent in raw.items():
        c, p = _device_id(child), _device_id(parent)
        if c is None or p is None:
            return None, "meterFedBy must pair one device id with another"
        if c in links:
            return None, f"meterFedBy names device {c} twice"
        if c == p:
            return None, "a meter cannot be fed by itself"
        links[c] = p
    if _on_a_circle(links):
        return None, "the meters are fed round in a circle. Change one of the pairs"
    return ({str(c): p for c, p in links.items()} or None), ""


def fed_by_links(raw):
    """{child id: parent id} to act on, from whatever is stored. A store
    edited by hand is not trusted: an entry that is not two different ids is
    left out, and so is every link on a circle."""
    links = {}
    if isinstance(raw, dict):
        for child, parent in raw.items():
            c, p = _device_id(child), _device_id(parent)
            if c is not None and p is not None and c != p:
                links[c] = p
    for c in _on_a_circle(links):
        del links[c]
    return links


def feeders(dev_id, links):
    """The meters above dev_id, nearest first."""
    out, cur = [], links.get(dev_id)
    while cur is not None and cur != dev_id and cur not in out:
        out.append(cur)
        cur = links.get(cur)
    return out


def counted_once(links, figures):
    """Which figures to leave out of a total, so no electricity counts twice.

    links: {fed id: feeder id}. figures: {id: figure for one day or moment},
    None or missing when there is none. A group (a meter and everything fed
    through it) counts as the larger of the meter's own figure and the sum of
    the groups under it, worked from the bottom up. No figure is not nought,
    and a tie goes to the feeding meter. So a total is never below one of its
    parts, whichever way round a pair is entered and whichever meter is missing.

    Returns {id: [ids]} for each meter whose own figure is not added up: the
    meters whose figures are added up in its place."""
    links = fed_by_links(links)
    fed = {}
    for child, parent in links.items():
        fed.setdefault(parent, []).append(child)

    def group(node):
        """(the group's figure or None, the ids whose own figures make it)."""
        below = [group(child) for child in sorted(fed.get(node, ()))]
        values = [value for value, _ids in below if value is not None]
        inside = sum(values) if values else None
        own = figures.get(node)
        if own is not None and (inside is None or own >= inside - 1e-6):
            return own, [node]
        return inside, [i for _value, ids in below for i in ids]

    counted = set()
    for node in set(figures) | set(fed):
        if node not in links:                        # the top of its group
            counted.update(group(node)[1])
    out = {}
    for node, own in figures.items():
        if own is None or node in counted:
            continue
        above = [up for up in feeders(node, links) if up in counted]
        out[node] = above[:1] or sorted(i for i in counted if node in feeders(i, links))
    return out


def list_words(names):
    """A, B and C."""
    names = list(names)
    if len(names) < 2:
        return "".join(names)
    return ", ".join(names[:-1]) + " and " + names[-1]


# A lifetime counter that steps down to between these two shares of the
# reading before, and stays there, has been re-scaled by a setting (a percentage
# correction on a Zigbee plug), not restarted and not jittering.
RELINE_LOW = 0.45
RELINE_HIGH = 0.98
RELINE_MIN_KWH = 0.05


def counter_slices(rows):
    """[(epoch, kwh)] used between readings of a counter that only goes up.
    A reading well below the one before (is_restart) is a reset, so it counts
    as energy since that reset; a small step back is jitter and is ignored.
    Each slice is dated by the later reading."""
    out = []
    prev = None
    first_epoch = None
    prev_epoch = None
    good = []
    for epoch, kwh in rows:
        try:
            kwh = float(kwh)
            epoch = int(epoch)
        except (TypeError, ValueError, OverflowError):
            continue
        if kwh != kwh or kwh < 0:                 # NaN, or nonsense
            continue
        good.append((epoch, kwh))
    for n, (epoch, kwh) in enumerate(good):
        if prev is None:
            prev = kwh
            first_epoch = prev_epoch = epoch
            continue
        since, prev_epoch = epoch - prev_epoch, epoch
        if first_epoch is not None:
            # A new device is written with a 0.0 counter before its first real
            # report arrives. That report is the plug's whole count so far, not
            # energy used since the 0.0, so it is the starting line (found
            # 18-11-2026: a plug added at midnight read 3.6 kWh "today").
            placeholder = prev == 0 and epoch - first_epoch <= PLACEHOLDER_SECONDS
            first_epoch = None
            if placeholder:
                prev = kwh
                continue
        if rescaled(prev, kwh):
            prev = kwh                            # the same count in another unit
            continue
        if prev * RELINE_LOW <= kwh < prev * RELINE_HIGH and prev - kwh >= RELINE_MIN_KWH:
            # A new starting line, once the next reading shows it has stayed
            # down. Until then nothing is counted and the old line is kept.
            if n + 1 < len(good) and good[n + 1][1] < prev * RELINE_HIGH:
                prev = kwh
            continue
        if is_restart(prev, kwh):
            used, prev = kwh, kwh
        elif kwh < prev:
            used = 0
        else:
            used, prev = kwh - prev, kwh
        if used > 0 and plausible(used, since):
            out.append((epoch, used))
    return out


def slices_for(rows, kind):
    """The slices for either kind of counter."""
    return kwh_slices(rows) if kind == "daily" else counter_slices(rows)


def daily_kwh(slices, day_starts):
    """kWh used on each day: day_starts are the local-midnight epochs, oldest
    first, and the last day runs to now. Returns a list the same length."""
    out = []
    for i, start in enumerate(day_starts):
        end = day_starts[i + 1] if i + 1 < len(day_starts) else None
        out.append(kwh_between(slices, start, end))
    return out


def watts_kwh(rows, day_starts):
    """What a plug's own watts add up to on each day, from [(epoch, W)] in time
    order: a value holds until the next one, led by the last one before the
    window. None for a day that began before the first reading, and for the
    last day, which has not ended."""
    good = []
    for epoch, watts in rows:
        try:
            watts, epoch = float(watts), int(epoch)
        except (TypeError, ValueError, OverflowError):
            continue
        if 0 <= watts < float("inf"):
            good.append((epoch, watts))
    out = []
    for i, start in enumerate(day_starts):
        if i + 1 >= len(day_starts) or not good or good[0][0] > start:
            out.append(None)
            continue
        end = day_starts[i + 1]
        total = 0.0
        for n, (epoch, watts) in enumerate(good):
            until = good[n + 1][0] if n + 1 < len(good) else end
            seconds = min(until, end) - max(epoch, start)
            if seconds > 0:
                total += watts * seconds
        out.append(round(total / 3600000.0, 4))
    return out


# A meter is marked when its energy count says much more than its own watts add
# up to. One way only: a plug that has gone off the air holds an old watts
# figure for hours, which would read the other way round.
DISAGREE_DAYS = 7
DISAGREE_MIN_KWH = 0.2
DISAGREE_RATIO = 1.3
DISAGREE_SPARE_KWH = 0.05


def meter_disagrees(counter, watts, unrecorded=()):
    """{"days", "kwh", "wattsKwh"} over the last 7 days that have both figures,
    when the counter says much more than the watts; else None. Fewer than 7 such
    days is too little to judge by.

    unrecorded: [True for a day on which no meter wrote anything], in step with
    the other two. The day after one is left out: the counter's catch-up for the
    silent days lands on it, and the watts have nothing to match."""
    after = [False] + list(unrecorded)
    both = [(c, w) for i, (c, w) in enumerate(zip(counter, watts))
            if c is not None and w is not None and not (i < len(after) and after[i])]
    both = both[-DISAGREE_DAYS:]
    if len(both) < DISAGREE_DAYS:
        return None
    c = sum(c for c, _w in both)
    w = sum(w for _c, w in both)
    if c < DISAGREE_MIN_KWH or c <= DISAGREE_RATIO * w + DISAGREE_SPARE_KWH:
        return None
    return {"days": len(both), "kwh": round(c, 2), "wattsKwh": round(w, 2)}


def rate_for_day(published, day_start, day_end):
    """The cheap rate published FOR a day, from [(epoch written, rates json)]
    in time order (the SQL Logger's history of elec_rates_today_json). The
    list a day is priced from is the last one written before the day ended;
    one written before the day began belongs to the day before. None when no
    list was written during the day (the rate is then unknown, and the day's
    energy is shown without a price rather than at some other day's rate)."""
    best = None
    for epoch, value in published:
        try:
            epoch = int(epoch)
        except (TypeError, ValueError):
            continue
        if day_start <= epoch < day_end:
            best = value
    return cheap_rate(best) if best is not None else None


def money_words(pence):
    """42p, 4.2p, \u00a32.61 - as a person writes it."""
    if pence is None:
        return ""
    pence = float(pence)
    if pence == 0:
        return "0p"
    if round(pence, 1) < 10:
        return f"{pence:.1f}p"
    if round(pence) < 100:                       # 99.6p reads as \u00a31.00, not 100p
        return f"{round(pence):.0f}p"
    return "\u00a3" + f"{pence / 100:.2f}"
