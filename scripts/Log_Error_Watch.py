#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    Log_Error_Watch.py
# Description: Hourly watch on the Indigo event log. Collapses errors into
#              signatures (source + digit-normalised message), keeps a state
#              file of what it has already seen, and reports only what is
#              genuinely NEW or has gone UNRESOLVED for a day. The first run
#              seeds the state and deliberately says nothing, so the estate's
#              existing background noise never pages anyone. Alerts go out as
#              one Pushover headline plus a full email, and the state file
#              doubles as the feed for the Dashboards alerts page.
#              Errors alert; warnings are recorded and shown but never pushed.
# Author:      CliveS & Claude Opus 5.5
# Date:        22-12-2026
# Version:     2.8
# v2.8 - 22-12-2026: errors that could go unsaid.
#   - A run looks back to the last one when that was longer ago than usual (the
#     runner stopped, the clocks gone forward), a day at most. The email names
#     both days when its window crosses midnight.
#   - An error on record that nobody was told of (answered, excused or muted when
#     it first came, or only a warning then) is told when it next comes with
#     nothing to excuse it. Only what the very first run found stays background,
#     and a state file that is damaged or gone is no longer taken for a first run.
#   - Two errors making one complaint about two things, milliseconds apart, are
#     two. A name made afresh at every run is no part of a fault's name
#     (VARYING_NAMES, in the local rules file). 'Bedroom 1 Radiator' and 'Bedroom 2
#     Radiator' are two faults, and a wrapped line is one, from memory or the file.
#   - A command lost because its plugin was not running is told, unless that
#     plugin had just stopped or started. It was muted, whatever the reason.
#   - A slip in IndigoSecrets.py no longer stops the watch. It says so once, with
#     the kind of error and its line, and quotes no words it cannot check for a
#     password until the file loads again; then it tells them.
#   - An alert that neither Pushover nor email would take is told when one of them
#     is back, however long that is. When no email goes, the push no longer says the
#     rest is in one: what it has no room for follows at the next check.
#   - A run that can read no line of the log at all is an ERROR and not a run, so
#     what watches the watch speaks up.
#   - The email quotes the whole line, not its first 300 characters. Both messages,
#     and the watch's own lines in the log, are plain ASCII and keep the pound sign.
#   - More of what can hold a password is blanked: settings that are dictionaries,
#     lists or JSON text, and in any line the login in an address, an Authorization
#     or Cookie header, and what is written beside a name such as password or token.
#     The watch's own lines are blanked too, for they can quote an error whole.
#   - A bad entry in the local rules file is left out by itself, with a WARNING that
#     says which, and so is a bad record in the state file, without one. Either
#     stopped every run. The rules file can set WEDGE_SECONDS as well.
# v2.7 - 22-12-2026: lines that count as one fault (the same words with other
#   numbers in them) still make one row, but it now says what the NEWEST of them
#   said. It kept the first one's words beside the newest one's time.
# v2.6 - 20-12-2026: a credential in a URL query (token=, user=, key=, apikey=,
#   password=...) is redacted by its shape as well as by its IndigoSecrets value.
#   The Pushover plugin logged its app token in a sounds.json URL when DNS was
#   down after the 20-12 restart; that token lives in the plugin's own settings,
#   not IndigoSecrets, so v2.0's value list could not catch it and the warning
#   reached the state file whole.
# v2.5 - 15-12-2026: the run summary line ("N new, M unresolved") is an ordinary
#   line, not a Warning. The alert itself is the Pushover and email, and the errors
#   it names are already in the log, so a Warning here only counted them twice.
# v2.4 - 03-12-2026: send_email returns False when the Email+ plugin is not
#   running, so the alert stays pending instead of being marked sent.
#
# v2.3 - 02-12-2026: the server's name in messages can be set in the local
#   rules file (SERVER_NAMES); without it the wording is as before.
#
# v2.2 (20-11-2026): causes are read back as far as a rule reaches, and an
#   error a rule excused when it was first seen pages when it comes back with
#   no excuse. Written for Z-Wave stick sessions, where a house-only rule in
#   log_error_watch_local.py excuses the line Indigo writes for each command
#   to a device while its Z-Wave interface is disabled; both changes are
#   general.
#   - The lines that can be causes are read from the alert window's start less
#     the longest EXPLAINED_BY window (CAUSE_READ_MAX_HOURS at most). Errors
#     still come only from the last LOOKBACK_HOURS. Until now a cause counted
#     only inside those same 90 minutes, so a rule with a two-hour window
#     reached about 30 minutes at every phase of the hourly run, and a plugin
#     restart just before the window excused nothing. Where the buffer reaches
#     the window but not the older causes (normal for a few hours after a
#     server start), those come from the dated log files and the window still
#     comes from the buffer.
#   - A signature first seen while explained is stored with no alert. Its later
#     sightings with no excuse were "known" and never paged while they recurred
#     within a day, so a fault left behind after its cause (an interface left
#     disabled after a session) said nothing. It now pages as new when it comes
#     back unexplained with fresh occurrences; a run that sees only occurrences
#     an earlier run saw, without their cause, still sends nothing. The fact that
#     a rule excused it is kept in the state file (explained_since_alert) until
#     an alert for it is delivered, so one run that cannot see the cause (a
#     buffer cut short, the local rules file unreadable) does not wipe it.
#     This is general: any EXPLAINED_BY rule, the shipped restart rule too. A
#     signature already alerted keeps the 24-hour re-alert rule, excused or not,
#     so a fault left behind inside a day of an earlier alert for the same line
#     is next reported once that day is up.
#
# v2.1 (10-11-2026): the alert is written for a person, and says less often
#   what he already knows. From CliveS's audit of every notification the house
#   sends ("Fix everything").
#   - Pushover leads with one sentence per error: who logged it, how often
#     ("nine times") and what it says, cut at a word, never mid-word. ASCII
#     only, whole sentences kept under 1024 characters, and "The rest is in
#     your email." when anything is left out. The title carries the answer.
#   - The email is the same sentences followed by the log lines themselves.
#     The "edit MUTED in this file" instruction is gone from it.
#   - An error that was quiet for more than a day and returns is "back after
#     N days", not "new": on 08-11 a fault first seen in July, 908 occurrences
#     old, arrived as "1 new error".
#   - "Still unresolved" is kept for an error that has recurred more than once
#     since the last alert; a single recurrence is "happened again once".
#   - A line a script has ALREADY pushed itself is not paged again. Such a
#     line says so, ending "(told by Pushover at HH:MM)" (startup_z2m_check
#     v1.12), and is recorded as explained. Twice in a week the watch re-sent
#     a bridge alert 35 and 55 minutes after the script that raised it.
#   - The web server 500 (solved and benign since 18-09) stops paging without
#     a mute. It needs BOTH an ACCEPTED verdict in force in the triage ledger
#     (error_triage_state.json, written by Error_Triage_Feed.py; 30 days, the
#     feed's own ACCEPT_EXPIRY_DAYS, after which it pages again) AND a rule in
#     ACCEPTED_MAY_QUIET naming it. The ledger alone silences nothing: its 28
#     acceptances in force on 10-11 were verdicts on the feed, not decisions
#     to stop a page, and every other one of them pages as before. It is still
#     recorded and counted. An unreadable ledger accepts nothing.
#   - A line that says its own Pushover was NOT sent has a signature of its
#     own, which nothing can quieten: never accepted, explained or muted. It is
#     told like any other error, so again after a day if it goes on.
#   - The web server rule names the last part of the request path whether or
#     not it ends in "/", so no plugin id or address is quoted in the push; a
#     Z-Wave status request reads "got no reply"; a long line with no usable
#     space is cut at the limit rather than down to its first word.
#
# v2.0 (06-10-2026): no credential is ever stored, keyed, pushed or shown. A
#   failed Claude Bridge run on 23-09-2026 logged "login refused for '<the
#   password>'" for four passwords, and this watch copied the line into its
#   state file, which the Dashboards alerts card shows. Every IndigoSecrets
#   value whose NAME says credential (PASS, TOKEN, KEY, SECRET, ACCOUNT, PIN...)
#   is now replaced by <redacted> as each line is read, and load_state scrubs
#   what an older version stored, so the next run cleans the file. The state
#   file is written 0600.
#
# v1.9 (05-10-2026): house-only rules move to an optional local file,
#   log_error_watch_local.py beside this script. The v1.8 test-harness rules
#   named a private project, so this file could not be shipped in the public
#   Dashboards repo and the two copies drifted. The local file may define
#   EXPLAINED_BY, RECOVERS, MUTED and TEST_MARKERS; each EXTENDS the list here,
#   never replaces it. A missing file is normal; a broken one logs one WARNING
#   and the watch runs on without it, because a typo there must not blind it.
#
# v1.8 (05-10-2026): lines carrying a TEST MARKER are never signatures. A
#   test harness that logs at Warning and Error on purpose reached Pushover as
#   "new errors". A marker is not a mute: it names the harness that wrote the
#   line, which no real fault can contain, so nothing genuine hides behind it.
#
# v1.7 (18-09-2026): an IWS 500 whose client had already gone logs no address
#   at all -- the line ends at "from " -- so it keyed to its own signature and
#   arrived as a brand-new fault six times, while the identical address-bearing
#   form sat accepted. normalise() now gives a missing address the same
#   placeholder as a present one, so both land in one bucket.
#
# v1.6 (18-09-2026): the two Web Server mutes are GONE, replaced by a rule that
#   has to find the restart it blames. Those mutes were written for the IWS
#   wedge cascade -- a plugin restart 500s every file a browser asks for during
#   the ~4m58s the loop is down -- and they were path-blind, so they hid every
#   internal server error the server ever raised. Measured over September before
#   changing anything: of 112 such errors only 26 fall inside a five-minute
#   window after any plugin start or stop, and 84 of them are ONE file,
#   /public/dashboards/changed.stamp, which the Dashboards plugin replaces every
#   two to three seconds. So roughly four in five had nothing to do with the
#   cascade, and the one signature that dominates the estate's error log had
#   never once reached triage -- it alerted on 03-08-2026 and went quiet for 327
#   occurrences. EXPLAINED_BY carries the replacement: an occurrence is excused
#   only when the causing line is actually in the log beside it, the same
#   standard RECOVERS already holds. Everything else now alerts. The dashboard
#   says "explained" rather than "answered", because a restart does not answer
#   anything -- it accounts for it.
#
# v1.5 (02-09-2026, Dashboards deep review lows): (1) two DIFFERENT errors
#   from the same source milliseconds apart — "Drive Left Motion" and "Drive
#   Right Motion" — no longer weld into one record (a wrapped tail never
#   introduces a new quoted device, and never itself matches a RECOVERS fail
#   pattern). (2) Pushover receipt needs isRunning(), not isEnabled(): a
#   crashed plugin swallows executeAction without raising, and "delivered"
#   would have been stamped over nothing. (3) fresh_count compares against a
#   full-precision last_seen, so a burst in the same second is not re-counted
#   next run. (4) The hour that comes twice in October: this never worked,
#   because both readers sort by time first, and v2.8 took it out. (5) A dated
#   log's continuation line is recognised by failing to parse as a timestamp,
#   not by counting tabs — a traceback line with tabs in it was dropped.
#   (6) The buffer-shortfall note is INFO unless the file fallback also came
#   back empty; it is normal for 1.5 h after every server start. (7) The state
#   carries last_unanswered so the triage feed can tell an old unanswered
#   failure from one the source has since answered.
#
# v1.4 (02-09-2026): a delivered alert CLEARS the pending flag. `pending` is
#   set when a Pushover/email send fails so the next run retries — but a
#   successful retry never reset it, and decide() re-alerts anything pending,
#   so one delivery hiccup turned a still-occurring fault into a page EVERY
#   HOUR until it stopped or was muted. Muting is not a fix for a delivery
#   bug. Found by the Dashboards deep review (Fable 5.1). Also: the
#   module-level sys.path insert is guarded — this file is exec()ed from the
#   Dashboards plugin host every hour, and an unguarded insert grew that
#   host's sys.path by one entry a tick for as long as it ran.
#
# v1.3 (29-08-2026): an error the same source reports a SUCCESS for moments
#   later is no longer news. Indigo's Z-Wave plugin logs a first-attempt send
#   timeout to a sleeping node as an Error and says nothing about the retry that
#   lands 8ms afterwards, so a battery sensor that is working perfectly paged
#   four times in eleven days. Every one of the thirteen occurrences since June
#   is followed inside 550ms by "received ... status update battery level 100%".
#   RECOVERS carries the rule, and it is deliberately not a per-device exemption:
#   it keys on the SHAPE of the fault, so it covers every sleeping Z-Wave node in
#   the house, present and future, and only while the success actually appears.

import os
import re
import sys
import json
import fcntl
import logging
import traceback
from datetime import datetime, timedelta

_PA_ROOT = "/Library/Application Support/Perceptive Automation"
if _PA_ROOT not in sys.path:      # exec()ed hourly from the Dashboards host — never grow its path
    sys.path.insert(0, _PA_ROOT)
_settings_slip = None                       # (kind of error, line) when the settings file will not load
try:
    from IndigoSecrets import PUSHOVER_USER_TOKEN
except ImportError:
    PUSHOVER_USER_TOKEN = ""
except Exception as e:                      # a slip in the file: never quote it, it may hold a password
    PUSHOVER_USER_TOKEN = ""
    _settings_slip = (type(e).__name__, getattr(e, "lineno", None))
try:
    from IndigoSecrets import LOG_WATCH_EMAIL
except ImportError:
    LOG_WATCH_EMAIL = ""
except Exception as e:
    LOG_WATCH_EMAIL = ""
    _settings_slip = (type(e).__name__, getattr(e, "lineno", None))
try:
    from IndigoSecrets import DIGEST_EMAIL
except ImportError:
    DIGEST_EMAIL = ""
except Exception as e:
    DIGEST_EMAIL = ""
    _settings_slip = (type(e).__name__, getattr(e, "lineno", None))

PUSHOVER_PLUGIN_ID = "io.thechad.indigoplugin.pushover"

# ======================================
# CONFIG
# ======================================
# Window is wider than the schedule interval on purpose — an hourly run with a
# 1.5h lookback overlaps, so nothing can slip through the gap between runs.
# Re-reporting is prevented by the state file, not by a tight window.
LOOKBACK_HOURS = 1.5

# When the last run was longer ago than that (whatever runs this had stopped, or
# the clocks went forward), the window reaches back to it, less the same half
# hour of overlap, and never more than a day (v2.8).
CATCH_UP_OVERLAP_MINUTES = 30
CATCH_UP_MAX_HOURS       = 24

# A signature not seen for this long is news again when it comes back.
QUIET_HOURS = 24

# A signature already alerted, still occurring, is re-reported this often so a
# persistent fault cannot go quiet just because it was mentioned yesterday.
RE_ALERT_HOURS = 24

# How long after a plugin start/stop an IWS failure can still be blamed on
# the restart. The wedge measures 4m58s; this is that plus slack. A house whose
# web server is back sooner sets its own WEDGE_SECONDS in the local rules file (v2.8).
WEDGE_SECONDS = 310
WEDGE_LABEL   = "IWS wedge after a plugin restart"

# The lines that can be causes are read from this far before the alert window:
# the longest EXPLAINED_BY window, but never more than this. The longest real
# rule is two hours; the bound only stops a mistyped window turning every run
# into a read of days of log files.
CAUSE_READ_MAX_HOURS = 12

# Signatures untouched for this long are dropped from the state file.
FORGET_DAYS = 30

# Levels that actually alert. Warnings are still collected and shown on the
# dashboard — they just never reach Pushover or email. Add "warn" to change it.
ALERT_LEVELS = ("error",)

# Known noise: (source substring, message regex). Anything matching is recorded
# in the feed but never alerted. Left empty on first release on purpose, so the
# seed run could show what the real background was before anything was hidden.
# Populated 04-08-2026 from ten days of that evidence — 81% of everything the
# watch had ever mailed was one of four entries, three of them since taken out.
MUTED = [
    # The IWS wedge cascade USED to be muted here, both its 500s and its
    # "message handler failed" twin. It is now EXPLAINED_BY instead: a mute
    # cannot tell the cascade from anything else IWS raises, and measuring it
    # showed four in five of those errors had no restart anywhere near them.
    # See the v1.6 note at the top. Do not put a path-blind Web Server rule
    # back here -- the thing it hides is the thing you need.
    #
    # A command sent to a plugin that is not running was muted here until v2.8.
    # It is EXPLAINED_BY now too: a restart loses one or two, but a plugin that
    # stays down loses every one, and the mute hid both.
    #
    # Failures inside a Claude Code session's own scripting shell. Those are a
    # dev session talking to itself, not the house misbehaving.
    ("Claude Bridge", r"\[scripting_shell\]"),
]

# Errors the source itself reports a success for, moments later. Each rule is
# (source substring, failing-message regex, recovery-message regex, seconds).
#
# This is NOT a mute and NOT a per-device exemption. A rule keys on the SHAPE of
# a fault, and it suppresses an occurrence ONLY when the matching success is
# actually there in the log — so the same signature still alerts the day the
# retry stops landing, which is the day it starts mattering. A rule that names a
# device would instead go quiet for ever, including for the real failure.
#
# The recovery must come from the same base source, must not itself be an error,
# and — when the failing line names a subject in quotes — must name that same
# subject, so one device's success can never clear another device's fault.
RECOVERS = [
    # A sleeping Z-Wave node misses the first send and answers the retry
    # milliseconds later. Indigo logs the failed attempt and not the success.
    ("Z-Wave",
     r"command failed \(module might be asleep",
     r"\breceived\b.*\b(?:status update|is responding)\b",
     30),
]

# Errors a DIFFERENT source already explained, moments BEFORE. Each rule is
# (source substring, failing-message regex,
#  cause source substring, cause-message regex, seconds before, label).
#
# The mirror of RECOVERS, and held to the same standard: nothing is excused on
# the strength of a rule alone. The causing line must actually be in the log,
# from the named source, inside the window — so the day the cause stops
# appearing, the error alerts. That is the whole difference between this and
# the mute it replaced, which went quiet whether or not anything had happened.
#
# Deliberately NO quoted-subject constraint, unlike RECOVERS: the cause names a
# plugin ("Sigenergy Manager 5.110.2") and the error names a file
# (/public/dashboards/dashboard.js). They are about the same event and share no
# subject, which is exactly why the two regexes have to be specific.
#
# An excused occurrence is still counted, still shown on the alerts card, and
# still reported as "explained" with the reason — never dropped. A window that
# mixes excused and unexcused occurrences alerts on the whole signature.
EXPLAINED_BY = [
    # The IWS wedge cascade. Restarting a plugin while a browser is mid-poll
    # takes the IWS loop down for about 4m58s, and everything asked of it in
    # that window 500s — whichever file the page happened to want. The file is
    # innocent and the fault clears itself. WEDGE_SECONDS gives that measured
    # 298s a little slack; widening it further starts excusing real faults,
    # because the estate restarts a plugin roughly thirty times a day.
    ("Web Server",
     r"internal server error for request|message handler failed",
     "Application",
     r"^(?:Starting|Stopping|Reloading) plugin ",
     WEDGE_SECONDS,
     WEDGE_LABEL),
    # A command sent to a plugin while it restarts goes nowhere. {plugin} in the
    # cause is whatever (?P<plugin>...) found in the error, so only that plugin's
    # own stop or start excuses it. No ^: at a server start the line is often
    # joined to 'Loading plugin ...', written just before it. In one house's logs
    # from August to December 2026 all 78 of these errors came within 7 seconds of
    # that plugin's start (v2.8).
    ("Indigo Server",
     r"^unable to execute action -- device plugin (?P<plugin>.+?) not running\b",
     "Application",
     r'\b(?:Starting|Stopping|Reloading) plugin "{plugin} \d',
     120,
     "that plugin restarting"),
]

# This script's own lines (its summary logged at WARNING until v2.5, and its
# other warnings still do) would otherwise be collapsed into a signature and
# reported on by the next run. Skip our own output so the watcher never watches itself.
SELF_PREFIX = "Log Error Watch"

# Lines written on purpose by a test harness: a row whose message opens with one
# of these, or names an object in quotes that starts with one, is never a
# signature. Empty here; a house that runs such a harness lists its marker in
# the local rules file.
TEST_MARKERS = ()

# Names made afresh every time something runs, such as the temporary file an
# embedded script is written to: regexes, each folded to <name> in a signature,
# so that one fault keeps one name however often it happens (v2.8). The words
# shown keep the name. Empty here; a house lists its own in the local rules file.
VARYING_NAMES = []

# Optional house-only rules, read from beside this script on every run.
LOCAL_RULES_FILE = "log_error_watch_local.py"
LOCAL_RULE_NAMES = ("SERVER_NAMES", "EXPLAINED_BY", "RECOVERS", "MUTED", "TEST_MARKERS",
                    "VARYING_NAMES")
# What an entry of each is made of, part by part (v2.8): (s)ource, which may be empty
# for any, (p)attern, (t)ext, and a (n)umber of seconds. One letter: no parts, just that.
LOCAL_RULE_PARTS = {"SERVER_NAMES": "t", "EXPLAINED_BY": "spspnt", "RECOVERS": "sppn",
                    "MUTED": "sp", "TEST_MARKERS": "t", "VARYING_NAMES": "p", "WEDGE_SECONDS": "n"}

FETCH_LINES          = 3000    # the in-memory buffer is the real limit (~1300)
CONTINUATION_SECONDS = 0.05    # a wrapped message arrives as rows ~1ms apart
MAX_PUSHOVER_LINES   = 4       # headline only; the email carries the rest
PUSH_EXCERPT_CHARS   = 220     # of the logged text, cut at a word (was 90, mid-word)
PUSHOVER_BODY_MAX    = 1024    # Pushover cuts silently above this
PUSH_TRIMMED_NOTE    = "The rest is in your email."
PUSH_WAITING_NOTE    = "The rest will follow at the next check."    # when no email went (v2.8)
FEED_MESSAGE_CHARS   = 300
EMAIL_MESSAGE_CHARS  = 4000    # of one error, in the email (v2.8; it had the feed's 300)

# Errors a script has ALREADY pushed itself: (source substring, message regex,
# label). The line must say so in its own words, which only the script that
# sent the push can write -- startup_z2m_check ends such a line "(told by
# Pushover at 17:30)" and writes "(Pushover NOT sent)" when it could not. So
# this is not a mute: the day that script fails to deliver, its line stops
# matching and the watch pages. Recorded as "explained", shown on the card.
SELF_REPORTED = [
    ("Script",
     r"\(told by Pushover at \d{1,2}:\d\d\)",
     "the script that logged it sent its own Pushover"),
]

# An ACCEPTED verdict in the triage ledger stops a signature paging for this
# long, and no longer. Must equal Error_Triage_Feed.ACCEPT_EXPIRY_DAYS (a test
# holds the two together): the feed puts the signature back up for review on
# the same day the watch starts paging it again.
ACCEPT_EXPIRY_DAYS   = 30
TRIAGE_LEDGER_FILE   = "error_triage_state.json"

# ...and only for a signature listed HERE: (source substring, message regex).
# The ledger alone is not enough. Its "accepted" verdicts were recorded when
# acceptance only quietened the feed, mostly on one occurrence, and 28 were in
# force on 10-11-2026 -- Modbus read errors, the Axle poll, the heating
# gateway, the reflector. Honouring them all would have stopped real faults
# paging for a month on the strength of a decision nobody took. So a signature
# stops paging only when BOTH hold: the ledger accepts it (which gives the
# 30-day lapse) and a rule here names it (which is the decision to let
# acceptance silence the page). One entry: the web server 500, measured benign
# on 18-09-2026 (a client that stopped listening).
ACCEPTED_MAY_QUIET = [
    ("Web Server", r"^internal server error for request "),
]

# A script that pushes its own alert writes this when the push FAILED. Such a
# line is the one case the watch exists to catch, so it gets a signature of its
# own (the marker sits past the 80 characters the key is cut at, so it would
# otherwise share the key of the line that WAS pushed) and can never be
# accepted, explained or muted into silence.
PUSH_FAILED_MARKER   = "(Pushover NOT sent)"
PUSH_FAILED_KEY      = "|<own push failed>|"

# A slip in IndigoSecrets.py is one fault, though every script that reads the file
# logs a line about it in words of its own (v2.8).
SETTINGS_KEY         = "Settings file|<cannot be read>"
# Until the file loads again there are no values to blank, so a password in a log
# line would go out in the alert and into the state file. This stands in for what
# an error says, under one key for each source (v2.8).
WORDS_LEFT_OUT       = "Its words are left out while IndigoSecrets.py cannot be read."
WORDS_LEFT_OUT_KEY   = "|<words left out>"

# Indigo's own names for where a line came from, as a person would say them:
# source -> (at the start of a sentence, inside one). Others are used as logged.
SOURCE_WORDS = {
    "Script":        ("A script", "a script"),
    "Indigo Server": ("The Indigo server", "the Indigo server"),
    "Web Server":    ("The web server", "the web server"),
}

# Known faults said in plain words: (source substring, message regex, wording).
# {0} is the regex's first group. Anything not listed is quoted as logged.
# The request path may end in "/" (".../alertRules/ from 192.168.1.41"): the
# name is its last non-empty part, so no plugin id or address reaches the push.
# Order matters -- the first rule that matches wins.
PLAIN_WORDS = [
    ("Web Server", r"internal server error for request \S*?([^/\s]+)/?(?:\s|$)",
     "it could not answer a request for {0}"),
    ("Z-Wave", r'send "([^"]+)" .*request.*failed',
     "a status request to {0} got no reply"),
    ("Z-Wave", r'send "([^"]+)" .*failed',
     "a command to {0} was not acknowledged"),
]

_SCRIPTS_DIR = os.path.dirname(os.path.abspath(__file__)) \
    if "__file__" in globals() else \
    "/Library/Application Support/Perceptive Automation/Python Scripts"
STATE_PATH = os.path.join(_SCRIPTS_DIR, "log_error_watch_state.json")
LOCK_PATH  = "/tmp/log_error_watch.lock"

ISO = "%Y-%m-%d %H:%M:%S"
_TS_PREFIX_RE = re.compile(r"^\[\d\d:\d\d:\d\d(\.\d+)?\]\s*")


# ======================================
# HELPERS
# ======================================
_LOG_LEVELS = {
    "DEBUG":   logging.DEBUG,
    "INFO":    logging.INFO,
    "WARNING": logging.WARNING,
    "ERROR":   logging.ERROR,
    "CRITICAL": logging.CRITICAL,
}


def _lvl(level):
    """Map a level NAME to a Python logging int.

    indigo.server.log(level=...) wants an int. A STRING is silently ignored
    and the line logs as plain Info, which hid every WARNING and ERROR raised
    through log() until this was corrected (21-07-2026).
    """
    if isinstance(level, int):
        return level
    return _LOG_LEVELS.get(str(level).upper(), logging.INFO)


def log(message, level="INFO"):
    """Every line is blanked and in plain characters: one that quotes an exception holds
    whatever that was handed (v2.8)."""
    indigo.server.log(f"[{datetime.now().strftime('%H:%M:%S.%f')[:-3]}] {ascii_text(redact(message))}",
                      level=_lvl(level))


def _cfg(name, default):
    """Read a module-level tunable defensively.

    A schedule-run script's main() can execute with module-level names absent
    from its globals entirely (weekly_home_digest v1.2, 03-07-2026) even though
    the top level binds them unconditionally. Functions resolve fine, constants
    may not — so never read a constant directly from inside main().
    """
    return globals().get(name, default)


def _fmt(dt):
    return dt.strftime(ISO) if isinstance(dt, datetime) else None


def _parse(text):
    try:
        return datetime.strptime(str(text), ISO)
    except (ValueError, TypeError):
        return None


# ======================================
# PURE LOGIC (no Indigo, no disk — unit-testable)
# ======================================
# What a setting's name must contain for its value to be blanked out of every
# message. Addresses and user names are left alone: they carry diagnosis, and a
# short user name such as "indigo" would mangle every plugin id.
_SECRET_NAME_RE = re.compile(r"PASS|TOKEN|KEY|SECRET|ACCOUNT|MPAN|MPRN|SERIAL|PIN|AUTH|"
                             r"BEARER|PSK|CREDENTIAL|_WORD$", re.IGNORECASE)
# A name inside a dictionary can be any word at all ("Shopping"), so there one of them
# has to END it, and in the name of a dictionary or list ("ROOM_MAPPING") to end one of
# its parts (v2.8). Those that only say who or where are never one.
_SECRET_KEY_RE   = re.compile(r"(?:PASS(?:WORD|WD|PHRASE|CODE)?|PWD|TOKEN|KEY|SECRET|ACCOUNT|MPAN|"
                              r"MPRN|SERIAL|PIN|AUTH|BEARER|PSK|CREDENTIAL)S?$", re.IGNORECASE)
_WHO_OR_WHERE_RE = re.compile(r"(?:user|host)(?:_?name)?|name|login|email|ip|address|url|port",
                              re.IGNORECASE)
_URL_LOGIN_RE    = re.compile(r"(://[^\s/:@]*:)([^\s/]+)(?=@)")
REDACTED = "<redacted>"


def _credentials_in(value, named):
    """The credentials in a setting's value: all of it under a name that says so (`named`),
    less who and where; what any dictionary in it holds under such a name; and the password
    of a login in an address (v2.8; it had to be plain text). JSON text is read as well. Which
    of a ("user", "password") pair is the password it cannot tell, and bytes it does not read."""
    if isinstance(value, dict):
        for key, item in value.items():
            yield from _credentials_in(item, bool(_SECRET_KEY_RE.search(str(key))) or (
                named and not _WHO_OR_WHERE_RE.fullmatch(str(key))))
    elif isinstance(value, (list, tuple, set)):
        for item in value:
            yield from _credentials_in(item, named)
    elif isinstance(value, str):
        if named:
            yield value
        for login in _URL_LOGIN_RE.finditer(value):
            yield login.group(2)
        if value.lstrip()[:1] in ("[", "{"):
            try:
                inside = json.loads(value)
            except ValueError:
                return
            yield from _credentials_in(inside, named)


def secret_values(module=None):
    """The credential values in IndigoSecrets (or `module`), longest first, so a
    value that contains another is replaced whole. One of fewer than six characters is
    left out: a four-figure PIN would blank half the numbers in the log."""
    if module is None:
        try:
            import IndigoSecrets as module
        except Exception:
            return ()
    out = set()
    for name in dir(module):
        if name.startswith("_"):
            continue
        value = getattr(module, name, None)
        if isinstance(value, str) and _SECRET_NAME_RE.search(name):
            out.add(value)
        out.update(_credentials_in(value, any(map(_SECRET_KEY_RE.search, name.split("_")))))
    return tuple(sorted((value for value in out if len(value) >= 6), key=len, reverse=True))


SECRET_VALUES = secret_values()


# A credential known by the way it is written, whether or not it is in IndigoSecrets:
# in a URL query (v2.6), as the login in an address, in an Authorization or Cookie
# header, and beside a name that says what it is (v2.8). Only the value goes; the rest
# carries the diagnosis. Not known by its look: one whose name is only "key", one with
# no digit in it after a plain "password: ", which may be ordinary words, and one with
# a "/" in it in an address.
_SECRET_WORDS = r"password|passwd|passphrase|passkey|pwd|psk|token|secret|api[_-]?key"
_WRITTEN_SECRET_RES = tuple(re.compile(pattern, re.IGNORECASE) for pattern in (
    r"([?&](?:token|access_token|user|key|api[_-]?key|appid|password|passwd|pass|secret|auth|sig|"
    r"signature)=)[^&\s\"'()<>]+",
    _URL_LOGIN_RE.pattern,
    r"(\bauthorization\W{1,6}(?:bearer|basic|token)\s+|\bbearer\s+(?=\S*\d))[^\s\"',;]+",
    r"(\bauthorization\W{1,6}digest\s+|\bcookie\W{1,6}(?=[^\s;=<]+=))[^\r\n]+",
    # "password": "..." and password='...', as far as the quote that closes it
    r"((?:" + _SECRET_WORDS + r"|(?<![a-z])pass)(?:[\"']\s*:\s*|\s*=\s*)([\"']))(?:\\.|(?!\2)[^\\])+",
    # ... and in a text that is itself in quotes: \"password\": \"...\"
    r"((?:" + _SECRET_WORDS + r"|(?<![a-z])pass)\\+[\"']\s*:\s*\\+[\"'])[^\"'\\]+",
    # password=..., up to a blank or a form's next name: rather too much than too little
    r"((?:" + _SECRET_WORDS + r")(?:=|\s*=\s*(?=[^\s\"'&<>]*\d)))[^\s\"'&<>]+",
    # password: ... and Authorization: ..., where there is a digit in it
    r"((?:" + _SECRET_WORDS + r"|authorization)[\"']?\s*:\s*[\"']?)(?=[^\s\"'<>]*\d)[^\s\"'<>]+",
))


def redact(text, values=None):
    """`text` with every credential value replaced by <redacted>."""
    text = str(text or "")
    for value in (SECRET_VALUES if values is None else values):
        if value in text:
            text = text.replace(value, REDACTED)
    for pattern in _WRITTEN_SECRET_RES:
        text = pattern.sub(lambda m: m.group(1) + REDACTED, text)
    return text


def scrub_state(state, values=None):
    """An older state file may hold a credential in a message, a reason or a key.
    Returns the number of entries changed; colliding keys keep the first entry."""
    changed = 0
    sigs = state.get("signatures") or {}
    clean = {}
    for key, entry in sigs.items():
        new_key = redact(key, values)
        if isinstance(entry, dict):
            for field in ("message", "reason", "key"):
                if isinstance(entry.get(field), str):
                    scrubbed = redact(entry[field], values)
                    if scrubbed != entry[field]:
                        entry[field] = scrubbed
                        changed += 1
        if new_key != key:
            changed += 1
        clean.setdefault(new_key, entry)
    state["signatures"] = clean
    return changed


def clean_message(raw):
    """Strip the plugin-added [HH:MM:SS.mmm] prefix, as the Activity page does,
    and blank out any credential (v2.0)."""
    return redact(_TS_PREFIX_RE.sub("", str(raw or "")).strip())


def classify(src, type_val):
    """Return (base_source, level).

    TypeStr is either a bare level ('Error', 'Warning' — core server messages)
    or '<Source> Error' (plugins, e.g. 'Web Server Error'). Stripping the
    suffix off the bare form leaves nothing, hence the fallback name.
    Same test as Dashboards' _activity_events so the two never disagree.
    """
    src = str(src or "")
    base = src.replace(" Error", "").replace(" Warning", "").strip()
    # The bare forms carry no leading space, so the replace above is a no-op on
    # them and they would otherwise be sourced as "Error" / "Warning".
    if base in ("", "Error", "Warning"):
        base = "Indigo Server"
    if type_val == 1 or src.endswith("Error"):
        level = "error"
    elif type_val == 3 or src.endswith("Warning"):
        level = "warn"
    else:
        level = "info"
    return base, level


_PATH_RE         = re.compile(r"(?<=\s)/\S+")
_PLUGIN_ID_RE    = re.compile(r"\b[a-z][a-z0-9]*(?:\.[a-z0-9_\-]+){2,}\b")
_REFLECTOR_RE    = re.compile(r"reflector|indigodomo\.com", re.I)
_SETTINGS_RE     = re.compile(r"IndigoSecrets\.py (?:could not|cannot) be read", re.I)
# IWS logs "... for request <path> from <client>" -- but when the connection
# has already gone there is no peer to name, so the line ends at "from " with
# nothing after it. That is the ABANDONED-REQUEST case, i.e. the very fault
# the address-bearing form was accepted as. Without this the same fault sits
# in two buckets and a verdict on one says nothing about the other.
_EMPTY_ADDR_RE   = re.compile(r"\bfrom\s*$")
# In a quoted name a small number standing as a word is part of the name: 'Bedroom 1
# Radiator' and 'Bedroom 2 Radiator' are two rooms (v2.8). Any other number varies.
_QUOTED_NAME_RE  = re.compile(r"""(?<![A-Za-z0-9])(["'])([A-Za-z][A-Za-z0-9 ()&-]*)\1(?![A-Za-z0-9])""")
_NAME_NUMBER_RE  = re.compile(r"(?<=[A-Za-z] )\d{1,2}(?![^ ])")


def normalise(message, keep_name_numbers=False):
    """Reduce a message to its FAULT, dropping the detail that merely varies.

    Normalising digits alone was not enough. One IWS wedge 500s a dozen
    different static files, and one restart names whichever plugin happened to
    be mid-request — so a single event arrived as a dozen separate signatures,
    each of them brand new, each worth its own email. The varying part must
    never reach the key, and an ABSENT value normalises to the same
    placeholder as a present one.

    Applied to the KEY only. The displayed message keeps its real filename and
    plugin name, so the email still says which one it was. keep_name_numbers is
    for signature() alone: the merge asks whether two rows say the SAME thing,
    and two rooms failing together do.
    """
    text = message
    for pattern in combined("VARYING_NAMES", _cfg("VARYING_NAMES", []),
                            _cfg("_LOCAL_RULES", {})):
        try:
            text = re.sub(pattern, "<name>", text)
        except (re.error, TypeError):
            continue               # a malformed pattern folds nothing
    text = _PLUGIN_ID_RE.sub("<pluginid>", text)
    text = _PATH_RE.sub("<path>", text)
    kept = {name.start(2) + number.start()
            for name in _QUOTED_NAME_RE.finditer(text)
            for number in _NAME_NUMBER_RE.finditer(name.group(2))} if keep_name_numbers else ()
    text = re.sub(r"\d+", lambda n: n.group() if n.start() in kept else "#", text)
    return _EMPTY_ADDR_RE.sub("from #.#.#.#", text)


def signature(base_src, message):
    """Collapse key: source + normalised first 80 chars.

    Digits are normalised in the KEY only, never in the displayed message, so
    'regs 30220-30223' and 'regs 30216-30219' count as one problem. Runs of blanks
    count as one: a wrapped line has its line breaks and indents in memory, and
    single blanks in the dated file (v2.8).
    """
    if _REFLECTOR_RE.search(message):
        # One outage speaks in four phrasings — "Unable to connect to
        # IndigoDomo.com", "reflector connection test failed: ...", "failed to
        # create reflector connection: ...". Alert on it once, not four times.
        # Still scoped by source, so a plugin's own reflector talk stays apart.
        return base_src + "|<reflector connectivity>"
    if PUSH_FAILED_MARKER in message:
        # Its own bucket, so a verdict or a record of the line that DID reach
        # Pushover says nothing about the one that did not.
        return base_src + PUSH_FAILED_KEY + _key_words(message)[:60]
    if _SETTINGS_RE.search(message):
        return SETTINGS_KEY
    return base_src + "|" + _key_words(message)[:80]


def _key_words(message):
    return re.sub(r"\s+", " ", normalise(message, keep_name_numbers=True))


def may_quiet(base_src, message, rules=None):
    """True when an ACCEPTED verdict is allowed to stop this signature paging.

    Needs a rule in ACCEPTED_MAY_QUIET; a malformed rule allows nothing. A line
    saying its own push failed is never allowed, whatever the rules say."""
    if PUSH_FAILED_MARKER in str(message):
        return False
    for rule in (ACCEPTED_MAY_QUIET if rules is None else rules) or []:
        try:
            src_match, pattern = rule
            if src_match and src_match not in str(base_src):
                continue
            if re.search(pattern, str(message), re.I):
                return True
        except (TypeError, ValueError, re.error):
            continue
    return False


def same_error(first, second, chars=60):
    """True when two rows are the SAME error recurring, not a wrapped tail."""
    return normalise(first)[:chars] == normalise(second)[:chars]


def same_complaint(first, second):
    """True when two rows say one thing about two things: 'Left Camera: no answer
    on port 80' and 'Right Camera: no answer on port 80'. Judged by the text after
    each one's first ': '. A wrapped tail carries on from the row before it, so
    it never says the same again (v2.8)."""
    one, other = (normalise(text).partition(": ")[2].strip() for text in (first, second))
    return bool(one) and one == other


def is_muted(base_src, message, muted):
    for src_match, msg_pattern in muted or []:
        if src_match and src_match not in base_src:
            continue
        try:
            if re.search(msg_pattern, message, re.I):
                return True
        except re.error:
            continue
    return False


_QUOTED_RE = re.compile(r'"([^"]{1,80})"')


def subjects(message):
    """The quoted names a message is about — usually the device, e.g.
    send "Drive Right Motion" requestBatteryLevel1 command failed."""
    return set(_QUOTED_RE.findall(str(message or "")))


def mark_recovered(records, rules=None):
    """Flag error records whose own source logged the matching success moments
    later. Sets rec["recovered"]; records must be chronological.

    An error that the log itself shows was answered is not a fault, and pushing
    it teaches the reader to skim — which is how a real one gets missed. The
    check is deliberately narrow in three ways at once: the success must come
    from the SAME base source, must not itself be an error, and must name the
    same quoted subject when the failing line names one. A rule with no quoted
    subject in its failing line carries no subject constraint, so its two
    regexes have to be specific enough on their own.

    Nothing is suppressed on the strength of a rule alone. Absent the success
    line the record stays an error, so a node that stops answering starts
    alerting immediately — the opposite direction to a mute, which goes quiet
    for the real failure too.
    """
    rules = rules or []
    if not rules:
        return records
    for index, rec in enumerate(records):
        base, level = classify(rec["src"], rec["tv"])
        if level != "error":
            continue
        for src_match, fail_pattern, ok_pattern, window in rules:
            if src_match and src_match not in base:
                continue
            try:
                if not re.search(fail_pattern, rec["msg"], re.I):
                    continue
            except re.error:
                continue
            wanted = subjects(rec["msg"])
            for later in records[index + 1:]:
                gap = (later["ts"] - rec["ts"]).total_seconds()
                if gap < 0:
                    continue
                if gap > window:
                    break          # chronological, so nothing later can qualify
                later_base, later_level = classify(later["src"], later["tv"])
                if later_base != base or later_level == "error":
                    continue
                try:
                    if not re.search(ok_pattern, later["msg"], re.I):
                        continue
                except re.error:
                    continue
                if wanted and not (wanted & subjects(later["msg"])):
                    continue
                rec["recovered"] = True
                break
            if rec.get("recovered"):
                break
    return records


def mark_explained(records, rules=None):
    """Flag error records a DIFFERENT source already accounted for, moments
    before. Sets rec["explained"] to the rule's label; records must be
    chronological.

    The mirror of mark_recovered, looking backwards instead of forwards, and
    across sources instead of within one. An IWS 500 raised while the server is
    restarting a plugin is a consequence of the restart, not a fault of its own,
    and the log says so two lines up.

    As with recovery, nothing is suppressed on the strength of a rule. Absent
    the causing line the record stays an error and alerts, so the day these
    500s start arriving on their own — which is what September's did, 86 times
    out of 112 — the watch says so.
    """
    rules = rules or []
    if not rules:
        return records
    for index, rec in enumerate(records):
        base, level = classify(rec["src"], rec["tv"])
        if level != "error":
            continue
        for rule in rules:
            try:
                src_match, fail_pattern, cause_src, cause_pattern, window, label = rule
            except (ValueError, TypeError):
                continue           # malformed rule excuses nothing
            if src_match and src_match not in base:
                continue
            try:
                failed = re.search(fail_pattern, rec["msg"], re.I)
            except re.error:
                continue
            if not failed:
                continue
            for name, found in failed.groupdict().items():
                cause_pattern = cause_pattern.replace("{" + name + "}", re.escape(found or ""))
            for earlier in reversed(records[:index]):
                gap = (rec["ts"] - earlier["ts"]).total_seconds()
                if gap < 0:
                    continue
                if gap > window:
                    break          # chronological, so nothing earlier can qualify
                earlier_base, earlier_level = classify(earlier["src"], earlier["tv"])
                if cause_src and cause_src not in earlier_base:
                    continue
                if earlier_level == "error":
                    continue       # one fault never excuses another
                try:
                    if not re.search(cause_pattern, earlier["msg"], re.I):
                        continue
                except re.error:
                    continue
                rec["explained"] = label
                break
            if rec.get("explained"):
                break
    return records


def window_from(now, last_run, lookback_hours, overlap_minutes, max_hours):
    """Where the alert window starts: lookback_hours ago, or further back when the
    last run was longer ago than usual, to that run less the overlap and never more
    than max_hours. last_run is None when there is no earlier run to go by. One
    still to come (a clock put back) leaves the usual window."""
    start = now - timedelta(hours=lookback_hours)
    if last_run is None:
        return start
    return min(start, max(last_run - timedelta(minutes=overlap_minutes),
                          now - timedelta(hours=max_hours)))


def cause_read_seconds(rules, max_hours=None):
    """How far before the alert window the lines that can be causes are read:
    the longest window among the EXPLAINED_BY rules, never more than max_hours.

    A rule whose window is not a plain number of seconds, nought or more, is
    malformed and reaches nothing, as it excuses nothing in mark_explained."""
    try:
        cap = float(_cfg("CAUSE_READ_MAX_HOURS", 12) if max_hours is None else max_hours)
    except (TypeError, ValueError):
        cap = 12.0
    longest = 0
    for rule in rules or []:
        try:
            window = rule[4]
        except (IndexError, KeyError, TypeError):
            continue
        if isinstance(window, bool) or not isinstance(window, (int, float)):
            continue
        if not 0 <= window < float("inf"):        # also refuses NaN
            continue
        longest = max(longest, window)
    return min(longest, cap * 3600)


def mark_self_reported(records, rules=None):
    """Flag error records whose own text says the script that logged them has
    already sent a Pushover about it. Sets rec["explained"] to the rule's label,
    so everything downstream treats it as it treats any other explained line:
    counted, shown on the card, kept out of the alert and of the triage feed.

    One event must not page twice. Nothing is excused on trust: the marker is
    written only by the sender and only when its own send went, so the same
    line with "(Pushover NOT sent)" stays an error and alerts here."""
    for rec in records:
        if rec.get("explained"):
            continue
        base, level = classify(rec["src"], rec["tv"])
        if level != "error":
            continue
        for rule in rules or []:
            try:
                src_match, pattern, label = rule
                if src_match and src_match not in base:
                    continue
                if re.search(pattern, rec["msg"]):
                    rec["explained"] = label
                    break
            except (ValueError, TypeError, re.error):
                continue           # a malformed rule excuses nothing
    return records


def _is_fail_line(message):
    """True when a message matches any RECOVERS fail pattern — a complete
    failure line in its own right, never the tail of the one before."""
    local = _cfg("_LOCAL_RULES", {})
    rules = combined("RECOVERS", _cfg("RECOVERS", RECOVERS), local)
    rules += combined("EXPLAINED_BY", _cfg("EXPLAINED_BY", EXPLAINED_BY), local)
    for rule in rules:
        try:
            if re.search(rule[1], str(message or ""), re.I):
                return True
        except (re.error, IndexError, TypeError):
            continue
    return False


def well_formed(name, entry):
    """True when an entry of the local file's list `name` is what the code that reads it
    expects (v2.8). A slip in one of them used to stop every run."""
    kinds = LOCAL_RULE_PARTS[name]
    parts = [entry] if len(kinds) == 1 else entry
    if not isinstance(parts, (list, tuple)) or len(parts) != len(kinds):
        return False
    for part, kind in zip(parts, kinds):
        if kind == "n":
            if isinstance(part, bool) or not isinstance(part, (int, float)) \
                    or not 0 <= part < float("inf"):       # also refuses NaN
                return False
        elif kind == "s" and not part:
            continue                                       # any source
        elif not isinstance(part, str) or not part.strip():
            return False
        elif kind == "p":
            try:
                re.compile(part)
            except Exception:                              # re.error, or a number too large for one
                return False
    return True


def load_local_rules(path):
    """Read the optional house-only rules file. Returns (rules, problem).

    rules maps each name in LOCAL_RULE_NAMES the file defines to a list, and
    WEDGE_SECONDS to a number; problem is None, or a sentence saying what of the
    file is not in use. The source is compiled straight from disk, so no .pyc is
    written and an edit is seen on the very next run.
    """
    if not path or not os.path.exists(path):
        return {}, None
    file, namespace = os.path.basename(path), {}
    unused = "so its extra rules are not in use this run"
    try:
        with open(path, encoding="utf-8") as fh:
            source = fh.read()
        exec(compile(source, path, "exec"), namespace)
    except Exception as exc:
        return {}, f"{file} could not be read ({exc.__class__.__name__}: {exc}), {unused}"
    rules, slips = {}, []
    for name in LOCAL_RULE_NAMES:
        if name not in namespace:
            continue
        value = namespace[name]
        if not isinstance(value, (list, tuple)):
            return {}, f"{file} sets {name} to something that is not a list, {unused}"
        rules[name] = [entry for entry in value if well_formed(name, entry)]
        slips += [f"{name} entry {n}" for n, entry in enumerate(value, 1)
                  if not well_formed(name, entry)]
    if "WEDGE_SECONDS" in namespace:
        if well_formed("WEDGE_SECONDS", namespace["WEDGE_SECONDS"]):
            rules["WEDGE_SECONDS"] = namespace["WEDGE_SECONDS"]
        else:
            slips.append("WEDGE_SECONDS")
    if slips:
        return rules, (f"{file} has a slip in {join_and(slips)}, so "
                       f"{'that is' if len(slips) == 1 else 'those are'} left out and the rest is in use")
    return rules, None


def combined(name, base, local_rules):
    """This file's own list for name, followed by the local file's additions. The
    restart rule takes the local file's WEDGE_SECONDS where it gives one (v2.8)."""
    local_rules, base = local_rules or {}, list(base or [])
    if name == "EXPLAINED_BY" and "WEDGE_SECONDS" in local_rules:
        base = [(*rule[:4], local_rules["WEDGE_SECONDS"], *rule[5:])
                if rule[5:] == (WEDGE_LABEL,) else rule for rule in base]
    return base + list(local_rules.get(name, []))


def drop_test_rows(rows, markers=TEST_MARKERS):
    """Remove rows a test harness wrote, BEFORE continuations are merged.

    Done row by row, and only where the marker OPENS the line or names an object
    in quotes (Indigo's own lines about a test device read 'sent
    "<marker>_..." on'). Merging welds rows from one source that land
    within CONTINUATION_SECONDS, so filtering the merged record instead would
    swallow a real error that happened to follow a probe line by milliseconds.
    """
    if not markers:
        return list(rows)

    def is_test(msg):
        msg = msg.lstrip()
        return any(msg.startswith(m) or f'"{m}' in msg for m in markers)
    return [r for r in rows if not is_test(str(r.get("Message", "")))]


def merge_continuations(rows, gap_seconds=CONTINUATION_SECONDS):
    """Fold wrapped multi-line messages back into one record.

    A long message comes back from getEventLogList as SEPARATE rows sharing a
    TypeStr and landing ~1ms apart (measured: the reflector error's
    'this can be caused by: ...' arrived at +0.001s). Left alone each becomes
    its own phantom signature.

    The window alone could not tell a wrapped tail from a fresh occurrence, so
    a burst of IWS 500s — same source, milliseconds apart, each a complete
    message — was being welded into a composite that could never recur. Every
    burst therefore read as brand new and mailed. Comparing the normalised
    opening settles it: matching openings mean a repeat, so leave them apart.
    Two ERRORS making one complaint about different things are left apart too
    (v2.8): the second was filed under the first one's name, and could go unsaid.

    rows: dicts with TimeStamp / TypeStr / TypeVal / Message, oldest first.
    Returns records: {"ts", "src", "tv", "msg"}.
    """
    records = []
    opened = ""                    # the row the last record began with, without its tails
    for row in rows:
        ts = row.get("TimeStamp")
        if not isinstance(ts, datetime):
            continue
        src = str(row.get("TypeStr") or "")
        tv = row.get("TypeVal")
        msg = clean_message(row.get("Message"))
        if not msg:
            continue
        if records:
            prev = records[-1]
            delta = (ts - prev["ts"]).total_seconds()
            prev_subj, cur_subj = subjects(prev["msg"]), subjects(msg)
            if (prev["src"] == src
                    and 0 <= delta <= gap_seconds
                    and not same_error(msg, prev["msg"])
                    # A wrapped tail never names a different quoted device...
                    and not (prev_subj and cur_subj and not (prev_subj & cur_subj))
                    # ...never itself reads as a failure line of its own...
                    and not _is_fail_line(msg)
                    # ...and never says the same again of something else.
                    and not (classify(src, tv)[1] == "error" and same_complaint(opened, msg))):
                prev["msg"] = f"{prev['msg']} {msg}"
                continue
        opened = msg
        records.append({"ts": ts, "src": src, "tv": tv, "msg": msg})
    return records


def collapse(records, muted=None, self_prefix=SELF_PREFIX):
    """Group records into signatures. Returns {key: {...}} for error+warn only."""
    out = {}
    for rec in records:
        base, level = classify(rec["src"], rec["tv"])
        if level == "info":
            continue
        if self_prefix and rec["msg"].startswith(self_prefix) and level != "error":
            # Skip our own routine summary lines — but NOT our own ERRORS:
            # "Log Error Watch FAILED" used to be invisible to the watcher
            # itself, so a broken watch died silently every hour for ever.
            continue
        key = signature(base, rec["msg"])
        entry = out.get(key)
        if entry is None:
            out[key] = {
                "key":     key,
                "source":  base,
                "message": rec["msg"][:_cfg("FEED_MESSAGE_CHARS", 300)],
                "in_full": rec["msg"],         # this run's email only: never stored (v2.8)
                "level":   level,
                "count":   1,
                "first":   rec["ts"],
                "last":    rec["ts"],
                "muted":   is_muted(base, rec["msg"], muted),
                "recovered": 1 if rec.get("recovered") else 0,
                "explained": 1 if rec.get("explained") else 0,
                "reason":    rec.get("explained") or "",
            }
        else:
            entry["count"] += 1
            if rec["ts"] >= entry["last"]:
                # The time shown is the newest, so the words are too (v2.7).
                entry["message"] = rec["msg"][:_cfg("FEED_MESSAGE_CHARS", 300)]
                entry["in_full"] = rec["msg"]
            entry["last"] = max(entry["last"], rec["ts"])
            entry["first"] = min(entry["first"], rec["ts"])
            entry["recovered"] += 1 if rec.get("recovered") else 0
            entry["explained"] += 1 if rec.get("explained") else 0
            entry["reason"] = entry["reason"] or (rec.get("explained") or "")
            if entry["level"] == "warn" and level == "error":
                entry["level"] = "error"
        out[key].setdefault("times", []).append(rec["ts"])
    # Quiet only when EVERY occurrence in this window was answered. One
    # unanswered failure among fifty recoveries is the one that matters, so a
    # partial recovery still alerts on the whole signature.
    # Quiet only when EVERY occurrence in this window was accounted for, by the
    # source answering it or by a rule finding its cause. Mixed windows alert:
    # one unexplained 500 among fifty cascade ones is the one that matters.
    for entry in out.values():
        entry["recovered_all"] = bool(
            entry["count"] and entry["recovered"] == entry["count"])
        entry["explained_all"] = bool(
            entry["count"] and entry["explained"] == entry["count"])
        entry["quiet"] = entry["recovered_all"] or entry["explained_all"]
    return out


def slip_line(slip):
    """This watch's own line about a settings file that will not load: the kind of
    error and the line it is on, never its text, which may hold a password."""
    kind, line = slip
    where = f"{kind} at line {line}" if line else kind
    return (f"Log Error Watch: IndigoSecrets.py could not be read ({where}). Until it is put "
            "right, alerts go by Pushover only and leave out the words of anything new")


def leave_out_words(current, known, own_line):
    """This window's signatures without the words of any that nobody has checked,
    for a run that has no values to blank (v2.8).

    A fault already on record keeps the words stored for it, which were blanked
    when they were stored. Any other error is told as one fault for its source,
    WORDS_LEFT_OUT in place of what it says. What would not be told (a warning, or
    a line a rule accounts for) is left out altogether. The first run that has the
    file again looks back over all of it (last_full_run, in main)."""
    out = {}
    levels = _cfg("ALERT_LEVELS", ("error",))
    for key, entry in current.items():
        entry.pop("in_full", None)             # nobody has checked it for a password
        held = known.get(key)
        if key == SETTINGS_KEY:
            entry["message"] = own_line        # never another script's words for it
            out[key] = entry
        elif isinstance(held, dict):
            entry["message"] = str(held.get("message") or WORDS_LEFT_OUT)
            out[key] = entry
        elif entry["level"] in levels and (PUSH_FAILED_KEY in key
                                           or not (entry["muted"] or entry["quiet"])):
            key = entry["source"] + WORDS_LEFT_OUT_KEY
            one = out.get(key)
            if one is None:
                out[key] = dict(entry, key=key, message=WORDS_LEFT_OUT, reason="", muted=False,
                                recovered_all=False, explained_all=False, quiet=False)
                continue
            one["count"] += entry["count"]
            one["last"]  = max(one["last"], entry["last"])
            one["times"] = one["times"] + entry["times"]
    return out


def fresh_times(entry, prev):
    """When this window's occurrences NEWER than the last run saw came, or all of
    them when no run has seen this signature.

    Compared at full precision, so a burst inside one second is not counted
    again next run -- last_seen is truncated to the second."""
    prev_last = None
    try:
        if prev.get("last_seen_exact"):
            prev_last = datetime.fromisoformat(prev["last_seen_exact"])
        elif prev.get("last_seen"):
            prev_last = datetime.strptime(prev["last_seen"], ISO)
    except (ValueError, TypeError):
        prev_last = None
    return [t for t in entry.get("times", []) if prev_last is None or t > prev_last]


def fresh_count(entry, prev):
    """How many of them there are. The window deliberately overlaps the run cadence
    (1.5 h vs hourly), so a naive `prev + current` double-counts every event the
    overlap sees twice."""
    return len(fresh_times(entry, prev))


def explained_since_alert(prev):
    """Whether a rule has excused this signature in some run since its last
    delivered alert, or ever, when it has never been alerted (v2.2).

    Kept from run to run, unlike `explained`, which is one window's verdict: a
    run that sees only lines the last run explained, without their cause (a
    buffer cut short, the local rules file unreadable for a run), must not wipe
    the fact that a rule excused them, or the fault left behind is silent from
    then on. It can only make the watch page, never keep it quiet, so it is not
    an exemption. A record written before v2.2 has only `explained`."""
    if "explained_since_alert" in prev:
        return bool(prev["explained_since_alert"])
    return bool(prev.get("explained"))


def load_accepted(path, now, expiry_days=ACCEPT_EXPIRY_DAYS):
    """The signatures the triage ledger holds as ACCEPTED and still in force.

    The ledger is Error_Triage_Feed's; this only reads it. An acceptance with
    no readable date, or older than expiry_days, accepts nothing -- the same
    rule the feed applies, so the signature comes back to both on the same
    day. A missing or unreadable ledger returns an empty set: failing towards
    paging is the safe direction for a fault report."""
    try:
        with open(path, encoding="utf-8") as fh:
            entries = json.load(fh).get("entries") or {}
    except FileNotFoundError:
        return set()
    except Exception as exc:
        log(f"Log Error Watch: triage ledger {os.path.basename(str(path))} could "
            f"not be read ({exc.__class__.__name__}), so nothing is treated as "
            f"accepted this run", level="WARNING")
        return set()
    accepted = set()
    for key, entry in entries.items():
        if not isinstance(entry, dict) or entry.get("verdict") != "accepted":
            continue
        decided = _parse(entry.get("decided_at"))
        if decided is None:
            continue
        if now - decided < timedelta(days=expiry_days):
            accepted.add(key)
    return accepted


def decide(current, known, now, quiet_hours=QUIET_HOURS,
           re_alert_hours=RE_ALERT_HOURS, alert_levels=ALERT_LEVELS,
           accepted=None, may_quiet_rules=None):
    """Split this window's signatures into (new, unresolved).

    new        — never seen, or last seen longer ago than quiet_hours, or a
                 previous alert whose delivery failed (pending), or (v2.8) on
                 record but never alerted, with fresh occurrences now that
                 nothing excuses.
    unresolved — alerted before, still occurring, and last alerted longer ago
                 than re_alert_hours, or that alert could not be sent.

    Each entry returned also carries "kind", which is what the message says:
      new        never seen before (or never delivered);
      returned   seen before, quiet for longer than quiet_hours, and back --
                 with "quiet_days", so the alert says "back after two days"
                 instead of calling a fault from July "new";
      unresolved recurred MORE THAN ONCE since the last alert ("since_alert");
      again      recurred once since the last alert.

    A record can be there with nobody told: a rule excused the signature, its
    own source answered it, a mute held it, or it was only a warning. None of
    that says anything about an error nothing excuses, so its first fresh
    occurrence is new (v2.8; v2.2 did this for a rule's excuse alone). Fresh
    only: a run that sees again what an earlier run saw, without its cause,
    sends nothing. The exception is what the very first run found, marked
    "baseline": it is the estate's existing background, by definition not news,
    until a rule excuses it and it comes back without one
    (explained_since_alert). A signature already alerted keeps the re-alert
    rule below: excused or not, it pages again only once re_alert_hours have
    passed since that alert.

    A signature every occurrence of which was answered by its own source is
    neither either — see mark_recovered. Nor is one the triage ledger holds as
    accepted (see load_accepted) AND a rule in ACCEPTED_MAY_QUIET names (see
    may_quiet): that is flagged "accepted" and recorded. An acceptance with no
    such rule changes nothing here, and the signature pages as before.

    A line that says its own Pushover was NOT sent is never quietened by any
    of these: nobody has been told, so this is the page.
    """
    new, unresolved = [], []
    accepted = accepted or ()
    for key, cur in current.items():
        cur["accepted"] = False
        push_failed = PUSH_FAILED_KEY in key
        if cur["level"] not in alert_levels:
            continue
        if not push_failed:
            if cur.get("muted"):
                continue
            if cur.get("recovered_all") or cur.get("explained_all"):
                continue
            if key in accepted and may_quiet(cur.get("source", ""),
                                             cur.get("message", ""), may_quiet_rules):
                cur["accepted"] = True
                continue
        prev = known.get(key)
        if prev is None:
            cur["kind"] = "new"
            new.append(cur)
            continue
        alerted = _parse(prev.get("alerted_at"))
        if prev.get("pending") and alerted is None:
            cur["kind"] = "new"
            new.append(cur)
            continue
        last_seen = _parse(prev.get("last_seen"))
        if last_seen is None:
            cur["kind"] = "new"
            new.append(cur)
            continue
        if (now - last_seen) > timedelta(hours=quiet_hours):
            cur["kind"] = "returned"
            cur["quiet_days"] = max(1, int(round((now - last_seen).total_seconds() / 86400.0)))
            new.append(cur)
            continue
        if (alerted is None and (explained_since_alert(prev) or not prev.get("baseline"))
                and fresh_count(cur, prev) > 0):
            cur["kind"] = "new"
            new.append(cur)
            continue
        if alerted is not None and (prev.get("pending")
                                    or (now - alerted) > timedelta(hours=re_alert_hours)):
            try:
                since = (int(prev.get("count", 0)) + fresh_count(cur, prev)
                         - int(prev["count_at_alert"]))
            except (KeyError, ValueError, TypeError):
                since = cur["count"]      # an older state file: go by this window
            cur["since_alert"] = max(since, 1)
            cur["kind"] = "unresolved" if since > 1 else "again"
            unresolved.append(cur)
    new.sort(key=lambda e: (-e["count"], e["source"]))
    unresolved.sort(key=lambda e: (-e["count"], e["source"]))
    return new, unresolved


def undelivered(known, current, muted, accepted, may_quiet_rules=None):
    """Alerts that could not be sent and whose lines are older than this window, as
    (new, unresolved) entries for compose().

    decide() tries a pending alert again only while the window still holds a line of
    it, one run or two: an outage longer than that lost it (v2.8). What is said comes
    from the record. A mute, or an acceptance that may quieten it, made since then is
    an answer, so it is dropped."""
    new, unresolved = [], []
    for key, prev in known.items():
        if key in current or not prev.get("pending"):
            continue
        source, message = str(prev.get("source") or ""), str(prev.get("message") or "")
        total, owed = int(prev.get("count") or 0), prev.get("owed") or {}
        if PUSH_FAILED_KEY not in key and (
                is_muted(source, message, muted)
                or (key in accepted and may_quiet(source, message, may_quiet_rules))):
            prev["pending"] = False
            continue
        since = max(1, total - int(prev.get("count_at_alert") or 0))
        entry = {"key": key, "source": source, "message": message,
                 "count": max(1, total - int(owed.get("after") or 0)),
                 "first": _parse(owed.get("from") or prev.get("first_seen")),
                 "last": _parse(prev.get("last_seen"))}
        if _parse(prev.get("alerted_at")) is None:
            new.append(dict(entry, kind="new"))
        else:
            unresolved.append(dict(entry, kind="unresolved" if since > 1 else "again",
                                   since_alert=since))
    return new, unresolved


def build_feed(current, now):
    """The payload the Dashboards alerts card renders. Newest and loudest first."""
    rows = []
    for entry in current.values():
        rows.append({
            "source":  entry["source"],
            "message": entry["message"],
            "level":   entry["level"],
            "count":   entry["count"],
            "muted":   bool(entry.get("muted")),
            # Shown, never hidden — the dashboard says "answered" rather than
            # pretending the failed attempt was never logged.
            "recovered": bool(entry.get("recovered_all")),
            # Shown as "explained", never as "answered" — a plugin restart does
            # not answer a 500, it accounts for it, and the card says which.
            "explained": bool(entry.get("explained_all")),
            "reason":    entry.get("reason") or "",
            # Held as accepted in the triage ledger: recorded, not paged (v2.1).
            "accepted":  bool(entry.get("accepted")),
            "first":   _fmt(entry["first"]),
            "last":    _fmt(entry["last"]),
        })
    rows.sort(key=lambda r: (r["level"] != "error",
                             r["muted"] or r["recovered"] or r["explained"],
                             -r["count"]))

    def _counts(level):
        return sum(1 for r in rows
                   if r["level"] == level and not r["muted"]
                   and not r["recovered"] and not r["explained"])

    return {
        "generatedLocal": _fmt(now),
        "_writeTs":       now.timestamp(),
        "errors":         _counts("error"),
        "warnings":       _counts("warn"),
        "rows":           rows,
    }


# ======================================
# LOG SOURCES
# ======================================
def _fetch_from_buffer(window_start, fetch_lines):
    """(rows_in_window, truncated). Truncated means the buffer did not reach back
    far enough, so the window is incomplete and the file must be read instead."""
    rows = indigo.server.getEventLogList(returnAsList=True, lineCount=fetch_lines)
    if not rows:
        return [], True
    stamps = [r.get("TimeStamp") for r in rows if isinstance(r.get("TimeStamp"), datetime)]
    if not stamps:
        return [], True
    truncated = min(stamps) > window_start
    in_window = [r for r in rows
                 if isinstance(r.get("TimeStamp"), datetime)
                 and r["TimeStamp"] >= window_start]
    in_window.sort(key=lambda r: r["TimeStamp"])
    return in_window, truncated


def _parse_events_file(path, window_start):
    """Parse a dated 'YYYY-MM-DD Events.txt' into getEventLogList-shaped rows.

    Three tab-separated fields: timestamp, source, message. The level is a
    SUFFIX on the source ('Shelly Direct Warning'), not a column. Wrapped
    messages emit continuation lines carrying no tabs at all.
    """
    rows = []
    try:
        with open(path, encoding="utf-8", errors="replace") as fh:
            for line in fh:
                line = line.rstrip("\n")
                if not line:
                    continue
                parts = line.split("\t")
                stamp = None
                if len(parts) >= 3:
                    for fmt in ("%Y-%m-%d %H:%M:%S.%f", "%Y-%m-%d %H:%M:%S"):
                        try:
                            stamp = datetime.strptime(parts[0].strip(), fmt)
                            break
                        except ValueError:
                            continue
                if stamp is None:
                    # Not a new row. A wrapped continuation usually carries no
                    # tabs, but a traceback source line can — decide by the
                    # timestamp, not the tab count, so nothing is dropped.
                    if rows:
                        rows[-1]["Message"] += " " + line.strip()
                    continue
                src = parts[1].strip()
                rows.append({
                    "TimeStamp": stamp,
                    "TypeStr":   src,
                    # The file has no TypeVal — classify() reads the suffix.
                    "TypeVal":   1 if src.endswith("Error") else 3 if src.endswith("Warning") else 8,
                    "Message":   "\t".join(parts[2:]).strip(),
                })
    except FileNotFoundError:
        return []
    except Exception as exc:
        log(f"Log Error Watch: could not read {os.path.basename(path)} ({exc})", level="WARNING")
        return []
    return [r for r in rows if r["TimeStamp"] >= window_start]


def _fetch_from_files(window_start, now):
    base = indigo.server.getInstallFolderPath()
    rows, day = [], window_start.date()
    while day <= now.date():
        rows += _parse_events_file(
            os.path.join(base, "Logs", f"{day.strftime('%Y-%m-%d')} Events.txt"),
            window_start)
        day += timedelta(days=1)
    rows.sort(key=lambda r: r["TimeStamp"])
    return rows


def _fetch_rows(window_start, read_start, now, fetch_lines):
    """(rows from read_start on, oldest first; whether the window came from the files).

    The buffer is read first, from read_start. Where it does not reach back that
    far, the rows older than its first one come from the dated files and the rest
    stay as the buffer has them. Until v2.8 a buffer that started inside the alert
    window was dropped for the files alone; a window that reaches back over a
    stoppage makes that common. A file that cannot be read gives no rows, so a
    cause it held excuses nothing: the error pages."""
    rows, truncated = _fetch_from_buffer(read_start, fetch_lines)
    if not truncated:
        return rows, False
    if not rows:
        return _fetch_from_files(read_start, now), True
    earliest = rows[0]["TimeStamp"]
    # The files keep milliseconds, so the row the buffer starts with must not
    # look older there than it does here and be read twice.
    before = earliest.replace(microsecond=earliest.microsecond // 1000 * 1000)
    older = [r for r in _fetch_from_files(read_start, earliest) if r["TimeStamp"] < before]
    return older + rows, earliest > window_start


# ======================================
# STATE
# ======================================
def load_state(path):
    """A CORRUPT file is loud (ERROR, which itself lands in this run's window or
    the next one's), and is kept beside the script for inspection rather than
    overwritten. Whether an empty state means a first run is first_run()'s to
    say, never this function's (v2.8)."""
    try:
        with open(path, encoding="utf-8") as fh:
            data = json.load(fh)
        if isinstance(data, dict) and isinstance(data.get("signatures"), dict):
            scrub_state(data)                 # what an older version stored (v2.0)
            return data
        _quarantine_state(path, "malformed")
    except FileNotFoundError:
        pass
    except Exception as exc:
        _quarantine_state(path, f"unreadable ({exc})")
    return {"version": 1, "seeded_at": None, "signatures": {}}


def _quarantine_state(path, why):
    kept = ""
    try:
        aside = path + ".corrupt-" + datetime.now().strftime("%Y%m%d-%H%M%S")
        os.replace(path, aside)
        kept = f". The bad file is kept as {os.path.basename(aside)}"
    except OSError:
        pass
    log(f"Log Error Watch: state file {why}, so a new one is started and errors "
        f"already told may be told again{kept}", level="ERROR")


def first_run(state_path, ledger_path):
    """True only when nothing shows this watch has run here before, for then what
    it finds is the background and nobody is told of it.

    A state file that was damaged, removed or has lost its date is not that: what
    is failing at the moment it went would be held as background and never told
    (v2.8). The signs of an earlier run are the file itself, a copy put aside as
    damaged, and the triage ledger, which is written from this watch's own
    findings. A folder that will not say counts as a sign: better told twice than
    not at all."""
    if os.path.exists(state_path) or os.path.exists(ledger_path):
        return False
    folder, name = os.path.split(os.path.abspath(state_path))
    try:
        return not any(n.startswith(name + ".corrupt-") for n in os.listdir(folder))
    except OSError:
        return False


def save_state(path, state):
    tmp = path + ".tmp"
    fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    os.fchmod(fd, 0o600)                      # error text is private (v2.0)
    with os.fdopen(fd, "w", encoding="utf-8") as fh:
        json.dump(state, fh, ensure_ascii=False, indent=1)
    os.replace(tmp, path)


def prune(signatures, now, forget_days):
    cutoff = now - timedelta(days=forget_days)
    for key in [k for k, v in signatures.items()
                if (_parse(v.get("last_seen")) or now) < cutoff]:
        signatures.pop(key, None)


# ======================================
# DELIVERY
# ======================================
def send_pushover(msg_title, msg_body, priority=0):
    """True when the Pushover PLUGIN accepted the message. That is the
    strongest receipt available — the plugin queues to Pushover's cloud
    asynchronously, so acceptance is not proof of delivery. The pending
    latch therefore protects against the failures we CAN see (plugin
    missing/disabled/raising), not a drop inside Pushover itself."""
    try:
        alert_plugin = indigo.server.getPlugin(
            _cfg("PUSHOVER_PLUGIN_ID", "io.thechad.indigoplugin.pushover"))
    except Exception as exc:
        log(f"Pushover plugin unavailable: {exc}", level="ERROR")
        return False
    try:
        alive = bool(alert_plugin) and alert_plugin.isEnabled() and alert_plugin.isRunning()
    except Exception:
        alive = False
    if not alive:
        # isRunning as well as isEnabled: a plugin that is enabled and has
        # crashed swallows executeAction without raising, and this would have
        # returned True over a message nobody sent.
        log("Pushover plugin is not running", level="ERROR")
        return False
    props = {
        "msgTitle":    msg_title,
        "msgUser":     PUSHOVER_USER_TOKEN,
        "msgBody":     msg_body,
        "msgSound":    "vibrate",
        "msgPriority": str(priority),
    }
    try:
        alert_plugin.executeAction("send", props=props)
        return True
    except Exception as exc:
        log(f"Pushover error: {exc}", level="ERROR")
        return False


def send_email(recipient, subject, body):
    """True when Email+ took the message. sendEmailTo returns quietly when the
    Email+ plugin has stopped (seen 02-12-2026 during a server restart: two
    alerts were marked delivered and never sent), so ask first whether it is
    running and leave the alert pending if not."""
    if not recipient:
        return False
    try:
        mailer = indigo.server.getPlugin(_cfg("EMAIL_PLUGIN_ID", "com.indigodomo.email"))
        alive = bool(mailer) and mailer.isEnabled() and mailer.isRunning()
    except Exception:
        alive = False
    if not alive:
        log(f"Log Error Watch: email to {recipient} not sent, the Email+ plugin is not running",
            level="ERROR")
        return False
    try:
        indigo.server.sendEmailTo(recipient, subject=subject, body=body)
        return True
    except Exception as exc:
        log(f"Log Error Watch: email to {recipient} failed ({exc})", level="ERROR")
        return False


_ASCII_SWAPS = {
    "\u2014": "-", "\u2013": "-", "\u2026": "...", "\u2018": "'", "\u2019": "'",
    "\u201c": '"', "\u201d": '"', "\xb0C": " degrees C", "\xb0F": " degrees F",
    "\xb0": " degrees", "\xa0": " ",
}
_NUMBER_WORDS = ("no", "one", "two", "three", "four", "five", "six", "seven",
                 "eight", "nine", "ten", "eleven", "twelve")


def ascii_text(text):
    """Plain ASCII, and the pound sign, for a push, an email or the log: typographic
    characters become their keyboard equivalents and anything else becomes '?'."""
    text = str(text or "")
    for odd, plain in _ASCII_SWAPS.items():
        text = text.replace(odd, plain)
    return "".join(c if c < "\x80" or c == "\u00a3" else "?" for c in text)


def number_word(n):
    """9 -> 'nine', 908 -> '908'. Small counts read as words."""
    return _NUMBER_WORDS[n] if isinstance(n, int) and 0 <= n <= 12 else str(n)


def times_word(n):
    """1 -> 'once', 2 -> 'twice', 9 -> 'nine times'."""
    if n <= 1:
        return "once"
    if n == 2:
        return "twice"
    return f"{number_word(n)} times"


def days_word(n):
    return "a day" if n <= 1 else f"{number_word(n)} days"


def join_and(parts):
    parts = [p for p in parts if p]
    if len(parts) <= 1:
        return "".join(parts)
    return ", ".join(parts[:-1]) + " and " + parts[-1]


def clock(dt):
    """12:14pm, 4pm -- the time as a person says it."""
    hour = dt.hour % 12 or 12
    suffix = "am" if dt.hour < 12 else "pm"
    return f"{hour}{suffix}" if dt.minute == 0 else f"{hour}:{dt.minute:02d}{suffix}"


def on_day(dt):
    """'on 15 December'."""
    return f"on {dt.day} {dt.strftime('%B')}"


def between(first, last):
    """'10am and 11:30am on 15 December', or both days when they are two."""
    if first.date() == last.date():
        return f"{clock(first)} and {clock(last)} {on_day(last)}"
    return f"{clock(first)} {on_day(first)} and {clock(last)} {on_day(last)}"


def excerpt(message, limit=None):
    """The logged text on one line, in ASCII, cut at a WORD when it is too long
    (with ' ...' to say so). Never mid-word: "(consecutive failures: 1)" lost its
    tail to a 90-character cut on 09-11 and that tail was the whole story."""
    limit = limit or _cfg("PUSH_EXCERPT_CHARS", 220)
    text = " ".join(ascii_text(message).split())
    if len(text) <= limit:
        return text
    cut = text[:limit + 1]
    space = cut.rfind(" ")
    # A space in the first half means the rest is one long token (a URL, a path,
    # a blob): cutting there leaves "Error ..." and says nothing, so cut hard.
    cut = cut[:space] if space >= limit // 2 else text[:limit]
    return cut.rstrip(" ,;:-") + " ..."


def plain_words(source, message):
    """A known fault in plain words, or None to quote the log as written."""
    for src_match, pattern, wording in _cfg("PLAIN_WORDS", []):
        if src_match and src_match not in str(source):
            continue
        try:
            found = re.search(pattern, str(message), re.I)
        except re.error:
            continue
        if found:
            return ascii_text(wording.format(*found.groups()))
    return None


def server_name():
    """What the server running the house is called in a message: the local rules
    file's SERVER_NAMES, first entry, else Indigo."""
    names = (_cfg("_LOCAL_RULES", {}) or {}).get("SERVER_NAMES") or []
    return str(names[0]) if names else "Indigo"


def source_words(source):
    """(sentence-start form, mid-sentence form) of a log source's name."""
    if str(source) == "Indigo Server" and server_name() != "Indigo":
        return (f"The {server_name()} server", f"the {server_name()} server")
    known = _cfg("SOURCE_WORDS", {}).get(str(source))
    if known:
        return known
    return ascii_text(source), ascii_text(source)


def item_sentence(entry, default_kind="new"):
    """One error as a sentence: who logged it, how often, and what it says."""
    Source, source = source_words(entry["source"])
    kind   = entry.get("kind") or default_kind
    often  = times_word(int(entry.get("count", 1)))
    if kind == "returned":
        lead = (f"An old error from {source} is back after "
                f"{days_word(int(entry.get('quiet_days', 1)))}, logged {often}")
    elif kind == "unresolved":
        lead = (f"{Source} is still logging an error that has not been resolved, "
                f"{times_word(int(entry.get('since_alert', 2)))} since the last alert")
    elif kind == "again":
        lead = f"An error from {source} has happened again once since the last alert"
    else:
        lead = f"{Source} has logged a new error {often}"
    if entry["message"] == WORDS_LEFT_OUT:
        return f"{lead}. {WORDS_LEFT_OUT}"
    plain = plain_words(entry["source"], entry["message"])
    if plain:
        return f"{lead}: {plain}."
    said = excerpt(entry["message"])
    if said and said[-1] not in ".!?":
        said += "."
    return f"{lead}. It says: {said}"


def headline(new, unresolved):
    """What arrived, as a phrase: 'three new errors and one still unresolved'."""
    kinds = [e.get("kind") or "new" for e in new] + \
            [e.get("kind") or "unresolved" for e in unresolved]

    def _n(kind):
        return sum(1 for k in kinds if k == kind)
    bits = []
    if _n("new"):
        bits.append(f"{number_word(_n('new'))} new error" + ("s" if _n("new") != 1 else ""))
    if _n("returned"):
        bits.append(f"{number_word(_n('returned'))} old error"
                    + ("s" if _n("returned") != 1 else "") + " back")
    if _n("unresolved"):
        bits.append(f"{number_word(_n('unresolved'))} error"
                    + ("s" if _n("unresolved") != 1 else "") + " still unresolved")
    if _n("again"):
        bits.append(f"{number_word(_n('again'))} error"
                    + ("s" if _n("again") != 1 else "") + " that happened again")
    return join_and(bits)


def push_body(paragraphs, left_out=False, limit=None, note=None):
    """(the text, how many of the paragraphs are in it): whole paragraphs up to
    Pushover's limit, and a line saying so whenever anything was left out. Never a
    sentence cut in half."""
    limit = limit or _cfg("PUSHOVER_BODY_MAX", 1024)
    note  = note or _cfg("PUSH_TRIMMED_NOTE", "The rest is in your email.")
    kept = []
    for para in paragraphs:
        trial = "\n".join(kept + [para])
        if len(trial) + 1 + len(note) > limit:
            left_out = True
            break
        kept.append(para)
    if not kept and paragraphs:
        kept = [excerpt(paragraphs[0], limit - len(note) - 8)]
        left_out = True
    named = len(kept)
    if left_out:
        kept.append(note)
    return "\n".join(kept), named


def push_alone(new, unresolved):
    """(the push's text when no email went with it, the keys of the errors it names).
    There is no email to send the reader to, so the rest are not told yet (v2.8)."""
    sentences = ([item_sentence(e, "new") for e in new]
                 + [item_sentence(e, "unresolved") for e in unresolved])
    limit = _cfg("MAX_PUSHOVER_LINES", 4)
    text, named = push_body(sentences[:limit], left_out=len(sentences) > limit,
                            note=_cfg("PUSH_WAITING_NOTE",
                                      "The rest will follow at the next check."))
    return text, {e["key"] for e in (new + unresolved)[:named]}


def in_full(entry):
    """An error's own words for the email, whole; of a very long one its start and its
    end, where a traceback gives the reason (v2.8). An entry made from the state file
    has only the FEED_MESSAGE_CHARS kept there. What is cut says so."""
    said = entry.get("in_full")
    if said is None:
        said = str(entry["message"])
        return said + (" ..." if len(said) >= _cfg("FEED_MESSAGE_CHARS", 300) else "")
    limit = _cfg("EMAIL_MESSAGE_CHARS", 4000)
    if len(said) <= limit:
        return said
    return (f"{said[:limit // 2]}\n... ({len(said) - limit // 2 * 2} characters left out) ...\n"
            f"{said[-(limit // 2):]}")


def compose(new, unresolved, window_start, now):
    """Return (pushover_title, pushover_body, email_subject, email_body).

    Pushover: a title that carries the answer and one sentence per error, ASCII
    only. Email: the same sentences, then the log lines themselves, in ASCII too."""
    items = [(e, "new") for e in new] + [(e, "unresolved") for e in unresolved]
    what  = headline(new, unresolved)
    limit = _cfg("MAX_PUSHOVER_LINES", 4)

    sentences = [item_sentence(e, kind) for e, kind in items]
    p_body = push_body(sentences[:limit], left_out=len(sentences) > limit)[0]
    if len(items) == 1:
        p_title = f"{server_name()} log: {what} from {source_words(items[0][0]['source'])[1]}"
    else:
        p_title = f"{server_name()} log: {what}"

    plural = len(items) != 1
    detail = [f"The {server_name()} log shows {what} between {between(window_start, now)}.", ""]
    detail += sentences
    detail += ["", "The log line" + ("s themselves:" if plural else " itself:"), ""]
    for entry, _kind in items:
        count = int(entry.get("count", 1))
        first, last = entry.get("first"), entry.get("last")
        when = f"logged {times_word(count)}"
        if isinstance(first, datetime) and isinstance(last, datetime):
            today = first.date() == last.date() == now.date()
            if count > 1 and (first.date(), clock(first)) != (last.date(), clock(last)):
                when += " between " + (f"{clock(first)} and {clock(last)}" if today
                                       else between(first, last))
            else:
                when += f" at {clock(last)}" + ("" if today else f" {on_day(last)}")
        detail.append(f"{entry['source']}, {when}:")
        for raw_line in in_full(entry).splitlines() or [""]:
            detail.append(f"    {raw_line}")
        detail.append("")

    return (ascii_text(p_title)[:250],
            p_body,
            ascii_text(f"{server_name()} log: {what}"),
            ascii_text("\n".join(detail).rstrip() + "\n"))


# ======================================
# MAIN
# ======================================
def main(dry_run=False, quiet=False):
    now = datetime.now()
    slip = _cfg("_settings_slip", None)
    if slip:
        # Said before the log is read, so that this run can tell it.
        log(slip_line(slip), level="ERROR")
    lookback   = _cfg("LOOKBACK_HOURS", 1.5)
    state_path = _cfg("STATE_PATH", None) or os.path.join(
        os.path.dirname(indigo.server.getInstallFolderPath()),
        "Python Scripts", "log_error_watch_state.json")
    ledger_path = _cfg("TRIAGE_LEDGER_PATH", None) or os.path.join(
        os.path.dirname(state_path), _cfg("TRIAGE_LEDGER_FILE", "error_triage_state.json"))
    # Read before the log: it says how far back this run has to look (v2.8).
    had_file = os.path.exists(state_path)
    state = load_state(state_path)
    # A record that is not one would stop every run before it could tell anything.
    known = {k: v for k, v in state.get("signatures", {}).items() if isinstance(v, dict)}
    seeding = first_run(state_path, ledger_path)
    if not (seeding or had_file):
        log("Log Error Watch: its state file is gone, so a new one is started and errors "
            "already told may be told again", level="WARNING")
    if "last_full_run" not in state:
        # Written before v2.8, which marks what the first run found. An error first
        # seen no later than that run is that background still, if nobody was told.
        seeded = str(state.get("seeded_at") or "")
        for prev in known.values():
            if prev.get("level") == "error" and str(prev.get("first_seen")) <= seeded:
                prev["baseline"] = True
    local_path = _cfg("LOCAL_RULES_PATH", None) or os.path.join(
        os.path.dirname(state_path), _cfg("LOCAL_RULES_FILE", LOCAL_RULES_FILE))
    local, problem = load_local_rules(local_path)
    globals()["_LOCAL_RULES"] = local   # _is_fail_line reads it during the merge
    if problem:
        log(f"Log Error Watch: {problem}", level="WARNING")
    muted      = combined("MUTED", _cfg("MUTED", []), local)
    explained_by = combined("EXPLAINED_BY", _cfg("EXPLAINED_BY", []), local)
    full_run = _parse(state.get("last_full_run") or state.get("last_run"))
    window_start = window_from(now, full_run, lookback,
                               _cfg("CATCH_UP_OVERLAP_MINUTES", 30),
                               _cfg("CATCH_UP_MAX_HOURS", 24))
    # Causes are read back further than alerts (v2.2): as far as the longest
    # rule window reaches before the window's start.
    read_start = window_start - timedelta(seconds=cause_read_seconds(explained_by))

    rows, from_files = _fetch_rows(window_start, read_start, now, _cfg("FETCH_LINES", 3000))
    if from_files and not rows:
        # Not one line from either place is no quiet hour: nothing was looked at. With
        # last_run left as it was, whatever watches that date speaks up, and the next
        # run that can read the log looks back over this one (v2.8).
        log("Log Error Watch: no line of the event log could be read, from memory or from "
            "the dated files, so this run has checked nothing", level="ERROR")
        return
    if from_files:
        # Normal for 1.5 h after every server start (the buffer only reaches
        # back to boot), so INFO — unless the files came back empty too.
        log("Log Error Watch: event-log buffer did not reach back far enough "
            "for the window, so the rest was read from the dated log files",
            level="INFO" if any(r["TimeStamp"] >= window_start for r in rows) else "WARNING")

    # Recovery is decided BEFORE collapse, because it needs the info rows that
    # collapse throws away — the success line is what proves the retry landed.
    rows = drop_test_rows(rows, tuple(combined("TEST_MARKERS",
                                               _cfg("TEST_MARKERS", TEST_MARKERS), local)))
    # The rows before the window are merged on their own, so the window's own
    # records are exactly what they were before v2.2, and only ever serve as
    # causes: nothing before the window reaches collapse.
    cause_records = merge_continuations([r for r in rows if r["TimeStamp"] < window_start])
    records = mark_recovered(
        cause_records + merge_continuations([r for r in rows if r["TimeStamp"] >= window_start]),
        combined("RECOVERS", _cfg("RECOVERS", []), local))
    # Explanation is decided BEFORE collapse for the same reason recovery is:
    # the causing line is an INFO row, and collapse throws those away.
    records = mark_explained(records, explained_by)
    # A line whose own text says its script has already pushed it (v2.1).
    records = mark_self_reported(records, _cfg("SELF_REPORTED", []))
    current = collapse(records[len(cause_records):], muted)
    if slip:
        current = leave_out_words(current, known, slip_line(slip))
    else:
        # What earlier runs could name only by its source is read again here.
        for key in [k for k in known if k.endswith(WORDS_LEFT_OUT_KEY)]:
            known.pop(key)

    accepted = load_accepted(ledger_path, now, _cfg("ACCEPT_EXPIRY_DAYS", 30))
    new, unresolved = decide(current, known, now,
                             _cfg("QUIET_HOURS", 24),
                             _cfg("RE_ALERT_HOURS", 24),
                             _cfg("ALERT_LEVELS", ("error",)),
                             accepted,
                             _cfg("ACCEPTED_MAY_QUIET", []))
    background = set()
    if seeding:
        # What the first run ever would have told is the background instead.
        background = {e["key"] for e in new + unresolved}
        new, unresolved = [], []
    late_new, late_unresolved = undelivered(known, current, muted, accepted,
                                            _cfg("ACCEPTED_MAY_QUIET", []))
    new, unresolved = late_new + new, late_unresolved + unresolved
    accepted_now = sum(1 for e in current.values() if e.get("accepted"))

    alerted_keys = {e["key"] for e in new + unresolved}
    told = set()
    if new or unresolved:
        since = min([window_start] + [e["first"] for e in late_new + late_unresolved if e["first"]])
        p_title, p_body, e_subject, e_body = compose(new, unresolved, since, now)
        recipient = _cfg("LOG_WATCH_EMAIL", "") or _cfg("DIGEST_EMAIL", "")
        if dry_run:
            log(f"Log Error Watch DRY RUN, would send:\n{p_title}\n{p_body}")
        else:
            # The email first: it holds every error, the push only what fits. Without it
            # the push must not point to it, and only what the push names is told (v2.8).
            mailed, named = send_email(recipient, e_subject, e_body), alerted_keys
            if not mailed:
                p_body, named = push_alone(new, unresolved)
            pushed = send_pushover(p_title, p_body)
            if pushed or mailed:
                told = named
            else:
                log("Log Error Watch: both Pushover and email failed, so these will "
                    "be tried again at the next run", level="ERROR")

    # Merge this window into the state. alerted_at moves ONLY on a real
    # delivery, so an outage retries next hour instead of swallowing the alert.
    for key, entry in current.items():
        prev = known.get(key, {})
        # Only events NEWER than the last run's last_seen are new: see
        # fresh_count(), which decide() shares so the two cannot disagree.
        record = {
            "source":     entry["source"],
            "message":    entry["message"],
            "level":      entry["level"],
            "count":      int(prev.get("count", 0)) + fresh_count(entry, prev),
            "first_seen": prev.get("first_seen") or _fmt(entry["first"]),
            "last_seen":  _fmt(entry["last"]),
            # Full precision, so a burst inside one second is not counted
            # again next run — last_seen is truncated to the second.
            "last_seen_exact": entry["last"].isoformat() if isinstance(entry.get("last"), datetime) else None,
            # The newest occurrence the source did NOT answer, carried forward
            # when this window answered every one — the triage feed skips a
            # recovered signature only when this is older than its cutoff.
            "last_unanswered": (prev.get("last_unanswered") if entry.get("quiet")
                                else _fmt(entry["last"])),
            # THIS WINDOW's verdict, deliberately not sticky — the run after a
            # genuine unanswered failure flips it back to False and the triage
            # feed picks the signature up again. A sticky flag would be an
            # exemption, which is the thing this must never become.
            "recovered":  bool(entry.get("recovered_all")),
            # Same contract as `recovered` above — THIS window's verdict, never
            # sticky. The run after a 500 with no restart behind it flips this
            # back to False and the triage feed picks the signature up again.
            "explained":  bool(entry.get("explained_all")),
            # Sticky, unlike the two above (v2.2): a rule excused this signature
            # in some run since its last delivered alert. Set by an explained
            # run, kept by every other, and cleared below only when an alert for
            # it is delivered. decide() reads it to page an excused signature
            # that comes back with fresh lines and no excuse; it never quietens
            # anything. See explained_since_alert().
            "explained_since_alert": (bool(entry.get("explained_all"))
                                      or explained_since_alert(prev)),
            "reason":     entry.get("reason") or "",
            # Written by the first run ever and carried on: this error was there
            # before the watch was, so nobody was told and it is not news (v2.8).
            "baseline":   bool(prev.get("baseline")) or key in background,
            "alerted_at": prev.get("alerted_at"),
            # The running count when the last alert went, so the next one can
            # say how often it has happened SINCE ("once" or "still unresolved").
            "count_at_alert": prev.get("count_at_alert"),
            # THIS run's reading of the triage ledger, never sticky: the run
            # after the acceptance lapses or is withdrawn, it pages again.
            "accepted":   bool(entry.get("accepted")),
            # A failed delivery stays pending until it is actually delivered —
            # it used to be reset to False whenever the signature reappeared
            # outside the alert set (e.g. downgraded to warn-only), silently
            # swallowing the retry. Muting DOES cancel it: that is the user
            # saying "stop telling me".
            "pending":    (bool(prev.get("pending")) and not entry.get("muted")
                           and not entry.get("accepted")),
            # What the alert still to be sent is about, for a run that no longer sees
            # its lines: when they began, and the running count before them (v2.8).
            "owed":       prev.get("owed") if prev.get("pending") else None,
        }
        if key in alerted_keys and key not in told:
            record["pending"] = True
            times = fresh_times(entry, prev) or entry["times"]
            record["owed"] = record["owed"] or {"from": _fmt(min(times)),
                                                "after": record["count"] - len(times)}
        known[key] = record
    for key in told:                   # in this window, or owed from an earlier run
        known[key].update(alerted_at=_fmt(now), count_at_alert=int(known[key].get("count") or 0),
                          pending=False,                 # nothing left to retry (v1.4)
                          explained_since_alert=False)   # told now (v2.2)

    prune(known, now, _cfg("FORGET_DAYS", 30))
    state["version"]    = 1
    state["signatures"] = known
    state["last_run"]   = _fmt(now)
    # The last run that had the settings file. The first one to have it again looks
    # back over those that had to leave words out.
    state["last_full_run"] = _fmt(full_run if slip else now)
    state["seeded_at"]  = state.get("seeded_at") or _fmt(now)
    state["feed"]       = build_feed(current, now)
    if not dry_run:
        save_state(state_path, state)

    if seeding:
        log(f"Log Error Watch: seeded {len(current)} signatures from the last "
            f"{lookback:g}h, nothing alerted on a first run")
    elif new or unresolved:
        log(f"Log Error Watch: {len(new)} new, {len(unresolved)} unresolved "
            f"(from {len(current)} signatures in window)")
    elif accepted_now:
        # Said every time, quiet flag or not: an acceptance must never be able
        # to hide something without the log showing that it did.
        log(f"Log Error Watch: nothing new ({len(current)} known signatures in "
            f"window; {accepted_now} accepted in the triage ledger, recorded "
            f"and not paged)")
    elif not quiet:
        log(f"Log Error Watch: nothing new ({len(current)} known signatures in window)")


def _run():
    """Take an exclusive lock so two schedules can never interleave a state write."""
    try:
        handle = open(LOCK_PATH, "w", encoding="utf-8")
    except Exception:
        handle = None
    if handle is not None:
        try:
            fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except (OSError, IOError):
            log("Log Error Watch: another run is in progress, so this one is skipped")
            handle.close()
            return
    try:
        main(quiet=bool(globals().get("LOG_ERROR_WATCH_QUIET")))
    finally:
        if handle is not None:
            try:
                fcntl.flock(handle, fcntl.LOCK_UN)
            finally:
                handle.close()


# Guard allows a test harness to exec this file and call main() directly.
# Uses builtins because Indigo runs each script with its own injected
# namespace, so globals() is not shared across exec() boundaries.
import builtins as _builtins
if not getattr(_builtins, "_log_error_watch_core_only", False):
    try:
        _run()
    except Exception:
        log("Log Error Watch FAILED:\n" + traceback.format_exc(), level="ERROR")
