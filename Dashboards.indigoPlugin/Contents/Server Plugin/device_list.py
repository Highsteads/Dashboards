#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    device_list.py
# Description: One copy of Indigo's device list, kept as devices change, so
#              that a page is told what changed in the one reply (F-190)
#              instead of asking for each changed device by itself, and gets
#              the list without the settings no page reads (F-189).
#              DeviceList is pure: no Indigo, so it is tested without one.
# Author:      CliveS & Claude Opus 5.6
# Date:        23-12-2026
# Version:     1.0
#
# How it works
#   - The devices are read from Indigo's own web API, by a thread of this
#     module, so what a page gets is what it would have read for itself.
#     Never read them on the thread that answers /message/: the web server
#     may be waiting for that very answer. A reply never waits here either.
#   - Indigo's change callback says which device to read again (note). Every
#     five minutes the whole list is read, for what no callback tells: a
#     folder with a new name, this plugin's own devices.
#   - Each reading is remembered with the moment it was sent out. A page says
#     up to when it has the list, and is sent what went out after that.
#   - Clocks and signal strengths move whenever a device is heard. They go out
#     once a minute, or at once with anything else that changed in the device.
#   - When nobody has asked for ten minutes it stops reading, and begins with
#     the whole list when somebody does.
#   - When the copy cannot be vouched for, reply() says None, and the pages
#     read Indigo for themselves as they always did.

import base64
import gzip
import json
import re
import threading
import time
import urllib.error
import urllib.request
import uuid
from functools import lru_cache
from urllib.parse import urlsplit

from dash_common import is_not_used, log
from dash_secrets import is_secret_name, no_logins

# What no page reads: a device's settings, which are half of the list by
# weight and where plugins keep logins, and the last letter a mail device
# collected. One device by itself (getDevice) still has them all.
NEVER_SENT = frozenset({"pluginProps", "globalProps", "ownerProps", "sharedProps",
                        "messageText", "messageSubject", "messageFrom", "messageTo"})

# The clocks and signal strengths. What moves because something HAPPENED
# (lastDetection, lastPressAt, lastChangedBy) is not one of them.
_QUIET = re.compile(
    r"(?:lastChanged|lastSuccessfulComm"
    r"|\w*(?:last(?:Seen|Heard|Update|Report|Tick)|temperatureSeen|sinceSeen)(?:Epoch|At|AgeSec)?"
    r"|\w*uptime(?:Seconds)?|runtime"
    r"|\w*(?:rssi|linkQuality|lqi|signal)(?:Dbm?|Pct|Percent)?)(?:\.ui)?", re.IGNORECASE)

PACK_OVER = 3000            # characters: a longer reply goes out packed


class NoSuchDevice(Exception):
    """Indigo's web API knows no device of that number."""


@lru_cache(maxsize=8192)
def _hidden(name):
    bare = str(name).removesuffix(".ui")
    return bare in NEVER_SENT or is_secret_name(bare)


@lru_cache(maxsize=8192)
def _clock_or_signal(name):
    return bool(_QUIET.fullmatch(str(name)))


def _said(value):
    """A value without the login of an address in it. One with neither of the
    two marks holds none, and there are thousands of those."""
    return no_logins(value) if isinstance(value, str) and ("://" in value or "=" in value) else value


def trimmed(rec):
    """A device as the pages get it in the list: without its settings, without
    any reading named as a key, a password or a pairing code, and with no login
    in an address, because a page keeps the list in the browser's tab."""
    out = {k: _said(v) for k, v in rec.items() if not _hidden(k)}
    if isinstance(rec.get("states"), dict):
        out["states"] = {k: _said(v) for k, v in rec["states"].items() if not _hidden(k)}
    if _hidden(rec.get("displayStateId") or ""):       # sent again as displayStateVal...
        for k in [k for k in out if k.startswith("displayStateVal")]:
            del out[k]
    return out


_OPENS = re.compile(r"(?<!out)(?<!in)door|window|contact|\bgates?\b|(?<![bc])lock|shutter")


def may_be_open(rec):
    """A window, a door, a gate or a lock, as far as the device itself can
    tell. A page draws from the list it kept while it waits for this one
    (F-189), and says "Checking" of these: one too many says so for a moment,
    one too few says "Shut" of a door nobody has looked at."""
    def named(text):
        return _OPENS.search(re.sub(r"(?<=[a-z0-9])(?=[A-Z])", " ", str(text or "").replace("_", " ")).lower())
    states, kind = rec.get("states") or {}, str(rec.get("class") or "")
    if any(k in states for k in ("doorState", "lockState", "jammed")) \
            or named(rec.get("deviceTypeId")) or "garage" in str(rec.get("deviceTypeId") or "").lower():
        return True
    if "Relay" in kind:                                 # "Back Door Plug" is a plug
        return bool(re.search(r"(?<![bc])lock", str(rec.get("name") or "").lower()))
    if "Dimmer" in kind or "Thermostat" in kind or type(rec.get("sensorValue")) in (int, float):
        return False                                    # a lamp, a radiator or a temperature by the door
    return bool(named(rec.get("name")))


def _same(a, b):
    """1 and True are equal to Python, and not to a page."""
    if type(a) is not type(b):
        return False
    return json.dumps(a) == json.dumps(b) if isinstance(a, (dict, list)) else a == b


def _when(value):
    """A device's lastChanged, as text that sorts: "2026-12-23T07:54:10". ''
    for anything that is not a time."""
    text = str(value or "").replace(" ", "T")[:19]
    return text if re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d", text) else ""


def _readings(rec):
    """((part, name), value) for each thing a device says: part is "states"
    for its states and "" for the rest."""
    states = rec.get("states")
    split = isinstance(states, dict)
    for k, v in rec.items():
        if not (split and k == "states"):
            yield ("", k), v
    if split:
        for k, v in states.items():
            yield ("states", k), v


def packed(head, body):
    """One reply. A long body goes as gzip in base64, under "z": the web server
    passes a plugin's text on as it is, and the whole list is 400 KB of it in
    a house of 226 devices, 60 KB packed (measured once, 23-12-2026).
    ValueError for what is not JSON."""
    text = json.dumps(body, separators=(",", ":"), allow_nan=False)
    if len(text) <= PACK_OVER:
        return {**head, **body}
    return {**head, "z": base64.b64encode(gzip.compress(text.encode("ascii"), 6, mtime=0)).decode("ascii")}


class _Device:
    """One device as the pages have it, and when each of its readings last went
    out. `rec` is replaced, never changed, so a reply can be written from it
    while a newer one comes in."""
    __slots__ = ("rec", "came", "newest", "sent", "gone", "held")

    def __init__(self, rec, stamp):
        self.rec    = rec
        self.came   = stamp         # a page from before this gets it whole
        self.newest = stamp         # the latest of the marks below
        self.sent   = {}            # (part, name) -> when it last went out
        self.gone   = {}            # the same, for a reading it no longer has
        self.held   = set()         # changed, and not yet sent out

    def take(self, rec):
        """A newer reading. True when more than its clocks and signal moved."""
        old, loud = dict(_readings(self.rec)), False
        shown = "displayStateVal" if _clock_or_signal(rec.get("displayStateId") or "") else "\0"
        for at, value in _readings(rec):
            if at in old and _same(old.pop(at), value):
                continue
            self.held.add(at)
            quiet = _clock_or_signal(at[1]) or at[1].startswith(shown)
            loud = loud or not quiet or isinstance(value, bool)
        self.held.update(old)       # what is left of the old readings has gone
        self.rec = rec
        return loud or bool(old)

    def send(self, stamp):
        for at in self.held:
            part, name = at
            there = name in (self.rec[part] if part else self.rec)
            (self.sent if there else self.gone)[at] = stamp
            (self.gone if there else self.sent).pop(at, None)
            self.newest = stamp
        self.held = set()

    def since(self, t):
        """What a page that has everything up to `t` lacks."""
        out = {"id": self.rec["id"]}
        for (part, name), stamp in self.sent.items():
            if stamp > t:
                out.setdefault(part or "top", {})[name] = (self.rec[part] if part else self.rec)[name]
        for (part, name), stamp in self.gone.items():
            if stamp > t:
                out.setdefault("goneStates" if part else "gone", []).append(name)
        return out


class DeviceList:
    WHOLE_S  = 300.0        # the whole list is read again this often
    QUIET_S  = 60.0         # clocks and signals go out this often
    ASLEEP_S = 600.0        # nobody has asked for this long: stop reading
    COLD_S   = 4.0          # a page waits this long at most for the first list after a rest
    SAID_AT  = 5            # reads in a row that fail before the log hears of it: some 15 seconds
    LATE_S   = 10.0         # a change unread for this long: the copy is not vouched for
    MANY     = 60           # more changed devices than this: the whole list is quicker
    GATHER_S = 0.01         # one device's changes come in bursts
    LAG_S    = 0.1          # the web server can hear of a change after the plugin does: look
    LAG_LOOKS = 5           # again this often, until the device's own clock says it has,
    AGAIN_S  = 1.0          # and once more this long after: that clock counts whole seconds
    BARRED_S = 30.0         # a deleted device it still lists is not taken back

    def __init__(self, read, say=None, clock=time.time, mono=time.monotonic):
        """read(None) gives the whole list as the web API does, read(id) one
        device, or raises NoSuchDevice."""
        self._read, self._say = read, say or (lambda *a, **k: None)
        self._clock, self._mono = clock, mono
        self.name = uuid.uuid4().hex[:8]    # a page that has another copy's list begins again
        self._lock   = threading.Lock()
        self._wake   = threading.Event()
        self._stop   = threading.Event()
        self._thread = None
        self._dev    = {}           # id -> _Device
        self._gone   = {}           # id -> when it went
        self._barred = {}           # id -> when Indigo said it was deleted
        self._unread = {}           # id -> [first change unread, latest, its lastChanged, looks]
        self._again  = {}           # id -> when to read it once more
        self._born   = self._last = 0.0
        self._asked  = self._woken = -1e9
        self._whole_at = None       # None: the whole list has to be read first
        self._quiet_at = -1e9
        self._fails, self._not_before = 0, -1e9

    # ---- what Indigo's callbacks say (no reading here) -----------------------
    def note(self, dev_id, changed=None):
        """A device changed, or is new."""
        now = self._mono()
        with self._lock:
            if self._asleep(now):
                return                      # the whole list is read when somebody asks
            first = self._unread.get(dev_id, [now])[0]
            self._unread[dev_id] = [first, now, _when(changed), 0]
            self._barred.pop(dev_id, None)
        self._wake.set()

    def deleted(self, dev_id):
        with self._lock:
            if not self._asleep(self._mono()):
                self._drop(dev_id, self._tick())
                self._unread.pop(dev_id, None)
                self._again.pop(dev_id, None)
                self._barred[dev_id] = self._mono()

    # ---- what a page asks ------------------------------------------------------
    def reply(self, since, of, wash=None, doors=set):
        """What a page lacks that has the list of copy `of` up to `since`, as a
        reply to send on; {"cold": True} while the first list is being read;
        None when the copy cannot be vouched for. `wash` cleans a device for a
        guest, who gets each changed device whole: what must be hidden is
        judged on the whole device. doors() names more doors than their own
        records tell."""
        now = self._mono()
        with self._lock:
            if self._asleep(now):
                self._woken, self._whole_at = now, None
                self._unread.clear()
                self._again.clear()
            self._asked = now
            state = self._fit(now)
            if state == "ok":
                devs = list(self._dev.values())
                whole = of != self.name or not self._born <= since <= self._last
                if whole:
                    body, new = {"devices": [d.rec for d in devs]}, True
                else:
                    news = [d for d in devs if d.newest > since]
                    new = any(d.came > since for d in news)
                    body = {"whole":   [d.rec for d in news if wash or d.came > since],
                            "patch":   [d.since(since) for d in news if not (wash or d.came > since)],
                            "deleted": [i for i, t in self._gone.items() if t > since]}
                head = {"ok": True, "v": 2, "of": self.name, "now": self._tick(), "n": len(devs)}
                if whole:
                    head["all"] = True
                if self._unread:
                    head["soon"] = True     # more is being read at this moment: ask again
        self._begin()
        if state != "ok":
            return {"cold": True} if state == "cold" else None
        if new:
            named = doors()
            body["doors"] = [d.rec["id"] for d in devs if d.rec["id"] in named or may_be_open(d.rec)]
        if wash:
            for part in ("devices", "whole"):
                if part in body:
                    body[part] = [wash(r) for r in body[part]]
        return packed(head, {k: v for k, v in body.items() if v or k == "devices"})

    def _asleep(self, now):
        return now - self._asked > self.ASLEEP_S

    def _fit(self, now):
        if self._whole_at is None:
            return "cold" if now - self._woken < self.COLD_S else ""
        late = any(now - u[0] > self.LATE_S for u in self._unread.values())
        return "" if late or now - self._whole_at > self.WHOLE_S + 2 * self.LATE_S else "ok"

    def _tick(self):
        """A moment later than every one before it, whatever the Mac's clock does."""
        self._last = max(self._clock(), self._last + 2e-6)
        return self._last

    # ---- the reading, on a thread of its own ------------------------------------
    def _begin(self):
        with self._lock:
            if not self._stop.is_set() and not (self._thread and self._thread.is_alive()):
                self._thread = threading.Thread(target=self._run, name="dashboards-list", daemon=True)
                self._thread.start()
            if self._whole_at is None:
                self._wake.set()

    def stop(self):
        self._stop.set()
        self._wake.set()

    def _run(self):
        while not self._stop.is_set():
            self._wake.wait(self.step())
            if self._stop.is_set():
                return
            self._wake.clear()
            self._stop.wait(self.GATHER_S)

    def step(self):
        """Read what has to be read. Answers in how many seconds there is more
        to do, or None: when somebody asks."""
        now = self._mono()
        with self._lock:
            if self._asleep(now):
                return None
            if now < self._not_before:
                return self._not_before - now
            todo = [*self._unread, *(i for i, t in self._again.items() if t <= now and i not in self._unread)]
            whole = (self._whole_at is None or now - self._whole_at >= self.WHOLE_S
                     or len(todo) > self.MANY)
        try:
            if whole:
                self._read_all()
            else:
                for dev_id in todo:
                    self._read_one(dev_id)
        except Exception as exc:                    # noqa: BLE001 - told, and tried again
            return self._failed(exc)
        if self._fails >= self.SAID_AT:
            self._say("[Pages] Indigo's device list can be read again.")
        self._fails = 0
        with self._lock:
            self._send_quiet()
            now = self._mono()
            if self._unread or self._whole_at is None:
                return self.LAG_S
            return max(0.05, min(self._whole_at + self.WHOLE_S, self._quiet_at + self.QUIET_S,
                                 *self._again.values()) - now)

    def _failed(self, exc):
        self._fails += 1
        wait = min(10.0, 2.0 ** (self._fails - 1))
        with self._lock:
            self._not_before = self._mono() + wait
            self._whole_next()
        if self._fails == self.SAID_AT:
            # The kind of fault, never its words: they can quote the address or the key.
            self._say(f"[Pages] Indigo's device list could not be read five times running "
                      f"({getattr(exc, 'code', '') or type(exc).__name__}). Until it can, each page "
                      f"reads the devices for itself.", level="WARNING")
        return wait

    def _whole_next(self):
        if self._whole_at is not None:
            self._whole_at = min(self._whole_at, self._mono() - self.WHOLE_S)

    def _read_all(self):
        began = self._mono()
        got = self._read(None)
        if not isinstance(got, list) or (self._dev and not got):
            raise ValueError("not a list of devices")
        recs = [r for r in got if isinstance(r, dict) and isinstance(r.get("id"), int)]
        with self._lock:
            stamp, there = self._tick(), {}
            for rec in recs:
                there[rec["id"]] = True
                self._take(rec, stamp)
                self._read_to(rec["id"], began, rec)
            for dev_id in [i for i in {**self._dev, **self._unread, **self._again} if i not in there]:
                if self._unread.get(dev_id, [0, -1e9])[1] < began:      # else it came meanwhile
                    self._drop(dev_id, stamp)
                    self._read_to(dev_id, began, None)
            # In the order Indigo has them, as a page that reads the list itself.
            self._dev = {i: self._dev.pop(i) for i in there if i in self._dev} | self._dev
            if not self._born:
                self._born, self._quiet_at = stamp, self._mono()
            self._send_quiet()
            if self._woken <= began:        # else it slept meanwhile, and heard of nothing
                self._whole_at = self._mono()

    def _read_one(self, dev_id):
        began = self._mono()
        try:
            rec = self._read(dev_id)
        except NoSuchDevice:
            rec = None
        if rec is not None and not (isinstance(rec, dict) and rec.get("id") == dev_id):
            raise ValueError("not that device")
        with self._lock:
            if rec is not None:
                self._take(rec, self._tick())
            self._read_to(dev_id, began, rec)
            if rec is None and dev_id in self._dev and dev_id not in self._unread:
                self._whole_next()      # Indigo has not said it was deleted: the list settles it

    def _read_to(self, dev_id, began, rec):
        """The device has been read at `began` (None: it was not there). Is
        that all there is to know of it?"""
        if self._again.get(dev_id, began + 1) <= began:
            del self._again[dev_id]
        if dev_id not in self._unread:
            return
        first, last, changed, looks = self._unread[dev_id]
        if last >= began:                       # it changed again meanwhile
            self._unread[dev_id] = [last, last, changed, 0]
        elif looks < self.LAG_LOOKS and (rec is None or _when(rec.get("lastChanged")) < changed):
            self._unread[dev_id][3] += 1        # the web server has not heard of it yet
        else:
            del self._unread[dev_id]
            if began - last < self.AGAIN_S:
                self._again[dev_id] = last + self.AGAIN_S

    def _take(self, rec, stamp):
        dev_id = rec["id"]
        if self._mono() - self._barred.get(dev_id, -1e9) < self.BARRED_S:
            return
        if is_not_used(rec.get("name")):
            self._drop(dev_id, stamp)
            return
        rec, old = trimmed(rec), self._dev.get(dev_id)
        if old is None or isinstance(old.rec.get("states"), dict) != isinstance(rec.get("states"), dict):
            self._dev[dev_id] = _Device(rec, stamp)
            self._gone.pop(dev_id, None)
        elif old.take(rec):
            old.send(stamp)

    def _drop(self, dev_id, stamp):
        if self._dev.pop(dev_id, None) is not None:
            self._gone[dev_id] = stamp

    def _send_quiet(self):
        now = self._mono()
        if now - self._quiet_at < self.QUIET_S:
            return
        self._quiet_at, stamp = now, self._tick()
        for dev in self._dev.values():
            dev.send(stamp)


class DeviceListMixin:
    """The plugin's side: who tells the copy of a change, and what the
    changedSince reply carries."""

    def _list_start(self):
        self._house_list = DeviceList(self._list_read, say=log)

    def _list_stop(self):
        if getattr(self, "_house_list", None) is not None:
            self._house_list.stop()

    def _list_note(self, dev, deleted=False):
        """From Indigo's callbacks: it never raises."""
        try:
            copy = getattr(self, "_house_list", None)
            if copy is not None and deleted:
                copy.deleted(dev.id)
            elif copy is not None:
                copy.note(dev.id, getattr(dev, "lastChanged", None))
        except Exception:
            pass

    def _list_read(self, dev_id=None):
        """From Indigo's web API, on the copy's own thread only."""
        path = "/v2/api/indigo.devices" + ("" if dev_id is None else f"/{int(dev_id)}")
        req = urllib.request.Request(f"{self.api_url}{path}", headers={
            "Authorization": f"Bearer {self.api_key}", "Accept": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=8.0) as r:
                # NaN and Infinity are not JSON to a browser: one device that
                # says so would cost every page its reply.
                return json.loads(r.read(), parse_constant=lambda _name: None)
        except urllib.error.HTTPError as exc:
            if exc.code == 404 and dev_id is not None:
                raise NoSuchDevice from None
            raise

    def _list_near(self):
        """The copy reads every change from Indigo's web server, so only from
        one at home: an address out on the internet would carry it all."""
        return bool(getattr(self, "api_key", "")
                    and self._local_host(urlsplit(getattr(self, "api_url", "") or "").hostname))

    def _list_doors(self):
        """What the settings call a window, a door or a lock: the room pages'
        windows and doors, the door tiles, and Night check's own choice."""
        named = [(getattr(self, "cfg_store", None) or {}).get("nightCheck"),
                 [f for f in getattr(self, "favourites", None) or () if f.get("type") == "door"],
                 [r.get("doors") for r in (getattr(self, "room_extras", None) or {}).values() if isinstance(r, dict)]]
        return set(getattr(self, "_open_ids", None) or ()) | {
            int(n) for n in re.findall(r"\d+", json.dumps(named, default=str))}

    def _changes_reply(self, since, ask, guest=False):
        """The reply to changedSince. A page that can put changes into its list
        by itself says so ("v": 2) and is sent them; any other is told which
        devices to read. The two never mix: going from the one to the other
        starts with the whole list."""
        copy = getattr(self, "_house_list", None)
        if copy is not None and str(ask.get("v") or "") == "2" and self._list_near():
            of = str(ask.get("of") or "")
            try:
                got = copy.reply(since, of, wash=self._guest_scrub if guest else None, doors=self._list_doors)
            except Exception as exc:
                self.logger.debug(f"[Pages] no reply from the copy of the list: {type(exc).__name__}")
                got = None
            if got is not None and "v" in got:
                got["openSince"] = self._open_since_reply()
                return got
            payload = self._changed_since_payload(0 if of else since)
            if got is not None:
                payload["cold"] = True
            return payload
        return self._changed_since_payload(since)
