#! /usr/bin/env python
# -*- coding: utf-8 -*-
# Filename:    test_heating_history.py
# Description: Sparse heating history, query bounds and recorded reasons.
# Author:      CliveS & Codex GPT-6
# Date:        26-10-2026
# Version:     1.0
import os
import sqlite3
import time
import types
from datetime import datetime, timezone

import pytest
from conftest import bare_plugin, load_plugin_module


@pytest.fixture
def history(tmp_path):
    p = bare_plugin()
    import heating_history as h
    path = tmp_path / 'history.sqlite'
    con = sqlite3.connect(path)
    con.execute('CREATE TABLE device_history_42 (id INTEGER PRIMARY KEY, ts TEXT, '
                'temperatureinput1 REAL, setpointheat REAL, hvacheaterison TEXT, temperatureseenepoch REAL)')
    now = int(time.time())
    def add(age, temp=None, target=None, call=None, seen=None):
        stamp = datetime.fromtimestamp(now-age, timezone.utc).strftime('%Y-%m-%d %H:%M:%S')
        con.execute('INSERT INTO device_history_42 VALUES (NULL,?,?,?,?,?)', (stamp,temp,target,call,seen))
        con.commit()
    p._history_db_path = lambda: str(path)
    yield p, h, con, now, add
    con.close()


def test_dispatch_keeps_unaveraged_changes_and_seeds(history):
    p,h,con,now,add = history
    add(90000,18,12,'false',now-90000)
    add(600,None,22,'true',now-600)
    add(590,None,12,'false')  # ten-second call must not become 0.5
    result = p._history_query({'action':'heating','deviceId':42,'hours':24})
    assert [x['v'] for x in result['series']['setpointheat']] == [12,22,12]
    assert [x['v'] for x in result['series']['hvacheaterison']] == [0,1,0]
    assert result['series']['temperatureinput1'][0]['t'] < result['start']
    assert p._history_key({'action':'heating','deviceId':42}) != p._history_key({'deviceId':42})


def test_missing_seeds_and_invalid_values_stay_unknown(history):
    p,h,con,now,add = history
    add(200,17,None,'not known')
    result=p._history_query({'action':'heating','deviceId':42})
    assert result['series']['setpointheat'] == []
    assert result['series']['hvacheaterison'][0]['v'] is None


def test_row_cap_is_explicit_and_no_writes(history, monkeypatch):
    p,h,con,now,add=history
    for age in [600,500,400,300]: add(age,18)
    monkeypatch.setattr(h,'ROW_LIMIT',2)
    before = con.total_changes
    result=p._history_query({'action':'heating','deviceId':42})
    assert result['truncated']
    assert len(result['series']['temperatureinput1'])==2
    assert con.total_changes==before


def test_query_is_pk_bounded_and_never_falls_back_to_scan(history):
    p,h,con,now,add=history
    add(50,18)
    hist=p._history(); db=hist.connect()
    statements=[]
    original=db.execute
    def record(sql,args=()):
        statements.append(sql)
        return original(sql,args)
    db.execute=record
    try:
        h.read_history(p,hist,db,42,{'temperatureinput1'},24,now)
    finally: db.close()
    sql=next(s for s in statements if 'LIMIT ?' in s)
    assert 'id >= ? AND id < ?' in sql
    plan=con.execute('EXPLAIN QUERY PLAN '+sql,(1,10,30001)).fetchall()
    assert any('INTEGER PRIMARY KEY' in r[3] for r in plan)
    p._rowid_for_ts=lambda *a: (_ for _ in ()).throw(RuntimeError('probe failed'))
    with pytest.raises(RuntimeError): p._history_query({'action':'heating','deviceId':42})


def test_decisions_are_exact_zone_matches_and_requests_only(tmp_path):
    bare_plugin()
    import heating_history as h
    day=datetime.now().strftime('%Y-%m-%d')
    (tmp_path/f'changes_{day}.log').write_text(
        '[12:00:00.123] Hall                  12.0 -> 22.0  Raised to 22degC - Boost mode active\n'
        '[12:00:01.123] Hall Kitchen          12.0 -> 18.0  Raised to 18degC - Schedule step up\n'
        'unstructured text should never be returned\n',encoding='utf-8')
    start=datetime.fromisoformat(day).timestamp()
    result=h.decisions(str(tmp_path),'Hall',start,start+86400)
    assert result['available']
    assert len(result['items'])==1
    assert result['items'][0]['reason']=='Boost mode active'
    assert h.decisions(str(tmp_path),'missing',start,start+86400)['items']==[]


def test_ambiguous_autumn_reason_is_not_given_a_false_time(tmp_path):
    bare_plugin()
    import heating_history as h
    before=os.environ.get('TZ')
    try:
        os.environ['TZ']='Europe/London'; time.tzset()
        (tmp_path/'changes_2026-10-25.log').write_text('[01:30:00.123] Hall                  12.0 -> 22.0  Raised to 22degC - Boost mode active\n')
        a=datetime(2026,10,25).timestamp(); b=datetime(2026,10,26).timestamp()
        result=h.decisions(str(tmp_path),'Hall',a,b)
        assert result['ambiguous'] and result['items']==[]
    finally:
        if before is None: os.environ.pop('TZ',None)
        else: os.environ['TZ']=before
        time.tzset()


# ------------------------------------------------ 23-12-2026: read for its meaning

def test_a_room_is_the_same_room_however_the_two_spell_it(tmp_path):
    """The radiator system had "Hall-Kitchen" and the controller's log "Hall Kitchen", so
    that radiator's page said that nothing had changed all day."""
    bare_plugin()
    import heating_history as h
    day=datetime.now().strftime('%Y-%m-%d')
    (tmp_path/f'changes_{day}.log').write_text(
        '[12:00:00.123] Hall                  12.0 -> 22.0  Raised to 22degC - Boost mode active\n'
        '[12:00:01.123] Hall Kitchen          12.0 -> 18.0  Raised to 18degC - Schedule step up\n',encoding='utf-8')
    start=datetime.fromisoformat(day).timestamp()
    asked=lambda zone: [x['target'] for x in h.decisions(str(tmp_path),zone,start,start+86400)['items']]
    for name in ('Hall-Kitchen','Hall Kitchen','hall_kitchen','HALL  KITCHEN '): assert asked(name)==[18.0], name
    assert asked('Hall')==[22.0]
    assert asked('Kitchen')==asked('HallKitchen')==asked('')==[]


@pytest.fixture
def quiet(tmp_path):
    """A house whose radiator has reported its temperature all week, and was last set and
    last heated before that."""
    p = bare_plugin()
    import heating_history as h
    path = tmp_path / 'history.sqlite'
    con = sqlite3.connect(path)
    con.execute('CREATE TABLE device_history_42 (id INTEGER PRIMARY KEY, ts TEXT, temperatureinput1 REAL, '
                'setpointheat REAL, hvacheaterison TEXT, hvacoperationmode INTEGER)')
    now = int(time.time())
    def add(days, **row):
        stamp = datetime.fromtimestamp(now-days*86400, timezone.utc).strftime('%Y-%m-%d %H:%M:%S')
        con.execute(f"INSERT INTO device_history_42 (ts,{','.join(row)}) VALUES (?{',?'*len(row)})", (stamp, *row.values()))
        con.commit()
    p._history_db_path = lambda: str(path)
    def ask(states, hours=24):
        hist = p._history(); db = hist.connect()
        try:
            cols = {c['name'] for c in hist.columns(db, 42)}
            return h.read_history(p, hist, db, 42, cols, hours, now, states=states)
        finally: db.close()
    ask.plugin = p
    yield add, ask, now
    con.close()


STATES = {'setpointheat': 14.0, 'hvacheaterison': False, 'hvacoperationmode': 1}


def test_what_has_not_changed_for_a_week_stood_then_as_it_stands_now(quiet):
    add, ask, now = quiet
    add(20, temperatureinput1=16, setpointheat=14, hvacheaterison='false', hvacoperationmode=1)
    add(3, temperatureinput1=17); add(0.2, temperatureinput1=17.5)
    got = ask(STATES)
    assert [x['v'] for x in got['series']['setpointheat']] == [14.0]
    assert [x['v'] for x in got['series']['hvacheaterison']] == [0]
    assert got['series']['setpointheat'][0]['t'] == got['start']


def test_one_that_was_not_being_recorded_then_stays_unknown(quiet):
    add, ask, now = quiet
    add(3, temperatureinput1=17)                                # its first row: nothing older to go by
    assert ask(STATES)['series']['setpointheat'] == []
    assert ask(None)['series']['setpointheat'] == []
    add(1, temperatureinput1=18)                                # nor are the rows it has had since then older
    assert ask(STATES)['series']['setpointheat'] == []


def test_nothing_recorded_in_all_that_time_says_nothing(quiet):
    add, ask, now = quiet
    add(20, temperatureinput1=16, setpointheat=14, hvacheaterison='false')
    assert all(not points for points in ask(STATES)['series'].values())


def test_where_rows_were_left_out_nobody_knows_what_did_not_change(quiet, monkeypatch):
    add, ask, now = quiet
    add(20, temperatureinput1=16, setpointheat=14)
    for days in (3, 2, 1):
        add(days, temperatureinput1=17)
    assert [x['v'] for x in ask(STATES)['series']['setpointheat']] == [14.0]
    import heating_history
    monkeypatch.setattr(heating_history, 'ROW_LIMIT', 2)
    got = ask(STATES)
    assert got['truncated'] is True and got['series']['setpointheat'] == []


def test_with_the_recording_stopped_nobody_knows_what_did_not_change(quiet):
    """SQL Logger stopped two days ago and the radiator has been set to 21 since: that was
    given as what it had all week."""
    add, ask, now = quiet
    add(20, temperatureinput1=16, setpointheat=14, hvacheaterison='false', hvacoperationmode=1)
    add(2, temperatureinput1=17)
    said = {**STATES, 'setpointheat': 21.0}
    for heard in ({}, {'temperatureseenepoch': now - 60}, {'temperatureseenepoch': 0}, {'temperatureseenepoch': 'none'}):
        got = ask({**said, **heard}, 168)['series']
        assert got['setpointheat'] == got['hvacheaterison'] == got['hvacoperationmode'] == [], heard
    # Its valve has been silent for as long as nothing was written: then nothing is missing.
    assert [x['v'] for x in ask({**said, 'temperatureseenepoch': now - 2*86400}, 168)['series']['setpointheat']] == [21.0]
    # One that says when it was heard is written down each time, and half a day without a row is a gap.
    add(0.5, temperatureinput1=17)
    assert ask({**said, 'temperatureseenepoch': now - 60})['series']['setpointheat'] == []
    assert [x['v'] for x in ask(said)['series']['setpointheat']] == [21.0]


def test_a_valve_that_says_whether_it_heats_is_not_given_a_switch(quiet):
    """Its mode is "heat" for ever, and the page said that it was switched on all that time."""
    add, ask, now = quiet
    add(20, temperatureinput1=16, setpointheat=14, hvacheaterison='false', hvacoperationmode=1); add(0.1, temperatureinput1=17)
    assert ask(STATES)['series']['hvacoperationmode'] == []
    assert [x['v'] for x in ask({**STATES, 'hvacheaterison': None})['series']['hvacoperationmode']] == [1]
    assert [x['v'] for x in ask({**STATES, 'hvacoperationmode': 0})['series']['hvacoperationmode']] == [0]


def test_every_way_of_being_on_is_on(quiet):
    """The device's own figure for its mode is a number: 2 is cooling and 4 a programme, and both are on."""
    add, ask, now = quiet
    add(20, temperatureinput1=16, hvacoperationmode=4); add(1, temperatureinput1=17)
    switch = {'setpointheat': 14.0}                 # it says nothing of its heating
    assert [[x['v'] for x in ask({**switch, 'hvacoperationmode': mode})['series']['hvacoperationmode']] for mode in (4, 2, 1, 0)] == [[1], [1], [1], [0]]


def test_what_one_that_is_off_is_set_to_is_not_made_up(quiet):
    """A floor that was on this morning at 20 and is off now at 5: neither is what it had."""
    add, ask, now = quiet
    add(20, temperatureinput1=16, setpointheat=14, hvacoperationmode=0)
    add(0.4, temperatureinput1=17)
    off = ask({**STATES, 'hvacoperationmode': 0})['series']
    assert off['setpointheat'] == off['hvacheaterison'] == [] and [x['v'] for x in off['hvacoperationmode']] == [0]
    add(0.3, hvacoperationmode=1); add(0.2, hvacoperationmode=0); add(0.1, hvacoperationmode=2)
    switched = ask({**STATES, 'hvacoperationmode': 2})['series']
    assert switched['setpointheat'] == [] and [x['v'] for x in switched['hvacoperationmode']] == [1, 0, 1]


@pytest.mark.parametrize('states', [{}, {'setpointheat': None, 'hvacheaterison': 'unknown'}, {'setpointheat': 'n/a'}, {'setpointheat': float('nan')}])
def test_a_present_figure_that_cannot_be_read_is_none(quiet, states):
    add, ask, now = quiet
    add(20, temperatureinput1=16, setpointheat=14); add(1, temperatureinput1=17)
    got = ask(states)['series']
    assert got['setpointheat'] == [] and got['hvacheaterison'] == []


def test_the_page_is_given_what_the_device_has_now(quiet, monkeypatch):
    """Through the question the page asks, with the device's own spelling of its states."""
    add, ask, now = quiet
    add(20, temperatureinput1=16, setpointheat=14); add(1, temperatureinput1=17)
    device = types.SimpleNamespace(pluginId='another', states={'setpointHeat': 15.5, 'hvacHeaterIsOn': True, 'hvacOperationMode': 1})
    monkeypatch.setattr(load_plugin_module().indigo, 'devices', {42: device})
    got = ask.plugin._history_query({'action': 'heating', 'deviceId': 42, 'hours': 24})['series']
    assert [x['v'] for x in got['setpointheat']] == [15.5]
    assert [x['v'] for x in got['hvacheaterison']] == [1]
    monkeypatch.setattr(load_plugin_module().indigo, 'devices', {})          # deleted since
    assert ask.plugin._history_query({'action': 'heating', 'deviceId': 42, 'hours': 24})['series']['setpointheat'] == []
