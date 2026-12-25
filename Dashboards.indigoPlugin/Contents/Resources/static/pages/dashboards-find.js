/* Filename:    dashboards-find.js
 * Description: Find (3.115.0): a box that takes you to a page, a room, a thing,
 *              a scene or a setting. It never switches anything, runs nothing
 *              and shows no reading, so it can show no old one.
 *
 *              dashboards-nav.js draws its buttons and hears "/" and Cmd+K (or
 *              Ctrl+K), and fetches this file when it is first opened. Pages
 *              and settings are there at once. Only then is the house asked:
 *              for the device list, by the page's own IndigoAPI and the list
 *              the tab keeps, for rooms.json and for the scenes. It is asked
 *              again only when the box is opened ten minutes later. What is
 *              typed is neither kept nor sent.
 *
 *              What a room's page shows, and what What's on shows, is worked
 *              out by their own functions (RoomView.read, WhatsOnView.read), so
 *              that nothing is found here that has no row there. An answer that
 *              is a row on a page ends in #d-<device id> or #a-<scene id>, and
 *              DashUI.arrive() brings the reader to it.
 *
 *                open(from), close()    from: what has the keyboard back
 *                entries, search        what can be found, and what answers
 * Author:      CliveS & Claude Opus 5.6
 * Date:        24-12-2026
 * Version:     1.0
 */
(function (root) {
  'use strict';

  const doc = root.document, Nav = root.DashNav;
  const LABEL = 'Find a page, a room or a thing';
  const AGAIN_MS = 10 * 60000;       // a list as old as this is read again when the box is opened
  const SAY_MS = 500;                // a screen reader hears how many when the typing has stopped
  const SOME = 5, MANY = 40;         // rows of a group among others, and of one alone

  /* ---- words ------------------------------------------------------------ */
  const DASHES = /[-\u2010-\u2015\u2212]/g;
  const plain = s => String(s == null ? '' : s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/['\u2018\u2019`\u00b4]/g, '');
  const cut = s => s.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  /* "Wi-Fi" is found by wifi, by wi-fi and by fi. */
  const wordsOf = s => { const p = plain(s); return [...new Set([...cut(p.replace(DASHES, '')), ...cut(p.replace(DASHES, ' '))])]; };
  const flat = s => cut(plain(s).replace(DASHES, '')).join(' ');
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

  /* ---- what can be found ------------------------------------------------ */
  /* One answer: its group, its name, the line that says why it is there, where
     it goes. names: what else it is called here. old: what it used to be
     called. more: what else its words may be found in. */
  const GROUPS = { pages: 'Pages', rooms: 'Rooms', things: 'Things', scenes: 'Scenes', settings: 'Settings' };
  function entry(e) {
    const names = [e.name, ...(e.names || [])], old = (e.old || []).filter(o => !names.some(n => flat(n) === flat(o)));
    e.flats = names.map(flat);
    e.olds = old.map(o => [flat(o), o]);
    e.words = [...new Set([...names, ...old, e.more || ''].flatMap(wordsOf))];
    return e;
  }

  const cfg = () => root.INDIGO_CONFIG || {};
  const isGuest = () => !!cfg().guestToken;
  const paired = () => !!(cfg().apiKey || cfg().guestToken);
  const offered = href => Nav.sections().some(s => s.pages.some(p => p.href === href));

  /* Every page of this install, by the names it has and those it had. An
     address that only sends you on is found by its own name too. */
  function pageEntries() {
    const all = [...Nav.sections().flatMap(s => s.pages.map(p => ({ p, icon: s.icon }))), { p: Object.assign({ alone: Nav.EVERY.name }, Nav.EVERY), icon: 'clipboard' }];
    const called = new Set(all.flatMap(({ p }) => [p.alone, p.name, ...(p.old || [])]).map(flat));
    const moved = {};
    Object.keys(Nav.MOVED).forEach(from => {
      const name = cap(from.replace(/\.html$/, '').replace(/-/g, ' '));
      if (!called.has(flat(name))) (moved[Nav.MOVED[from]] = moved[Nav.MOVED[from]] || []).push(name);
    });
    return all.map(({ p, icon }) => entry({ group: 'pages', name: p.alone, names: [p.name], old: [...(p.old || []), ...(moved[p.href] || [])],
                                            line: p.purpose, more: p.purpose, href: p.href, icon }));
  }

  /* The parts of Settings and the rows of This screen, by name only: no value is
     read. settings-form.js has the first list, and is a hundred times as long;
     tests/test_find.mjs holds the two together. */
  const PARTS = [
    { hash: 'favourites', name: 'Favourites' },
    { hash: 'picture', name: 'Picture at the top', more: 'Home camera' },
    { hash: 'links', name: 'Your links' },
    { hash: 'name', name: 'Name of the house' },
    { hash: 'rooms', name: 'Rooms', more: 'folders doors appliances' },
    { hash: 'scenes', name: 'Scenes', more: 'hide' },
    { hash: 'cameras', name: 'Cameras' },
    { hash: 'stay-on', name: 'Must stay on' },
    { hash: 'runs-above', name: 'What counts as running', more: 'watts' },
    { hash: 'fed-by', name: 'Meters fed by other meters' },
    { hash: 'sensors', name: 'Heating and sensors', more: 'temperature' },
    { hash: 'money', name: 'What the system cost', more: 'solar battery payback' },
    { hash: 'device-names-part', name: 'Whose device is this?', more: 'names' },
    { hash: 'guests', name: 'Guests' },
    { hash: 'pin', name: 'PIN', more: 'code' },
    { hash: 'experts', name: 'All the settings as text', more: 'experts JSON' }
  ];
  const SCREEN = [
    { name: 'Look', more: 'glass current' },
    { name: 'Text size', more: 'larger letters' },
    { name: 'Wall panel', more: 'night clock tablet' },
    { name: 'Open this device on', more: 'start page' },
    { name: 'Pictures instead of live video', more: 'still camera', only: () => Nav.sections().some(s => s.key === 'cameras') },
    { name: 'Whose device is this?', more: 'name', only: () => !!(root.DashDevice && root.DashDevice.on()) },
    { name: 'Sign-in', more: 'reset connection key pair' },
    { name: 'Dashboards version' }
  ];
  function settingEntries() {
    if (!paired()) return [];
    const one = (r, line, href) => entry({ group: 'settings', name: r.name, more: r.more, line, href, icon: 'gear' });
    return [...(offered('settings.html') ? PARTS.map(r => one(r, 'Settings', 'settings.html#' + r.hash)) : []),
            ...SCREEN.filter(r => !r.only || r.only()).map(r => one(r, 'This screen', 'menu.html#screen'))];
  }

  function cameraEntries() {
    const c = root.CAMERA_CONFIG || {};
    if (!offered('cameras.html')) return [];
    return (c.hosts || []).map(host => entry({ group: 'things', name: (c.names || {})[host] || host, line: 'Camera', more: 'camera',
                                               href: 'cameras.html?camera=' + encodeURIComponent(host), icon: 'camera' }));
  }

  /* A device's name without the address that some plugins put in it. */
  const nameOf = d => String(d.name || '').replace(/\s*\b\d{1,3}(\.\d{1,3}){3}\b/g, '').trim() || String(d.name || '');
  const ICONS = { light: 'bulb', fan: 'fan', fire: 'flame', radiator: 'thermo', thermostat: 'thermo', window: 'window', door: 'door', lock: 'lock',
                  TV: 'film', sound: 'film', plug: 'plug', 'switch': 'plug', sensor: 'walk', appliance: 'laundry', purifier: 'purifier' };
  function kindOf(key, x) {
    switch (x.draw) {
      case 'lamp': return x.fan ? 'fan' : 'light';
      case 'radiator': return root.DashTile.zone.valve(x.d) ? 'radiator' : 'thermostat';
      case 'opening': return x.what;
      case 'lock': return 'lock';
      case 'door': return 'door';
      case 'sensor': return 'sensor';
      default: return { fire: 'fire', tv: x.sound ? 'sound' : 'TV', appliances: 'appliance', air: 'purifier' }[key] || (x.other ? 'switch' : 'plug');
    }
  }

  /* The rooms, and every thing that has a row on a page. none: the names of
     those that have not. devices: the page's list; file: rooms.json, or null
     when it could not be read, and then nothing is given a room. choice: which
     locks Night check counts, as chosen there; without one it counts them all. */
  function houseEntries(devices, file, now, choice) {
    const out = [], none = [], seen = new Set();
    const p = root.NightCheckView.pick(devices, choice || null), nightly = new Set([...p.openings, ...p.locks, ...p.garages].map(d => Number(d.id)));
    const add = (d, kind, room, href, o) => {
      seen.add(Number(d.id));
      const name = (o && o.name) || nameOf(d);
      out.push(entry({ group: 'things', name, names: [d.name, ...((o && o.names) || [])], line: room ? room + ', ' + kind : cap(kind), more: room,
                       href, icon: (o && o.icon) || ICONS[kind] || 'plug' }));
    };
    (file ? root.RoomView.names(file) : []).forEach(room => {
      const page = 'room.html?room=' + encodeURIComponent(room);
      out.push(entry({ group: 'rooms', name: room, line: 'Room', href: page, icon: 'lounge' }));
      const r = root.RoomView.read(room, file.rooms[room], devices, { now, notRoomTemp: cfg().notRoomTemp });
      r.groups.forEach(g => g.items.forEach(x => {
        if (!x.d || seen.has(Number(x.d.id))) return;                // a camera, or a door that no device answers for
        const kind = kindOf(g.key, x), zone = x.draw === 'radiator' && cfg().heatingControls === true;
        add(x.d, kind, room, zone ? 'heating.html?zone=' + Number(x.d.id) : page + '#d-' + Number(x.d.id),
            { name: x.draw === 'door' ? x.name : '', names: [x.name], icon: kind === 'sensor' ? (x.gauge ? 'thermo' : x.wet ? 'drop' : '') : '' });
      }));
    });
    if (offered('wifi.html')) devices.filter(d => d && d.deviceTypeId === 'unifiAP').forEach(d => add(d, 'access point', '', 'wifi-ap.html?id=' + Number(d.id), { icon: 'wifi' }));
    root.WhatsOnView.read(devices, file || {}, now).forEach(t => {
      if (seen.has(t.id)) return;
      if (!t.lock) add(t.d, t.fire ? 'fire' : t.light ? 'light' : 'switch', t.room, 'active.html#d-' + t.id);
      else if (offered('nightcheck.html') && nightly.has(t.id)) add(t.d, 'lock', t.room, 'nightcheck.html#d-' + t.id);
    });
    devices.forEach(d => { if (d && !seen.has(Number(d.id))) none.push({ name: nameOf(d), words: wordsOf(d.name) }); });
    return { out, none };
  }

  function sceneEntries(answer) {
    return ((answer && answer.folders) || []).flatMap(f => (f.scenes || []).map(s => entry({
      group: 'scenes', name: String(s.name), line: f.folder && f.name ? f.name + ', scene' : 'Scene', more: f.folder ? f.name : '',
      href: 'scenes.html#a-' + Number(s.id), icon: 'sparkle' })));
  }

  /* ---- what answers ----------------------------------------------------- */
  /* "bathroom lights" is the Bathroom Light too: the whole of a word, less what makes it more than one. */
  const oneOf = w => (w.length < 4 || !w.endsWith('s') ? [] : [w.slice(0, -1), w.replace(/(s|x|ch|sh)es$/, '$1'), w.replace(/ies$/, 'y')]);
  const hits = (typed, words) => typed.every(w => { const ones = oneOf(w); return words.some(x => x.startsWith(w) || ones.includes(x)); });
  /* 0 the whole name, 1 a whole old name, 2 a name that begins so, 3 an old one, 4 the rest; -1 no answer. */
  function rank(e, typed, whole) {
    if (!hits(typed, e.words)) return -1;
    if (e.flats.includes(whole)) return 0;
    if (e.olds.some(o => o[0] === whole)) return 1;
    if (e.flats.some(n => n.startsWith(whole))) return 2;
    return e.olds.some(o => o[0].startsWith(whole)) ? 3 : 4;
  }
  /* [{key, title, all}] in the order to show. A group whose best answer begins
     with what was typed goes before one whose does not. */
  function search(entries, text) {
    const whole = flat(text), typed = cut(whole), found = {};
    if (!typed.length) return [];
    entries.forEach(e => {
      const n = rank(e, typed, whole);
      if (n < 0) return;
      const was = (n === 1 || n === 3) && e.olds.find(o => (n === 1 ? o[0] === whole : o[0].startsWith(whole)));
      (found[e.group] = found[e.group] || []).push({ n, e, line: was ? 'Used to be ' + was[1] : e.line });
    });
    return Object.keys(GROUPS).filter(k => found[k]).map(key => ({ key, title: GROUPS[key],
      all: found[key].sort((a, b) => a.n - b.n || a.e.name.length - b.e.name.length || a.e.name.localeCompare(b.e.name, undefined, { numeric: true })) }))
      .map((g, i) => [g, (g.all[0].n < 4 ? 0 : 10) + i]).sort((a, b) => a[1] - b[1]).map(x => x[0]);
  }

  /* ---- asking the house ------------------------------------------------- */
  /* What works out the rows, in this order; most pages have most of them. */
  /* global IndigoAPI */
  const FILES = [
    ['dashboards-gate.js', () => !!root.DashGate], ['dashboard.js', () => typeof IndigoAPI !== 'undefined'],
    ['dashboards-action.js', () => !!root.DashAction], ['dashboards-controls.js', () => !!root.DashTile],
    ['nightcheck-view.js', () => !!root.NightCheckView], ['floorplan-view.js', () => !!root.FloorPlanView],
    ['levoit-view.js', () => !!root.LevoitView], ['room-view.js', () => !!root.RoomView], ['whatson-view.js', () => !!root.WhatsOnView]
  ];
  function fetchFile(src) {
    return new Promise((good, bad) => {
      const s = doc.createElement('script');
      s.setAttribute('onerror', 'void 0');         // what became of it is said here, not by the frame
      s.addEventListener('load', good);
      s.addEventListener('error', () => bad(new Error('no ' + src)));
      s.async = false;
      s.src = src;
      doc.body.appendChild(s);
    });
  }
  async function fetchRooms() {
    const r = await root.fetch('rooms.json?t=' + Date.now(), { cache: 'no-store', signal: root.DashUI.giveUp(8000) });
    if (r.status === 404) return { rooms: {} };
    if (!r.ok) throw new Error('rooms.json ' + r.status);
    return r.json();
  }

  const house = { state: '', at: 0, out: [], none: [], scenes: [], why: '', part: '' };      // state: '' | asking | there | refused
  async function ask() {
    if (house.state === 'asking') return;
    house.state = 'asking';
    paint(true);
    try {
      await Promise.all(FILES.filter(f => !f[1]()).map(f => fetchFile(f[0])));
      // A plugin that has stopped is asked nothing: a request then holds the whole web server up.
      if (await root.DashGate.check() === 'down') throw new Error('stopped');
      const wants = offered('scenes.html');           // not to a guest
      let noRooms = false, noScenes = false;
      const got = await Promise.all([new IndigoAPI().getDevices(),
        fetchRooms().catch(() => { noRooms = true; return null; }),
        wants ? root.DashUI.message('scenes', {}).catch(() => { noScenes = true; return null; }) : null]);
      const readAt = got[0].readAt || Date.now();
      let read = houseEntries(got[0], got[1], readAt);
      // A lock in no room has its row on Night check, unless it was left out of what is counted there.
      if (read.out.some(e => /^nightcheck\.html/.test(e.href))) {
        const r = await root.DashUI.message('nightCheck', {}).catch(() => null);
        if (r && r.ok && r.setup) read = houseEntries(got[0], got[1], readAt, r.setup);
      }
      Object.assign(house, { state: 'there', at: Date.now(), out: read.out, none: isGuest() ? [] : read.none, scenes: sceneEntries(got[2]), why: '',
                             part: noRooms ? 'The rooms could not be read, so some things are not listed.' : noScenes ? 'The scenes could not be read, so they are not listed.' : '' });
    } catch (e) {
      house.state = house.at ? 'there' : 'refused';                 // a list ten minutes old still leads to the right place
      const why = root.DashUI.whyWords(e);
      house.why = why === 'the house did not answer' ? 'The house did not answer, so only pages and settings are listed.' : cap(why) + ', so only pages and settings are listed.';
    }
    paint(true);
  }

  /* ---- the box ---------------------------------------------------------- */
  let box = null, input, list, say, again, status, sayTimer = 0;
  let options = [], marked = -1, only = '', from = null, going = false;

  const el = (tag, cls, text) => { const e = doc.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const attrs = (e, o) => { Object.keys(o).forEach(k => e.setAttribute(k, o[k])); return e; };
  function icon(name) {
    const t = el('span');
    t.innerHTML = root.DashIcons ? root.DashIcons.svg(name) : '';
    return t.firstElementChild || t;
  }

  function open(back) {
    if (box) return;
    const was = doc.activeElement;
    from = back || (was && was !== doc.body ? was : null);
    going = false;
    only = '';
    build();
    doc.body.appendChild(box);
    box.showModal();
    input.focus();
    fit();
    paint();
    if (paired() && (house.state !== 'there' || Date.now() - house.at > AGAIN_MS)) ask();
  }
  function close() { if (box && box.open) box.close(); }

  function build() {
    box = attrs(el('dialog', 'd-page'), { id: 'dash-find', 'aria-label': 'Find' });
    const top = el('div', 'dn-find-top'), field = el('div', 'd-field'), shut = el('button', 'd-btn', 'Close');
    input = attrs(el('input'), { id: 'find-text', type: 'search', role: 'combobox', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false',
                                 enterkeyhint: 'go', 'aria-autocomplete': 'list', 'aria-controls': 'find-list', 'aria-expanded': 'false' });
    field.appendChild(attrs(el('label', '', LABEL), { 'for': 'find-text' }));
    field.appendChild(input);
    shut.type = 'button';
    top.appendChild(field);
    top.appendChild(shut);
    const body = el('div', 'dn-find-body');
    say = attrs(el('p', 'd-dim'), { id: 'find-say' });
    list = attrs(el('div'), { id: 'find-list', role: 'listbox', 'aria-label': 'What was found' });
    again = el('div', 'dn-find-again');
    status = attrs(el('p', 'sr-only'), { role: 'status' });
    [say, list, again].forEach(e => body.appendChild(e));
    [top, body, status].forEach(e => box.appendChild(e));

    shut.addEventListener('click', close);
    input.addEventListener('input', () => { only = ''; marked = -1; paint(); });
    box.addEventListener('keydown', keys);
    list.addEventListener('click', press);
    // Beside the box: a press that began there, so that a word selected with the mouse shuts nothing.
    let beside = false;
    box.addEventListener('pointerdown', e => { beside = e.target === box; });
    box.addEventListener('click', e => { if (beside && e.target === box) close(); });
    box.addEventListener('close', closed);
    if (root.visualViewport) root.visualViewport.addEventListener('resize', fit);
  }
  /* A phone's keyboard takes half the screen: the box ends above it. */
  function fit() { if (box && root.visualViewport) box.style.setProperty('--find-h', Math.round(root.visualViewport.height) + 'px'); }

  function closed() {
    if (root.visualViewport) root.visualViewport.removeEventListener('resize', fit);
    clearTimeout(sayTimer);
    box.remove();
    box = null;
    options = [];
    marked = -1;
    if (going || !from) return;                      // the page it goes to says where the keyboard is
    const there = e => e && e.isConnected !== false && (!e.getClientRects || e.getClientRects().length);
    const to = [from, doc.querySelector('.dn-more'), doc.querySelector('.dn-find')].find(there);
    if (to) to.focus({ preventScroll: true });
  }

  function keys(e) {
    if (e.isComposing) return;
    const way = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (e.key === 'Escape') { e.preventDefault(); close(); }           // before a search box takes it to empty itself
    else if (way && options.length) {
      e.preventDefault();
      input.focus();
      mark(marked < 0 ? (way > 0 ? 0 : options.length - 1) : (marked + way + options.length) % options.length, true);
    } else if (e.key === 'Enter' && e.target === input) {
      e.preventDefault();
      if (options[marked]) options[marked].dispatchEvent(new root.MouseEvent('click', { bubbles: true, cancelable: true, metaKey: e.metaKey, ctrlKey: e.ctrlKey }));
    }
  }
  function press(e) {
    const row = e.target.closest('[role="option"]');
    if (!row) return;
    const group = row.getAttribute('data-all');
    if (group) {
      only = group;
      marked = 0;
      paint();
      input.focus();
      return;
    }
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;     // another tab or window: the box stays
    going = true;
    // The same address again is no change of address: the row is looked for all the same.
    const same = row.href === root.location.href;
    close();
    if (same && root.DashUI.arrive) root.DashUI.arrive();
  }
  function mark(n, seen) {
    if (options[marked]) options[marked].setAttribute('aria-selected', 'false');
    marked = options[n] ? n : -1;
    if (marked < 0) { input.removeAttribute('aria-activedescendant'); return; }
    options[n].setAttribute('aria-selected', 'true');
    input.setAttribute('aria-activedescendant', options[n].id);
    if (seen) options[n].scrollIntoView({ block: 'nearest' });
  }

  function option(tag, ico, name, line) {
    const o = attrs(el(tag, 'dn-hit'), { role: 'option', id: 'find-' + options.length, 'aria-selected': 'false', tabindex: '-1' }), txt = el('span', 'd-txt');
    if (ico) o.appendChild(icon(ico));
    txt.appendChild(el('span', 'd-b', name));
    if (line) txt.appendChild(el('span', 'd-s d-dim', line));
    o.appendChild(txt);
    options.push(o);
    return o;
  }
  function way(e, line) {
    const o = option('a', e.icon, e.name, line);
    o.setAttribute('href', e.href);
    o.appendChild(icon('next'));
    return o;
  }
  function group(key, title, rows, foot) {
    const g = attrs(el('div'), { role: 'group', 'aria-labelledby': 'find-g-' + key });
    g.appendChild(attrs(el('h2', '', title), { id: 'find-g-' + key, role: 'presentation' }));
    rows.forEach(r => g.appendChild(way(r.e, r.line)));
    if (foot) g.appendChild(attrs(option('div', '', foot), { 'data-all': key }));
    return g;
  }

  // The cameras come with the rest of the house: until it has answered, what is said to be listed is what is.
  const entries = () => [...pageEntries(), ...(house.at ? cameraEntries() : []), ...house.out, ...house.scenes, ...settingEntries()];

  /* What is drawn for what is typed. kept: the words are the same and only more
     has come: the marked answer stays the marked one. */
  function paint(kept) {
    if (!box) return;
    const text = input.value.trim(), was = kept && options[marked] && options[marked].getAttribute('href');
    const bare = !flat(text), asking = house.state === 'asking' && !house.at;
    options = [];
    list.textContent = '';
    let words = '', total = 0;
    if (bare) {
      const at = Nav.current(root.location.pathname, root.location.search, root.location.hash), mine = Nav.sections().find(s => s.key === at.section);
      const pages = pageEntries(), of = mine ? mine.pages.map(p => p.href) : Nav.sections().map(s => s.href);
      words = 'Type part of a name.';
      list.appendChild(group('here', mine ? mine.name : 'Pages', of.map(h => pages.find(p => p.href === h)).map(e => ({ e, line: e.line }))));
    } else {
      let found = search(entries(), text);
      total = found.reduce((n, g) => n + g.all.length, 0);
      if (only && found.some(g => g.key === only)) found = found.filter(g => g.key === only);
      const alone = found.length === 1, top = alone ? MANY : SOME;
      found.forEach(g => list.appendChild(group(g.key, g.title, g.all.slice(0, top), !alone && g.all.length > top ? 'All ' + g.all.length + ' ' + g.title.toLowerCase() : '')));
      if (alone && found[0].all.length > MANY) list.appendChild(el('p', 'd-dim dn-find-more', 'The first ' + MANY + ' of ' + found[0].all.length + '. Type more of the name.'));
      if (!found.length && !asking) {
        const typed = cut(flat(text)), here = house.none.filter(d => hits(typed, d.words)).map(d => d.name).sort((a, b) => a.length - b.length);
        // With no list of the house it can speak only for what it has.
        const of = house.at ? 'Nothing here' : settingEntries().length ? 'No page or setting' : 'No page';
        words = !here.length ? of + ' is called \u201c' + text + '\u201d.'
          : '\u201c' + here[0] + '\u201d ' + (here.length === 1 ? 'is in Indigo, but it has no row of its own on a page here.'
            : (here.length === 2 ? 'and one more are' : 'and ' + (here.length - 1) + ' more are') + ' in Indigo, but they have no rows of their own on a page here.');
        list.appendChild(way(Object.assign({ icon: 'clipboard' }, Nav.EVERY), 'Every section and page'));
      }
    }
    say.textContent = words;
    say.hidden = !words;
    input.setAttribute('aria-expanded', String(options.length > 0));
    paintAgain(bare, asking);
    // Nothing is marked in an empty box: Enter alone goes nowhere.
    const n = was ? options.findIndex(o => o.getAttribute('href') === was) : -1;
    mark(n >= 0 ? n : bare ? marked : Math.max(0, marked));
    clearTimeout(sayTimer);
    if (!bare) sayTimer = setTimeout(() => { status.textContent = words || total + ' found'; }, SAY_MS);
  }
  /* What is still to come, or did not. */
  function paintAgain(bare, asking) {
    const failed = house.state === 'refused' ? house.why : house.part;
    const text = !paired() || bare && !failed ? '' : asking ? 'Looking through the things in the house.' : failed;
    again.hidden = !text;
    again.textContent = '';
    if (!text) return;
    again.appendChild(el('p', 'd-dim', text));
    if (asking || house.state === 'asking') return;
    const b = el('button', 'd-btn', 'Try again');
    b.type = 'button';
    b.addEventListener('click', () => { input.focus(); house.part = ''; ask(); });
    again.appendChild(b);
  }

  const API = { open, close, search, entries, houseEntries, PARTS, SCREEN, FILES: FILES.map(f => f[0]), _house: house };
  root.DashFind = API;
})(typeof window !== 'undefined' ? window : globalThis);
