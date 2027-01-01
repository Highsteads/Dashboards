# Dashboards — contract test suite

A no-hardware test layer that pins the plugin's trickiest logic so a future
change can't silently regress it. Runs entirely outside the Indigo host.

## Run

```bash
tests/run.sh                 # the gate: pytest + every tests/*.mjs + compileall + ruff (what CI runs)
python3 -m pytest tests -q   # Python only
for f in tests/*.mjs; do node "$f"; done   # the node suites
```

## How it works

`conftest.py` mock-imports `plugin.py` with `indigo` (and optional third-party
deps) stubbed in `sys.modules`, so the plugin's helpers can be unit-tested
without a running server. Two helpers back the tests:

- `bare_plugin()` — a `Plugin` instance built via `__new__` (skips the heavy
  `__init__`); attach only what a method reads.
- `FakeDev(...)` — an attribute-bag device whose class name is spoofable
  (`DimmerDevice` / `RelayDevice` / …) for the classifier.

## Coverage

Generated from each file's `Description:` header (`ls tests/` is the truth; this table follows it).

| File | Locks |
|------|-------|
| `test_action_note_targets.py` | A DashAction.note(key, ...) is painted only on an element that |
| `test_action_rows.mjs` | What a press came to, said in a row (dashboards-action.js 1.4). |
| `test_action_watch.mjs` | Contract test for DashAction — how the dashboard's control |
| `test_actions_xml_comments.py` | Each endpoint comment in Actions.xml sits above the action it |
| `test_air_card.mjs` | The Air page's words and presses (air-card.js, levoit-view.js), |
| `test_alert_callbacks.py` | The alert rules fire from Indigo's own change callbacks, with |
| `test_alert_delivery.py` | How a fired alert rule reaches the owner (3.47.0): Pushover |
| `test_alert_endpoints.py` | The Alerts page's endpoints (3.47.0). alertRules hands the page |
| `test_alert_level_rules.py` | The 3.78.0 alert rules (competitor review wave 3): a number |
| `test_alert_recording_link.py` | Alerts that open the recording (3.96.0): an alert on a camera's |
| `test_alert_rules_engine.py` | The alert rules are judged by the plugin now (3.47.0), in a |
| `test_alerts_page.mjs` | The Alerts page of 3.115.0, run whole over a made-up house. |
| `test_alerts_page_server.mjs` | alerts.html edits the rules in the PLUGIN (3.47.0), not in |
| `test_alerts_settled_rows.mjs` | What the Alerts page draws for a line of the event log, over |
| `test_alerts_shared.mjs` | The Alerts rules as the pages see them (2.0, 3.47.0). The |
| `test_alerts_view.mjs` | The words of the Alerts page (alerts-view.js): the sentence at |
| `test_apply_colour.py` | Contract test for Plugin.handleApplyColour — the v2.94.0 endpoint |
| `test_atomic_write_cleanup.py` | _write_atomic and _copy_atomic leave no temp file behind when |
| `test_audit_foldins_2026_12_16.mjs` | Regression tests for the audit fold-ins of 3.106.1 (the |
| `test_audit_foldins_2026_12_16.py` | Regression tests for the server-side audit fold-ins of 3.106.1: |
| `test_automation_lists.py` | The Automation page's server side (3.102.0): schedules and |
| `test_automation_page.mjs` | The Automation page of 3.115.0, run whole over a made-up house. |
| `test_automation_view.mjs` | The Automation page (3.102.0). Drives the shipped |
| `test_battery_page.mjs` | Battery health, whole, on made-up houses: how it is and how full, |
| `test_battery_pct.py` | Truth-table test for Plugin._battery_pct — the estate's three |
| `test_bill_view.mjs` | The words and the rows of The whole bill (bill-view.js), on |
| `test_bootstrap_seed_default.py` | Key auto-seed is OFF for a new install (3.46.0), and an |
| `test_build_reload.mjs` | An open page reloads itself when the plugin is newer than the |
| `test_bulk_lights_open_loop.mjs` | Contract test for the one button for a room's lights when the |
| `test_camera_boot_policy.mjs` | Contract test for the camera page's BOOT POLICY and the |
| `test_camera_frame_age.mjs` | Contract test for the per-tile frame-age readout and the |
| `test_camera_list_vetted.py` | The RUNNING camera list is held to the Settings-save rules |
| `test_camera_live_check.mjs` | When does the Cameras page give up on a live picture? The |
| `test_camera_login_hosts.py` | The shared camera login goes only to approved addresses |
| `test_camera_presentation.mjs` | Camera selection, stream-budget handover, freshness, viewport pause and fullscreen fallback. |
| `test_camera_stale_thumb.py` | A thumbnail that stops being made is removed, so the page falls |
| `test_camera_stall_watchdog.mjs` | Node contract test for the cameras.html slow-link stall |
| `test_camera_still_period.mjs` | The cameras page works out a still tile's refresh period in ONE |
| `test_camera_stills_private.py` | The camera stills are no longer at guessable names in the |
| `test_camera_thumbs.py` | Contract test for the grid thumbnail — the second, smaller copy |
| `test_camera_watch.mjs` | Pages tell the plugin which cameras they are showing (3.48.0), |
| `test_camera_watch.py` | Stills only while a page is showing them (3.48.0). The poller |
| `test_camera_webrtc.mjs` | Contract test for the away-from-home WebRTC focused tile |
| `test_cameras_page.mjs` | The Cameras page, run whole with made-up cameras: what it says |
| `test_cameras_view.mjs` | What the Cameras page says (cameras-view.js): the sentence for |
| `test_capabilities.mjs` | The catalogue of device kinds (capabilities.js), which a room's |
| `test_capture_rename.py` | capture_screenshots.py --rename (v1.3): people's names are |
| `test_car_charger.mjs` | Node contract test for DashCalc.chargerDevices / chargerView, |
| `test_carbon_advice.py` | Decision-table test for Plugin._carbon_advice — the run-a-load |
| `test_carbon_hhmm.py` | _carbon_hhmm — a UTC forecast slot as local HH:MM, with |
| `test_card_and_page_agree.mjs` | One silent thing is told in one way: a room's card on Home and on |
| `test_change_stamp.py` | Contract tests for the v2.70.0 liveness stamp — the tiny |
| `test_changed_since.py` | The changedSince ledger policy — ONE implementation (v2.95.1) |
| `test_charger_card.mjs` | The car charger's words (charger-card.js), a table over every |
| `test_charger_mode.py` | Contract test for Plugin.handleChargerMode — the Energy page's |
| `test_charger_page.mjs` | The Car charger page, whole, on a made-up charger: what it says |
| `test_chart_render.mjs` | chartRender in dashboards-ui.js lets a refreshed chart ease to |
| `test_charts.mjs` | What dashboards-charts.js draws, read back from the picture |
| `test_charts_clock.mjs` | The charts' axis goes by the HOUSE's clock (F-198): on the days |
| `test_charts_reading.mjs` | Reading a value from a chart (dashboards-charts.js): with a |
| `test_checks_2026_12_23.mjs` | What the second reading of the rooms, Heating, What's on and |
| `test_classify_device.py` | Truth-table contract test for Plugin._classify_device — the |
| `test_closed_prefs.py` | The credential resolution every NON-IndigoSecrets user relies |
| `test_color_mix_fallback.mjs` | Review 16-12-2026, finding 102. Every color-mix() in the pages |
| `test_colour_one_call.mjs` | Contract test for the browser half of the v2.94.0 colour move — |
| `test_command_guards.py` | applyColour must refuse a command Indigo would swallow |
| `test_config_js_no_secrets.py` | Pins the plugin's single most important security invariant: |
| `test_config_store_unreadable.py` | A dashboards_config.json that is PRESENT but will not parse is |
| `test_contact_silence_agrees.mjs` | Which door and window sensors have gone silent, by the pages' own rule |
| `test_control_press.mjs` | A press on a shared control (dashboards-controls.js 3.0): a |
| `test_control_rows.mjs` | What the shared controls draw for each kind of thing |
| `test_csrf_json_only.py` | The endpoints that change something insist on |
| `test_daily_figures_date.mjs` | The inverter's six daily kWh states belong to the London date in |
| `test_dash_message.mjs` | Contract test for DashUI.message (v3.28.0) — the one way a page |
| `test_dash_poll.mjs` | Contract test for DashUI.poll (v3.28.0): one polling loop for |
| `test_dash_tile.mjs` | What the shared controls do behind what they draw. Runs the |
| `test_day_patterns.mjs` | Node contract test for DashCalc.dayPattern / dayPatternCaption / |
| `test_decisions_2026_11_26.mjs` | The page side of CliveS's answers to the deep review's |
| `test_decisions_2026_11_26.py` | The server side of CliveS's answers to the deep review's |
| `test_device_ask.mjs` | Whose device is this? (3.100.0), the browser's side. Drives the |
| `test_device_list.py` | The plugin's own copy of Indigo's device list (device_list.py): |
| `test_device_list_page.mjs` | The page's side of the device list (dashboard.js). The replies |
| `test_device_names.py` | Whose device is this? (3.100.0), the server's side: the names |
| `test_devices_page.mjs` | The Devices page of 3.120.0: a machine that sleeps is not a |
| `test_diagnostic_banner.py` | Every diagnostic menu dumps the SAME banner, extras included |
| `test_docs_site.py` | The documentation site (docs/, GitHub Pages) and the README |
| `test_door_tile.mjs` | Contract test for the hub's state-driven door favourite — |
| `test_door_tile_compact_colour.py` | A door's state colour can be seen, and its words read, wherever |
| `test_doors_view.mjs` | The words and sums of Night check and Every room (3.110.0, |
| `test_draw_again.mjs` | What a page does with a reading that changes nothing on it, and |
| `test_energy_cost.mjs` | Node contract test for energy-calc.js — the shared arithmetic |
| `test_energy_dawn_viable.mjs` | Node contract test for how the Energy page and the Flow page's |
| `test_energy_feed.py` | The replies the Energy pages live on (energy_feed.py, F-045): a |
| `test_energy_feed_both_sides.py` | The plugin's half of the live figures (energy_feed.py) and the |
| `test_energy_feed_forecast.py` | The day's first solar forecast, kept by the plugin (energy_feed.py, |
| `test_energy_feed_gaps.py` | Which half hours and which days have no record, said by the |
| `test_energy_feed_page.mjs` | energy-feed.js, the pages' side of the energy replies (F-045): |
| `test_energy_first_reading.mjs` | What the pages about energy and money show while a first reading |
| `test_energy_history_page.mjs` | The Energy history page, whole, on a made-up house: one choice |
| `test_energy_own_matches_savings.py` | "How much of it was its own sun" is worked out twice: by Savings |
| `test_energy_page.mjs` | Energy's first page, Now, whole, on made-up houses: what stands |
| `test_energy_palette.py` | The five semantic energy colours (3.42.0). They were re-stepped |
| `test_energy_truth.mjs` | The Energy page says what was measured (3.73.5, review |
| `test_energy_view.mjs` | The words and sums of Now and Battery plan (energy-view.js), on a |
| `test_energy_view_days.mjs` | The words and sums of Battery health, Solar and Energy history |
| `test_energy_view_reader.mjs` | What later readers found in energy-view.js and its figures. |
| `test_energy_view_sweep.mjs` | Every word and sum of the Energy pages (energy-view.js), over |
| `test_energy_words.mjs` | energy-words.js says times, dates and a reading that did not |
| `test_escape_helpers.mjs` | DashUI.esc escapes all five characters that matter, DashUI.ago |
| `test_event_log.py` | The Event log page's server side (3.117.0): a day's log read |
| `test_event_log_quiet.py` | The Indigo event log is shared by every plugin on the server and |
| `test_eventlog_page.mjs` | The Event log page of 3.117.0, run whole over a made-up log: the |
| `test_every_room.mjs` | Every room (menu.html?g=rooms, 3.110.0), run whole: Home's tiles |
| `test_everywhere_2026_12_22.mjs` | Figures put right on 22-12-2026: pressure at the house, the |
| `test_fav_device_label.mjs` | Contract test for the label on a plain on/off device favourite |
| `test_fav_group_tile.mjs` | Contract test for the group favourite (v2.93.0) — ONE hub tile |
| `test_fav_page_links.mjs` | Contract test for page-link favourites on the hub (3.68.0). |
| `test_fav_room_shortcuts.mjs` | Contract test for room shortcuts in the Favourites card |
| `test_fav_savings_tile.mjs` | The hub's Savings tile shows the amount saved (3.71.1). |
| `test_fav_spoken_when.mjs` | Contract test for spokenWhen() (v3.23.0) — a reading favourite |
| `test_find.mjs` | Find (3.115.0), driven by the shipped files. What is found and |
| `test_fire_heater_chip.mjs` | Contract test for the hub's fire-heater chip (index.html |
| `test_fire_heater_line.mjs` | Contract test for what a room says of its fire (v3.21.0). |
| `test_first_pairing.mjs` | A browser that holds no key asks the house for one. The question |
| `test_floor_plan.py` | The floor plan's server side (3.81.0): the floorPlan setting is |
| `test_floorplan_page.mjs` | The Floor plan (floorplan.html, 3.114.0), run whole with a made-up |
| `test_floorplan_view.mjs` | Node contract test for FloorPlanView (floorplan-view.js), the |
| `test_flow_card.mjs` | What Dashboards changed in Power flow's picture for the new |
| `test_flow_chart_steps.mjs` | The Flow page's power chart draws steps, not sloped lines (06-Dec-2026): half-hour averages joined by straight |
| `test_flow_look.mjs` | Power flow's picture is another author's card, in this plugin's |
| `test_flow_page.mjs` | Power flow (flow.html), run whole with a stand-in for its |
| `test_flow_popups.mjs` | Node contract test for FlowPopups (flow-popups.js), the Flow |
| `test_flow_split_totals.mjs` | The Flow page's energy picture: each box says what the records |
| `test_footer_stable_height.mjs` | The cameras page footer must not change height (v2.99.1). |
| `test_free_hours_past_lookahead.mjs` | A booked free hour shows from the moment it is booked, a free hour |
| `test_freshness_indicator.mjs` | Contract test for "these readings have stopped" on the pages |
| `test_getdevices.mjs` | Node contract test for dashboard.js getDevices() delta-merge — |
| `test_glance_row_layout.mjs` | How Home's cards sit on each width. It held the three-card |
| `test_glass_look.mjs` | The glass look (3.75.0). Drives the shipped dashboards-ui.js: |
| `test_go2rtc_log_cap_running.py` | go2rtc.log was capped at 5 MB only when go2rtc STARTED. A camera |
| `test_go2rtc_log_datestamp.py` | go2rtc stamps its log lines with the TIME only and cannot be |
| `test_go2rtc_orphan_guard.py` | The go2rtc orphan guard finds an orphan whatever binary ran it |
| `test_go2rtc_supervise.py` | The go2rtc supervisor must keep trying after a FAILED restart. |
| `test_grid_events.mjs` | Grid events were listed as the plugin logs them: two lines a cut, in UTC. |
| `test_ground.mjs` | The shared parts the last pages of the new look stand on |
| `test_guest_cameras.mjs` | A guest's device sees the cameras. It holds no key, so it was |
| `test_guest_invite.py` | A device becomes a guest only with an invitation: the pass that |
| `test_guest_scrub.py` | A guest-token holder must never receive plugin props. The |
| `test_guest_stills.py` | A guest's device is handed the camera pictures themselves on |
| `test_guest_variables.py` | A guest reads only the Indigo variables it is allowed (3.46.0). |
| `test_guide_house.mjs` | The made-up house of the guide's pictures (tools/guide_house). |
| `test_harness_patch_restore.py` | The stub indigo must survive the undo of a monkeypatch, which |
| `test_header_menu.mjs` | More, the way to everything a phone's bar has no room for. It |
| `test_health_sends.py` | What the Health page is sent (3.115.0): which door and window sensors have |
| `test_health_view.mjs` | Health in the new look (3.115.0): the words and rows that |
| `test_heating_boost_pin.mjs` | The Heating page's boost and force buttons go through the PIN |
| `test_heating_boost_rooms.mjs` | The Heating page says, room by room, what a running boost asked for, whether |
| `test_heating_history.mjs` | Real heating plot transformations: sparse changes, unknowns and clocks. |
| `test_heating_history.py` | Sparse heating history, query bounds and recorded reasons. |
| `test_heating_page.mjs` | The Heating page (heating.html) and a radiator's own page |
| `test_heating_record.py` | heating_record.py: what EvoHomeControl writes for the Heating page, checked |
| `test_heating_timers.mjs` | The Boost and the bypass of the summer shut-off, each with its time left, on |
| `test_heating_timers.py` | Heating timers use persisted, offset-aware expiries, never button press times.""" |
| `test_heating_truth.mjs` | The radiators' cards and the summary say only what is measured |
| `test_heating_view.mjs` | The Heating page's words and sums (heating-view.js): what its |
| `test_history_compare.py` | The Timeline chart's compare (3.104.0): offsetHours asks for the |
| `test_history_db.py` | Contract tests for history_db.py — the SQL Logger artefact |
| `test_history_on_time.py` | The chart's series reply measures an on/off state by time, not by |
| `test_history_pk_range.py` | Contract test for the PK-range window helpers — the mechanism |
| `test_history_query.py` | Contract test for Plugin._history_query against a fixture SQL |
| `test_home_camera.mjs` | The camera at the top of Home (3.109.0), driven by the shipped |
| `test_home_insights.py` | Contract tests for the Home Insights evaluators (v2.42.0) — the |
| `test_home_page.mjs` | The new Home page (3.109.0): the order of its parts at each |
| `test_home_per_screen.mjs` | The page each screen opens on (3.101.0). Drives the shipped |
| `test_home_view.mjs` | Node contract test for HomeView (home-view.js), the words and |
| `test_house_diary.py` | The Diary on the Timeline page. It read the last 500 lines of the |
| `test_hub_attention.mjs` | The hub's "needs a look" chip (v3.35.0). Devices in error, low |
| `test_hub_lean_away.mjs` | Contract test for the hub's REGION POLICY (v2.97.0). The light |
| `test_hub_saving_session_chip.mjs` | Contract test for what Home says about an Octopus Saving |
| `test_hub_saving_session_row.mjs` | The Energy card's "Saving Session" row left Home with the card |
| `test_hub_server_day.mjs` | Home takes "today" from the house's clock, never from a payload it is |
| `test_hub_shown_solar.mjs` | The hub's power diagram reads the device's states. In weak light the plant |
| `test_hub_vpp_and_version.mjs` | The v2.66.0 hub changes, as the new Home page (3.109.0) keeps |
| `test_hub_vpp_rows.mjs` | The Energy card's two grid-event rows left Home with the card |
| `test_idle_guard.mjs` | Contract test for DashUI.idleGuard, DashUI.lanUrl and the |
| `test_immediate_numbers.mjs` | Numeric readings update synchronously, while graphical callbacks may animate. |
| `test_indigo_names_exist.py` | Fail when plugin code names an `indigo` attribute that Indigo does not have, |
| `test_insights_sql_portable.py` | The battery-trend and room-temperature insight queries compared |
| `test_lan_origin.py` | The "at home use this" LAN link (config.js lanURL, the |
| `test_last_look_2026_12_23.mjs` | What the last reading of the rooms and Heating pages found before |
| `test_laundry_deadline.py` | Contract test for the Laundry page's deadline validation. |
| `test_laundry_replan_offpath.py` | A laundry deadline replans on the off-path pool, not on IWS's |
| `test_legacy_config_import.py` | One settings store (v3.27.0). A first start with no |
| `test_levoit_control.py` | Contract test for Plugin.handleLevoitControl - the Air page's |
| `test_levoit_view.mjs` | Node contract test for LevoitView (levoit-view.js), the Air |
| `test_link_class.mjs` | Contract test for DashUI.linkClass / measuredClass — how the |
| `test_live_bandwidth.mjs` | Contract test for live camera video decided by MEASURED |
| `test_live_dot_stale.mjs` | The top bar's "· live" can say it is not (3.46.0). The hub, |
| `test_live_pool_size.py` | config.js publishes the SAVED livePoolSize (3.46.0). Settings |
| `test_log_news.mjs` | logNews (alerts-view.js), the one count of what is new in the |
| `test_log_watch_alive.py` | The plugin ticks Log_Error_Watch.py hourly, so the plugin is |
| `test_look_air.mjs` | The Air page (levoit.html) as it is drawn, run whole in a |
| `test_look_cameras.mjs` | The Cameras page in the new look (22-12-2026). One check for |
| `test_look_contrast.py` | Words that read in every look. Reads the one sheet of values |
| `test_look_history.mjs` | The History section's pages in the new look (3.114.0), each run |
| `test_look_recordings.mjs` | The Recordings page in the new look (22-12-2026). One check for |
| `test_look_weather.mjs` | The Weather page (ecowitt.html), run whole in a made-up house. |
| `test_machines.py` | The computers' half of the Devices page (3.120.0). What a helper |
| `test_mains_meters.py` | Contract tests for the Mains instrument page's pure helpers |
| `test_mains_reference_quality.py` | The Mains page's reference and offsets (review 24-09-2026): |
| `test_mcp_manifest.py` | The plugin-provided MCP tool contract (v3.12.0), checked from |
| `test_mcp_tools.py` | Behaviour of the plugin-provided MCP tools (v3.12.0): the |
| `test_meter_fed_by.py` | Contract test for two things the Plugs and Mains totals got |
| `test_meter_fed_by_pages.mjs` | The page half of "one plug fed by another" (meterFedBy): |
| `test_meter_last_logged.mjs` | A meter's last 24 hours, as its page draws them (MeterView.series |
| `test_meter_page.mjs` | The page of one meter, run whole on a made-up plug (3.113.0): |
| `test_money_page.mjs` | Money and The whole bill, whole, on a made-up house: what each |
| `test_money_rows.py` | The Money pages' sums (3.113.0). A day is a row of whole pence and |
| `test_money_today.py` | Today's money, one figure for Home, Energy, Money and the tile |
| `test_money_view.mjs` | The words and the rows of Money (money-view.js), on made-up |
| `test_nav.mjs` | The one list of pages and the frame built from it (3.109.0): |
| `test_night_check.py` | The Night check page's server side (3.99.0): the nightCheck |
| `test_nightcheck_page.mjs` | Night check (nightcheck.html 2.0, 3.110.0), run whole in a |
| `test_nightcheck_view.mjs` | Node contract test for NightCheckView (nightcheck-view.js), |
| `test_no_login_is_shown.py` | The places other than IndigoSecrets.py where a login, a key or a |
| `test_no_orphan_pages.py` | Every page can be reached from another page (v3.33.0). The |
| `test_no_private_strings.py` | This repository is public. Nothing in it may carry a real |
| `test_not_used_devices.mjs` | A device whose name says NOT USED (the spare channel of a |
| `test_observe_all_generation.mjs` | observeAll used to JSON.stringify the whole device list (685 kB |
| `test_octopus_card.mjs` | Contract test for the Energy page's Octopus sessions card (3.49.0): |
| `test_offpath_day_keys.py` | A Timeline day (and a Solar string-hours day) built while it |
| `test_offpath_pool.py` | No /message/ handler may do slow work on the dispatch path. One |
| `test_one_look.py` | One set of colours, sizes and corners on every page. Reads each |
| `test_other_camera.py` | The "other" camera make and per-camera logins (3.52.0). |
| `test_page_batch_fixes.mjs` | The page half of the 24-09-2026 bug batch. Where a fix is a |
| `test_page_count_claims.py` | Every place the docs say how many pages the plugin ships agrees |
| `test_page_first_poll.mjs` | Review 16-12-2026, findings 58 and 60. Wi-Fi and its access |
| `test_page_frame.py` | Every page's head matches the Energy page's (v3.29.0): one |
| `test_page_info_a11y.mjs` | The page half of the 24-09-2026 deep review's INFO findings on |
| `test_page_lows.mjs` | The page half of the 24-09-2026 deep review's LOW findings. |
| `test_page_shared_helpers.mjs` | The shared page helpers added for the 24-09-2026 page batch, |
| `test_paid_on_top.mjs` | Axle's part of the page Paid on top, its totals and its one list |
| `test_paid_on_top_flag.py` | Whether the page Paid on top is offered at all: config.js says |
| `test_parse_cameras.py` | Contract test for the module-level _parse_cameras — JSON-string vs |
| `test_pending_retry_client.mjs` | dashboard.js's _fetch must wait out a "pending" 503 rather than |
| `test_pin_redaction.py` | Security contract test for Plugin._parse_lock_code_trigger — the |
| `test_pin_scenes.mjs` | A scene that works a device on the PIN list asks for the PIN, |
| `test_plan_page.mjs` | Battery plan, whole, on made-up houses: the same sentence as |
| `test_plan_view.mjs` | Node contract test for PlanView (plan-view.js), the Battery plan |
| `test_plan_waits.mjs` | While the battery plan waits, every page tells one story. |
| `test_plug_costs.py` | Contract test for the Plugs page (3.69.0): what every plug that |
| `test_plug_replies.py` | The short replies the Plugs page and a meter's own page ask for |
| `test_plugin_config_secure.py` | Every credential field in the Configure dialog is masked |
| `test_plugs_page.mjs` | The Plugs page, run whole on a made-up house (3.113.0): what it |
| `test_plugs_view.mjs` | The words and the sums of the Plugs page (plugs-view.js, 3.113.0): |
| `test_poller_auth_and_hidden.mjs` | Contract test for the hub's four side pollers — sigen, string |
| `test_presence_endpoint.py` | Contract tests for the v2.71.0 presence-data privacy fix — the |
| `test_presence_gate.py` | System Health shows a presence-gated device as out of contact while |
| `test_press_aim.mjs` | A press goes to what stood under the finger when it set out (3.110.0). |
| `test_proxy_host_check.py` | The :8177 server hands out the API key (/bootstrap) and the |
| `test_proxy_status_reason.py` | The :8177 proxy's error replies always reach the browser |
| `test_psql_encoding.py` | Inside IndigoPluginHost3 the preferred encoding is US-ASCII, so |
| `test_pulse_relay.py` | A door that is a plain relay, from the page's side (3.110.0): |
| `test_pv_string_sanity.py` | The solarStringHours reader must reject the impossible |
| `test_radiator_card.mjs` | A radiator's card (dashboards-controls.js 3.0). It used to show |
| `test_real_house_proxy.py` | The tool that takes the guide's pictures of the live house may |
| `test_record_text.mjs` | A page's full record names a password, a key or a pairing code |
| `test_record_tour.py` | tools/record_tour.py: the tour script names real pages, the |
| `test_recordings.py` | Recordings playback (3.93.0): the Synology client, the |
| `test_recordings_3_106_2.py` | Dashboards 3.106.2, the two small leftovers of the 16-Dec review |
| `test_recordings_page.mjs` | The Recordings page: the sentence it opens with, one check for |
| `test_recordings_review_2026_12_16.py` | Regression tests for the Recordings findings of the Dashboards |
| `test_recordings_view.mjs` | Node contract test for RecordingsView (recordings-view.js), the |
| `test_reflector_block.mjs` | Contract test for "refuse the reflector" (v3.1.0). Indigo |
| `test_reflector_guard.py` | Every browser-facing handler refuses the reflector when the |
| `test_reflector_note.py` | Contract test for Plugin._note_reflector_use (v2.96.1) — a |
| `test_relay_pulse.py` | relay_pulse.py, one press of a door that is a plain relay |
| `test_release_versions.py` | Keep every user-visible Dashboards version declaration in lock-step. |
| `test_repo_notes_size.py` | The repo's CLAUDE.md holds CURRENT facts only. It had grown to |
| `test_review_2026_10_02.py` | Three faults from the independent review of 3.58.1, each one a |
| `test_review_2026_11_26.py` | Server-side fixes from the 25/26-Nov-2026 deep review that have |
| `test_review_2026_12_16_pages.mjs` | Regression tests for the review of 16-12-2026 on the Automation |
| `test_review_batch10.mjs` | Tenth group from the 25/26-Nov-2026 review (3.73.12), the |
| `test_review_batch10.py` | Server-side camera fixes from the 25/26-Nov-2026 deep review |
| `test_review_batch11.mjs` | Eleventh group from the 25/26-Nov-2026 review (3.73.13), the |
| `test_review_batch11.py` | Server side of the Timeline fixes from the 25/26-Nov-2026 deep |
| `test_review_batch12.mjs` | Twelfth group from the 25/26-Nov-2026 review (3.73.13): |
| `test_review_batch13.mjs` | Thirteenth group from the 25/26-Nov-2026 review (3.73.14): |
| `test_review_batch3.mjs` | Third group from the 25/26-Nov-2026 review (3.73.6): |
| `test_review_batch4.mjs` | Fourth group from the 25/26-Nov-2026 review (3.73.7): |
| `test_review_batch5.mjs` | Fifth group from the 25/26-Nov-2026 review (3.73.8): |
| `test_review_batch6.mjs` | Sixth group from the 25/26-Nov-2026 review (3.73.9): |
| `test_review_batch7.mjs` | Seventh group from the 25/26-Nov-2026 review (3.73.10): |
| `test_review_batch8.mjs` | Eighth group from the 25/26-Nov-2026 review (3.73.11): |
| `test_review_batch9.mjs` | Ninth group from the 25/26-Nov-2026 review (3.73.12): |
| `test_review_small_pages.mjs` | Small page faults from the 25/26-Nov-2026 review (3.73.5): |
| `test_room_air.py` | Home Insights' rooms (F-008). Which devices tell a room's |
| `test_room_air_agrees.mjs` | The pages' rule for what measures a room (floorplan-view.js), |
| `test_room_camera_keyboard.mjs` | A camera on a room's page works from the keyboard (3.46.0). It |
| `test_room_door_device.mjs` | Contract test for a door with a state of its own on a room's |
| `test_room_env_battery.mjs` | Contract test for the battery figure of a sensor on a room's |
| `test_room_extras_isolation.py` | One room's roomExtras entry of the wrong shape must cost that |
| `test_room_fridge_health.mjs` | Contract test for an appliance's row on a room's page. A fridge |
| `test_room_page.mjs` | A room's page over the made-up house (lib/room_house.mjs), run |
| `test_room_tile.mjs` | The tile of a room is drawn in one place (HomeView.roomTile) and |
| `test_room_view.mjs` | What a room's page says (room-view.js), over a made-up house |
| `test_room_windows_row.mjs` | Contract test for where a room's page puts its window and door |
| `test_rooms_fingerprint.py` | rooms.json and changed.stamp carry the same short fingerprint of |
| `test_rooms_pages.mjs` | The rooms pages, each run whole in a stand-in page. |
| `test_rotate_guest_stills.py` | Plugins > Dashboards > Rotate Guest Link and Camera-Stills |
| `test_rtt_estimator.mjs` | Contract test for the estimator inside DashUI.probeRtt — which |
| `test_runs_above.mjs` | "Counts as running above N watts" (3.113.0), on the pages: |
| `test_runs_above.py` | "Counts as running above N watts" (3.113.0): what a save keeps |
| `test_said_in_each_case.mjs` | One case for each small change to the pages' words that no test |
| `test_save_config.py` | Contract test for Plugin.handleSaveDashboardsConfig — the settings |
| `test_savings.py` | Contract test for the Savings page (3.71.0): what the solar and |
| `test_scenes_message.py` | The Scenes page's list (3.114.0): the action groups by folder, |
| `test_scenes_page.mjs` | The Scenes page (scenes.html, 3.114.0), run whole with a made-up |
| `test_scenes_view.mjs` | Which scene stands in which row, and what the Scenes page says |
| `test_script_sys_exit.py` | sys.exit() in a companion script raises SystemExit, which is a |
| `test_script_ticker_handover.py` | v3.31.0 — while the Script Ticker plugin is RUNNING, Dashboards |
| `test_scripts_match_live.py` | The companion scripts this repo ships in scripts/ must be the |
| `test_secrets_file_slip.py` | IndigoSecrets.py is typed by hand, and it holds passwords. A |
| `test_security.py` | Regression tests for the /public credential-leak fixes. The |
| `test_server_zone.py` | config.js tells the pages which zone the server's clock is in |
| `test_session_house_time.mjs` | Review 16-12-2026, findings 62 and 103. DashCalc.sessionRange |
| `test_sessions_page.mjs` | Paid on top, whole, on made-up sessions: what it |
| `test_sessions_view.mjs` | Octopus's part of the words of Paid on top (sessions-view.js) on |
| `test_settings_door_passthrough.mjs` | The Settings page carries a room's door that it cannot edit |
| `test_settings_fav_passthrough.mjs` | The Settings page carries favourites it cannot draw. |
| `test_settings_file_again.mjs` | A page whose settings file did not come says so and tries again |
| `test_settings_mends.mjs` | The Settings page as people really use it (3.115.0): a device's |
| `test_settings_other_camera.mjs` | The Settings page's cameras and the "other" make (3.52.0). An |
| `test_settings_page.mjs` | The Settings page itself (3.115.0): the sentence at the top, the |
| `test_settings_same_bytes.mjs` | A Save on the Settings page sends back what came, but for what |
| `test_settings_save_keeps.mjs` | A Settings Save must not change what it was not asked to |
| `test_setup_skill.py` | The set-up scripts, without Indigo or a camera: what counts as a |
| `test_shared_ui_present.mjs` | Every user-facing page must load dashboards-ui.js (v2.97.0). |
| `test_shutdown_budget.py` | shutdown() must not wait on the snapshot pool. Until 2.95.1 |
| `test_shutdown_setup_links.py` | A one-time setup link is a /public file holding the API key. |
| `test_sigen_available.py` | The server half of "the Sigenergy pages hide themselves when |
| `test_sigen_flow_bridge.mjs` | Node contract test for SigenFlowBridge (sigen-flow-bridge.js), |
| `test_sigen_paths.py` | Every SigenEnergyManager path a page asks the sigenApi proxy for |
| `test_sigen_visibility.mjs` | The browser half of "the Sigenergy pages hide themselves when |
| `test_sisters.mjs` | The pages rebuilt in 3.115.0, opened side by side in the same |
| `test_slot_times.py` | savings_model.slot_epoch turns a half hour's local time into an |
| `test_small_forecast.mjs` | A forecast under 10 kWh shows one decimal: "forecast 2" for 1.59 kWh was |
| `test_snapshot_conditional.mjs` | Contract test for the camera still-refresh mechanism — the |
| `test_snapshot_failure_wording.py` | A snapshot warning must say what went wrong in words a person |
| `test_solar_card_split.mjs` | Solar and weather keep separate places and separate |
| `test_solar_page.mjs` | The Solar page, whole, on a made-up house: what it asks for and |
| `test_solar_string_hours.py` | Contract tests for Plugin._string_hours_payload — the pure half |
| `test_stamp_gate.mjs` | Node contract test for dashboards-gate.js (v2.70.0) — the |
| `test_stay_on.py` | The things that must stay on, which the pages give no switch |
| `test_stay_on_page.mjs` | The part of Settings "Must stay on" (3.110.0): what it ticks when |
| `test_still_conditional_refresh.mjs` | The hub strip and the room tiles added a ?_t= cache-buster to |
| `test_still_pace.py` | The camera stills keep to every CAMERA_POLL_SECONDS (3.122.1). |
| `test_streams_health_always.py` | streams.json is the only carrier of _cameraHealth, and it was |
| `test_sync_pages.py` | _sync_pages_to_public — the startup copy of the bundle's pages |
| `test_system_health_census.py` | System Health (review 24-09-2026): |
| `test_system_health_truth.mjs` | The System page must not say that everything is running over a |
| `test_system_pages.mjs` | The System pages in the new look (round two of 3.109.0): Every |
| `test_tap_guard.mjs` | Contract test for the tap guard and press feedback in |
| `test_test_index.py` | tests/README.md lists every test file (v3.25.0). It had fallen |
| `test_text_size.mjs` | The size of the text (3.115.0), and what else a screen has |
| `test_tick_script.py` | The shared companion-script runner (v2.95.2) and the poller's |
| `test_tiles_not_live.mjs` | A tile must not show a reading nobody has measured (3.73.4). |
| `test_timeline.py` | Contract test for the timeline-replay helpers (v2.40.0): |
| `test_timeline_carry.py` | The Timeline page's "state at the start of the day" query must |
| `test_timeline_clock_change.py` | On the two clock-change days the Timeline and the solar hours |
| `test_timeline_compare.mjs` | The Timeline chart's compare, extra readings and Download |
| `test_timeline_energy.py` | The Timeline's battery and solar trace. Each point is the average |
| `test_timeline_nights.mjs` | What the Nights view says about a night: no time of getting up while the |
| `test_timeline_on_time.mjs` | What the Chart says of an on/off state and of the latest |
| `test_timeline_views.mjs` | History's page (v3.33.0; four addresses of one page since |
| `test_trips.py` | Trips (3.111.0): the folder of trip maps, the trips and |
| `test_trips_page.mjs` | The Trips page run whole (3.111.0) on made-up trips: the newest |
| `test_trips_view.mjs` | The words and the list of the Trips page (trips-view.js, |
| `test_true_of_the_thing.mjs` | Lines that were true of a plug or a valve and told the reader |
| `test_trusted_networks.py` | DB-R1 (audit 05-10-2026). The :8177 server hands out the full |
| `test_verify_pin.py` | handleVerifyPin — the control-PIN speed bump. Had no tests at |
| `test_version_consistency.py` | Fails when the version signals disagree — the bundle's |
| `test_wall_panel.mjs` | Wall-panel mode (3.78.0, competitor review wave 3). Drives the |
| `test_weather_thread_restart.py` | The weather thread: never two of them, and quicker tries after a failed fetch |
| `test_weather_view.mjs` | What the weather is, in words (weather-view.js): the sentence at |
| `test_webrtc_route.py` | Contract tests for the WHEP signalling forward (v2.68.0) — |
| `test_what_a_thing_is.mjs` | The rules that say what a thing is and how it is told, which |
| `test_whatson_page.mjs` | What's on (active.html), run whole in a made-up house: which |
| `test_whatson_view.mjs` | Node contract test for WhatsOnView (whatson-view.js), the words |
| `test_why_a_radiator.mjs` | What the heating controller says of its own settings (EvoHomeControl |
| `test_wifi_view.mjs` | Wi-Fi and an access point in the new look (3.115.0): the words |
