#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    recordings_mixin.py
# Description: Recordings playback (3.93.0): the Recordings page's server side.
#              Lists a camera's recordings for one day from a Synology
#              Surveillance Station, and streams a chosen one through the
#              plugin's :8177 server, so the browser never holds the Synology
#              login. Read only: it never changes anything on the recorder.
# Author:      CliveS & Claude Opus 5.5
# Date:        14-12-2026
# Version:     1.2
#
# 1.2 (3.95.0): {"all": true} answers every camera's sightings in one list.
#
# 1.1 (3.94.0): each day also carries what the camera itself saw - person,
# vehicle and doorbell detections from DahuaEvents devices at the camera's
# address, read from SQL Logger history. State lastDetection is the server's
# local time when DahuaEvents heard the event ("YYYY-MM-DD HH:MM:SS"); the
# row's ts is the true instant (UTC on SQLite) and settles the repeated hour
# of an autumn clock change. A day older than a device's oldest history row
# says so (detectionsFrom), rather than reading as a day with nothing seen.
#
# Synology Web API, measured on 14-12-2026 against Surveillance Station 9.3.0
# (build 12143) with a user whose profile allows live view and playback only:
#   SYNO.API.Auth v6 login (session SurveillanceStation, format sid) -> data.sid
#   SYNO.SurveillanceStation.Camera v9 List -> data.cameras[{id, ip, newName}]
#   SYNO.SurveillanceStation.Recording v5 List (cameraIds, fromTime, toTime,
#     offset, limit) -> data.events[{id, startTime, stopTime, recording}],
#     data.total; newest first; only recordings STARTING in the window
#   SYNO.SurveillanceStation.Recording v6 Stream (recordingId, dsId) -> 206
#     video/mp4 with Accept-Ranges, honouring Range; moov comes first, so a
#     recording still being written plays up to now. v5 Stream answers 103.
# A user with no profile signs in but lists no cameras (Info userPriv 0).

import hashlib
import hmac
import http.client
import json
import os
import re
import ssl
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, datetime, timedelta

try:
    import indigo  # noqa: F401  (absent under the tests' stub)
except ImportError:
    indigo = None

# Synology error codes meaning "sign in again": 105 no permission for the
# session, 106 session timed out, 107 session interrupted by another login,
# 119 sid not found.
SS_RELOGIN_CODES = {105, 106, 107, 119}
SS_CAMERA_TTL_S  = 600          # camera list and oldest recordings
SS_TICKET_TTL_S  = 6 * 3600     # how long a page may keep playing a clip
SS_PAGE_LIMIT    = 200
SS_MAX_PAGES     = 10           # a day is 24 one-hour files; 2,000 is plenty
# List's fromTime/toTime choose recordings that START in the window (measured
# 14-12-2026: the 11:47pm-12:47am file was left out of a midnight-to-midnight
# day), so ask from this far before the day and keep those that overlap it.
SS_LEAD_S        = 3 * 3600
STREAM_CHUNK     = 64 * 1024
SS_TIMEOUT_S     = 15
SS_LOGIN_WAIT_S  = 20           # a caller waits this long for another's sign-in
SS_LOGIN_BACKOFF = 30           # after a failed sign-in, answer at once for this long

RANGE_RE = re.compile(r"bytes=\d{0,15}-\d{0,15}")
_SECRET_PARAMS = re.compile(r"(passwd|_sid|account)=[^&\s'\"]*", re.I)


class SynologyProblem(Exception):
    """A failure whose words are safe to show: they name no login."""


def scrub(text, *secrets):
    """Text with the login and session id taken out, for the event log."""
    text = _SECRET_PARAMS.sub(lambda m: m.group(1) + "=...", str(text))
    for s in secrets:
        if s and len(s) >= 3:
            text = text.replace(s, "...")
    return text


def url_ok(url):
    """Is this a plain http(s)://host[:port] address with nothing a URL
    library would choke on? A bad one is refused at set-up, because the
    library's error quotes the whole request, password included."""
    return bool(re.fullmatch(r"https?://[A-Za-z0-9.\-\[\]:]+", url or ""))


def parse_day(text):
    """A date from "YYYY-MM-DD", or None."""
    try:
        return datetime.strptime(str(text or ""), "%Y-%m-%d").date()
    except ValueError:
        return None


def day_window(day):
    """(start, end) epoch seconds of one day in this Mac's own zone, which is
    the house's. Midnight to the next midnight, so a clock-change day is 23 or
    25 hours long."""
    start = datetime(day.year, day.month, day.day).timestamp()
    nxt = day + timedelta(days=1)
    return int(start), int(datetime(nxt.year, nxt.month, nxt.day).timestamp())


def clips_from_events(events, start, end):
    """The day's clips, oldest first: {id, start, stop, recording}, each
    clipped to nothing (the times are the recording's own), with any event
    that does not overlap [start, end) or lacks its times dropped."""
    out, seen = [], set()
    for e in events or []:
        if not isinstance(e, dict):
            continue
        rid, s, t = e.get("id"), e.get("startTime"), e.get("stopTime")
        if (isinstance(rid, bool) or not isinstance(rid, int) or rid in seen
                or not isinstance(s, (int, float)) or not isinstance(t, (int, float))):
            continue
        if t <= start or s >= end:
            continue
        seen.add(rid)
        out.append({"id": rid, "start": int(s), "stop": int(t),
                    "recording": bool(e.get("recording"))})
    out.sort(key=lambda c: c["start"])
    return out


def gaps_between(clips, start, end, now, min_gap=30, since=None):
    """Stretches of the day with no recording, at least min_gap seconds long,
    from the day's start to its end or now, whichever is sooner. `since` is
    the oldest recording the Synology still keeps: before it, recordings were
    deleted for room, not missed, so no gap is said. [{from, to}], oldest
    first."""
    stop_at = min(end, int(now))
    out = []
    cursor = max(start, since) if since is not None else start
    if cursor >= stop_at:
        return out
    for c in clips:
        if c["start"] - cursor >= min_gap:
            out.append({"from": cursor, "to": min(c["start"], stop_at)})
        cursor = max(cursor, c["stop"])
    if stop_at - cursor >= min_gap and not (clips and clips[-1]["recording"]):
        out.append({"from": cursor, "to": stop_at})
    return out


# Camera detections (1.1). DahuaEvents makes one device per camera and kind,
# its address the camera's; each detection writes lastDetection once.
DETECTION_PLUGIN = "com.clives.indigoplugin.dahuaevents"
DETECTION_KINDS = ("person", "vehicle", "doorbell")
DETECTION_ROW_LIMIT = 20000     # per device and day: far above any real day
DETECTION_MARGIN_S = 300        # ts is written within a second of the event
DETECTION_BUDGET_S = 3.0        # a slow history (Postgres down) must not hold the page


def detection_kind(dev):
    """person / vehicle / doorbell for a DahuaEvents device, or None."""
    try:
        props = dev.globalProps.get(DETECTION_PLUGIN, {}) or {}
        kind = str(props.get("detectionClass") or "").strip().lower()
    except Exception:
        kind = ""
    if kind:
        # set, so the name never overrides it: a camera called "Doorbell"
        # has a "Doorbell Tripwire" device that is not a doorbell press
        return kind if kind in DETECTION_KINDS else None
    name = str(getattr(dev, "name", "") or "").lower()
    for k in DETECTION_KINDS:
        if k in name:
            return k
    return None


def local_epoch(text, near=None):
    """A local "YYYY-MM-DD HH:MM:SS" (or a datetime) as epoch seconds, or
    None. In the repeated hour of an autumn clock change the text means two
    moments; `near` (the row's true ts) picks the right one."""
    try:
        dt = datetime.strptime(str(text).strip()[:19], "%Y-%m-%d %H:%M:%S")
    except ValueError:
        return None
    first, second = int(dt.timestamp()), int(dt.replace(fold=1).timestamp())
    if near is not None and first != second:
        try:
            near = float(near)
            return second if abs(second - near) < abs(first - near) else first
        except (TypeError, ValueError):
            pass
    return first


def detections_from_rows(rows, kind, start, end):
    """[{at, kind}] from (lastDetection, ts epoch) rows - lastDetection a
    local "YYYY-MM-DD HH:MM:SS" or a datetime from Postgres, ts optional -
    that fall in [start, end), each second once, oldest first."""
    seen = set()
    for row in rows or ():
        row = row if isinstance(row, (tuple, list)) else (row,)
        val, near = row[0], (row[1] if len(row) > 1 else None)
        if val is None:
            continue
        at = local_epoch(val, near)
        if at is None:
            continue
        if start <= at < end:
            seen.add(at)
    return [{"at": a, "kind": kind} for a in sorted(seen)]


def make_ticket(secret, rec_id, expires):
    sig = hmac.new(secret, f"{int(rec_id)}.{int(expires)}".encode(), hashlib.sha256).hexdigest()[:32]
    return f"{int(expires)}.{sig}"


def ticket_ok(secret, rec_id, ticket, now):
    """True when `ticket` was made by make_ticket for this recording with
    this secret and has not run out."""
    try:
        exp_s, sig = str(ticket or "").split(".", 1)
        exp = int(exp_s)
    except ValueError:
        return False
    if exp < now:
        return False
    good = make_ticket(secret, rec_id, exp).split(".", 1)[1]
    return hmac.compare_digest(sig.encode("utf-8", "replace"), good.encode())


class RecordingsMixin:
    ss_url      = ""
    ss_user     = ""
    ss_password = ""
    _ss_lock    = threading.Lock()  # guards the fields below; never held over the network
    _ss_login_lock = threading.Lock()   # one sign-in at a time
    _ss_login_failed = (0.0, "")    # (when, why) of the last failed sign-in
    _ss_sid     = None
    _ss_cams    = None              # (fetched_at, {ip: {"id", "name"}})
    _ss_oldest  = None              # {camera id: (fetched_at, oldest start or None)}
    _ss_secret  = None

    # ── set-up ────────────────────────────────────────────────────────
    def _ss_set_credentials(self, url, user, password):
        url = str(url or "").strip().rstrip("/")
        if url and not url_ok(url):
            self.logger.warning("[Recordings] The Synology address must look like https://192.168.1.20:5001, "
                                "with nothing after the port; recordings stay off until it does.")
            url = ""
        with self._ss_lock:
            changed = (url, user, password) != (self.ss_url, self.ss_user, self.ss_password)
            self.ss_url, self.ss_user, self.ss_password = url, str(user or "").strip(), str(password or "")
            if changed:
                self._ss_sid, self._ss_cams, self._ss_oldest = None, None, None
                self._ss_login_failed = (0.0, "")

    def _ss_enabled(self):
        return bool(self.ss_url and self.ss_user and self.ss_password)

    def _ss_secret_bytes(self):
        if self._ss_secret is None:
            self._ss_secret = os.urandom(32)
        return self._ss_secret

    def _ss_context(self):
        # A Synology's own certificate is self-signed, and the recorder is on
        # the owner's network by its address, so the certificate is not
        # checked; https still keeps the login off the wire in the clear.
        return ssl._create_unverified_context() if self.ss_url.startswith("https") else None

    # ── the Web API ───────────────────────────────────────────────────
    def _ss_url_for(self, params):
        return f"{self.ss_url}/webapi/entry.cgi?" + urllib.parse.urlencode(params)

    def _ss_post_json(self, params):
        """A POST to entry.cgi (measured 14-12-2026: every call here takes
        one), so the password and session id never sit in a URL. Any failure
        comes out as SynologyProblem, whose words name no login."""
        try:
            req = urllib.request.Request(f"{self.ss_url}/webapi/entry.cgi",
                                         data=urllib.parse.urlencode(params).encode())
            with urllib.request.urlopen(req, context=self._ss_context(), timeout=SS_TIMEOUT_S) as r:
                return json.loads(r.read(4 * 1024 * 1024))
        except SynologyProblem:
            raise
        except Exception as exc:
            self.logger.debug("[Recordings] " + scrub(exc, self.ss_password, self.ss_user, self._ss_sid))
            raise SynologyProblem("the Synology did not answer") from None

    def _ss_session(self, stale=None):
        """A session id, signing in if there is none (or it is `stale`).
        The sign-in happens outside _ss_lock, one at a time; a caller waits at
        most SS_LOGIN_WAIT_S for someone else's, and a sign-in that failed in
        the last SS_LOGIN_BACKOFF seconds is answered at once, so a Synology
        that is down cannot queue up the plugin's threads."""
        with self._ss_lock:
            if stale is not None and self._ss_sid == stale:
                self._ss_sid = None
            if self._ss_sid:
                return self._ss_sid
        if not self._ss_login_lock.acquire(timeout=SS_LOGIN_WAIT_S):
            raise SynologyProblem("the Synology is slow to answer")
        try:
            with self._ss_lock:
                if self._ss_sid:
                    return self._ss_sid
                when, why = self._ss_login_failed
            if why and time.time() - when < SS_LOGIN_BACKOFF:
                raise SynologyProblem(why)
            try:
                reply = self._ss_post_json({"api": "SYNO.API.Auth", "version": 6, "method": "login",
                                            "account": self.ss_user, "passwd": self.ss_password,
                                            "session": "SurveillanceStation", "format": "sid"})
                sid = (reply.get("data") or {}).get("sid") if reply.get("success") else None
                if not sid:
                    code = (reply.get("error") or {}).get("code")
                    raise SynologyProblem("the Synology refused the login" + (f" (error {code})" if code else "")
                                          + "; check the user name and password")
            except SynologyProblem as exc:
                with self._ss_lock:
                    self._ss_login_failed = (time.time(), str(exc))
                raise
            with self._ss_lock:
                self._ss_sid, self._ss_login_failed = sid, (0.0, "")
            return sid
        finally:
            self._ss_login_lock.release()

    def _ss_call(self, params):
        """One API call with the session id, signing in first or again as
        needed. Returns data; raises SynologyProblem."""
        sid = self._ss_session()
        for attempt in (1, 2):
            reply = self._ss_post_json(dict(params, _sid=sid))
            if reply.get("success"):
                return reply.get("data") or {}
            code = (reply.get("error") or {}).get("code")
            if code in SS_RELOGIN_CODES and attempt == 1:
                sid = self._ss_session(stale=sid)
                continue
            raise SynologyProblem(f"the Synology answered error {code}")
        raise SynologyProblem("the Synology session could not be renewed")

    def _ss_cameras(self, fresh=False):
        """{camera address: {"id", "name"}} for the cameras this Synology
        user may see, cached for SS_CAMERA_TTL_S."""
        cached = self._ss_cams
        if cached and not fresh and time.time() - cached[0] < SS_CAMERA_TTL_S:
            return cached[1]
        data = self._ss_call({"api": "SYNO.SurveillanceStation.Camera", "version": 9,
                              "method": "List"})
        out = {}
        for c in data.get("cameras") or []:
            ip, cid = str(c.get("ip") or "").strip(), c.get("id")
            if not ip or isinstance(cid, bool) or not isinstance(cid, int):
                continue
            out[ip] = {"id": cid, "name": str(c.get("newName") or c.get("name") or ip)}
        self._ss_cams = (time.time(), out)
        return out

    def _ss_oldest_start(self, cam_id):
        """When the oldest recording the Synology still keeps for a camera
        began (epoch seconds), or None; cached for SS_CAMERA_TTL_S. Asked for
        one camera at a time, as two calls each."""
        cache = self._ss_oldest if self._ss_oldest is not None else {}
        self._ss_oldest = cache
        hit = cache.get(cam_id)
        if hit and time.time() - hit[0] < SS_CAMERA_TTL_S:
            return hit[1]
        oldest = None
        try:
            first = self._ss_call({"api": "SYNO.SurveillanceStation.Recording", "version": 5,
                                   "method": "List", "cameraIds": str(cam_id), "limit": 1})
            total = int(first.get("total") or 0)
            if total:
                last = self._ss_call({"api": "SYNO.SurveillanceStation.Recording", "version": 5,
                                      "method": "List", "cameraIds": str(cam_id), "limit": 1,
                                      "offset": total - 1})
                ev = (last.get("events") or [{}])[0]
                if isinstance(ev.get("startTime"), (int, float)):
                    oldest = int(ev["startTime"])
        except SynologyProblem as exc:
            self.logger.debug(f"[Recordings] oldest recording for camera {cam_id}: {exc}")
            return None                 # not cached: ask again next time
        cache[cam_id] = (time.time(), oldest)
        return oldest

    def _ss_day_events(self, cam_id, start, end):
        events, offset = [], 0
        for _ in range(SS_MAX_PAGES):
            data = self._ss_call({"api": "SYNO.SurveillanceStation.Recording", "version": 5,
                                  "method": "List", "cameraIds": str(cam_id),
                                  "fromTime": start - SS_LEAD_S, "toTime": end,
                                  "offset": offset, "limit": SS_PAGE_LIMIT})
            batch = data.get("events") or []
            events.extend(batch)
            offset += len(batch)
            if not batch or offset >= int(data.get("total") or 0):
                break
        return events

    # ── the page's question ───────────────────────────────────────────
    def handleRecordings(self, action, dev=None, callerWaitingForResult=True):
        """POST /message/com.clives.indigoplugin.dashboards/recordings/
        Body {} -> which cameras have recordings, and since when.
        Body {"host": camera address, "date": "YYYY-MM-DD"} -> that day's
        clips, gaps, and a ticket for each clip's /recording/<id> on :8177.
        Body {"all": true, "date": ...} -> every camera's sightings that day.
        Bearer-authenticated by IWS; reads only."""
        body, refused = self._request_body(action)
        if refused:
            return refused
        if not self._ss_enabled():
            return self._evo_reply({"ok": True, "enabled": False})
        known = {c.get("host"): c.get("name") for c in (self.cameras or []) if c.get("host")}
        try:
            cams = self._ss_cameras(fresh=bool(body.get("refresh")))
        except Exception as exc:
            return self._ss_failed("read the Synology's cameras", exc)
        listing = [{"host": h, "name": known[h]} for h in known if h in cams]
        host = body.get("host")
        if body.get("all"):
            # Every camera's day (3.95.0): the sightings of every camera with
            # recordings, each carrying its address; no clips, which the page
            # asks for one camera at a time when a sighting is tapped.
            day = parse_day(body.get("date"))
            if day is None or day > date.today() + timedelta(days=1):
                return self._evo_reply({"ok": False, "error": "date must be YYYY-MM-DD"}, status=400)
            start, end = day_window(day)
            hosts = {c["host"] for c in listing}
            detections, seen_from, info = self._ss_detections(
                hosts, start, end, with_host=True, budget=DETECTION_BUDGET_S * 2)
            return self._evo_reply({"ok": True, "enabled": True, "cameras": listing, "all": True,
                                    "date": day.isoformat(), "dayStart": start, "dayEnd": end,
                                    "now": int(time.time()), "detections": detections,
                                    "detectionsFrom": seen_from,
                                    "detectionsLatestFrom": info["latestFrom"],
                                    "detectionsWhy": info["why"],
                                    "detectionsPartial": info["partial"]})
        if host is None:
            return self._evo_reply({"ok": True, "enabled": True, "cameras": listing,
                                    "now": int(time.time())})
        if host not in known or host not in cams:
            return self._evo_reply({"ok": False, "enabled": True, "cameras": listing,
                                    "error": "That camera has no recordings on the Synology."},
                                   status=400)
        day = parse_day(body.get("date"))
        if day is None or day > date.today() + timedelta(days=1):
            return self._evo_reply({"ok": False, "error": "date must be YYYY-MM-DD"}, status=400)
        start, end = day_window(day)
        try:
            events = self._ss_day_events(cams[host]["id"], start, end)
        except Exception as exc:
            return self._ss_failed(f"list {known[host]}'s recordings", exc)
        now = int(time.time())
        oldest = self._ss_oldest_start(cams[host]["id"])
        clips = clips_from_events(events, start, end)
        expires, secret = now + SS_TICKET_TTL_S, self._ss_secret_bytes()
        for c in clips:
            c["src"] = f"/recording/{c['id']}?t={make_ticket(secret, c['id'], expires)}"
        detections, seen_from, _info = self._ss_detections(host, start, end)
        return self._evo_reply({"ok": True, "enabled": True, "cameras": listing,
                                "host": host, "name": known[host], "date": day.isoformat(),
                                "oldest": oldest,
                                "dayStart": start, "dayEnd": end, "now": now,
                                "clips": clips,
                                "detections": detections,
                                "detectionsFrom": seen_from,
                                "gaps": gaps_between(clips, start, end, now,
                                                     since=oldest)})

    def _ss_detection_devices(self, hosts):
        """[(device id, kind, host)] of the DahuaEvents devices watching these
        cameras (one address, or a set of them). Switched-off ones too: their
        history is still the camera's."""
        hosts = {hosts} if isinstance(hosts, str) else set(hosts or ())
        hosts.discard("")
        if indigo is None or not hosts:
            return []
        out = []
        try:
            for dev in indigo.devices.iter(DETECTION_PLUGIN):
                where = str(getattr(dev, "address", "") or "").strip()
                if where not in hosts:
                    continue
                kind = detection_kind(dev)
                if kind:
                    out.append((int(dev.id), kind, where))
        except Exception as exc:
            self.logger.debug(f"[Recordings] could not list detection devices: {exc}")
            return []
        return out

    def _ss_detections(self, host, start, end, with_host=False, budget=DETECTION_BUDGET_S):
        """(detections, from, info) for the camera in [start, end) - or for
        every camera in a set of addresses, each sighting then carrying its
        host (with_host). `detections` oldest first; `from` the oldest history
        any device still has. (None, None, info) when there is nothing to
        show, info["why"] saying whether nothing records sightings for these
        cameras ("none") or the history could not be read ("unreadable"), so
        the page can leave the list out rather than say nothing was seen.
        info["latestFrom"] is the newest of the cameras' oldest history, and
        info["partial"] says the time budget ran out before every device was
        read. Never raises: the recordings come first."""
        info = {"why": None, "partial": False, "latestFrom": None}
        devices = self._ss_detection_devices(host)
        if not devices:
            info["why"] = "none"
            return None, None, info
        began = time.monotonic()
        try:
            hist = self._history()
            conn = hist.connect()
        except Exception as exc:
            self.logger.debug(f"[Recordings] no history for detections: {exc}")
            info["why"] = "unreadable"
            return None, None, info
        found, oldest, read_any, firsts = [], None, False, {}
        try:
            ep = hist.epoch("ts")
            lo, hi = int(start) - DETECTION_MARGIN_S, int(end) + DETECTION_MARGIN_S
            for dev_id, kind, where in devices:
                if time.monotonic() - began > budget:
                    self.logger.debug("[Recordings] detections: history too slow, gave up")
                    info["partial"] = True
                    break
                table = hist.quote(f"device_history_{dev_id}")
                try:
                    if "lastdetection" not in hist.column_names(conn, dev_id):
                        continue
                    first = conn.execute(f"SELECT {ep} FROM {table} ORDER BY id LIMIT 1").fetchone()
                    rows = conn.execute(
                        f"SELECT lastdetection, {ep} FROM {table} "
                        f"WHERE lastdetection IS NOT NULL AND {ep} >= {lo} AND {ep} < {hi} "
                        f"ORDER BY id DESC LIMIT {DETECTION_ROW_LIMIT}")
                except Exception as exc:
                    self.logger.debug(f"[Recordings] detections of device {dev_id}: {exc}")
                    if hist.backend != "sqlite":
                        break           # one failed psql is enough to know
                    continue
                read_any = True
                if first and first[0] is not None:
                    try:
                        t0 = int(float(first[0]))
                        oldest = t0 if oldest is None else min(oldest, t0)
                        firsts[where] = min(firsts.get(where, t0), t0)
                    except (TypeError, ValueError):
                        pass
                got = detections_from_rows(rows, kind, start, end)
                if with_host:
                    for d in got:
                        d["host"] = where
                found.extend(got)
        finally:
            try:
                conn.close()
            except Exception:
                pass
        if not read_any:
            info["why"] = "unreadable"
            return None, None, info
        found.sort(key=lambda d: (d["at"], d.get("host", ""), d["kind"]))
        info["latestFrom"] = max(firsts.values()) if firsts else None
        return found, oldest, info

    def _ss_failed(self, doing, exc):
        """The page's answer when the Synology could not be asked: our own
        words only (SynologyProblem's name no login), and the event log gets
        the same, scrubbed. A WARNING once per run of failures, not per poll."""
        why = str(exc) if isinstance(exc, SynologyProblem) else "something went wrong reading the Synology"
        if not isinstance(exc, SynologyProblem):
            self.logger.debug("[Recordings] " + scrub(exc, self.ss_password, self.ss_user, self._ss_sid))
        now = time.time()
        if now - getattr(self, "_ss_warned_at", 0) > 600:
            self._ss_warned_at = now
            self.logger.warning(f"[Recordings] Could not {doing}: {why}.")
        return self._evo_reply({"ok": False, "enabled": True,
                                "error": f"Could not {doing}: {why}."})

    # ── the :8177 route ───────────────────────────────────────────────
    def _ss_stream(self, handler, rec_id, ticket):
        """Answer GET /recording/<id>?t=<ticket> on the :8177 server: check
        the ticket, then pass the Synology's MP4 through, byte ranges and all.
        The caller has already checked the Host and the source address."""
        if not (self._ss_enabled() and ticket_ok(self._ss_secret_bytes(), rec_id, ticket, time.time())):
            handler.send_error(403, "forbidden")
            return
        want = handler.headers.get("Range")
        if want and not RANGE_RE.fullmatch(want.strip()):
            want = None                 # only a plain bytes=a-b is passed on
        upstream, sid = None, None
        for attempt in (1, 2):
            try:
                sid = self._ss_session(stale=sid if attempt == 2 else None)
                req = urllib.request.Request(
                    self._ss_url_for({"api": "SYNO.SurveillanceStation.Recording", "version": 6,
                                      "method": "Stream", "recordingId": int(rec_id), "dsId": 0,
                                      "_sid": sid}),
                    headers={"Range": want.strip()} if want else {})
                resp = urllib.request.urlopen(req, context=self._ss_context(), timeout=30)
            except Exception as exc:
                # One line per stream would fill the log while the Synology is
                # down: the page says so to the viewer, the log hears it once.
                why = str(exc) if isinstance(exc, SynologyProblem) else type(exc).__name__
                self.logger.debug("[Recordings] stream " + scrub(f"{rec_id} failed: {exc}", self.ss_password,
                                                                  self.ss_user, sid))
                handler.send_error(502, "the Synology did not answer")
                if not isinstance(exc, SynologyProblem):
                    self._ss_failed(f"play recording {rec_id}", SynologyProblem(why.lower()))
                return
            ctype = (resp.headers.get("Content-Type") or "").split(";")[0].strip().lower()
            if not (ctype.startswith("video/") or ctype == "application/octet-stream"):
                # Not video: an error. An expired session is asked again once.
                try:
                    code = (json.loads(resp.read(65536)).get("error") or {}).get("code")
                except Exception:
                    code = None
                resp.close()
                if code in SS_RELOGIN_CODES and attempt == 1:
                    continue
                handler.send_error(404 if code in (400, 401, 402) else 502,
                                   f"the Synology answered error {code}")
                return
            upstream = resp
            break
        if upstream is None:
            handler.send_error(502, "the Synology session could not be renewed")
            return
        with upstream:
            crange = upstream.headers.get("Content-Range") or ""
            length = upstream.headers.get("Content-Length")
            whole = False
            try:
                span, total = crange.split(" ", 1)[1].split("/")
                lo, hi = span.split("-")
                whole = int(lo) == 0 and int(hi) + 1 == int(total)
            except (IndexError, ValueError):
                pass
            status = 206 if (want and crange) or (crange and not whole) else 200
            handler.send_response(status)
            handler.send_header("Content-Type", "video/mp4")
            handler.send_header("Accept-Ranges", "bytes")
            if status == 206:
                handler.send_header("Content-Range", crange)
            if length and length.isdigit():
                handler.send_header("Content-Length", length)
            handler.send_header("Cache-Control", "private, no-store")
            handler.send_header("X-Content-Type-Options", "nosniff")
            handler.end_headers()
            # A paused video stops reading; give it time before the socket
            # timeout drops the connection (the browser asks again anyway).
            try:
                handler.connection.settimeout(300)
            except Exception:
                pass
            try:
                while True:
                    chunk = upstream.read(STREAM_CHUNK)
                    if not chunk:
                        break
                    handler.wfile.write(chunk)
            except (OSError, http.client.HTTPException):
                # The viewer moved on (seeking, closing, a new range), or the
                # Synology stopped part way (IncompleteRead on a restart).
                pass
