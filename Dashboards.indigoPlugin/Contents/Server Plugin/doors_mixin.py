#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    doors_mixin.py
# Description: A door that is a plain relay: which doors are, and one request to
#              press one (3.110.0). The room page used to switch the relay on,
#              wait, and switch it off itself, so a phone locked in the middle
#              of a press left the relay on, and nothing said when the "on" had
#              failed. The press is timed here now, by relay_pulse.py, on a
#              thread of its own: these requests run on the web server's one
#              dispatch thread and never wait.
#              Plugin inherits this.
# Author:      CliveS & Claude Opus 5.6
# Date:        23-12-2026
# Version:     1.0

try:
    import indigo
except ImportError:
    pass

import threading
import time

import relay_pulse
from dash_common import log
from dash_util import is_lock


class DoorsMixin:
    PULSE_MS         = 1500             # a door with no time of its own, as Settings offers
    PULSE_MS_LONGEST = 5 * 60 * 1000    # longer than any door is held: a slip in Settings
                                        # must not hold a relay on for days

    _pulses      = None                 # RelayPulses, made at the first need,
    _pulses_lock = threading.Lock()     # which can be a press or a stop, each on its own thread

    # -- which doors are a plain relay ----------------------------------------

    def _door_relays(self, door):
        """The relays of a door that is a plain relay, or [].

        A door with a deviceId follows a door device and is worked by its
        scenes. Of the others, a relay that no longer exists is left out, as
        the room page always did, and so is a lock: on and off would lock it
        and then unlock it."""
        if not isinstance(door, dict) or door.get("deviceId"):
            return []
        ids = door.get("relayIds")
        out = []
        for rid in ids if isinstance(ids, (list, tuple)) else ():
            if isinstance(rid, bool) or not isinstance(rid, int) or rid in out:
                continue
            if rid in indigo.devices and not is_lock(indigo.devices[rid]):
                out.append(rid)
        return out

    def _relay_of_device(self, door):
        """The relay that a door with a device of its own presses, as that
        device's settings name it (relayId), or None."""
        try:
            dev = indigo.devices[int(door["deviceId"])]
            rid = int(dev.globalProps.get(dev.pluginId, {}).get("relayId") or 0)
        except (AttributeError, KeyError, TypeError, ValueError):
            return None
        return rid if rid in indigo.devices else None

    def _doors_for_page(self, doors):
        """A room's doors as rooms.json carries them. One that is a plain relay
        gets `pulseRelay`, the id to send to press it; the page decides nothing
        for itself. Copies: the settings are not written on."""
        out = []
        for door in doors:
            if isinstance(door, dict):
                door = {k: v for k, v in door.items() if k != "pulseRelay"}
                relays = self._door_relays(door)
                if relays:
                    door["pulseRelay"] = relays[0]
                # A door that follows its own device: What's on leaves its relay
                # out, because a tap on it would move the door unasked.
                its = self._relay_of_device(door) if door.get("deviceId") and not door.get("relayIds") else None
                if its:
                    door["relayIds"] = [its]
            out.append(door)
        return out

    def _relay_door_for(self, dev_id, room=""):
        """(room, door, relays) of the door in the settings that this relay
        works, or None. `room` settles which when two rooms list one relay."""
        extras = getattr(self, "room_extras", None)
        found = []
        for name, cfg in extras.items() if isinstance(extras, dict) else ():
            doors = cfg.get("doors") if isinstance(cfg, dict) else None
            for door in doors if isinstance(doors, (list, tuple)) else ():
                relays = self._door_relays(door)
                if dev_id in relays:
                    found.append((str(name), door, relays))
        return next((f for f in found if f[0] == room), found[0] if found else None)

    def _pulse_ms(self, door):
        """How long the relay stays on. Nothing usable means the usual time."""
        raw = door.get("pulseMs")
        try:
            ms = 0 if isinstance(raw, bool) else int(float(raw or 0))
        except (TypeError, ValueError, OverflowError):
            ms = 0
        return min(ms, self.PULSE_MS_LONGEST) if ms > 0 else self.PULSE_MS

    # -- the requests ----------------------------------------------------------

    def handlePulseRelay(self, action, dev=None, callerWaitingForResult=True):
        """POST /message/com.clives.indigoplugin.dashboards/pulseRelay/  (3.110.0)

        Body {"deviceId": the door's pulseRelay from rooms.json, "room": its
        room (optional)}. Presses that door: its relays go on, stay on for the
        time the door has in Settings, and go off. Answers at once: 202
        "started", or 200 "busy" when a press of it is already under way, and
        then nothing more is sent. Only a relay that the settings name as a
        door of this kind is taken, so this is not a way to switch anything
        else. pulseState says how it went."""
        payload, reply = self._request_body(action, changes_state=True)
        if reply:
            return reply
        dev_id, reply = self._pulse_id(payload)
        if reply:
            return reply
        if dev_id not in indigo.devices:
            return self._evo_reply({"ok": False, "error": f"no device {dev_id}"}, status=404)
        room = payload.get("room")
        found = self._relay_door_for(dev_id, room if isinstance(room, str) else "")
        if found is None:
            dev = indigo.devices[dev_id]
            why = ("is a lock, and a press would lock it and then unlock it" if is_lock(dev)
                   else "is not the relay of a door in Settings, so it was not switched")
            return self._evo_reply({"ok": False, "device": dev.name, "error": f"{dev.name} {why}"}, status=400)
        room, door, relays = found

        blocked = [self._device_command_blocked(indigo.devices[r]) for r in relays]
        if all(why for why, _ in blocked):
            why, status = blocked[0]
            name = indigo.devices[relays[0]].name
            self.logger.warning(f"[Doors] {name}: not pressed, because {why}")
            return self._evo_reply({"ok": False, "device": name, "error": why}, status=status)

        ms = self._pulse_ms(door)
        try:
            state, press = self._pulse_box().press(relays, ms)
        except Exception as exc:            # noqa: BLE001 - said, never swallowed
            return self._evo_reply({"ok": False, "error": f"the press could not be started ({exc})"}, status=500)
        if press is None:
            return self._evo_reply({"ok": False, "error": "The dashboards are restarting. Try again in a minute."},
                                   status=503)
        if state == "started":
            log(f"[Doors] {self._sender_words(action, f'the {room} page')} pressed "
                f"{door.get('label') or 'the door'} ({ms / 1000:g} seconds)")
        return self._evo_reply({"ok": True, "state": state, "deviceId": dev_id,
                                "press": press.number, "ms": press.ms},
                               status=202 if state == "started" else 200)

    def handlePulseState(self, action, dev=None, callerWaitingForResult=True):
        """POST /message/com.clives.indigoplugin.dashboards/pulseState/  (3.110.0)

        Body {"deviceId"}. How that relay's latest press went: "working",
        "done", "failed" (error says how, in words for the page) or "none"
        since the plugin started. Reads only."""
        payload, reply = self._request_body(action)
        if reply:
            return reply
        dev_id, reply = self._pulse_id(payload)
        if reply:
            return reply
        number, state, error = self._pulse_box().last(dev_id) or (None, "none", "")
        return self._evo_reply({"ok": True, "deviceId": dev_id, "state": state, "press": number, "error": error})

    def _pulse_id(self, payload):
        try:
            return int(payload.get("deviceId")), None
        except (TypeError, ValueError, OverflowError):      # OverflowError: 1e999
            return None, self._evo_reply({"ok": False, "error": "deviceId must be a number"}, status=400)

    # -- the relay itself ------------------------------------------------------

    def _pulse_box(self):
        with self._pulses_lock:
            if self._pulses is None:
                # Numbered from the clock, so a press made before a restart is
                # never mistaken for one made after it.
                self._pulses = relay_pulse.RelayPulses(
                    self._pulse_on, self._pulse_off, self._pulse_reading, self._pulse_failed,
                    first=int(time.time()))
            return self._pulses

    def _stop_pulses(self):
        """The plugin is stopping: the relay of any door being pressed goes off
        now, and nothing is pressed after this. Never raises: the rest of the
        stop waits behind it."""
        try:
            self._pulse_box().stop()
        except Exception as exc:
            log(f"[Doors] could not end a door's press at the stop: {exc}", level="ERROR")

    def _pulse_on(self, relay):
        why, _ = self._device_command_blocked(indigo.devices[relay])
        if why:
            raise relay_pulse.NotSent(why)
        indigo.device.turnOn(relay)

    def _pulse_off(self, relay):
        # Sent first. What follows is only to know whether it could be heard:
        # Indigo says nothing when the relay's own plugin has stopped.
        indigo.device.turnOff(relay)
        why, _ = self._device_command_blocked(indigo.devices[relay])
        if why:
            raise RuntimeError(why)

    @staticmethod
    def _pulse_reading(relay):
        on = getattr(indigo.devices[relay], "onState", None)
        return on if isinstance(on, bool) else None

    def _pulse_failed(self, press):
        names = " and ".join(self._relay_name(r) for r in press.relays)
        why = f" Reason given: {press.why}." if press.why else ""
        if press.error == relay_pulse.STILL_ON:
            log(f"[Doors] {names} may still be on after a press of the door. It was told more than once to go "
                f"off. Check it, and switch it off in Indigo if it is on.{why}", level="ERROR")
        else:
            log(f"[Doors] {press.error} The relay: {names}.{why}", level="WARNING")

    @staticmethod
    def _relay_name(relay):
        try:
            return str(indigo.devices[relay].name)
        except Exception:
            return f"device {relay}"
