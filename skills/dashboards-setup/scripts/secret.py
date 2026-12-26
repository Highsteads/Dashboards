#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    secret.py
# Description: For the OWNER to run in Terminal, never for an assistant. Asks for
#              the camera login, or makes a key for Indigo's web server, and
#              keeps it in IndigoSecrets.py, where Dashboards looks first.
#              Nothing typed is shown, printed or sent anywhere.
#                secret.py camera            the login that the cameras share
#                secret.py camera ADDRESS    the login of one camera that has its own
#                secret.py key               a new key, or one you already have
# Author:      CliveS & Claude Opus 5.6
# Date:        26-12-2026
# Version:     0.1
import ast
import getpass
import json
import os
import re
import secrets
import sys
import time
import warnings

import house

FILE = os.path.join(house.BASE, "IndigoSecrets.py")


def ours(path):
    """The real file behind `path`, once it is certain that it may be replaced:
    it belongs to this account, and so stays readable to the one that runs Indigo."""
    path = os.path.realpath(path)
    if os.path.exists(path) and os.stat(path).st_uid != os.getuid():
        raise SystemExit(f"{os.path.basename(path)} belongs to another account on this Mac. Sign in as the one that runs Indigo. Nothing was changed.")
    if not os.access(os.path.dirname(path), os.W_OK):
        raise SystemExit("This account may not write in Indigo's folder. Nothing was changed.")
    return path


def write_private(path, text):
    """Written whole or not at all. A file that is there keeps its permissions,
    but that nobody outside its group may read it, and a new one is for this account alone."""
    mode = os.stat(path).st_mode & 0o770 if os.path.exists(path) else 0o600
    tmp = f"{path}.new-{os.getpid()}"
    try:
        with open(os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w", encoding="utf-8") as f:
            f.write(text)
            f.flush()
            os.fsync(f.fileno())
        os.chmod(tmp, mode)
        os.replace(tmp, path)
    finally:
        if os.path.exists(tmp):
            os.remove(tmp)


def keep_copy(path):
    if os.path.exists(path):
        keep = f"{path}.before-dashboards-{time.strftime('%Y%m%d-%H%M%S')}"
        with open(path, encoding="utf-8") as f:
            write_private(keep, f.read())


def parse(text):
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        try:
            return ast.parse(text)
        except (SyntaxError, ValueError) as exc:         # never the line itself: it can hold a password
            raise SystemExit(f"IndigoSecrets.py has a mistyped line, number {getattr(exc, 'lineno', '?')}. Put that right first. Nothing was changed.") from None


def read(path):
    if not os.path.exists(path):
        return "# Passwords and keys for Indigo plugins. Keep this file to yourself.\n"
    with open(path, encoding="utf-8") as f:
        return f.read()


def names_of(node):
    return {t.id for t in getattr(node, "targets", []) if isinstance(t, ast.Name)} if isinstance(node, ast.Assign) else set()


def changed(text, values):
    """`text` with each name set, and every other statement as it was. Stops,
    with nothing written, when that cannot be made certain."""
    tree = parse(text)
    lines, cuts, done = text.split("\n"), [], set()
    for node in tree.body:
        if names_of(node) & set(values):
            shared = any(o is not node and o.lineno <= node.end_lineno and o.end_lineno >= node.lineno for o in tree.body)
            if len(node.targets) != 1 or shared:
                raise SystemExit(f"Line {node.lineno} of IndigoSecrets.py sets more than one thing. Put each on a line of its own first. Nothing was changed.")
            cuts.append((node.lineno, node.end_lineno, node.targets[0].id))
    for a, b, name in reversed(cuts):
        lines[a - 1:b] = [f"{name} = {values[name]!r}"]
        done.add(name)
    while lines and not lines[-1].strip():
        lines.pop()
    lines += [f"{n} = {v!r}" for n, v in values.items() if n not in done]
    new = "\n".join(lines) + "\n"

    def others(t):
        return [ast.dump(n) for n in parse(t).body if not names_of(n) & set(values)]
    if others(new) != others(text):
        raise SystemExit("IndigoSecrets.py could not be changed without touching its other lines, so it was left alone.")
    return new


def put(values, path=None):
    path = ours(path or FILE)
    new = changed(read(path), values)
    keep_copy(path)
    write_private(path, new)


def ask_login(whose):
    print(f"The user name and password of {whose}. They are kept on this Mac only.\nThe password does not show as you type.")
    user = input("Camera user name: ").strip()
    word = getpass.getpass("Camera password: ")
    if not user or not word:
        raise SystemExit("One of them was blank, so nothing was saved.")
    if word != getpass.getpass("The same again: "):
        raise SystemExit("Those were not the same, so nothing was saved. Run it again.")
    return user, word


def camera(host=""):
    if not host:
        user, word = ask_login("your cameras, the one login that they share")
        put({"DAHUA_USER": user, "DAHUA_PASS": word})
    else:
        if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9.-]*", host):
            raise SystemExit("That is not a camera's address.")
        now = {}
        for node in parse(read(FILE)).body:
            if "CAMERA_LOGINS" in names_of(node):
                try:
                    now = ast.literal_eval(node.value) or {}
                    now = json.loads(now) if isinstance(now, str) else now
                    now = dict(now)
                except (ValueError, TypeError):
                    raise SystemExit("CAMERA_LOGINS in IndigoSecrets.py is written in a way that cannot be added to here. Nothing was changed.") from None
        user, word = ask_login(f"the camera at {host}")
        put({"CAMERA_LOGINS": {**now, host: {"user": user, "password": word}}})
    print("Saved. If Dashboards is installed already, choose Plugins, Dashboards, Reload in Indigo. Then go back to your assistant and say it is done.")


def key(_=""):
    srv, why = house.server()
    if not srv:
        raise SystemExit(f"Indigo could not be asked: {why}.")
    print("Dashboards needs a key for Indigo's own web server.\n"
          "Press Return to have one made on this Mac. Or paste one from your Indigo account: it does not show as you paste.")
    mine = getpass.getpass("Key, or Return: ").strip()
    if mine:
        put({"INDIGO_API_KEY": mine})
        print("Saved. In Indigo choose Plugins, Dashboards, Reload. Then go back to your assistant and say it is done.")
        return
    make_key(srv["folder"])
    print("A key was made and saved. It works once the Indigo server has been restarted:\n"
          "in Indigo choose Stop Server, wait for it to stop, then start it again. Then go back to your assistant.")


def make_key(folder, path=None):
    """A new local key, in Indigo's own list and in IndigoSecrets.py. Both are
    made ready before either is written, and the first is put back if the
    second cannot be."""
    path, listed = ours(path or FILE), ours(os.path.join(folder, "Preferences", "secrets.json"))
    was, kept = None, []
    if os.path.exists(listed):
        try:
            was = read(listed)
            kept = json.loads(was)
        except ValueError:
            kept = None
        if not isinstance(kept, list):
            raise SystemExit("Indigo's own list of keys (secrets.json) could not be read, so it was left alone. Paste a key from your Indigo account instead.")
    new = secrets.token_urlsafe(32)
    text = changed(read(path), {"INDIGO_API_KEY": new})
    keep_copy(path)
    keep_copy(listed)
    write_private(listed, json.dumps(kept + [new], indent=2) + "\n")
    try:
        write_private(path, text)
    except BaseException:
        if was is None:
            os.remove(listed)
        else:
            write_private(listed, was)
        raise


ASSISTANT = re.compile(r"\b(claude|codex|chatgpt)\b", re.I)


def started_by_an_assistant(pid=None):
    """Whether any program above this one is an assistant. One that is told not
    to run this has done so all the same, with a key it was given in the chat
    (26-12-2026), so it is asked of the Mac and not left to the instructions."""
    table = {}
    for line in house.run(["/bin/ps", "-axo", "pid=,ppid=,comm="])[1].splitlines():
        part = line.split(None, 2)
        if len(part) == 3:
            table[part[0]] = (part[1], part[2])
    pid, seen = str(pid or os.getppid()), set()
    while pid in table and pid not in seen:
        seen.add(pid)
        pid, name = table[pid]
        if ASSISTANT.search(name):
            return True
    return not seen                    # it could not be told, so no


if __name__ == "__main__":
    if not sys.stdin.isatty() or started_by_an_assistant():
        sys.exit("STOP. Only the owner may run this, in the Mac's own Terminal app (in Applications, Utilities). An assistant must not run it, "
                 "nor type a password or a key that it was given in the chat. Nothing was changed.")
    os.umask(0o077)
    what = (sys.argv[1:] + ["", ""])[:2]
    if what[0] not in ("camera", "key"):
        sys.exit("Say which: camera, camera and an address, or key.")
    {"camera": camera, "key": key}[what[0]](what[1])
