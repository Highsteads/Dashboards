#! /usr/bin/env python3
# -*- coding: utf-8 -*-
# Filename:    tools/real_house/proxy.py
# Description: Stands between a headless Chrome and the live Indigo server while
#              shoot.mjs takes the guide's pictures of the real house. It may only
#              ask, never switch or save. The house is shown as it is, names and
#              all; only network addresses and MACs are swapped, by the same
#              Sanitiser as capture_screenshots.py, before the page sees them,
#              and a field that holds a key, a token or a PIN is masked.
# Author:      CliveS & Claude Opus 5.6
# Date:        25-12-2026
# Version:     1.0

import argparse
import http.server
import json
import os
import re
import socketserver
import sys
import threading
import urllib.error
import urllib.request

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
import capture_screenshots  # noqa: E402
from capture_screenshots import MASK_JS, Sanitiser, header_value, plain_ask  # noqa: E402

# The household's own names for its devices stay as they are (CliveS, 25-12-2026).
capture_screenshots.DEVICE_NAMES_RE = re.compile(rb"(?!)")

# The only questions let through. Anything else is refused, so a new command
# in the plugin is refused too until somebody lists it here as a question.
ASKS = frozenset("""activityFeed alertRules automationLists cameraStills carbonAdvisor
    changedSince deviceNames evoHomeStatus floorPlan getDashboardsConfig historyQuery homeInsights
    laundryPlan levoitEnergy logErrors lowBatteries mainsMeter mainsMeters nightCheck
    plugCosts presenceData pulseState recordings savingsReport scenes sigenApi
    solarStringHours systemHealth timelineDay trips watchCameras""".split())
MESSAGE_RE = re.compile(r"^/message/com\.clives\.indigoplugin\.dashboards/([A-Za-z_]+)/?$")
SKIP = ("content-length", "transfer-encoding", "content-encoding", "connection",
        "access-control-allow-origin")


def allowed(method, path, body):
    bare = path.split("?")[0]
    if method in ("GET", "HEAD"):
        return not bare.startswith("/message/") or bool(
            MESSAGE_RE.match(bare) and MESSAGE_RE.match(bare).group(1) in ASKS)
    if method != "POST":
        return False
    if bare.startswith("/webrtc/"):
        return True
    m = MESSAGE_RE.match(bare)
    if not m or m.group(1) not in ASKS:
        return False
    if m.group(1) == "sigenApi":               # a relay: reading only
        try:
            ask = json.loads(body or b"{}")
        except ValueError:
            return False
        return str(ask.get("method", "GET")).upper() == "GET"
    return True


def handler(host, port, sanitiser, lock):
    upstream = f"http://{host}:{port}"

    class Proxy(http.server.BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def log_message(self, *a):
            pass

        def say(self, what):
            print(what, flush=True)

        def answer(self, status, headers, body):
            self.send_response(status)
            for k, v in headers.items():
                if k.lower() not in SKIP:
                    self.send_header(k, v)
            if self.headers.get("Origin"):
                self.send_header("Access-Control-Allow-Origin", self.headers["Origin"])
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            if self.command != "HEAD":
                self.wfile.write(body)

        def relay(self):
            n = int(self.headers.get("Content-Length") or 0)
            asked = self.rfile.read(n) if n else None
            sdp = self.path.startswith("/webrtc/")
            if not allowed(self.command, self.path, asked):
                self.say(f"REFUSED {self.command} {self.path.split('?')[0]}")
                return self.answer(403, {"Content-Type": "application/json"},
                                   b'{"ok": false, "error": "pictures only"}')
            with lock:
                path = sanitiser.unscrub_path(self.path)
                if asked and not sdp:
                    asked = sanitiser.unscrub_path(asked.decode()).encode()
            if not sdp:
                asked = plain_ask(path, asked)
            req = urllib.request.Request(upstream + path, data=asked, method=self.command)
            for k, v in self.headers.items():
                if k.lower() not in ("host", "accept-encoding", "connection",
                                     "content-length", "origin", "referer"):
                    req.add_header(k, v)
            if self.headers.get("Origin"):
                req.add_header("Origin", f"http://{host}:8176")
            try:
                with urllib.request.urlopen(req, timeout=40) as res:
                    status, headers, body = res.status, dict(res.headers), res.read()
            except urllib.error.HTTPError as e:
                status, headers, body = e.code, dict(e.headers), e.read()
            except Exception as e:  # the server did not answer
                status, headers, body = 502, {}, str(e).encode()
            kind = header_value(headers, "Content-Type")
            if not sdp and any(t in kind for t in ("json", "text", "javascript", "xml")):
                data = not any(t in kind for t in ("javascript", "css"))
                with lock:
                    body = sanitiser.scrub(body, public=data)
                    left = (sanitiser.residue(body, public=data) + sanitiser.name_residue(body)
                            + sanitiser.mac_residue(body))
                if left:
                    self.say(f"LEAK {path.split('?')[0]}: {len(left)} left")
            if "html" in kind:
                body = body.replace(b"<head>", b"<head>" + MASK_JS, 1)
            if status >= 400:
                self.say(f"HTTP {status} {self.command} {path.split('?')[0]}")
            self.answer(status, headers, body)

        do_GET = do_HEAD = do_POST = relay

        def do_OPTIONS(self):
            self.answer(204, {"Access-Control-Allow-Methods": "GET, POST, OPTIONS",
                              "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Guest-Token"}, b"")

    return Proxy


class Threaded(socketserver.ThreadingTCPServer):
    daemon_threads = True
    allow_reuse_address = True


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--host", required=True)
    args = ap.parse_args()
    sanitiser, lock, ports = Sanitiser(), threading.Lock(), []
    for port in (8176, 8177):
        srv = Threaded(("127.0.0.1", 0), handler(args.host, port, sanitiser, lock))
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        ports.append(srv.server_address[1])
    print("PORTS " + json.dumps(ports), flush=True)
    sys.stdin.read()                            # until shoot.mjs goes away


if __name__ == "__main__":
    main()
