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
# Version:     1.5 (3.106.2: the stream request is a POST, so the session id is never in a
#              URL; an http:// Synology address is warned about once)
#
# 1.4 (3.106.1): the sign-out uses the plugin's own context, is skipped when the
# Synology was just down, and never holds shutdown past about 2 s.
#
# 1.3 (review 16-12-2026): the Synology and SQL Logger work runs on the
# plugin's off-path pool, never the dispatch thread; a failed read says so;
# odd requests get a 400; Synology errors in words; the session is signed out.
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
#     (20-12-2026: a POST with the parameters in its body gets the same 206
#     and honours Range; with no session id at all it answers error 105.)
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
from datetime import date, datetime, timedelta, timezone

try:
    import indigo  # noqa: F401  (absent under the tests' stub)
except ImportError:
    indigo = None

# Synology error codes meaning "sign in again": 105 no permission for the
# session, 106 session timed out, 107 session interrupted by another login,
# 119 sid not found.
SS_RELOGIN_CODES = {105, 106, 107, 119}
SS_CAMERA_TTL_S  = 600          # camera list and oldest recordings
SS_EMPTY_TTL_S   = 30           # an empty camera list: the fix is often on the Synology
SS_REFRESH_MIN_S = 30           # "look again" cannot ask more often than this
SS_OLDEST_FAIL_S = 60           # a failed oldest-recording read is not asked again sooner
SS_TICKET_TTL_S  = 6 * 3600     # how long a page may keep playing a clip
SS_PAGE_LIMIT    = 200
SS_MAX_PAGES     = 10           # a day is 24 one-hour files; 2,000 is plenty
# List's fromTime/toTime choose recordings that START in the window (measured
# 14-12-2026: the 11:47pm-12:47am file was left out of a midnight-to-midnight
# day), so ask from this far before the day and keep those that overlap it.
SS_LEAD_S        = 3 * 3600
STREAM_CHUNK     = 64 * 1024
# Under the page's own 12 s request time (DashUI.message), so a slow Synology
# is reported as the Synology's fault, not the plugin's.
SS_TIMEOUT_S     = 8
SS_DOWN_BACKOFF  = 30           # after the Synology did not answer, answer at once for this long
SS_LOGOUT_TIMEOUT_S = 2
# The page's question runs on the off-path pool (review 16-12-2026): a
# Synology that is asleep or a history that is locked must never hold the
# one thread every dashboard shares. The handler waits this long at most and
# answers "pending"; DashUI.message asks again.
REC_TTL_S        = 20
REC_WAIT_S       = 0.15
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
    """A date from "YYYY-MM-DD", or None. Years before 2000 are refused: no
    recorder holds them, and year 1 cannot even be turned into a time."""
    if not isinstance(text, str):
        return None
    try:
        day = datetime.strptime(text, "%Y-%m-%d").date()
    except ValueError:
        return None
    return day if day.year >= 2000 else None


# Synology error codes in words (review 16-12-2026). A sign-in has its own
# list, as the same numbers mean other things there.
SS_LOGIN_WORDS = {
    400: "the user name or password is wrong",
    401: "that user's account is switched off on the Synology",
    402: "that user may not sign in to Surveillance Station",
    403: "that user needs a two-step code, which the plugin cannot give",
    404: "that user needs a two-step code, which the plugin cannot give",
    406: "that user must set up two-step sign-in, which the plugin cannot use",
    407: "the Synology has blocked this Mac's address after too many failed sign-ins",
    408: "that user's password has run out and must be changed",
    409: "that user's password has run out and must be changed",
    410: "that user's password must be changed",
}
SS_CALL_WORDS = {
    102: "the Synology does not have Surveillance Station's web interface",
    103: "the Synology does not know that request",
    104: "the Synology's Surveillance Station is too old for this request",
    105: "the Synology user may not do that",
    106: "the Synology session ran out",
    107: "the Synology session was ended by another sign-in",
    119: "the Synology session was lost",
}


def login_words(code):
    """Why a sign-in was refused, in words, with the Synology's number."""
    words = SS_LOGIN_WORDS.get(code, "the Synology refused the login")
    return words + (f" (Synology error {code})" if code is not None else "")


def call_words(code):
    """Why a request was refused, in words, with the Synology's number."""
    words = SS_CALL_WORDS.get(code, "the Synology refused the request")
    return words + (f" (Synology error {code})" if code is not None else "")


def day_window(day):
    """(start, end) epoch seconds of one day in this Mac's own zone, which is
    the house's. Midnight to the next midnight, so a clock-change day is 23 or
    25 hours long."""
    start = datetime(day.year, day.month, day.day).timestamp()
    nxt = day + timedelta(days=1)
    return int(start), int(datetime(nxt.year, nxt.month, nxt.day).timestamp())


def day_asked(text):
    """(day, start, end) for a request's "date", or None when it is not a
    date this page can show: not YYYY-MM-DD, before 2000, after tomorrow, or
    one the clock cannot place."""
    day = parse_day(text)
    if day is None or day > date.today() + timedelta(days=1):
        return None
    try:
        start, end = day_window(day)
    except (ValueError, OverflowError, OSError):
        return None
    return day, start, end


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
    _ss_cams    = None              # (fetched_at, {ip: [{"id", "name"}, ...]}), oldest id first
    _ss_oldest  = None              # {camera id: (fetched_at, oldest start or None, ok)}
    _ss_secret  = None
    _ss_down_at = 0.0               # when the Synology last did not answer
    _ss_shared_warned = frozenset() # addresses already reported as shared by channels
    _ss_no_history_warned = False   # the one "sightings need SQL Logger" line

    # ── set-up ────────────────────────────────────────────────────────
    def _ss_set_credentials(self, url, user, password):
        url = str(url or "").strip().rstrip("/")
        if url and not url_ok(url):
            self.logger.warning("[Recordings] The Synology address must look like https://192.168.1.20:5001, "
                                "with nothing after the port; recordings stay off until it does.")
            url = ""
        with self._ss_lock:
            changed = (url, user, password) != (self.ss_url, self.ss_user, self.ss_password)
            old = (self.ss_url, self._ss_sid) if changed else None
            self.ss_url, self.ss_user, self.ss_password = url, str(user or "").strip(), str(password or "")
            if changed:
                self._ss_sid, self._ss_cams, self._ss_oldest = None, None, None
                self._ss_login_failed, self._ss_down_at = (0.0, ""), 0.0
        if changed and url.startswith("http://"):
            # Said once per address (3.106.2): it works, but the login then
            # crosses the network as plain text.
            self.logger.warning("[Recordings] The Synology address starts with http://, so its login "
                                "crosses the network unprotected. Use https:// and the Synology's "
                                "https port (5001 unless it was changed).")
        if old and old[0] and old[1]:
            # The old session is signed out in the background: the Synology
            # would otherwise keep it idle until it timed out.
            threading.Thread(target=self._ss_logout, args=old, daemon=True,
                             name="dashboards-ss-logout").start()

    def _ss_logout(self, url=None, sid=None):
        """Sign a Surveillance Station session out, quickly and quietly.
        With no arguments, the current one (the plugin's shutdown).

        3.106.1: it uses the plugin's own connection rule (_ss_context), is
        skipped when the Synology did not answer in the last SS_DOWN_BACKOFF
        seconds, and the whole sign-out, address lookup included, runs on a
        daemon thread that is waited for SS_LOGOUT_TIMEOUT_S at most. The
        urlopen timeout does not cover a slow address lookup, so on its own
        it could hold the plugin's shutdown far longer."""
        if url is None:
            with self._ss_lock:
                url, sid, self._ss_sid = self.ss_url, self._ss_sid, None
        if not (url and sid):
            return
        if time.time() - self._ss_down_at < SS_DOWN_BACKOFF:
            self.logger.debug("[Recordings] sign-out skipped: the Synology did not answer a moment ago")
            return
        ctx = self._ss_context(url)

        def send():
            try:
                req = urllib.request.Request(f"{url}/webapi/entry.cgi", data=urllib.parse.urlencode(
                    {"api": "SYNO.API.Auth", "version": 6, "method": "logout",
                     "session": "SurveillanceStation", "_sid": sid}).encode())
                with urllib.request.urlopen(req, context=ctx, timeout=SS_LOGOUT_TIMEOUT_S) as r:
                    r.read(65536)
            except Exception as exc:
                try:
                    self.logger.debug("[Recordings] sign-out: " + scrub(exc, sid))
                except Exception:
                    pass
        t = threading.Thread(target=send, daemon=True, name="dashboards-ss-signout")
        t.start()
        t.join(SS_LOGOUT_TIMEOUT_S)

    def _ss_enabled(self):
        return bool(self.ss_url and self.ss_user and self.ss_password)

    def _ss_secret_bytes(self):
        if self._ss_secret is None:
            self._ss_secret = os.urandom(32)
        return self._ss_secret

    def _ss_context(self, url=None):
        # A Synology's own certificate is self-signed, and the recorder is on
        # the owner's network by its address, so the certificate is not
        # checked; https still keeps the login off the wire in the clear.
        # `url` is for signing out an old address after a change (3.106.1).
        url = self.ss_url if url is None else url
        return ssl._create_unverified_context() if url.startswith("https") else None

    # ── the Web API ───────────────────────────────────────────────────
    def _ss_post_request(self, params, headers=None):
        """A POST to entry.cgi with every parameter in the body, so the
        password and session id never sit in a URL (where a proxy or the
        Synology's own access log could keep them)."""
        return urllib.request.Request(f"{self.ss_url}/webapi/entry.cgi",
                                      data=urllib.parse.urlencode(params).encode(),
                                      headers=headers or {})

    def _ss_post_json(self, params):
        """A POST to entry.cgi (measured 14-12-2026: every call here takes
        one), so the password and session id never sit in a URL. Any failure
        comes out as SynologyProblem, whose words name no login. After the
        Synology has not answered, calls for the next SS_DOWN_BACKOFF seconds
        are answered at once rather than each waiting out the timeout."""
        if time.time() - self._ss_down_at < SS_DOWN_BACKOFF:
            raise SynologyProblem("the Synology did not answer")
        try:
            req = self._ss_post_request(params)
            with urllib.request.urlopen(req, context=self._ss_context(), timeout=SS_TIMEOUT_S) as r:
                reply = json.loads(r.read(4 * 1024 * 1024))
        except SynologyProblem:
            raise
        except Exception as exc:
            self.logger.debug("[Recordings] " + scrub(exc, self.ss_password, self.ss_user, self._ss_sid))
            if not isinstance(exc, (urllib.error.HTTPError, ValueError)):
                self._ss_down_at = time.time()      # no answer at all, not a bad one
            raise SynologyProblem("the Synology did not answer") from None
        if not isinstance(reply, dict):
            raise SynologyProblem("the Synology gave an answer the plugin could not read")
        self._ss_down_at = 0.0
        return reply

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
                data = reply.get("data") if isinstance(reply.get("data"), dict) else {}
                sid = data.get("sid") if reply.get("success") else None
                if not sid or not isinstance(sid, str):
                    err = reply.get("error") if isinstance(reply.get("error"), dict) else {}
                    raise SynologyProblem(login_words(err.get("code")))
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
                data = reply.get("data")
                return data if isinstance(data, dict) else {}
            err = reply.get("error") if isinstance(reply.get("error"), dict) else {}
            code = err.get("code")
            if code in SS_RELOGIN_CODES and attempt == 1:
                sid = self._ss_session(stale=sid)
                continue
            raise SynologyProblem(call_words(code))
        raise SynologyProblem("the Synology session could not be renewed")

    def _ss_cameras(self, fresh=False, names=None):
        """{camera address: {"id", "name"}} for the cameras this Synology
        user may see, cached for SS_CAMERA_TTL_S (an empty list only for
        SS_EMPTY_TTL_S, as the fix for it is made on the Synology). `fresh`
        asks again, at most every SS_REFRESH_MIN_S. Where several channels
        share one address (a multi-lens camera, an encoder), the one whose
        Synology name is the dashboards' name for it is used, else the first
        listed, and the event log says so once. `names`: address -> name."""
        cached = self._ss_cams
        age = time.time() - cached[0] if cached else None
        if cached is not None and age < (SS_CAMERA_TTL_S if cached[1] else SS_EMPTY_TTL_S) \
                and not (fresh and age >= SS_REFRESH_MIN_S):
            by_ip = cached[1]
        else:
            data = self._ss_call({"api": "SYNO.SurveillanceStation.Camera", "version": 9,
                                  "method": "List"})
            by_ip = {}
            cams = data.get("cameras")
            for c in cams if isinstance(cams, list) else []:
                if not isinstance(c, dict):
                    continue
                ip, cid = str(c.get("ip") or "").strip(), c.get("id")
                if not ip or isinstance(cid, bool) or not isinstance(cid, int):
                    continue
                by_ip.setdefault(ip, []).append(
                    {"id": cid, "name": str(c.get("newName") or c.get("name") or ip)})
            for chans in by_ip.values():
                chans.sort(key=lambda c: c["id"])
            self._ss_cams = (time.time(), by_ip)
        out = {}
        for ip, chans in (by_ip or {}).items():
            if isinstance(chans, dict):     # an older cache shape
                out[ip] = chans
                continue
            want = str((names or {}).get(ip) or "").strip().lower()
            pick = next((c for c in chans if want and c["name"].strip().lower() == want), chans[0])
            out[ip] = pick
            if len(chans) > 1 and ip not in self._ss_shared_warned:
                self._ss_shared_warned = self._ss_shared_warned | {ip}
                self.logger.warning(
                    f"[Recordings] The Synology has {len(chans)} channels at {ip}, and Recordings plays "
                    f"the one called '{pick['name']}'. Give the dashboards' camera the same name "
                    f"as the channel you want.")
        return out

    def _ss_oldest_start(self, cam_id):
        """When the oldest recording the Synology still keeps for a camera
        began (epoch seconds), or None; cached for SS_CAMERA_TTL_S. Asked for
        one camera at a time, as two calls each."""
        cache = self._ss_oldest if self._ss_oldest is not None else {}
        self._ss_oldest = cache
        hit = cache.get(cam_id)
        if hit and time.time() - hit[0] < (SS_CAMERA_TTL_S if hit[2] else SS_OLDEST_FAIL_S):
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
                evs = last.get("events")
                ev = evs[0] if isinstance(evs, list) and evs and isinstance(evs[0], dict) else {}
                if isinstance(ev.get("startTime"), (int, float)) and not isinstance(ev.get("startTime"), bool):
                    oldest = int(ev["startTime"])
        except Exception as exc:
            # Any failure, a strange reply included: the day still lists. It
            # is asked again after SS_OLDEST_FAIL_S, not on every poll.
            self.logger.debug(f"[Recordings] oldest recording for camera {cam_id}: {exc}")
            cache[cam_id] = (time.time(), None, False)
            return None
        cache[cam_id] = (time.time(), oldest, True)
        return oldest

    def _ss_day_events(self, cam_id, start, end):
        events, offset = [], 0
        for _ in range(SS_MAX_PAGES):
            data = self._ss_call({"api": "SYNO.SurveillanceStation.Recording", "version": 5,
                                  "method": "List", "cameraIds": str(cam_id),
                                  "fromTime": start - SS_LEAD_S, "toTime": end,
                                  "offset": offset, "limit": SS_PAGE_LIMIT})
            batch = data.get("events")
            batch = batch if isinstance(batch, list) else []
            events.extend(batch)
            offset += len(batch)
            try:
                total = int(data.get("total") or 0)
            except (TypeError, ValueError):
                total = 0
            if not batch or offset >= total:
                break
        return events

    # ── the page's question ───────────────────────────────────────────
    def handleRecordings(self, action, dev=None, callerWaitingForResult=True):
        """POST /message/com.clives.indigoplugin.dashboards/recordings/
        Body {} -> which cameras have recordings, and since when.
        Body {"host": camera address, "date": "YYYY-MM-DD"} -> that day's
        clips, gaps, and a ticket for each clip's /recording/<id> on :8177.
        Body {"all": true, "date": ...} -> every camera's sightings that day.
        {"refresh": true} asks the Synology for its cameras again.
        Bearer-authenticated by IWS; reads only.

        Only the checks that cost nothing run here. The Synology and SQL
        Logger work runs on the off-path pool (review 16-12-2026): this
        handler is on the one thread every dashboard shares, and a Synology
        that is asleep took up to 15 s a call. Until the answer is ready the
        page is told it is pending, and DashUI.message asks again."""
        body, refused = self._request_body(action)
        if refused:
            return refused
        if not self._ss_enabled():
            return self._evo_reply({"ok": True, "enabled": False})
        host, every = body.get("host"), bool(body.get("all"))
        if host is not None and not isinstance(host, str):
            return self._evo_reply({"ok": False, "error": "host must be a camera address"}, status=400)
        asked = None
        if every or host is not None:
            asked = day_asked(body.get("date"))
            if asked is None:
                return self._evo_reply({"ok": False, "error": "date must be YYYY-MM-DD"}, status=400)
        known = {c.get("host"): c.get("name") for c in (self.cameras or [])
                 if isinstance(c, dict) and isinstance(c.get("host"), str) and c.get("host")}
        if not every and host is not None and host not in known:
            return self._evo_reply({"ok": False, "enabled": True,
                                    "error": "That camera has no recordings on the Synology."},
                                   status=400)
        what = "all" if every else (host or "")
        key = f"recordings:{what}:{asked[0].isoformat() if asked else ''}"
        fresh = bool(body.get("refresh"))
        if fresh:
            self._offpath_forget(key)
        lanes = getattr(self, "OFFPATH_LANES", None) or {}
        state, got = self._offpath_get(
            key, lambda: self._rec_answer(every, host, asked, known, fresh), REC_TTL_S,
            wait=REC_WAIT_S, lane="recordings" if "recordings" in lanes else None)
        if state == "pending":
            return self._evo_reply({"ok": False, "pending": True, "enabled": True,
                                    "error": "Still asking the Synology."}, status=503)
        if state != "fresh" or not isinstance(got, dict):
            # _rec_answer never raises, so this is a fault of the plugin's own
            self.logger.debug(f"[Recordings] {key} failed: {got}")
            return self._evo_reply({"ok": False, "enabled": True,
                                    "error": "Something went wrong reading the recordings."}, status=500)
        reply = dict(got["body"])
        reply["now"] = int(time.time())
        if reply.get("clips"):
            # Tickets are made for each answer, never kept in the cache, so a
            # page always gets six hours from the moment it asked.
            expires, secret = reply["now"] + SS_TICKET_TTL_S, self._ss_secret_bytes()
            reply["clips"] = [dict(c, src=f"/recording/{c['id']}?t={make_ticket(secret, c['id'], expires)}")
                              for c in reply["clips"]]
        return self._evo_reply(reply, status=got.get("status", 200))

    def _rec_answer(self, every, host, asked, known, fresh=False):
        """The answer to the page's question, built on an off-path worker:
        {"status", "body"}. Never raises: a failure is an answer that says so."""
        try:
            return self._rec_build(every, host, asked, known, fresh)
        except Exception as exc:
            return {"status": 200, "body": self._ss_failed("read the recordings", exc)}

    def _rec_build(self, every, host, asked, known, fresh):
        try:
            cams = self._ss_cameras(fresh=fresh, names=known)
        except Exception as exc:
            return {"status": 200, "body": self._ss_failed("read the Synology's cameras", exc)}
        listing = [{"host": h, "name": known[h]} for h in known if h in cams]
        if every:
            # Every camera's day (3.95.0): the sightings of every camera with
            # recordings, each carrying its address; no clips, which the page
            # asks for one camera at a time when a sighting is tapped.
            day, start, end = asked
            hosts = {c["host"] for c in listing}
            detections, seen_from, info = self._ss_detections(
                hosts, start, end, with_host=True, budget=DETECTION_BUDGET_S * 2)
            return {"status": 200, "body": {
                "ok": True, "enabled": True, "cameras": listing, "all": True,
                "date": day.isoformat(), "dayStart": start, "dayEnd": end,
                "detections": detections, "detectionsFrom": seen_from,
                "detectionsLatestFrom": info["latestFrom"], "detectionsWhy": info["why"],
                "detectionsPartial": info["partial"]}}
        if host is None:
            return {"status": 200, "body": {"ok": True, "enabled": True, "cameras": listing}}
        if host not in cams:
            return {"status": 400, "body": {"ok": False, "enabled": True, "cameras": listing,
                                            "error": "That camera has no recordings on the Synology."}}
        day, start, end = asked
        try:
            events = self._ss_day_events(cams[host]["id"], start, end)
        except Exception as exc:
            return {"status": 200, "body": self._ss_failed(f"list {known[host]}'s recordings", exc)}
        now = int(time.time())
        oldest = self._ss_oldest_start(cams[host]["id"])
        clips = clips_from_events(events, start, end)
        detections, seen_from, info = self._ss_detections(host, start, end)
        return {"status": 200, "body": {
            "ok": True, "enabled": True, "cameras": listing,
            "host": host, "name": known[host], "date": day.isoformat(),
            "oldest": oldest, "dayStart": start, "dayEnd": end,
            "clips": clips, "detections": detections, "detectionsFrom": seen_from,
            "detectionsWhy": info["why"], "detectionsPartial": info["partial"],
            "gaps": gaps_between(clips, start, end, now, since=oldest)}}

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
        cameras ("none": no detection devices, no SQL Logger database, or no
        device with a lastDetection history) or the history could not be read
        just now ("unreadable"), so the page can leave the list out rather
        than say nothing was seen. info["latestFrom"] is the newest of the
        cameras' oldest history, and info["partial"] says some device could
        not be read - the time budget ran out, or its read failed - so the
        list may be missing sightings. Never raises: the recordings come first.

        Each device's day is read by a primary-key range (review 16-12-2026),
        as Timeline and Graphs do: the history has no index on ts, so a ts
        test alone walks the whole table and holds off SQL Logger's writes."""
        info = {"why": None, "partial": False, "latestFrom": None}
        devices = self._ss_detection_devices(host)
        if not devices:
            info["why"] = "none"
            return None, None, info
        began, hist = time.monotonic(), None
        try:
            hist = self._history()
            conn = hist.connect()
        except Exception as exc:
            self.logger.debug(f"[Recordings] no history for detections: {exc}")
            if self._ss_history_absent(exc, hist):
                self._ss_warn_no_history()
                info["why"] = "none"
            else:
                info["why"] = "unreadable"
            return None, None, info
        found, oldest, read_any, firsts, failed = [], None, False, {}, False
        try:
            ep = hist.epoch("ts")
            lo, hi = int(start) - DETECTION_MARGIN_S, int(end) + DETECTION_MARGIN_S
            lo_utc = datetime.fromtimestamp(lo, timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
            hi_utc = datetime.fromtimestamp(hi, timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
            pk_window = getattr(self, "_pk_window", None)
            for dev_id, kind, where in devices:
                if time.monotonic() - began > budget:
                    self.logger.debug("[Recordings] detections: history too slow, gave up")
                    info["partial"] = True
                    break
                name = f"device_history_{dev_id}"
                table = hist.quote(name)
                try:
                    if "lastdetection" not in hist.column_names(conn, dev_id):
                        continue
                    first = conn.execute(f"SELECT {ep} FROM {table} ORDER BY id LIMIT 1").fetchone()
                    pk_lo, pk_hi = pk_window(hist, conn, name, lo_utc, hi_utc) if pk_window else (None, None)
                    pk_sql, pk_args = "", []
                    if pk_lo is not None:
                        pk_sql, pk_args = pk_sql + " AND id >= ?", pk_args + [int(pk_lo)]
                    if pk_hi is not None:
                        pk_sql, pk_args = pk_sql + " AND id < ?", pk_args + [int(pk_hi)]
                    rows = conn.execute(
                        f"SELECT lastdetection, {ep} FROM {table} "
                        f"WHERE lastdetection IS NOT NULL{pk_sql} AND {ep} >= {lo} AND {ep} < {hi} "
                        f"ORDER BY id DESC LIMIT {DETECTION_ROW_LIMIT}", tuple(pk_args))
                    got = detections_from_rows(rows, kind, start, end)
                except Exception as exc:
                    self.logger.debug(f"[Recordings] detections of device {dev_id}: {exc}")
                    failed = True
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
                if with_host:
                    for d in got:
                        d["host"] = where
                found.extend(got)
        finally:
            try:
                conn.close()
            except Exception:
                pass
        if failed:
            info["partial"] = True
        if not read_any:
            if failed or info["partial"]:
                info["why"] = "unreadable"
            else:
                # Every device was looked at and none has a lastDetection
                # history: nothing records sightings here, which will not
                # change by asking again in a minute.
                self._ss_warn_no_history()
                info["why"] = "none"
            return None, None, info
        found.sort(key=lambda d: (d["at"], d.get("host", ""), d["kind"]))
        info["latestFrom"] = max(firsts.values()) if firsts else None
        return found, oldest, info

    @staticmethod
    def _ss_history_absent(exc, hist):
        """True when the history cannot be read because there is none (no
        SQL Logger database file), not because it is busy just now."""
        try:
            import history_db
            absent = isinstance(exc, history_db.HistoryUnavailable)
        except Exception:
            absent = type(exc).__name__ == "HistoryUnavailable"
        return bool(absent and hist is not None and getattr(hist, "backend", "") == "sqlite")

    def _ss_warn_no_history(self):
        if not self._ss_no_history_warned:
            self._ss_no_history_warned = True
            self.logger.warning("[Recordings] The cameras' sightings need SQL Logger to keep the history of "
                                "their DahuaEvents devices. None is kept yet, so the Recordings page "
                                "lists recordings only.")

    def _ss_failed(self, doing, exc):
        """The page's answer when the Synology could not be asked: our own
        words only (SynologyProblem's name no login), and the event log gets
        the same, scrubbed. A WARNING once per run of failures, not per poll.
        Returns the reply's body; the caller sends it."""
        why = str(exc) if isinstance(exc, SynologyProblem) else "something went wrong reading the Synology"
        if not isinstance(exc, SynologyProblem):
            self.logger.debug("[Recordings] " + scrub(exc, self.ss_password, self.ss_user, self._ss_sid))
        now = time.time()
        if now - getattr(self, "_ss_warned_at", 0) > 600:
            self._ss_warned_at = now
            self.logger.warning(f"[Recordings] Could not {doing}: {why}.")
        return {"ok": False, "enabled": True, "error": f"Could not {doing}: {why}."}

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
                # A POST like every other call (3.106.2): the Stream answers
                # a POST with the same 206 and honours its Range (measured
                # 20-12-2026), so the session id stays out of the URL.
                req = self._ss_post_request(
                    {"api": "SYNO.SurveillanceStation.Recording", "version": 6,
                     "method": "Stream", "recordingId": int(rec_id), "dsId": 0, "_sid": sid},
                    headers={"Range": want.strip()} if want else None)
                resp = urllib.request.urlopen(req, context=self._ss_context(), timeout=30)
            except Exception as exc:
                # One line per stream would fill the log while the Synology is
                # down: the page says so to the viewer, the log hears it once.
                if isinstance(exc, SynologyProblem):
                    why = str(exc)
                elif isinstance(exc, urllib.error.HTTPError):
                    why = f"the Synology answered HTTP {exc.code}"
                else:
                    why = "the Synology did not answer"
                self.logger.debug("[Recordings] stream " + scrub(f"{rec_id} failed: {exc}", self.ss_password,
                                                                  self.ss_user, sid))
                handler.send_error(502, "the Synology did not answer")
                if not isinstance(exc, SynologyProblem):
                    self._ss_failed(f"play recording {rec_id}", SynologyProblem(why))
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
                                   "the Synology has no such recording" if code in (400, 401, 402)
                                   else call_words(code))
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
