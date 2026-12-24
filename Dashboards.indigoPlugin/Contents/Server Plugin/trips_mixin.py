#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    trips_mixin.py
# Description: Trips (3.111.0): the Trips page's server side. It lists the trip
#              maps that something else saves in the "Trip Maps" folder, hands
#              out signed addresses for their pictures on the plugin's :8177
#              server, and deletes one when asked. It draws no maps.
# Author:      CliveS & Claude Opus 5.6
# Date:        24-12-2026
# Version:     1.0
#
# The folder is beside "Python Scripts", so no setting and no browser can point
# it elsewhere. In it:
#   <id>.png          the big picture. These are the list: a map exists when
#                     its big picture does.
#   page/<id>.png     the same trip shaped for a phone      (may be missing)
#   page/<id>.jpg     small, for the list                   (may be missing)
#   page/<id>.json    the words                             (may be missing)
# Only plain files with plain names are read, served or deleted: no links, no
# folders, no name that begins with a dot.
#
# The words and pictures say where somebody has been. They go only to a page
# that holds the API key, never over the reflector, and nothing about a place
# is written to the log.

import hashlib
import hmac
import json
import math
import os
import re
import stat
import time
import urllib.parse
from datetime import datetime

from recordings_mixin import SS_TICKET_TTL_S

try:
    import indigo  # noqa: F401  (absent under the tests' stub)
except ImportError:
    indigo = None

TRIPS_FOLDER      = "Trip Maps"
TRIPS_LIST_TTL_S  = 5            # the folder is read at most this often
TRIPS_WAIT_S      = 0.15         # then the page is told "pending" and asks again
TRIPS_LIMIT       = 60           # maps in one answer, unless the page says
TRIPS_LIMIT_MAX   = 500
TRIPS_WORDS_MAX   = 32 * 1024    # a real words file is about 1 KB
TRIPS_PICTURE_MAX = 20 * 1024 * 1024

# kind of picture -> (folder inside Trip Maps, ending, content type)
TRIPS_PICTURES = {
    "big":   ("",     ".png", "image/png"),
    "phone": ("page", ".png", "image/png"),
    "small": ("page", ".jpg", "image/jpeg"),
}

_NAME_TIME = re.compile(r"(\d{4})-(\d\d)-(\d\d) (\d\d)\.(\d\d)(?!\d)", re.ASCII)


def plain_name(name):
    """A map's name (its file name without .png) that may be listed, served
    and deleted. isprintable() refuses line breaks, control characters and
    half an emoji."""
    return (isinstance(name, str) and name != "" and not name.startswith(".")
            and "/" not in name and name.isprintable())


def map_name(filename):
    """The map's name when `filename` is that of a big picture, else None."""
    if not filename.endswith(".png"):
        return None
    name = filename[:-len(".png")]
    return name if plain_name(name) else None


def plain_file(path):
    """A real file: not a link, not a folder, and there."""
    try:
        return stat.S_ISREG(os.lstat(path).st_mode)
    except (OSError, ValueError):
        return False


def plain_dir(path):
    try:
        return stat.S_ISDIR(os.lstat(path).st_mode)
    except (OSError, ValueError):
        return False


def read_plain(path, limit):
    """The bytes of a real file of at most `limit` bytes, else None. A link is
    not followed and a pipe is not waited on."""
    try:
        fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    except (OSError, ValueError):
        return None
    # A folder opens too, and Python cannot make a file of it: closed here,
    # whatever happens, or each look at it would leave one more thing open.
    try:
        if not stat.S_ISREG(os.fstat(fd).st_mode):
            return None
        with os.fdopen(fd, "rb", closefd=False) as fh:
            data = fh.read(limit + 1)
    except OSError:
        return None
    finally:
        os.close(fd)
    return data if len(data) <= limit else None


def _sendable(value, depth=0):
    """A value from a words file made safe to send on: no half an emoji (the
    plugin host cannot take one), no number a browser cannot read."""
    if isinstance(value, str):
        return value.encode("utf-8", "replace").decode("utf-8")
    if isinstance(value, float):
        return value if math.isfinite(value) else None
    if isinstance(value, (dict, list)) and depth >= 4:
        return None
    if isinstance(value, dict):
        return {_sendable(k): _sendable(v, depth + 1) for k, v in value.items()}
    if isinstance(value, list):
        return [_sendable(v, depth + 1) for v in value]
    return value


def read_words(path):
    """The words file as a dict, or None: missing, too big, half written, not
    UTF-8, not an object."""
    data = read_plain(path, TRIPS_WORDS_MAX)
    if data is None:
        return None
    try:
        words = json.loads(data.decode("utf-8"))
    except (ValueError, RecursionError):
        return None
    return _sendable(words) if isinstance(words, dict) else None


def when_from_name(name):
    """The start time in a name such as "2027-02-05 10.06 to 12.54", or None."""
    m = _NAME_TIME.match(name)
    if not m:
        return None
    try:
        return int(datetime(*(int(g) for g in m.groups())).timestamp())
    except (ValueError, OverflowError, OSError):
        return None


def map_when(words, name, big_path):
    """When a trip began: the words' "left", else the time in its name, else
    the big picture's own time."""
    left = (words or {}).get("left")
    if isinstance(left, (int, float)) and not isinstance(left, bool) and 0 < left < 1e11:
        return int(left)
    named = when_from_name(name)
    if named is not None:
        return named
    try:
        return int(os.lstat(big_path).st_mtime)
    except OSError:
        return 0


def scan_maps(folder, kept):
    """Every map in the folder, newest first: {id, when, words, phone, small}.
    No folder is no maps. Raises OSError when the folder cannot be read.

    Only the big pictures make the list; page/ is looked into by name, never
    listed. `kept` holds the words already read, by name, so that five thousand
    maps are not read again every few seconds."""
    names = []
    try:
        with os.scandir(folder) as entries:
            for entry in entries:
                name = map_name(entry.name)
                if name is not None and entry.is_file(follow_symlinks=False):
                    names.append(name)
    except (FileNotFoundError, NotADirectoryError):
        return []
    page = os.path.join(folder, "page")
    has_page = plain_dir(page)
    maps, seen = [], {}
    for name in names:
        words, phone, small = None, False, False
        if has_page:
            phone = plain_file(os.path.join(page, name + ".png"))
            small = plain_file(os.path.join(page, name + ".jpg"))
            path = os.path.join(page, name + ".json")
            try:
                st = os.lstat(path)
                signature = (st.st_ino, st.st_mtime_ns, st.st_size)
            except (OSError, ValueError):
                signature = None
            if signature:
                old = kept.get(name)
                words = old[1] if old and old[0] == signature else read_words(path)
                if words is not None:
                    seen[name] = (signature, words)
        maps.append({"id": name, "when": map_when(words, name, os.path.join(folder, name + ".png")),
                     "words": words, "phone": phone, "small": small})
    kept.clear()
    kept.update(seen)
    maps.sort(key=lambda m: (m["when"], m["id"]), reverse=True)
    return maps


def make_trip_ticket(secret, kind, name, expires):
    sig = hmac.new(secret, f"{kind}/{name}.{int(expires)}".encode("utf-8"), hashlib.sha256).hexdigest()[:32]
    return f"{int(expires)}.{sig}"


def trip_ticket_ok(secret, kind, name, ticket, now):
    """True when `ticket` was made by make_trip_ticket for this picture with
    this secret and has not run out."""
    try:
        exp_s, sig = str(ticket or "").split(".", 1)
        exp = int(exp_s)
        good = make_trip_ticket(secret, kind, name, exp).split(".", 1)[1]
    except ValueError:
        return False
    return exp >= now and hmac.compare_digest(sig.encode("utf-8", "replace"), good.encode())


class TripsMixin:
    _trips_gen       = 0      # goes up at each delete, so that an older list is not used again
    _trips_warned_at = 0.0

    def _trips_folder(self):
        # Beside "Python Scripts", above the versioned install folder.
        return os.path.join(os.path.dirname(indigo.server.getInstallFolderPath()), TRIPS_FOLDER)

    def _trips_enabled(self):
        """True when there is a map to show: config.js publishes it as `trips`,
        and the menu has the page only then."""
        try:
            with os.scandir(self._trips_folder()) as entries:
                return any(map_name(e.name) is not None and e.is_file(follow_symlinks=False)
                           for e in entries)
        except (FileNotFoundError, NotADirectoryError):
            return False
        except OSError:
            return True             # there, but unreadable: the page says so
        except Exception:
            return False

    def _trips_secret_bytes(self):
        # Its own secret, so a recording's address never opens a map, nor the
        # other way about. setdefault: two threads asking first get one secret.
        return self.__dict__.setdefault("_trips_secret", os.urandom(32))

    def _trips_known(self):
        """{name: when} of every map listed since the plugin started, so that
        "older than this one" still works when that one has been deleted."""
        return self.__dict__.setdefault("_trips_when", {})

    def _trips_list(self, folder):
        """Built on an off-path worker. Never raises: {"maps"} or {"error"}."""
        try:
            maps = scan_maps(folder, self.__dict__.setdefault("_trips_words", {}))
        except Exception as exc:
            if time.time() - self._trips_warned_at > 600:
                self._trips_warned_at = time.time()
                # The kind of fault only: its words can name a map.
                self.logger.warning(f"[Trips] the folder of trip maps could not be read "
                                    f"({type(exc).__name__}).")
            return {"error": "The folder of trip maps could not be read."}
        self._trips_known().update((m["id"], m["when"]) for m in maps)
        return {"maps": maps}

    def _trips_address(self, kind, name, expires):
        ticket = make_trip_ticket(self._trips_secret_bytes(), kind, name, expires)
        return f"/trip/{kind}/{urllib.parse.quote(name, safe='')}?t={ticket}"

    # -- the page's questions ------------------------------------------------
    def handleTrips(self, action, dev=None, callerWaitingForResult=True):
        """POST /message/com.clives.indigoplugin.dashboards/trips/
        Body {"before": <id, or absent>, "limit": 60} -> the maps older than
        `before` (or the newest), newest first, each with its words and the
        signed addresses of its pictures on :8177.
        Bearer-authenticated by IWS; reads only. The folder is read on the
        off-path pool and the list kept for TRIPS_LIST_TTL_S."""
        refused = self._refuse_reflector(action, always=True)
        if refused:
            return refused
        body, refused = self._request_body(action)
        if refused:
            return refused
        before, limit = body.get("before"), body.get("limit", TRIPS_LIMIT)
        if before is not None and not isinstance(before, str):
            return self._evo_reply({"ok": False, "error": "before must be the id of a map"}, status=400)
        if isinstance(limit, bool) or not isinstance(limit, int) or limit < 1:
            return self._evo_reply({"ok": False, "error": "limit must be a number, 1 or more"}, status=400)
        limit = min(limit, TRIPS_LIMIT_MAX)
        folder = self._trips_folder()
        lanes = getattr(self, "OFFPATH_LANES", None) or {}
        state, got = self._offpath_get(
            f"trips:{self._trips_gen}", lambda: self._trips_list(folder), TRIPS_LIST_TTL_S,
            wait=TRIPS_WAIT_S, lane="trips" if "trips" in lanes else None)
        if state == "pending":
            return self._evo_reply({"ok": False, "pending": True, "error": "Still reading the maps."},
                                   status=503)
        if state != "fresh" or "maps" not in got:
            error = got.get("error") if isinstance(got, dict) else None
            return self._evo_reply({"ok": False,
                                    "error": error or "Something went wrong reading the trip maps."},
                                   status=500)
        older = got["maps"]
        if before:
            when = self._trips_known().get(before)
            if when is None:
                when = when_from_name(before)
            if when is not None:
                older = [m for m in older if (m["when"], m["id"]) < (when, before)]
        expires = time.time() + SS_TICKET_TTL_S
        trips = [{"id": m["id"], "when": m["when"], "words": m["words"],
                  "big":   self._trips_address("big", m["id"], expires),
                  "phone": self._trips_address("phone", m["id"], expires) if m["phone"] else "",
                  "small": self._trips_address("small", m["id"], expires) if m["small"] else ""}
                 for m in older[:limit]]
        return self._evo_reply({"ok": True, "trips": trips, "more": len(older) > limit,
                                "total": len(got["maps"])})

    def handleTripDelete(self, action, dev=None, callerWaitingForResult=True):
        """POST /message/com.clives.indigoplugin.dashboards/tripDelete/
        Body {"id": "..."} deletes that map: its big picture and its files in
        page/. Only a name that is in the folder now, matched whole. A few
        local files, so it is done here and not on the pool."""
        refused = self._refuse_reflector(action, always=True)
        if refused:
            return refused
        body, refused = self._request_body(action, changes_state=True)
        if refused:
            return refused
        name = body.get("id")
        if not isinstance(name, str) or not name:
            return self._evo_reply({"ok": False, "error": "id must be the id of a map"}, status=400)
        folder = self._trips_folder()
        # Looked for among the names that are there, so nothing a request says
        # is ever turned into a path, and another spelling of a name (the Mac
        # does not tell capitals apart) is not taken for it.
        found = False
        try:
            with os.scandir(folder) as entries:
                for entry in entries:
                    if map_name(entry.name) == name and entry.is_file(follow_symlinks=False):
                        found = True
                        break
        except (FileNotFoundError, NotADirectoryError):
            pass
        except OSError:
            return self._evo_reply({"ok": False, "error": "The folder of trip maps could not be read."},
                                   status=500)
        if not found:
            return self._evo_reply({"ok": False, "error": "That map has already gone."}, status=404)
        # The big picture first: without it there is no map, whatever follows.
        try:
            os.remove(os.path.join(folder, name + ".png"))
        except FileNotFoundError:
            pass                    # it went as it was asked for: done
        except OSError as exc:
            self.logger.warning(f"[Trips] a trip map could not be deleted ({type(exc).__name__}).")
            return self._evo_reply({"ok": False, "error": "The house could not remove the file."}, status=500)
        page = os.path.join(folder, "page")
        if plain_dir(page):
            for ending in (".png", ".jpg", ".json"):
                path = os.path.join(page, name + ending)
                if not plain_file(path):
                    continue
                try:
                    os.remove(path)
                except FileNotFoundError:
                    pass
                except OSError as exc:
                    self.logger.warning(f"[Trips] part of a deleted trip map is still in the page folder "
                                        f"({type(exc).__name__}).")
        self._offpath_forget(f"trips:{self._trips_gen}")
        self._trips_gen += 1
        self.logger.info("[Trips] a trip map was deleted from the Trips page")
        return self._evo_reply({"ok": True})

    # -- the :8177 route -----------------------------------------------------
    def _trip_picture(self, handler, rest, ticket):
        """Answer GET /trip/<kind>/<name>?t=<ticket> on the :8177 server. The
        caller has already checked the Host and the source address."""
        status, ctype, data = self._trip_file(rest, ticket)
        try:
            if status != 200:
                handler.send_error(status, "forbidden" if status == 403 else "not found")
                return
            handler.send_response(200)
            handler.send_header("Content-Type", ctype)
            handler.send_header("Content-Length", str(len(data)))
            handler.send_header("Cache-Control", "private")
            handler.send_header("X-Content-Type-Options", "nosniff")
            handler.end_headers()
            handler.wfile.write(data)
        except OSError:
            pass                    # the viewer has moved on, before the answer or in it

    def _trip_file(self, rest, ticket):
        """(200, content type, bytes) for an address that this plugin made and
        that has not run out, else (403 or 404, "", b"")."""
        kind, _, quoted = rest.partition("/")
        if kind not in TRIPS_PICTURES:
            return 404, "", b""
        name = urllib.parse.unquote(quoted)
        if not trip_ticket_ok(self._trips_secret_bytes(), kind, name, ticket, time.time()):
            return 403, "", b""
        sub, ending, ctype = TRIPS_PICTURES[kind]
        data = None
        if plain_name(name):
            folder = self._trips_folder()
            where = os.path.join(folder, sub) if sub else folder
            # A deleted map's other pictures are not served, and a page folder
            # that is a link is not followed.
            if plain_file(os.path.join(folder, name + ".png")) and (not sub or plain_dir(where)):
                data = read_plain(os.path.join(where, name + ending), TRIPS_PICTURE_MAX)
        return (404, "", b"") if data is None else (200, ctype, data)
