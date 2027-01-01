#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    dash_secrets.py
# Description: Keeps a password or a key from being shown, logged or published.
#              (1) The one place that reads IndigoSecrets.py, the file people
#              type them into by hand. A slip in it (a value with no quotes
#              round it, a quote not closed) is a NameError or a SyntaxError,
#              and Python's own report of either shows the line, password and
#              all. So that report never leaves this module: a fault is told as
#              its kind and its line number, and the plugin goes on with what
#              Configure holds. Until 3.109.1 such a slip stopped the plugin
#              starting and put the line in the event log.
#              (2) no_logins(), which takes the login out of an address.
#              (3) is_secret_name(), which knows a field that holds a secret by
#              its name. The pages have both rules too (dashboards-ui.js), and
#              tests/lib/secret_names.json holds the two copies to one list.
#              Nothing here needs Indigo, so any module may import it.
# Author:      CliveS & Claude Opus 5.6
# Date:        01-01-2027
# Version:     1.2

import importlib
import os
import re
import sys
import warnings

NAME        = "IndigoSecrets"
FILE        = NAME + ".py"
SECRETS_DIR = "/Library/Application Support/Perceptive Automation"
if SECRETS_DIR not in sys.path:
    sys.path.insert(0, SECRETS_DIR)

# Python also prints a line as a warning, before it runs any of it and with or
# without a fault in it: for a backslash in a password, or a comma left out
# between two logins. Whoever is the reader, this plugin or a companion script
# it runs, none is printed of this one file. It goes by the file's own name: to
# a filter, such a warning comes from whatever code is running (3.110.0).
_show = warnings.showwarning


def _show_others(message, category, filename, *rest, **more):
    if os.path.basename(str(filename)) != FILE:
        _show(message, category, filename, *rest, **more)


warnings.showwarning = _show_others

_LOOK_FOR = {
    "NameError":        " A value there probably has no quotes round it.",
    "SyntaxError":      " A quote, a bracket or a comma is probably missing there or just above "
                        "it, or a quote is a curly one.",
    "IndentationError": " The line probably starts with spaces it should not have.",
}

# What was wrong at the last reading, or "". A file with a slip in it is read
# once, not once for every value wanted from it.
_last = {"problem": ""}


def _line(exc):
    """The line of IndigoSecrets.py that `exc` came from: 0 when it gives none,
    None when it did not come from that file at all.

    A server may keep the words of the file out of every error, and then there is
    no trace of the file in the traceback: the line is a `lineno` on the error.
    Other errors have one too (json's, re's), of some other text, so it counts
    only on an error that names this file."""
    line, about, its = None, exc.args[0] if exc.args else None, vars(exc)
    if isinstance(exc, SyntaxError) and os.path.basename(str(exc.filename or "")) == FILE:
        line = exc.lineno or 0
    elif "lineno" in its and isinstance(about, str) and FILE in about:
        line = its["lineno"] if isinstance(its["lineno"], int) else 0
    step = exc.__traceback__
    while step is not None:
        if os.path.basename(step.tb_frame.f_code.co_filename) == FILE:
            line = step.tb_lineno
        step = step.tb_next
    return line


def _words(exc):
    """What is wrong with the file, in words that hold none of it.

    Never str(exc), exc.text or a traceback: the first quotes the value of an
    unquoted password, and the other two the whole line."""
    line = _line(exc)
    kind = type(exc).__name__ if type(exc).__module__ == "builtins" else "an error"
    return (f"{FILE} cannot be read: {kind}"
            + (f" at line {line}.{_LOOK_FOR.get(kind, '')}" if line else "."))


def fault(exc):
    """The same words when IndigoSecrets.py is behind `exc`, else "". For the
    code that runs somebody else's script: one that reads the file meets the
    same slip, and its traceback shows the line, that of any exception behind
    it included."""
    seen, left = [], [exc]
    while left:
        e = left.pop()
        if e is None or any(e is s for s in seen):
            continue
        if _line(e) is not None:
            return _words(e)
        seen.append(e)
        left += [e.__cause__, e.__context__, *getattr(e, "exceptions", ())]
    return ""


def load(again=False):
    """(module, problem) for IndigoSecrets.py.

    With no such file, which is an install that keeps everything in Configure,
    both are empty. With a fault in it the module is None and `problem` says
    what to look for. `again` reads the file afresh; should that fail, the copy
    read before is still the one in use, and is left as it was."""
    before = sys.modules.get(NAME)
    if before is not None and (not again or getattr(before, "__spec__", None) is None):
        return before, ""           # with no __spec__ it came from no file (a test's stand-in)
    if _last["problem"] and not again:
        return None, _last["problem"]
    _last["problem"] = ""
    sys.modules.pop(NAME, None)
    if again:
        importlib.invalidate_caches()
    try:
        return importlib.import_module(NAME), ""
    except BaseException as exc:                        # an exit() in it must not end the plugin
        if not (isinstance(exc, ModuleNotFoundError) and exc.name == NAME):
            _last["problem"] = _words(exc)
    if before is not None:
        sys.modules[NAME] = before
    return None, _last["problem"]


def problem():
    """What was wrong with the file when it was last read, or ""."""
    return _last["problem"]


def secret(name, default=""):
    """One value from IndigoSecrets.py, or `default` when the file or the name
    is not there, or the file cannot be read. One missing name never blanks
    another."""
    try:
        return getattr(load()[0], name, default)
    except Exception as exc:                            # code in the file, run as the name is asked for
        _last["problem"] = _words(exc)
        return default


def as_text(value):
    """A value of that file as text. A password of digits, typed with no
    quotes, is taken. What a comma after the quotes has made a list of is
    not a password, and is "" here."""
    if type(value) is int:
        return str(value)
    return value if isinstance(value, str) else ""


def reason(exc):
    """Why a file could not be written or removed, without the file's name:
    for a folder whose name is what keeps strangers out of it."""
    return getattr(exc, "strerror", None) or type(exc).__name__


# What ends an address or a value in running text. Named one by one, because
# "\s" and "." do not mean the same to Python as they do to a browser.
_END = "\\x00-\\x20\"'<>"
_LOGIN_IN_ADDRESS = re.compile(
    rf"\b([a-z][a-z0-9+.-]{{0,30}}://)(?:[^/?#{_END}]{{0,500}}@"            # name:password@
    rf"|[^/?#:@\[{_END}]{{0,100}}:(?![0-9]*(?:[/?#{_END}]|$))[^{_END}]{{0,500}}@)",
    re.I | re.A)                                        # and with a / a ? or a # in the password
_LOGIN_IN_PATH = re.compile(rf"(rtsps?://[^{_END}]{{0,500}}?/[^/:?@{_END}]{{1,64}}:)[^/?{_END}]+", re.I | re.A)
_VALUE = rf"""(?:'[^']*'|"[^"]*"|["']?[^&{_END}]+?(?=$|[&{_END}]|_[a-z]+=))"""
_PASSWORD_NAMED = re.compile(
    r"((?:password|passwd|passwort|passphrase|passcode|pwd|psw|loginpas|secret|token|api[_-]?key)="
    rf"|auth(?:basic)?=(?=[^&{_END}]{{8}})){_VALUE}", re.I | re.A)
_PASS_NAMED = re.compile(rf"((?<![a-z])(?:pass|pw)=){_VALUE}", re.I | re.A)
_KEY_ASKED = re.compile(rf"([?&]key=){_VALUE}", re.I | re.A)       # in an address, never a plain "key=" in a text
_USER_NAMED = re.compile(r"(?:user(?:name)?|usr|login|account)=", re.I | re.A)


def no_logins(text, link=False):
    """`text` with no login in any address it holds: scheme://user:password@host
    loses the part before the @, and password=, token= and their like lose
    their value. For whatever is about to be shown, logged or published.
    `link` is for one of the owner's own links, where "pass=" or "pw=" with no
    user name beside it is as likely a ticket as a password, and is left alone,
    and so is "?key="."""
    text = _LOGIN_IN_ADDRESS.sub(r"\1", text)
    text = _PASSWORD_NAMED.sub(r"\1****", _LOGIN_IN_PATH.sub(r"\1****", text))
    if not link or _USER_NAMED.search(text):
        text = _PASS_NAMED.sub(r"\1****", text)
    return text if link else _KEY_ASKED.sub(r"\1****", text)


# Words that mark a field as a secret wherever they stand in its name, and the
# shorter ones that do so only as whole words at the end of it: mqttPass,
# userPin2 and doorCode, but not bypass, pinMode, errorCode or postCode. A bare
# "key" at the end covers encryptionKey, api_key and the rest without catching
# keypadType. Deliberately narrow: "node" and "network" are NOT here, because a
# Z-Wave node id and its neighbour list are routing tables and exactly the sort
# of detail the Meter page is for.
_SECRET_HINTS = ("password", "passwd", "secret", "token", "credential",
                 "cookie", "authorization", "apikey", "api_key",
                 "privatekey", "private_key", "passphrase", "passcode",
                 "pincode", "pin_code", "qrcode", "qr_code")
_SECRET_END = re.compile(
    r"(?:^|[^a-z])(?:(?:pwd|psw|pswd|pass|psk)\d*|pin(?:_?(?:number|no))?_?\d*"
    r"|(?:user|lock|unlock|door|gate|alarm|access|entry|master|setup|pair|pairing|homekit|security"
    r"|keypad|action|last|entered)_?codes?_?\d*)$")            # a Zigbee keypad's "action code" is what was typed


def is_secret_name(name):
    """Does a field's name say that it holds a credential?"""
    low = str(name).lower().removesuffix(".ui")
    if low.endswith("key") or any(h in low for h in _SECRET_HINTS):
        return True
    words = re.sub(r"(?<=[a-z0-9])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])", "_", str(name))
    return bool(_SECRET_END.search(words.lower().removesuffix(".ui")))
