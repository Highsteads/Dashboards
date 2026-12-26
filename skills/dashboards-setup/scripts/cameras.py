#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    cameras.py
# Description: Looks for network cameras on this Mac's own home network, and says
#              what make each seems to be. It asks each address whether it gives
#              out video and never tries a user name or a password. Reads only.
# Author:      CliveS & Claude Opus 5.6
# Date:        26-12-2026
# Version:     0.1
import concurrent.futures
import errno
import ipaddress
import json
import re
import socket
import sys
import time
import urllib.parse
import uuid

import house

PORTS = (554, 88, 8554)            # the usual one, Foscam's, and some small makes'
WIDEST = 256                       # addresses: never more than one home network's worth
# How each make names itself: in its answer to ONVIF, or in what its video
# server says of itself. Only what a camera volunteers.
MAKES = (("amcrest", r"amcrest"), ("lorex", r"lorex|flir"), ("annke", r"annke"), ("reolink", r"reolink|bc streaming"),
         ("tapo", r"\btapo|tp-?link"), ("axis", r"\baxis"), ("foscam", r"foscam|hipcam"), ("uniview", r"uniview|\bunv\b"),
         ("hikvision", r"hikvision|\bds-2|ip camera\(|app-webs|dnvrs-webs"), ("dahua", r"dahua|\bipc-h|\bdh-|login to |rtsp server/[23]"))


def my_networks():
    """[(this Mac's address, network)] for each private network it is on."""
    out, name = [], ""
    for line in house.run(["/sbin/ifconfig"])[1].splitlines():
        if line and not line[0].isspace():
            name = line.split(":")[0]
        m = re.search(r"^\s+inet (\S+) netmask (0x[0-9a-f]+)", line)
        if m and name.startswith("en"):
            ip = ipaddress.ip_address(m.group(1))
            if ip.is_private and not ip.is_link_local and not ip.is_loopback:
                bits = bin(int(m.group(2), 16)).count("1")
                net = ipaddress.ip_network(f"{ip}/{max(bits, 24)}", strict=False)
                if net not in [n for _, n in out]:            # Wi-Fi and a cable on one network
                    out.append((str(ip), net))
    return out


def onvif(mine, wait=4.0):
    """{address: what it says of itself}, from cameras that answer the call that
    network cameras are made to answer (WS-Discovery)."""
    ask = ('<?xml version="1.0" encoding="UTF-8"?><e:Envelope xmlns:e="http://www.w3.org/2003/05/soap-envelope" '
           'xmlns:w="http://schemas.xmlsoap.org/ws/2004/08/addressing" xmlns:d="http://schemas.xmlsoap.org/ws/2005/04/discovery" '
           'xmlns:dn="http://www.onvif.org/ver10/network/wsdl"><e:Header>'
           f'<w:MessageID>uuid:{uuid.uuid4()}</w:MessageID><w:To>urn:schemas-xmlsoap-org:ws:2005:04:discovery</w:To>'
           '<w:Action>http://schemas.xmlsoap.org/ws/2005/04/discovery/Probe</w:Action></e:Header>'
           '<e:Body><d:Probe><d:Types>dn:NetworkVideoTransmitter</d:Types></d:Probe></e:Body></e:Envelope>').encode()
    found = {}
    for ip, net in mine:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        try:
            s.bind((ip, 0))
            s.setsockopt(socket.IPPROTO_IP, socket.IP_MULTICAST_IF, socket.inet_aton(ip))
            s.settimeout(0.5)
            for _ in range(2):
                s.sendto(ask, ("239.255.255.250", 3702))
            end = time.monotonic() + wait
            while time.monotonic() < end:
                try:
                    data, (who, _p) = s.recvfrom(65535)
                except socket.timeout:
                    continue
                if ipaddress.ip_address(who) in net:
                    scopes = re.findall(r"onvif://www\.onvif\.org/(name|hardware|manufacturer)/([^\s<]+)", data.decode("utf-8", "replace"))
                    found[who] = {k: house.clean(urllib.parse.unquote(v), 60) for k, v in scopes}
        except OSError:
            continue
        finally:
            s.close()
    return found


def rtsp(ip, port, wait=2.5):
    """What a video server says of itself, "" when it says nothing useful, None
    when there is none. No name or password is sent."""
    try:
        with socket.create_connection((ip, port), timeout=wait) as s:
            s.settimeout(wait)
            said = b""
            for n, what in enumerate(("OPTIONS", "DESCRIBE"), 1):
                s.sendall(f"{what} rtsp://{ip}:{port}/ RTSP/1.0\r\nCSeq: {n}\r\nAccept: application/sdp\r\n\r\n".encode())
                try:
                    said += s.recv(4096)
                except socket.timeout:
                    break
    except OSError:
        return None
    text = said.decode("latin-1")
    if "RTSP/1.0" not in text:
        return None
    return " ".join(re.findall(r'(?im)^server:\s*(.+?)\s*$', text) + re.findall(r'realm="([^"]*)"', text))


def web_name(ip, wait=2.0):
    """How its web page names its server, for a make that says nothing else."""
    try:
        with socket.create_connection((ip, 80), timeout=wait) as s:
            s.settimeout(wait)
            s.sendall(f"HEAD / HTTP/1.0\r\nHost: {ip}\r\n\r\n".encode())
            return " ".join(re.findall(r"(?im)^server:\s*(.+?)\s*$", s.recv(2048).decode("latin-1")))
    except OSError:
        return ""


def open_port(ip, port, wait=0.8):
    """True, False, or "blocked" when the Mac itself will not let us try."""
    s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    s.settimeout(wait)
    try:
        code = s.connect_ex((ip, port))
        return True if code == 0 else "blocked" if code in (errno.EPERM, errno.EACCES) else False
    except OSError:
        return False
    finally:
        s.close()


def make_of(*said):
    for text in said:                          # the ONVIF answer first, it is the surer
        for make, pattern in MAKES:
            if text and re.search(pattern, text, re.I):
                return make
    return ""


def find(progress=lambda m: None):
    mine = my_networks()
    if not mine:
        return {"networks": [], "cameras": [], "note": "This Mac is on no home network that could be looked at."}
    known, blocked = onvif(mine), 0
    addresses = []
    for ip, net in mine:
        addresses += [str(a) for a in list(net.hosts())[:WIDEST] if str(a) != ip and str(a) not in addresses]
    progress(f"Asking {len(addresses)} addresses on {', '.join(str(n) for _, n in mine)}.")
    doors = [(a, p) for p in PORTS for a in addresses]
    with concurrent.futures.ThreadPoolExecutor(64) as pool:
        answers = list(pool.map(lambda d: open_port(*d), doors))
        blocked = sum(a == "blocked" for a in answers)
        opened = [d for d, a in zip(doors, answers) if a is True]
        speaks = {d: s for d, s in zip(opened, pool.map(lambda d: rtsp(*d), opened)) if s is not None}
    cams = {}
    for (ip, port), said in sorted(speaks.items(), key=lambda x: PORTS.index(x[0][1])):
        cams.setdefault(ip, {"host": ip, "port": port, "said": said})
    for ip in known:
        cams.setdefault(ip, {"host": ip, "port": None, "said": ""})
    out = []
    for ip in sorted(cams, key=lambda a: ipaddress.ip_address(a)):
        c, k = cams[ip], known.get(ip, {})
        make = make_of(" ".join((k.get("manufacturer", ""), k.get("name", ""), k.get("hardware", ""))), c["said"])
        make = make or make_of(web_name(ip))
        # The realm can hold a serial number, so what the server said is not passed on.
        out.append({"host": ip, "port": c["port"], "vendor": make or "other", "sure": bool(make and k),
                    "calls_itself": k.get("name", ""), "model": k.get("hardware", ""), "gives_video": c["port"] is not None})
    note = ""
    if not out and (blocked or not any(a is True for a in answers) and not reached(mine)):
        note = ("Nothing on the network could be reached. macOS may be holding this program back: System Settings, Privacy & Security, "
                "Local Network, and switch on the program that is running this (Terminal, Claude or Codex). Then look again.")
    return {"networks": [str(n) for _, n in mine], "cameras": out, "note": note}


def reached(mine):
    """Whether the router can be reached at all: told apart from "no cameras"."""
    ok, said = house.run(["/sbin/route", "-n", "get", "default"], 5)
    m = re.search(r"gateway: (\d+\.\d+\.\d+\.\d+)", said)
    return bool(m) and any(open_port(m.group(1), p) is True for p in (80, 443, 53))


def words(got):
    lines = [got["note"]] if got["note"] else []
    if not got["cameras"] and not got["note"]:
        lines.append("No camera was found. One that works only through its maker's app cannot be used, and one that is asleep or has its video (RTSP) switched off does not answer.")
    if got["networks"]:
        lines.append(f"Looked at: {', '.join(got['networks'])}. Cameras on another network, such as one kept for cameras, are not seen from here.")
    if got["cameras"]:
        lines.append("One of these may be a video recorder or a doorbell and not a camera, so ask the owner what each one is.")
    for c in got["cameras"]:
        what = {"other": "make not known"}.get(c["vendor"], c["vendor"].capitalize() + ("" if c["sure"] else ", by the look of it"))
        lines.append(f"{c['host']}: {what}" + (f", {c['model']}" if c["model"] else "") + (f", calls itself {c['calls_itself']}" if c["calls_itself"] else "")
                     + ("" if c["gives_video"] else ". It answers, but its video (RTSP) seems to be switched off") + ".")
    return "\n".join(lines)


if __name__ == "__main__":
    if "--json" in sys.argv:
        print(json.dumps(find(), indent=1, ensure_ascii=False))
    else:
        print(words(find(lambda m: print(m, flush=True))))
