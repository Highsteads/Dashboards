#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    config_mixin.py
# Description: The settings store (dashboards_config.json): loading it, the one-time
#              import of legacy settings, saving from the Settings page, and
#              the guest token kept beside it.
#              Split out of plugin.py in v3.32.0; Plugin inherits it.
# Author:      CliveS & Claude Opus 5.6
# Date:        26-12-2026
# Version:     1.5 (3.116.0: guest invitations, who may watch, the scenes that ask for the PIN)
#              1.3 (3.110.0: mustStayOn)
#              1.2 (3.47.0: the alert keys are the Alerts page's; a Settings save keeps them)

try:
    import indigo
except ImportError:
    pass

import json
import math
import os
import re
import secrets as _stdlib_secrets   # stdlib token generator (NOT IndigoSecrets)
import sys as _sys
import threading
import time

from dash_common import (
    ALERT_STORE_KEYS,
    as_bool,
    CAMERA_MAKES,
    _parse_cameras,
    camera_problem,
    _safe_int_list,
    clean_contact_silent,
    clean_floor_plan,
    clean_device_names,
    clean_night_check,
    log,
)
from device_cost import clean_fed_by
from savings_model import clean_savings_settings
from machines_mixin import clean_devices_page
from stay_on import clean_choices as clean_stay_on
from stay_on import clean_runs_above

_PA_ROOT = "/Library/Application Support/Perceptive Automation"
# A page-link favourite (3.68.0) names a Dashboards page beside the hub,
# optionally with a plain query string: flow.html, menu.html?g=rooms.
_FAV_PAGE_RE = re.compile(r"^[a-z0-9][a-z0-9-]*\.html(\?[A-Za-z0-9=&_.-]*)?$")
if _PA_ROOT not in _sys.path:
    _sys.path.insert(0, _PA_ROOT)
from dash_secrets import no_logins, reason, secret
# The legacy DASHBOARDS_* keys, read only by _import_legacy_config.
DASHBOARDS_CAMERAS = secret("DASHBOARDS_CAMERAS")  # JSON-string OR python list
DASHBOARDS_ROOM_EXTRAS = secret("DASHBOARDS_ROOM_EXTRAS", {})  # dict keyed by room name
DASHBOARDS_MAIN_CAMERAS = secret("DASHBOARDS_MAIN_CAMERAS", [])  # list of camera host IPs
# Scenes page hide-list — entries match an action group NAME, an action
# group ID (as a string), or "folder:<Folder Name>" to hide a whole folder.
DASHBOARDS_HIDDEN_SCENES = secret("DASHBOARDS_HIDDEN_SCENES", [])  # JSON string OR python list


class ConfigMixin:
    # --------------------------------------------------------
    # Config store (v2.0.0) — dashboards_config.json
    # --------------------------------------------------------

    def _guest_token_path(self):
        base = indigo.server.getInstallFolderPath()
        d = os.path.join(base, "Preferences", "Plugins", self.pluginId)
        os.makedirs(d, exist_ok=True)
        return os.path.join(d, "guest_token.txt")

    def _load_guest_token(self):
        """Guest token (v2.1.0) — grants READ-ONLY access via the :8177 proxy.
        Auto-generated on first use, persisted in the per-plugin Preferences
        folder (0600), deliberately OUTSIDE dashboards_config.json so creating
        it never flips a legacy install into store mode."""
        path = self._guest_token_path()
        try:
            if os.path.isfile(path):
                with open(path, encoding="utf-8") as f:
                    tok = f.read().strip()
                if tok:
                    return tok
        except Exception as exc:
            log(f"[Guest] Could not read guest token ({exc})", level="WARNING")
        tok = _stdlib_secrets.token_urlsafe(18)
        try:
            # Created 0600, no open-then-chmod window (v2.95.2).
            fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
            with os.fdopen(fd, "w", encoding="utf-8") as f:
                f.write(tok)
            log("[Guest] Generated new guest access token")
        except Exception as exc:
            log(f"[Guest] Could not persist guest token ({exc})", level="WARNING")
        return tok

    def _write_guest_token(self, tok):
        """Persist a guest token: a 0600 temp file, then an atomic rename, so
        a failed write never leaves the file empty (an empty file reads as "no
        token" and the next start would mint yet another)."""
        path = self._guest_token_path()
        tmp = f"{path}.tmp"
        try:
            fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
            with os.fdopen(fd, "w", encoding="utf-8") as f:
                f.write(tok)
            os.replace(tmp, path)
        except BaseException:
            try:
                os.remove(tmp)
            except OSError:
                pass
            raise

    GUEST_INVITE_SECONDS = 600             # as long as a setup link
    _guest_lock = threading.Lock()         # the port's threads spend codes while the menu makes and rotates them

    def _new_guest_invite(self):
        """A code that lets one device in as a guest, once, in the next ten
        minutes. Kept in memory alone. The event log, where the menu writes it,
        can be read by anybody with an account on the Mac and gets pasted into
        forum posts, so the lasting pass is never put there."""
        now  = time.time()
        code = "i-" + _stdlib_secrets.token_urlsafe(18)
        with self._guest_lock:
            kept = {c: t for c, t in (getattr(self, "_guest_invites", None) or {}).items() if t > now}
            kept[code] = now + self.GUEST_INVITE_SECONDS
            self._guest_invites = kept
        return code

    def _guest_invited(self, supplied):
        """The guest pass for a device that `supplied` lets in, or "": the
        pass itself, which the address on the Settings page carries, or a code
        from the menu, which is spent by this. Looked at and answered under
        one lock, so that a device let in as the link is rotated is not handed
        the new pass for the old one."""
        import hmac
        given = str(supplied or "").strip()
        if not given:
            return ""
        with self._guest_lock:
            tok = str(getattr(self, "guest_token", "") or "")
            if not tok:
                return ""
            if hmac.compare_digest(given.encode("utf-8"), tok.encode("utf-8")):
                return tok
            until = (getattr(self, "_guest_invites", None) or {}).pop(given, 0)
            return tok if until > time.time() else ""

    KEY_GOOD_SECONDS, KEY_BAD_SECONDS = 600, 60

    def _may_watch(self, bearer, guest):
        """True when a browser that asks for live video holds the guest pass or
        an Indigo key (3.116.0). It was given to any device on the network. The
        plugin knows one key, and a house can have several, so the web server is
        asked about another, and its answer kept for a while."""
        import hashlib
        import hmac
        import urllib.error
        import urllib.request
        tok, given = str(getattr(self, "guest_token", "") or ""), str(guest or "")
        if tok and given and hmac.compare_digest(given.encode("utf-8"), tok.encode("utf-8")):
            return True
        kind, _, key = str(bearer or "").strip().partition(" ")
        key = key.strip()
        if kind.lower() != "bearer" or not key or not key.isascii() or not key.isprintable():
            return False
        if self.api_key and hmac.compare_digest(key.encode("utf-8"), str(self.api_key).encode("utf-8")):
            return True
        mark, now = hashlib.sha256(key.encode("utf-8")).hexdigest(), time.time()
        with self._guest_lock:
            seen = {k: v for k, v in (getattr(self, "_keys_seen", None) or {}).items() if v[1] > now}
            self._keys_seen = seen
            if mark in seen:
                return seen[mark][0]
            if sum(1 for good, _until in seen.values() if not good) >= 50:                            # somebody is guessing
                return False
        dev = next(iter(indigo.devices), None)
        if dev is None:
            return False
        try:
            req = urllib.request.Request(f"{self.api_url}/v2/api/indigo.devices/{dev.id}",
                                         headers={"Authorization": f"Bearer {key}"})
            with urllib.request.urlopen(req, timeout=5.0) as r:
                good = r.status == 200
        except urllib.error.HTTPError as exc:
            if exc.code not in (401, 403):
                return False                               # no answer about the key: ask again next time
            good = False
        except Exception as exc:
            self.logger.debug(f"[Video] the web server did not say whether a key is good: {exc}")
            return False
        with self._guest_lock:
            self._keys_seen[mark] = (good, now + (self.KEY_GOOD_SECONDS if good else self.KEY_BAD_SECONDS))
        return good

    def _pin_actions(self):
        """The action groups that must ask for the PIN because they work a
        device on the PIN list (3.116.0). The list holds devices, and a door
        favourite, a room's door or a scene runs an action group, so a lock on
        the list was opened with no PIN. Taken from what Indigo says uses each
        device, and from the doors in the settings, and then any scene that runs
        one of those. One that acts from inside a script is not seen."""
        listed = {int(i) for i in (getattr(self, "pin_required", None) or [])}
        if not listed or not getattr(self, "control_pin", ""):
            return []
        out, unsure = set(), False
        for dev_id in listed:
            try:
                for ref in dict(indigo.device.getDependencies(dev_id)).get("actionGroups") or []:
                    out.add(int(ref["ID"]))
            except Exception as exc:                       # gone from Indigo, or it did not answer
                self.logger.debug(f"[PIN] what uses device {dev_id} is not known: {exc}")
                unsure = True
        doors = [f for f in (getattr(self, "favourites", None) or []) if isinstance(f, dict) and f.get("type") == "door"]
        extras = getattr(self, "room_extras", None)
        for cfg in extras.values() if isinstance(extras, dict) else ():
            its = cfg.get("doors") if isinstance(cfg, dict) else None
            doors += [d for d in (its if isinstance(its, (list, tuple)) else ()) if isinstance(d, dict)]
        for door in doors:
            ids = [door.get(k) for k in ("id", "lockId", "deviceId", "statusContactId", "pulseRelay")]
            rel = door.get("relayIds")
            ids += list(rel) if isinstance(rel, (list, tuple)) else []
            its = door.get("deviceId") or door.get("id")       # a garage door's own settings name its relay
            ids.append(self._relay_of_device({"deviceId": its}) if its else None)
            if listed & set(_safe_int_list([i for i in ids if i])):
                out.update(_safe_int_list([door.get(k) for k in ("openAction", "closeAction") if door.get(k)]))
        ask = list(out)
        while ask:                                         # a scene that runs one of them, however far up
            gid = ask.pop()
            try:
                more = {int(ref["ID"]) for ref in dict(indigo.actionGroup.getDependencies(gid)).get("actionGroups") or []}
            except Exception as exc:
                self.logger.debug(f"[PIN] what runs scene {gid} is not known: {exc}")
                unsure = True
                continue
            ask += more - out
            out |= more
        if unsure:                                         # what asked before goes on asking
            out.update(getattr(self, "_pin_actions_sent", None) or [])
        return sorted(out)

    def _rotate_guest_and_stills(self):
        """Revoke what has been handed out (3.46.0): a new guest token and a
        new camera-stills folder, and the old folder deleted.

        Until now nothing could be taken back. A guest token, once issued,
        worked for as long as the install did, and the stills folder name —
        a secret that makes the pictures readable to anyone who knows it,
        the reflector included — never changed. Each new value is in force
        at once, even if it cannot be saved (then only until the next start,
        and the report says so). Returns {"guest": saved?, "stills": saved?,
        "removedOld": bool, "problems": [str]}."""
        report = {"guest": False, "stills": False, "removedOld": False, "problems": []}

        new_guest = _stdlib_secrets.token_urlsafe(18)
        try:
            self._write_guest_token(new_guest)
            report["guest"] = True
        except Exception as exc:
            report["problems"].append(
                f"the new guest token could not be saved ({exc}), so the old one comes back "
                f"at the next plugin start")
        with self._guest_lock:
            self.guest_token = new_guest
            self._guest_invites = {}                 # a code not yet used is taken back as well

        old_stills = self._stills_token()
        new_stills = _stdlib_secrets.token_hex(16)
        new = dict(getattr(self, "cfg_store", None) or {})
        new["stillsToken"] = new_stills
        try:
            self.cfg_store = self._save_config_store(new)
            report["stills"] = True
        except Exception as exc:
            self.cfg_store = new
            report["problems"].append(
                f"the new camera-stills folder name could not be saved ({exc}), so a new one "
                f"is chosen again at the next plugin start")
        # The sweep removes every stills-* folder but the current one, which
        # it (re)creates, so the poller's next write lands in the new folder.
        try:
            self._sweep_legacy_stills()
        except Exception as exc:
            report["problems"].append(f"the old camera-stills folder could not be removed ({reason(exc)})")
        if old_stills:
            try:
                gone = not os.path.exists(os.path.join(self._public_dashboards_dir(),
                                                       f"stills-{old_stills}"))
            except Exception:
                gone = False
            report["removedOld"] = gone
            if not gone:
                report["problems"].append(f"the old folder stills-{old_stills[:4]}… is still there")
        else:
            report["removedOld"] = True
        return report

    # Camera stills live in /public/dashboards/stills-<this>/ — see
    # _ensure_stills_token. 32 lowercase hex characters, nothing else.
    _STILLS_TOKEN_RE = re.compile(r"^[0-9a-f]{32}$")

    def _stills_token(self):
        """The current stills folder token, or "" before startup has made one."""
        tok = str((getattr(self, "cfg_store", None) or {}).get("stillsToken") or "")
        return tok if self._STILLS_TOKEN_RE.match(tok) else ""

    def _ensure_stills_token(self):
        """Make sure the store holds the per-install stills token, and return it.

        /public is anonymous, and reachable over the reflector, so the camera
        stills used to be readable by anyone who knew the fixed names
        (cam-<host>.jpg, published in config.js). They now sit in a folder
        named by this random token, which is handed out only through the
        Bearer-authenticated cameraStills action. Kept in the 0600 store so it
        survives restarts; the Settings page never sees it and cannot set it
        (_effective_config and _apply_config see to that). If the store cannot
        be saved the token still works for this run, and the next start picks
        a new folder."""
        tok = self._stills_token()
        if tok:
            return tok
        tok = _stdlib_secrets.token_hex(16)
        new = dict(getattr(self, "cfg_store", None) or {})
        new["stillsToken"] = tok
        try:
            self.cfg_store = self._save_config_store(new)
        except Exception as exc:
            self.cfg_store = new
            if not (getattr(self, "_store_unreadable", "") or self._import_waits):
                log(f"[Cameras] could not save the camera stills folder name ({exc}); "
                    f"it holds for this run and a new one is chosen at the next start",
                    level="WARNING")
        return tok

    # --------------------------------------------------------
    # Key auto-seed default (3.46.0)
    # --------------------------------------------------------
    @staticmethod
    def _prefs_have_history(prefs):
        """True when the plugin prefs hold anything the plugin or Configure
        wrote, i.e. this is not a first start. Indigo stores nothing for a
        plugin until one of them does; the Configure dialog's defaultValue only
        applies inside the dialog."""
        try:
            return any(k != "bootstrapKeySeed" for k in (prefs or {}).keys())
        except Exception:
            return False

    @staticmethod
    def _bootstrap_seed_pref(prefs, existing):
        """(value, why) for the key auto-seed, from the stored pref.

        why is "stored" (the pref holds a value, used as it is), "kept" (an
        existing install that never stored one: it keeps the old default, on)
        or "new" (a first start: off). A stored value is never overridden."""
        try:
            raw = (prefs or {}).get("bootstrapKeySeed")
        except Exception:
            raw = None
        if raw is not None and str(raw).strip() != "":
            return as_bool(raw, False), "stored"
        if existing:
            return True, "kept"
        return False, "new"

    def _settle_bootstrap_seed(self, prefs, existing):
        """Resolve the key auto-seed at start-up, and write the answer down.

        Writing it down is what keeps it stable: without a stored value the
        next start could not tell a new install from an old one, and a change
        of default would flip an old install's pairing without a word. The
        notice for an existing install is logged once, because after this the
        value is stored."""
        value, why = self._bootstrap_seed_pref(prefs, existing)
        if why == "stored":
            return value
        try:
            target = getattr(self, "pluginPrefs", None)
            if target is None:
                target = prefs
            target["bootstrapKeySeed"] = value
            self.savePluginPrefs()
        except Exception as exc:
            log(f"[Security] could not record the key auto-seed setting ({exc}); "
                f"it is {'on' if value else 'off'} for this run", level="WARNING")
        if why == "kept":
            log("[Security] Auto-seed the API key to LAN browsers is ON for this install, as it "
                "always has been: any device on your home network or tailnet that opens the "
                "dashboards is handed the full API key, a visitor's phone included. New installs "
                "now start with it off. To switch it off: Plugins > Dashboards > Configure, untick "
                "it, then pair each of your own devices once with Plugins > Dashboards > Generate "
                "One-Time Setup Link (+QR). Devices already paired keep working.",
                level="WARNING")
        else:
            log("[Security] Auto-seed the API key is off (the default for a new install). Pair "
                "each device once with Plugins > Dashboards > Generate One-Time Setup Link (+QR).")
        return value

    def _config_store_path(self):
        """Plugin-owned config file. Lives in the per-plugin Preferences
        folder (NOT /public — no need to publish it), survives upgrades."""
        base = indigo.server.getInstallFolderPath()
        d = os.path.join(base, "Preferences", "Plugins", self.pluginId)
        os.makedirs(d, exist_ok=True)
        return os.path.join(d, "dashboards_config.json")

    def _import_legacy_config(self, prefs):
        """Build dashboards_config.json ONCE from the legacy settings (v3.27.0).

        Before this there were two ways to configure the plugin: the Settings
        page, and IndigoSecrets DASHBOARDS_* keys backed by Configure fields.
        Every consumer branched between them. Now the store is the only one:
        on a start with no store, whatever the old sources hold is copied in,
        saved, and used from then on. Editing those keys afterwards changes
        nothing, and the log says so at the import."""
        cams = _parse_cameras(DASHBOARDS_CAMERAS or prefs.get("camerasJson", ""))
        store = {
            "cameras":      cams,
            "swapOutHost":  (prefs.get("swapOutHost", "") or "").strip(),
            "mainCameras":  self._main_cameras_as_hosts(DASHBOARDS_MAIN_CAMERAS, cams),
            "roomExtras":   DASHBOARDS_ROOM_EXTRAS if isinstance(DASHBOARDS_ROOM_EXTRAS, dict) else {},
            "hiddenScenes": sorted(self._parse_hidden(
                DASHBOARDS_HIDDEN_SCENES or prefs.get("hiddenScenesJson", ""))),
        }
        imported = [k for k, v in store.items() if v]
        try:
            store = self._save_config_store(store)
        except Exception as exc:
            log(f"[Config] could not create dashboards_config.json ({exc}) — using the "
                f"imported settings for this run only", level="WARNING")
            return store
        if imported:
            log(f"[Config] imported {', '.join(imported)} from IndigoSecrets / Configure "
                f"into dashboards_config.json. The Settings page owns them from now on; "
                f"the old DASHBOARDS_* keys are no longer read.")
        return store

    @staticmethod
    def _main_cameras_as_hosts(entries, cams):
        """The legacy hub-mosaic list as camera HOSTS (review 24-09-2026).

        The key has always meant hosts, but the example secrets file said
        names, so a list like ["Drive", "Front Door"] was imported verbatim:
        an empty mosaic, and every MCP camera write refused until one Settings
        save. A name that matches a camera (ignoring case) becomes its host;
        anything matching neither is dropped with a WARNING naming it."""
        by_host = {c["host"] for c in cams}
        by_name = {c["name"].strip().lower(): c["host"] for c in cams}
        out = []
        for e in (entries if isinstance(entries, (list, tuple)) else []):
            text = str(e).strip()
            host = text if text in by_host else by_name.get(text.lower())
            if host is None:
                log(f"[Config] DASHBOARDS_MAIN_CAMERAS entry {text!r} is neither a camera "
                    f"host nor a camera name, so it was left out of the cameras on Home",
                    level="WARNING")
            elif host not in out:
                out.append(host)
        return out

    # Set by _load_config_store when dashboards_config.json exists but cannot
    # be read. While it is set, _save_config_store refuses to write.
    _store_unreadable = ""

    # True when this install has its old settings still to import and the
    # IndigoSecrets.py that may hold them cannot be read (3.109.1). Nothing is
    # saved meanwhile: the next start would find a settings file, take the
    # import as done, and the old cameras and scenes would be lost for good.
    _import_waits = False

    def _load_config_store(self):
        """Read dashboards_config.json.

        Returns {} when the file is ABSENT, and __init__ then imports the
        legacy settings once. A file that is PRESENT but will not parse, or is
        not a JSON object, is a different case and must not be treated as
        absent: the import used to run, save, and in saving copy the broken
        file over the one good .bak, so one typo in a hand edit plus a restart
        lost the cameras, favourites and the control PIN for good. Now it logs
        an ERROR naming the file, copies it aside once, returns {} and sets
        _store_unreadable, which stops __init__ importing and stops every
        save until the file is fixed and the plugin restarted."""
        try:
            path = self._config_store_path()
        except Exception as exc:
            log(f"[Config] Could not locate dashboards_config.json ({exc})", level="WARNING")
            return {}
        if not os.path.isfile(path):
            return {}
        try:
            with open(path, encoding="utf-8") as f:
                data = json.load(f)
            if isinstance(data, dict):
                return data
            problem = f"it holds a JSON {type(data).__name__}, not an object"
        except Exception as exc:
            problem = str(exc)
        self._store_unreadable = path
        aside = self._set_aside_unreadable_store(path)
        log(f"[Config] {path} could not be read ({problem}). The dashboards are running "
            f"with no saved settings, and Settings will refuse to save so the file is "
            f"not overwritten. Fix the file (or restore {os.path.basename(path)}.bak) and "
            f"restart the plugin."
            + (f" A copy of the unreadable file is at {aside}." if aside else ""),
            level="ERROR")
        return {}

    @staticmethod
    def _set_aside_unreadable_store(path):
        """Copy an unreadable store to <name>.corrupt-<unix seconds> (0600), a
        name no save ever writes. Once per distinct content: a copy with the
        same bytes already beside it is reused, so a restart loop does not fill
        the folder. Returns the copy's path, or "" when it could not be made."""
        try:
            with open(path, "rb") as f:
                raw = f.read()
            folder, base = os.path.split(path)
            for name in sorted(os.listdir(folder)):
                if name.startswith(base + ".corrupt-"):
                    other = os.path.join(folder, name)
                    try:
                        with open(other, "rb") as f:
                            if f.read() == raw:
                                return other
                    except OSError:
                        continue
            dest = f"{path}.corrupt-{int(time.time())}"
            fd = os.open(dest, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
            with os.fdopen(fd, "wb") as f:
                f.write(raw)
            return dest
        except Exception as exc:
            log(f"[Config] could not copy the unreadable dashboards_config.json aside: {exc}",
                level="WARNING")
            return ""

    @staticmethod
    def _reads_as_store(path):
        """True when the file at path parses as a JSON object."""
        try:
            with open(path, encoding="utf-8") as f:
                return isinstance(json.load(f), dict)
        except Exception:
            return False

    def _save_config_store(self, data):
        """Atomically persist the editor's config. Raises on failure.
        Keeps a one-deep .bak of the PREVIOUS good config first, so a bad save
        (e.g. an empty form harvested after a failed load — the settings page
        guards against this client-side too) is always recoverable by hand.

        Refuses outright while the store read at startup was unreadable (see
        _load_config_store): the Settings page gets an error rather than
        replacing the file with whatever it happened to be showing. And the
        .bak is only taken from a file that parses — copying a broken file
        over it destroyed the one good copy."""
        if getattr(self, "_store_unreadable", ""):
            raise RuntimeError(
                "dashboards_config.json could not be read when the plugin started, so "
                "saving is switched off to avoid overwriting it. Fix the file and "
                "restart the plugin")
        if self._import_waits:
            raise RuntimeError(
                "IndigoSecrets.py could not be read when the plugin started, and it may hold "
                "settings that are still to be taken over, so nothing can be saved yet. Put the "
                "file right and restart the plugin")
        path = self._config_store_path()
        try:
            if os.path.isfile(path) and self._reads_as_store(path):
                import shutil
                shutil.copy2(path, path + ".bak")
                os.chmod(path + ".bak", 0o600)
        except Exception as exc:
            log(f"[Config] could not back up dashboards_config.json: {exc}", level="WARNING")
        data = dict(data)
        data["_savedAt"] = time.time()
        # Serialised BEFORE the file is opened, and strictly (review
        # 24-09-2026): a NaN written as a bare NaN makes the file, and every
        # config reply built from it, invalid JSON to a browser.
        text = json.dumps(data, indent=2, sort_keys=True, allow_nan=False)
        tmp  = path + ".tmp"
        # 0600 (v2.95.2): the store carries the control PIN in clear, and it
        # was written under the default umask — 0644, plus every .bak beside it.
        fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            f.write(text)
        os.replace(tmp, path)
        try:
            os.chmod(path, 0o600)
        except OSError:
            pass
        return data

    def _effective_config(self):
        """The config as currently in force, regardless of where it came
        from — exactly what the settings editor should show."""
        # v3.12.0: cameras and the swap-out host as SAVED, not as running.
        # Module self.cameras / self.swap_out_host only change at restart, so after a
        # save this handed the editor the PRE-save list: reopen Settings, save
        # again, and the camera just added was silently deleted. Once the
        # store is in force it is the truth; the streams catch up at the
        # restart the save reply asks for.
        store = getattr(self, "cfg_store", None) or {}
        if "cameras" in store:
            cams = _parse_cameras(store.get("cameras") or [])
        else:
            cams = [dict(c) for c in self.cameras]
        swap = (store.get("swapOutHost") or "") if "swapOutHost" in store else self.swap_out_host
        out = {
            "cameras":      cams,
            "mainCameras":  list(self.main_cameras),
            "swapOutHost":  swap,
            "roomExtras":   self.room_extras,
            "hiddenScenes": sorted(self._hidden_scenes()),
            "controlPin":   self.control_pin,
            "pinRequired":  list(self.pin_required),
            "favourites":   [dict(f) for f in self.favourites],
            "customLinks":  [dict(l) for l in self.custom_links],
        }
        # Round-trip safety: any stored key this build does not know — the
        # raw-JSON hatch, a newer page, a future version — passes through
        # unchanged. Without this, Settings loads a stripped view and the
        # next Save silently deletes every unknown key (the recurring
        # whitelist trap, this time on the LOAD side).
        try:
            for k, v in store.items():
                # stillsToken names the private stills folder: it stays on
                # the server, and _apply_config carries it over on a save.
                # The alert keys belong to the Alerts page (3.47.0), which
                # saves them itself; _apply_config carries them over too.
                if (k not in out and not str(k).startswith("_") and k != "stillsToken"
                        and k not in ALERT_STORE_KEYS):
                    out[k] = v
        except Exception:
            pass
        return out

    @staticmethod
    def _redact_pin(cfg):
        """The control PIN never travels to a browser — verifyPin exists so it
        does not have to. The settings editor gets a set/unset flag instead;
        its Save sends blank to KEEP the stored PIN, "clear" to remove it."""
        out = dict(cfg)
        out["controlPinSet"] = bool(out.get("controlPin"))
        out["controlPin"] = ""
        return out

    def _resolve_pin_save(self, incoming):
        if incoming.lower() == "clear":
            return ""
        if incoming == "":
            return getattr(self, "control_pin", "") or ""
        return incoming

    def handleGetDashboardsConfig(self, action, dev=None, callerWaitingForResult=True):
        """POST /message/com.clives.indigoplugin.dashboards/getDashboardsConfig/
        Returns the config currently in force plus where it came from, and a
        device index for the editor's pickers. Bearer-authenticated by IWS."""
        _refused = self._refuse_reflector(action)
        if _refused:
            return _refused
        try:
            # ONE walk over indigo.devices. The old code zipped a second
            # iteration against the first's list — a device added or removed
            # between the walks shifted every later pairing, silently
            # attaching wrong folder names.
            try:
                folder_names = {f.id: f.name for f in indigo.devices.folders}
            except Exception:
                folder_names = {}
            all_devs = list(indigo.devices)
            devices = [{"id": d.id, "name": d.name,
                        "folder": folder_names.get(d.folderId, "")}
                       for d in all_devs]
            # Full action-group list (unfiltered: the Scenes page leaves out hidden
            # entries, so the editor needs this to be able to un-hide them).
            ag_folders = {}
            try:
                ag_folders = {f.id: f.name for f in indigo.actionGroups.folders}
            except Exception:
                pass
            action_groups = [
                {"id": ag.id, "name": ag.name,
                 "folder": ag_folders.get(ag.folderId, "") or "General"}
                for ag in indigo.actionGroups
            ]
            return self._evo_reply({
                "ok":           True,
                "source":       "store",
                "config":       self._redact_pin(self._effective_config()),
                # 3.74.0: sent back with a save (see handleSaveDashboardsConfig).
                "rev":          self._config_rev(),
                "thermostats":  self._thermostats_for_settings(all_devs),
                "meterDevices": self._meter_choices(),
                # 3.110.0: what can be marked as having to stay on, and which
                # of them say so by themselves.
                "stayOnDevices": self._stay_on_choices(all_devs),
                "devices":      sorted(devices, key=lambda x: x["name"].lower()),
                "actionGroups": sorted(action_groups,
                                       key=lambda x: (x["folder"].lower(), x["name"].lower())),
                "guestToken":   self.guest_token,   # full-auth callers only (settings page)
                # v2.96.0: what the Rooms card's folder picker draws from.
                "folders":      sorted({f for f in folder_names.values() if f}, key=str.lower),
                "roomFoldersEffective": list(self._room_folders()),
                # 3.46.0: the addresses the shared camera login goes to (not a
                # secret; full-auth callers only), so the Cameras card can say
                # which of its cameras will be streamed without it.
                "cameraLoginHosts": sorted(self.cam_login_hosts or ()),
                # 3.52.0: the addresses with a login of their own in Configure
                # (the hosts only, never the login), which is not withheld.
                "cameraOwnLoginHosts": sorted(self.cam_logins or ()),
                # 3.53.0: the makes and their standard addresses ({host} to
                # fill in), so the Settings page draws its list and shows each
                # camera's address from the table the plugin streams with.
                "cameraMakes": [{"id": k, "label": v["label"], "main": v["main"],
                                 "sub": v["sub"]} for k, v in CAMERA_MAKES.items()],
            })
        except Exception as exc:
            self.logger.error(f"[Config] getDashboardsConfig failed: {exc}")
            return self._evo_reply({"ok": False, "error": str(exc)}, status=500)

    def handleSaveDashboardsConfig(self, action, dev=None, callerWaitingForResult=True):
        """POST /message/com.clives.indigoplugin.dashboards/saveDashboardsConfig/
        Body: {"config": {cameras, mainCameras, swapOutHost, roomExtras,
        hiddenScenes}}. Validates, persists dashboards_config.json (which then
        becomes the single source of truth) and applies what can be applied
        live. Camera changes need a plugin restart (go2rtc / pollers / proxy
        are built at startup) — the reply says so."""
        payload, _reply = self._request_body(action, changes_state=True)
        if _reply:
            return _reply
        cfg = payload.get("config")
        if not isinstance(cfg, dict):
            return self._evo_reply({"ok": False, "error": "config must be an object"}, status=400)
        # A Settings tab opened before somebody else's save used to write its
        # older view over that save without a word (3.74.0). The page is given
        # the store's revision when it loads and sends it back; a different
        # one, or none (a page from before this check), is refused, and the
        # reader is told to reload. Nothing is written.
        if str(payload.get("rev", "<none>")) != self._config_rev():
            return self._evo_reply(
                {"ok": False, "stale": True,
                 "error": "the settings have changed since this page was opened, so nothing "
                          "was saved. Open Settings again to see them as they are now, then "
                          "make your change again"}, status=409)
        return self._apply_config(cfg)

    def _config_rev(self):
        """The settings store's revision: the time it was last written, as
        text ("" for a store never saved). What a Settings page must send back
        with a save, so an old tab cannot overwrite a newer save."""
        saved = (getattr(self, "cfg_store", None) or {}).get("_savedAt")
        return "" if saved is None else repr(saved)

    @staticmethod
    def _thermostats_for_settings(devices):
        """[{id, name}] for the devices the Heating page draws as zones: the
        ones with a heat setpoint. For Settings' floor-probe ticks."""
        out = []
        for d in devices:
            try:
                states = d.states
                if "setpointHeat" in states or "setpoint" in states:
                    out.append({"id": d.id, "name": d.name})
            except Exception:
                continue
        return sorted(out, key=lambda x: x["name"].lower())

    @staticmethod
    def _noting(entries, kept, kind, dropped):
        """Each of `entries`, and after it a line in `dropped` if the loop left
        it out of `kept`: "link: <its title>". What the pages cannot use is
        left out of a save without failing it, and the reply says which, or the
        person who typed it believes it was saved (3.115.0)."""
        for entry in entries:
            had = len(kept)
            yield entry
            if len(kept) == had:
                about = entry if isinstance(entry, dict) else {}
                name = next((str(about[k]).strip() for k in ("label", "title", "room", "page")
                             if str(about.get(k) or "").strip()), "one without a name")
                dropped.append(f"{kind}: {name[:40]}")

    def _apply_config(self, cfg):
        """_apply_config_checked, with any fault it did not foresee answered as
        a JSON error (review 24-09-2026). A malformed value from a raw POST or
        the raw-JSON escape hatch used to raise out of the handler, and IWS
        answered a bare 500 with no reason."""
        try:
            return self._apply_config_checked(cfg)
        except Exception as exc:
            self.logger.error(f"[Config] could not apply the settings: "
                              f"{type(exc).__name__}: {exc}")
            return self._evo_reply(
                {"ok": False, "error": f"the settings could not be applied: {exc}"},
                status=500)

    def _apply_config_checked(self, cfg):
        """Validate an editor-shaped config dict, persist it as
        dashboards_config.json and apply what applies live. Returns the IWS
        reply dict the settings endpoint sends: 200 with {ok: true,
        cameraRestartNeeded} or 400/500 with {ok: false, error}. The endpoint
        above and the plugin-provided MCP tools (v3.12.0, mcp_tools.py) both
        come through here, so there is ONE validation path and they cannot
        drift apart. `cfg` must already be a dict."""
        # ── validate ────────────────────────────────────────────────────
        errors  = []
        cameras = cfg.get("cameras") or []
        if not isinstance(cameras, list):
            errors.append("cameras must be a list")
            cameras = []
        # Hosts and an "other" camera's own address are later interpolated
        # into go2rtc.yaml and WebRTC signalling URLs — an arbitrary string
        # here is a config/URL injection. camera_problem is the one rule,
        # shared with _vet_cameras (the running list) and the MCP tool.
        for i, c in enumerate(cameras):
            if not isinstance(c, dict) or not all(c.get(k) for k in ("host", "name", "vendor")):
                errors.append(f"camera {i + 1} needs host, name and make")
                continue
            why = camera_problem(c)
            if why:
                errors.append(f"camera {i + 1} ({c.get('name')}): {why}")
        _slugs = {}
        for i, c in enumerate(cameras):
            if isinstance(c, dict) and c.get("name"):
                slug = self._cam_slug(str(c.get("name")))
                if not slug:
                    errors.append(f"camera {i + 1}: the name must contain letters or digits "
                                  f"(it becomes the go2rtc stream name)")
                elif slug in _slugs:
                    errors.append(f"camera {i + 1}: name {c.get('name')!r} makes the same "
                                  f"stream name as camera {_slugs[slug] + 1} — rename one")
                else:
                    _slugs[slug] = i
        _hosts_seen = [str(c.get("host")) for c in cameras if isinstance(c, dict) and c.get("host")]
        for h in {h for h in _hosts_seen if _hosts_seen.count(h) > 1}:
            errors.append(f"camera host {h} appears more than once — each "
                          f"host becomes one go2rtc stream slug and duplicates "
                          f"break the whole camera config")
        extras = cfg.get("roomExtras")
        if extras is not None and not isinstance(extras, dict):
            errors.append("roomExtras must be an object keyed by room name")
        elif isinstance(extras, dict):
            for _room, _v in extras.items():
                if not isinstance(_v, dict):
                    errors.append(f"roomExtras for '{_room}' must be an object")
        hidden = cfg.get("hiddenScenes")
        if hidden is not None and not isinstance(hidden, list):
            errors.append("hiddenScenes must be a list")
        # Types checked before use (review 24-09-2026): an int here raised
        # TypeError and a non-string swapOutHost AttributeError, both as 500s.
        main_cams = cfg.get("mainCameras") or []
        if not isinstance(main_cams, list) or any(not isinstance(h, str) for h in main_cams):
            errors.append("mainCameras must be a list of camera hosts")
            main_cams = []
        swap_in = cfg.get("swapOutHost")
        if swap_in is not None and not isinstance(swap_in, str):
            errors.append("swapOutHost must be a camera host")
            swap_in = ""
        # String hosts only (DB-01, audit 05-10-2026): a list or object host
        # made this set raise "unhashable type", a 500 that hid the errors
        # gathered above. Such a camera has already been named in them.
        cam_hosts = {c.get("host") for c in cameras
                     if isinstance(c, dict) and isinstance(c.get("host"), str)}
        for h in main_cams:
            if h not in cam_hosts:
                errors.append(f"mainCameras entry {h} is not in the cameras list")
        # A swap-out host that matches no camera (the camera was re-addressed
        # or deleted) points at nothing: drop it, which means "the last in the
        # list", rather than store a dead value without a word.
        swap_in = (swap_in or "").strip()
        if swap_in and swap_in not in cam_hosts:
            self.logger.info(f"[Config] swap-out host {swap_in} is not one of the cameras "
                             f"any more — cleared (the last camera in the list is used)")
            swap_in = ""
        # Home's picture (3.109.0): "" is the first main camera, "none" is no
        # picture, else a camera's host. A camera since removed reads as "".
        picture = cfg.get("homePicture")
        if picture is not None and not isinstance(picture, str):
            errors.append("homePicture must be a camera host, \"none\" or empty")
            picture = ""
        picture = (picture or "").strip()
        if picture not in ("", "none") and picture not in cam_hosts:
            self.logger.info(f"[Config] the Home picture camera {picture} is not one of the "
                             f"cameras any more - cleared (the first main camera is used)")
            picture = ""
        if errors:
            return self._evo_reply({"ok": False, "error": "; ".join(errors)}, status=400)

        pin_req = cfg.get("pinRequired") or []
        if not isinstance(pin_req, list):
            return self._evo_reply({"ok": False, "error": "pinRequired must be a list"}, status=400)
        _pin_in = str(cfg.get("controlPin") or "").strip()
        if _pin_in and not _pin_in.isascii():
            return self._evo_reply({"ok": False, "error": "the control PIN must be plain "
                                    "ASCII (digits or letters)"}, status=400)
        # Start from a copy of any keys the incoming config carries that this
        # handler doesn't model, so a key added via the settings raw-JSON escape
        # hatch survives the save instead of being whitelisted away (v2.37.0
        # round-trip fix — the client now preserves them too). The validated
        # known keys below overwrite their own entries.
        _known = {"cameras", "mainCameras", "swapOutHost", "roomExtras",
                  "hiddenScenes", "controlPin", "pinRequired", "favourites",
                  "customLinks"}
        clean = {k: v for k, v in cfg.items() if k not in _known}
        # The stills folder token is the server's, never the client's: a
        # Settings save can neither set nor clear it, and the running value is
        # carried over so the folder the pages were told about stays put.
        clean.pop("stillsToken", None)
        _stills_tok = self._stills_token()
        if _stills_tok:
            clean["stillsToken"] = _stills_tok
        # The alert rules are the Alerts page's (3.47.0): whatever a Settings
        # save carries for them is dropped and the stored values kept, so a
        # Settings tab opened before a rule was added cannot save it away.
        _stored = getattr(self, "cfg_store", None) or {}
        for _k in ALERT_STORE_KEYS:
            clean.pop(_k, None)
            if _k in _stored:
                clean[_k] = _stored[_k]
        clean.update({
            "cameras":      cameras,
            "mainCameras":  list(main_cams),
            "swapOutHost":  swap_in,
            "roomExtras":   extras if isinstance(extras, dict) else {},
            "hiddenScenes": [str(x) for x in (hidden or [])],
            "controlPin":   self._resolve_pin_save(str(cfg.get("controlPin") or "").strip()),
            "pinRequired":  _safe_int_list(pin_req),
        })
        # A Settings page from before the setting posts no key: the stored
        # choice is kept, not wiped.
        if "homePicture" in cfg:
            clean["homePicture"] = picture
        elif "homePicture" in _stored:
            clean["homePicture"] = _stored["homePicture"]
        # v2.96.0 keys. Each passes through the unknown-key round trip above;
        # here they are CLEANED so a bad value cannot reach the pages.
        rf = cfg.get("roomFolders")
        if rf is not None:
            if not isinstance(rf, list) or any(not isinstance(x, str) for x in rf):
                return self._evo_reply({"ok": False, "error": "roomFolders must be a list of folder names"}, status=400)
            clean["roomFolders"] = [x.strip()[:60] for x in rf if x.strip()][:100]
        sn = cfg.get("siteName")
        if sn is not None:
            clean["siteName"] = str(sn).strip()[:40]
        # 3.74.0: see publish_mixin. Cleaned here so a bad value is refused
        # with its name instead of being stored and quietly read as a default.
        nrt = cfg.get("notRoomTemp")
        if nrt is not None:
            if not isinstance(nrt, list):
                return self._evo_reply({"ok": False, "error": "notRoomTemp must be a list of device ids"}, status=400)
            clean["notRoomTemp"] = sorted(set(_safe_int_list(nrt)))
        # 3.81.0: the floor plan, set through the text of all the settings. An empty one
        # removes it; a bad one is refused with the part named.
        if "floorPlan" in cfg:
            fp, fp_err = clean_floor_plan(cfg.get("floorPlan"))
            if fp_err:
                return self._evo_reply({"ok": False, "error": fp_err}, status=400)
            if fp is None:
                clean.pop("floorPlan", None)
            else:
                clean["floorPlan"] = fp
        # 3.99.0: the Night check page's choice, kept or removed the same way.
        if "nightCheck" in cfg:
            nc, nc_err = clean_night_check(cfg.get("nightCheck"))
            if nc_err:
                return self._evo_reply({"ok": False, "error": nc_err}, status=400)
            if nc is None:
                clean.pop("nightCheck", None)
            else:
                clean["nightCheck"] = nc
        # 3.100.0: the names offered by "Whose device is this?"; none switches it off.
        if "deviceNames" in cfg:
            dn, dn_err = clean_device_names(cfg.get("deviceNames"))
            if dn_err:
                return self._evo_reply({"ok": False, "error": dn_err}, status=400)
            if dn:
                clean["deviceNames"] = dn
            else:
                clean.pop("deviceNames", None)
        # Which meter is fed by which, so a total counts the energy once.
        if "meterFedBy" in cfg:
            fb, fb_err = clean_fed_by(cfg.get("meterFedBy"))
            if fb_err:
                return self._evo_reply({"ok": False, "error": fb_err}, status=400)
            if fb is None:
                clean.pop("meterFedBy", None)
            else:
                clean["meterFedBy"] = fb
        # 3.110.0: what the user has said must stay on, or need not. A save
        # that says nothing of it changes nothing: a freezer does not get its
        # switch back because a page did not know the setting.
        if "mustStayOn" in cfg:
            so, so_err = clean_stay_on(cfg.get("mustStayOn"))
            if so_err:
                return self._evo_reply({"ok": False, "error": so_err}, status=400)
            if so is None:
                clean.pop("mustStayOn", None)
            else:
                clean["mustStayOn"] = so
        elif "mustStayOn" in _stored:
            clean["mustStayOn"] = _stored["mustStayOn"]
        # 3.120.0: names, plugs and extra cards for the Devices page, kept the
        # same way.
        if "devicesPage" in cfg:
            dp, dp_err = clean_devices_page(cfg.get("devicesPage"))
            if dp_err:
                return self._evo_reply({"ok": False, "error": dp_err}, status=400)
            if dp is None:
                clean.pop("devicesPage", None)
            else:
                clean["devicesPage"] = dp
        elif "devicesPage" in _stored:
            clean["devicesPage"] = _stored["devicesPage"]
        # 3.113.0: the watts above which a thing counts as running, kept the
        # same way.
        if "runsAbove" in cfg:
            ra, ra_err = clean_runs_above(cfg.get("runsAbove"))
            if ra_err:
                return self._evo_reply({"ok": False, "error": ra_err}, status=400)
            if ra is None:
                clean.pop("runsAbove", None)
            else:
                clean["runsAbove"] = ra
        elif "runsAbove" in _stored:
            clean["runsAbove"] = _stored["runsAbove"]
        if cfg.get("contactSilent") is not None:
            silent, silent_err = clean_contact_silent(cfg.get("contactSilent"))
            if silent_err:
                return self._evo_reply({"ok": False, "error": silent_err}, status=400)
            clean["contactSilent"] = silent
        # What the Money page needs to know of the system (3.71.0): a blank field is dropped, a
        # value that is not a number or a date is refused with its name.
        if cfg.get("savings") is not None:
            sav, sav_err = clean_savings_settings(cfg.get("savings"))
            if sav_err:
                return self._evo_reply({"ok": False, "error": sav_err}, status=400)
            clean["savings"] = sav
        veh = cfg.get("vehicles")
        if veh is not None:
            if not isinstance(veh, list):
                return self._evo_reply({"ok": False, "error": "vehicles must be a list"}, status=400)
            out_v = []
            for v in veh:
                if not isinstance(v, dict):
                    continue
                try:
                    out_v.append({"id": int(v.get("id")), "label": str(v.get("label") or "").strip()[:40]})
                except (TypeError, ValueError):
                    continue           # a row without a device id is dropped, like a bad favourite
            clean["vehicles"] = out_v
        # Favourites (v2.10.0): list of {type:"device"|"scene", id:int, label?}.
        # Anything malformed is dropped rather than failing the save, and the
        # reply names it.
        # v2.76.0 adds {type:"door", id:<door device>, openAction:int,
        # closeAction:int, label?, state?} — the hub's state-driven door tile.
        def _opt_int(v):
            """None for an absent/blank value; int otherwise (raising on junk
            so the caller can drop the whole entry rather than half-save it)."""
            if v is None or str(v).strip() == "":
                return None
            return int(v)

        favs_in = cfg.get("favourites")
        favs_clean = []
        dropped = []                     # what is left out, for the reply
        if isinstance(favs_in, list):
            for f in self._noting(favs_in, favs_clean, "favourite", dropped):
                if not isinstance(f, dict):
                    continue
                ftype = f.get("type")
                if ftype not in ("device", "scene", "door", "room", "group", "page"):
                    continue
                # Page link (3.68.0): a tile that opens another Dashboards
                # page, such as flow.html or menu.html?g=rooms. Only a bare
                # page name in this folder is accepted, so the tile can never
                # become an off-site or javascript: link on a public page.
                if ftype == "page":
                    page = str(f.get("page") or "").strip()
                    if len(page) > 80 or not _FAV_PAGE_RE.match(page):
                        continue
                    page_item = {"type": "page", "page": page}
                    page_label = str(f.get("label") or "").strip()
                    if page_label:
                        page_item["label"] = page_label[:60]
                    favs_clean.append(page_item)
                    continue
                # Group favourite (v2.93.0): ONE tile driving several devices —
                # the living room's three lamps and the fire behind a single
                # press. It has no id of its own, so it is handled before the
                # int(id) below. Each member is {id, onLevel?, openLoop?}:
                # onLevel asks a dimmer for a specific brightness on the way up
                # (the colour lamp wants 100, not wherever it was left), and
                # openLoop marks a device whose state is a belief rather than a
                # reading, so it is counted in the tile's label but never
                # decides which way a press goes. A member with a junk id is
                # dropped alone; a group left with no members is dropped whole,
                # because a tile that commands nothing is a trap, not a tile.
                if ftype == "group":
                    members = []
                    for m in (f.get("devices") or []):
                        if not isinstance(m, dict):
                            continue
                        try:
                            mid = int(m.get("id"))
                        except (TypeError, ValueError):
                            continue
                        member = {"id": mid}
                        lvl = m.get("onLevel")
                        if lvl is not None and str(lvl).strip() != "":
                            try:
                                lvl = int(round(float(lvl)))
                            except (TypeError, ValueError, OverflowError):   # inf
                                lvl = None
                            if lvl is not None and 1 <= lvl <= 100:
                                member["onLevel"] = lvl
                        if as_bool(m.get("openLoop"), False):
                            member["openLoop"] = True
                        members.append(member)
                    if not members:
                        continue
                    group_item = {"type": "group", "devices": members}
                    group_label = str(f.get("label") or "").strip()
                    if group_label:
                        group_item["label"] = group_label[:60]
                    favs_clean.append(group_item)
                    continue
                # Room shortcut (v2.89.0): a link to room.html, not a device.
                # It is keyed by the room NAME because that is what rooms.json
                # is keyed by — there is no device id to point at, and a room
                # renamed in Indigo should follow rather than dangle on an id
                # that no longer means anything.
                if ftype == "room":
                    room_name = str(f.get("room") or "").strip()
                    if not room_name:
                        continue
                    room_item = {"type": "room", "room": room_name[:60]}
                    room_label = str(f.get("label") or "").strip()
                    if room_label:
                        room_item["label"] = room_label[:60]
                    favs_clean.append(room_item)
                    continue
                try:
                    fid = int(f.get("id"))
                except (TypeError, ValueError):
                    continue
                item = {"type": ftype, "id": fid}
                if ftype == "door":
                    # An open action always, then a close action, a lockId
                    # (v2.77.0 lock-style door), or both — never neither. A
                    # present-but-junk key drops the entry whole: half a door
                    # saved is a trap, not a tile.
                    try:
                        item["openAction"] = int(f.get("openAction"))
                        close_a = _opt_int(f.get("closeAction"))
                        lock_id = _opt_int(f.get("lockId"))
                    except (TypeError, ValueError):
                        continue
                    if close_a is None and lock_id is None:
                        continue
                    if close_a is not None:
                        item["closeAction"] = close_a
                    if lock_id is not None:
                        item["lockId"] = lock_id
                label = str(f.get("label") or "").strip()
                if label:
                    item["label"] = label[:60]
                # Reading favourites (v2.19.0): a device favourite may pin a
                # specific state to show as a read-only value tile on the hub.
                # A door favourite may override the state it watches (default
                # doorState; onOffState of the contact for lock-style) via the
                # same key.
                fstate = str(f.get("state") or "").strip()
                if ftype in ("device", "door") and fstate:
                    item["state"] = fstate[:60]
                # Colour bands (v2.77.0): a reading tile may colour its value
                # — red below badBelow, amber below warnBelow, green above.
                # A junk band is dropped alone; the reading itself still saves.
                if ftype == "device" and item.get("state"):
                    for band_key in ("warnBelow", "badBelow"):
                        band_val = f.get(band_key)
                        if band_val is None or str(band_val).strip() == "":
                            continue
                        try:
                            band = float(band_val)
                        except (TypeError, ValueError):
                            continue
                        if math.isfinite(band):       # "nan" parses; JSON cannot carry it
                            item[band_key] = band
                favs_clean.append(item)
        clean["favourites"] = favs_clean

        # Custom links (v2.x): full-size hub tiles opening an arbitrary URL.
        # {title, url, desc?, icon?}. Only http(s)/relative URLs are accepted —
        # javascript:/data: etc. are rejected (the URL becomes an <a href> on a
        # public page). Anything malformed is dropped rather than failing the save.
        links_in = cfg.get("customLinks")
        links_clean = []
        links_kept = {str(l.get("url") or "") for l in (self.cfg_store or {}).get("customLinks") or ()
                      if isinstance(l, dict)}
        if isinstance(links_in, list):
            for l in self._noting(links_in, links_clean, "link", dropped):
                if not isinstance(l, dict):
                    continue
                title = str(l.get("title") or "").strip()
                url   = str(l.get("url") or "").strip()
                if not title or not url:
                    continue
                low = url.lower()
                if not (low.startswith("http://") or low.startswith("https://")
                        or (url.startswith("/") and not url.startswith("//")
                            and not url.startswith("/\\"))):
                    continue               # '//host' is protocol-relative, i.e. off-site
                # One saved before 3.109.1 is let by, or it would stop every
                # other setting being saved. It is published without its login.
                if url not in links_kept and no_logins(url, link=True) != url:
                    return self._evo_reply({"ok": False, "error":
                                            f"the address of your link \"{title[:40]}\" holds a user name, a "
                                            "password or a token. That list can be read without a key, so take it "
                                            "out: the page it opens should ask for its own login"}, status=400)
                item = {"title": title[:40], "url": url[:300]}
                desc = str(l.get("desc") or "").strip()
                icon = str(l.get("icon") or "").strip()
                if desc:
                    item["desc"] = desc[:60]
                if icon:
                    item["icon"] = icon[:8]
                links_clean.append(item)
        clean["customLinks"] = links_clean

        # ── persist + apply live ────────────────────────────────────────
        # A key passed through untouched can still hold NaN or Infinity from
        # the raw-JSON escape hatch; say so as a 400 rather than store it.
        try:
            json.dumps(clean, allow_nan=False)
        except ValueError:
            return self._evo_reply({"ok": False, "error": "a setting holds a number that is "
                                    "not finite (NaN or Infinity)"}, status=400)
        old_cams = [dict(c) for c in self.cameras]
        try:
            self.cfg_store  = self._save_config_store(clean)
        except Exception as exc:
            self.logger.error(f"[Config] Could not write dashboards_config.json: {exc}")
            return self._evo_reply({"ok": False, "error": f"write failed: {exc}"}, status=500)

        self.room_extras  = clean["roomExtras"]
        self.main_cameras = clean["mainCameras"]
        self.control_pin  = clean["controlPin"]
        self.pin_required = clean["pinRequired"]
        self.favourites   = clean["favourites"]
        self.custom_links = clean["customLinks"]
        # Normalise BOTH sides through _parse_cameras before comparing —
        # the raw client dicts differ from the normalised self.cameras list in key
        # order/optional keys, so an unchanged save read as "restart needed".
        # The swap-out host is compared as it takes effect: blank means the
        # last camera, which is what the running plugin already holds
        # (__init__). Compared raw, every save of an install left at the
        # default said "restart needed" (review 26-11-2026).
        saved_cams        = _parse_cameras(clean["cameras"])
        effective_swap    = clean["swapOutHost"] or (saved_cams[-1]["host"] if saved_cams else "")
        running_cams      = _parse_cameras(old_cams)
        running_swap      = (self.swap_out_host or "") or (running_cams[-1]["host"] if running_cams else "")
        camera_restart    = (saved_cams != running_cams or effective_swap != running_swap)
        # Each rebuild by itself, and the reply says if one failed (review
        # 26-11-2026). One try round all three stopped at the first failure,
        # logged it, and the page still said "live on the pages now".
        refresh_failed = []
        for label, step in (("config.js", self._write_config_js),
                            ("the rooms list", self._build_rooms_json),
                            ("the scenes list", self._build_scenes_json)):
            try:
                step()
            except Exception as exc:
                refresh_failed.append(f"{label}: {exc}")
                self.logger.warning(f"[Config] after the save, {label} could not be rebuilt: {exc}")

        # 3.46.0: a saved camera whose address was never approved in Configure
        # will be streamed without the shared login. Say so now, to whoever
        # saved it, not only at the next restart.
        withheld = self._camera_login_withheld(_parse_cameras(clean["cameras"]))
        self.logger.info(
            "[Config] dashboards_config.json saved from the settings editor — "
            "now the single source of truth"
            + (" (camera changes need a plugin restart)" if camera_restart else ""))
        if withheld:
            self.logger.warning(
                f"[Cameras] not approved for the shared camera login: {', '.join(withheld)}. "
                f"If you added or changed {'it' if len(withheld) == 1 else 'them'} yourself, "
                f"open Plugins > Dashboards > Configure and press Save, then restart the plugin.")
        reply = {"ok": True, "cameraRestartNeeded": camera_restart,
                 "cameraLoginWithheld": withheld, "refreshed": not refresh_failed}
        if dropped:
            reply["dropped"] = dropped[:20]
        if refresh_failed:
            reply["refreshError"] = "; ".join(refresh_failed)[:300]
        return self._evo_reply(reply)
