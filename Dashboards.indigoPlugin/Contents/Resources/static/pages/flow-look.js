/*
 * Filename:    flow-look.js
 * Description: Puts Power flow's picture in this plugin's look. The picture is
 *              another author's card (sigenergy-flow-card.js), with a style
 *              sheet of its own inside its own shadow root, where the page's
 *              sheets do not reach. dress() adds one after it, so his card
 *              becomes cards of this page: its colours, sizes, corners and
 *              windows. The photograph, the wires over it and the words on it
 *              keep his colours, which are made for a picture.
 *
 *              No colour, size or corner is set here that is not a name from
 *              dashboards-theme.css. Three of his names for a colour are the
 *              theme's too, with other values, so the page hands the theme's
 *              in as --fl-card, --fl-line and --fl-bar.
 * Author:      CliveS & Claude Opus 5.6
 * Date:        22-12-2026; 24-12-2026 (1.1, the way on from a card and a
 *              window, readings that stand under the picture, old ones)
 * Version:     1.1
 */
(function (root) {
  'use strict';

  var CSS = [
    /* ── his names for a colour, given the theme's ── */
    ':host, :host([day]) {',
    '  font: 400 var(--t-body)/1.45 var(--font-ui);',
    '  --fg: var(--text); --sub: var(--text-2); --heading: var(--text); --muted: var(--text-2); --legend: var(--text-2); --icon: var(--text-2);',
    '  --panel: var(--fl-card); --panel-line: var(--fl-line); --tile: var(--inset); --tile-hover: var(--inset); --tile-sub: var(--text-2);',
    '  --bar-fill: var(--e-battery); --load-bar: var(--trough); --load-fill: var(--text-2); --other-line: var(--line); --other-fill: var(--text-2);',
    '  --dialog: var(--fl-card); --dialog-line: var(--fl-line); --grid: var(--line); --axis: var(--text-2); --cursor: var(--text-2); --dot-edge: var(--fl-card);',
    '  --c-solar: var(--e-solar); --c-battery: var(--e-battery); --c-grid: var(--e-buy); --c-sell: var(--e-sell); --c-home: var(--e-home); --c-ac: var(--c-1); --c-dc: var(--c-2);',
    '  --sk-load: var(--e-home); --sk-evac: var(--c-1); --sk-evdc: var(--c-2);',
    '  --pv0: var(--roof-west); --pv1: var(--roof-east); --pv2: var(--roof-south); --pv3: var(--roof-garage); --pv4: var(--c-1); --pv5: var(--c-2); --pv-third: var(--c-rest);',
    '}',
    ':is(button, [tabindex]):focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }',

    /* ── his one dark card becomes cards of the page ── */
    'ha-card { container-type: inline-size; padding: 0; border: 0; border-radius: 0; background: none; overflow: visible; }',
    '.header { display: none; }',
    '.layout, .sidebar { gap: 12px; }',
    '.layout { grid-template-columns: minmax(0, 1fr) 280px; }',
    '.scene { border-radius: var(--r-card); }',
    '.panel {',
    '  padding: 18px 20px; border-radius: var(--r-card); box-shadow: var(--card-lift);',
    '  -webkit-backdrop-filter: var(--card-blur); backdrop-filter: var(--card-blur);',
    '}',
    '.chartpanel, .statpanel { margin-top: 12px; }',
    '.panel h3 { margin: 0 0 12px; font-size: var(--t-title); line-height: 1.412; }',
    '.charthead { display: block; }',
    '.charthead h3 { margin: 0 0 2px; }',
    '.charthead .muted { display: block; }',
    /* The way on, at the right of a card's name, and at the foot of a window. */
    '.d-more { text-decoration: none; font-size: var(--t-small); }',
    '.d-more .dsh-icon { width: 16px; height: 16px; }',
    '.way { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-content: start; column-gap: 12px; }',
    '.way > * { grid-column: 1 / -1; }',
    '.way > h3 { grid-column: 1; align-self: baseline; }',
    '.way > .d-more { grid-area: 1 / 2; z-index: 1; align-self: baseline; margin: -14px -4px -14px 0; }',
    '.dlg > .d-more { margin: 0; padding: 12px 20px; border-top: 1px solid var(--line); justify-content: flex-start; }',
    '.muted, .legend, .sun-times { color: var(--text-2); font-size: var(--t-small); line-height: 1.45; }',

    /* ── the words on the photograph ── */
    '.node strong { font-size: var(--t-title); font-weight: 600; }',
    '.node small { font-size: var(--t-small); font-weight: 400; letter-spacing: normal; }',
    '.node em { font-size: var(--t-caption); font-weight: 400; }',
    '.node :is(button, [tabindex]):focus-visible, .node[tabindex]:focus-visible { outline-color: var(--picture-text); }',
    '.node .go { margin-left: 6px; }',
    /* A shade between the photograph and its words, as over any picture here: by day the drive and the sky are bright, by night the lit wall is. */
    '.scene::after {',
    '  content: ""; position: absolute; inset: 0; z-index: 1; pointer-events: none;',
    '  background: linear-gradient(to bottom, var(--picture-shade), transparent 34%), linear-gradient(to top, var(--picture-shade) 16%, transparent 46%);',
    '}',
    '.dash-tap { cursor: pointer; }',
    /* An old reading: the lines stay, and no light runs along them. */
    ':host([old]) .flow :is(.glow, .comet) { display: none; }',

    /* ── readings too large for the picture stand under it, in the page's own colours ── */
    '.bare::after, .bare .leader { display: none; }',
    '.apart { grid-column: 1 / -1; }',
    '.apart .node { position: static; padding: 8px 0; border-top: 1px solid var(--line); color: var(--text); text-shadow: none; white-space: normal; }',
    '.apart .node:first-child { padding-top: 0; border-top: 0; }',
    '.apart .node, .apart .node > button { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: baseline; column-gap: 12px; }',
    '.apart .node > button { grid-column: 1 / -1; margin: 0; padding: 0; }',
    '.apart .node small { grid-area: 1 / 1; margin: 0; color: var(--text-2); font-size: var(--t-body); }',
    '.apart .node strong { grid-area: 1 / 2; white-space: nowrap; }',
    '.apart .node em { grid-column: 1 / -1; margin: 0; color: var(--text-2); font-size: var(--t-small); text-align: right; }',
    '.apart .node :is(button, [tabindex]):focus-visible, .apart .node[tabindex]:focus-visible { outline-color: var(--accent); }',
    '.apart .weather button { display: flex; align-items: center; gap: 8px; }',
    '.apart .weather svg { width: 40px; height: 40px; }',

    /* ── a chevron: the way on, and a step back or forward; and the shared icons' own rule, which stays outside ── */
    '.dsh-icon { fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }',
    '.go {',
    '  display: inline-block; flex: none; width: 6px; height: 6px; margin: 0 2px 0 8px; vertical-align: 1px;',
    '  border: solid currentColor; border-width: 1.5px 1.5px 0 0; transform: rotate(45deg);',
    '}',
    '.go.back { transform: rotate(-135deg); }',

    /* ── today's figures, and the battery's level ── */
    '.stats { display: block; }',
    '.stat { flex: 1 1 auto; display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 7px 0; border-top: 1px solid var(--line); border-radius: 0; background: none; cursor: default; }',
    '.stat:hover { background: none; }',
    '.stat:first-child { padding-top: 0; border-top: 0; }',
    '.stat small { font-size: var(--t-body); }',
    '.stat b { margin: 0; font-size: var(--t-body); font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; }',
    '#dayDischarge { padding-bottom: 0; }',
    /* The card after it leads with the same figure. */
    '#socStat { display: none; }',
    '#socLevel { cursor: default; filter: none; }',
    '#socLevel strong { font-size: var(--t-figure); font-weight: 600; line-height: 1.2; font-variant-numeric: tabular-nums; }',
    '.socbar { height: 6px; margin: 8px 0 0; border-radius: 3px; background: var(--trough); }',
    '#capacity { display: inline-flex; align-items: center; width: auto; min-height: 32px; margin: 4px 0 -8px; color: var(--accent-text); filter: none; }',

    /* ── the chart of the day ── */
    '.legend { display: flex; flex-wrap: wrap; gap: 4px 14px; margin: 10px 0 8px; }',
    '.legend span { display: inline-flex; align-items: center; margin: 0; }',
    '.dot { flex: none; width: 10px; height: 10px; margin: 0 6px 0 0; border-radius: 3px; }',
    '.dot, .socbar, .socfill { forced-color-adjust: none; }',
    '.dash { flex: none; width: 14px; margin: 0 6px 0 0; border-top: 2px dashed var(--text-2); }',
    '.chart-wrap text { font-variant-numeric: tabular-nums; }',
    '.sun-times { margin: 6px 0 0; padding: 0; border-radius: 0; background: none; }',
    '.tip {',
    '  padding: 8px 12px; border: 1px solid var(--fl-line); border-radius: var(--r-control); box-shadow: var(--lift-menu);',
    '  background: linear-gradient(var(--fl-bar), var(--fl-bar)), var(--page); font-size: var(--t-small);',
    '}',
    '.tip b { font-size: var(--t-small); font-weight: 600; }',
    '.tip div { gap: 0; }',
    '.tip em { margin-left: 4px; }',

    /* ── where the energy went ── */
    '.statbar { gap: 8px; margin: 12px 0; }',
    '.d-choice { flex-wrap: wrap; box-sizing: border-box; max-width: 100%; }',
    '.d-choice button { flex: 1 1 auto; margin: 0; border: 0; background: none; color: var(--text); font: inherit; white-space: nowrap; cursor: pointer; }',
    '.statnav { flex: 0 1 260px; flex-wrap: nowrap; }',
    '.statnav > span { flex: 1 1 auto; min-width: 0; font-size: var(--t-body); }',
    '.statnav button { flex: none; display: grid; place-items: center; width: 44px; height: auto; padding: 0; color: var(--text-2); }',
    '.statnav button:not([disabled]):hover { background: var(--trough); }',
    '.statnav .go { width: 8px; height: 8px; min-width: 0; margin: 0 4px 0 0; }',
    '.statnav .go.back { margin: 0 0 0 4px; }',
    '#statChart { overflow: visible; font-variant-numeric: tabular-nums; }',
    '.sktext { fill: var(--text); }',
    '.skbox { fill-opacity: .2; }',
    '.skpct { fill: var(--text); font-size: var(--t-caption); }',
    '.skn.dim { opacity: 1; }',
    '.skn.dim .skbox { fill-opacity: .06; }',
    '.skn:focus-visible rect.skbox { stroke: var(--accent); }',
    '.statcards { gap: 8px; }',
    '.statcard { padding: 10px 12px; border-radius: var(--r-control); }',
    '.statcard b { font-size: var(--t-title); font-weight: 600; font-variant-numeric: tabular-nums; }',
    '.statcard span { font-size: var(--t-small); line-height: 1.35; }',
    '.statsum { margin: 12px 0 8px; padding: 12px; border: 0; border-radius: var(--r-control); background: var(--inset); }',
    '.statsum b { font-size: var(--t-figure); font-weight: 600; font-variant-numeric: tabular-nums; }',
    '.statsum :is(small, div) { font-size: var(--t-small); }',

    /* ── his four windows, as every other window here ── */
    'dialog {',
    '  width: min(460px, calc(100vw - 32px)); max-height: calc(100vh - 32px); border-radius: var(--r-card); box-shadow: var(--lift-dialog);',
    '  -webkit-backdrop-filter: var(--card-blur); backdrop-filter: var(--card-blur); font-family: var(--font-ui); overscroll-behavior: contain;',
    '}',
    '@supports (max-height: 100dvh) { dialog { max-height: calc(100dvh - 32px); } }',
    'dialog::backdrop { background: var(--scrim); }',
    '.dlg { gap: 0; padding: 0; }',
    '.dlg-head {',
    '  position: sticky; top: 0; z-index: 4; gap: 12px; padding: 8px 8px 8px 20px; border-bottom: 1px solid var(--line);',
    '  background: linear-gradient(var(--fl-bar), var(--fl-bar)), var(--page);',
    '}',
    '.dlg-head h2 { font-size: var(--t-title); }',
    '.dlg-head button { flex: none; display: grid; place-items: center; width: 44px; height: 44px; padding: 0; border-radius: var(--r-control); font-size: var(--t-title); }',
    '.dlg-head button:hover { background: var(--inset); }',
    '.dlg .panel { padding: 16px 20px; border: 0; border-radius: 0; background: none; box-shadow: none; -webkit-backdrop-filter: none; backdrop-filter: none; }',
    '.dlg .panel + .panel { border-top: 1px solid var(--line); }',
    '.dlg .panel h3 { font-size: var(--t-body); }',
    '.home-total { align-items: center; color: var(--text-2); font-size: var(--t-body); }',
    '.home-total b { font-size: var(--t-figure); font-weight: 600; line-height: 1.2; font-variant-numeric: tabular-nums; }',
    '.pv-table { border-spacing: 0; font-size: var(--t-small); }',
    '.pv-table :is(th, td) { padding: 9px 0 9px 8px; border-bottom: 1px solid var(--line); border-radius: 0; background: none; text-align: right; vertical-align: baseline; }',
    '.pv-table thead th { font-size: var(--t-caption); font-weight: 400; vertical-align: bottom; }',
    '.pv-table th[scope=row] { padding-left: 0; font-size: var(--t-small); white-space: normal; }',
    '.pv-table th[scope=row] .dot { display: inline-block; vertical-align: -1px; }',
    '.pv-table tfoot :is(th, td) { font-weight: 600; }',
    '.pv-table tfoot tr:last-child :is(th, td) { border-bottom: 0; }',
    /* Nothing here knows what each set has ever made, so his last column holds only dashes. */
    '.pv-table tr > :nth-child(6) { display: none; }',
    '.loads { gap: 0; }',
    '.load, .load.other { gap: 4px 12px; padding: 10px 0; border: 0; border-bottom: 1px solid var(--line); border-radius: 0; background: none; font-size: var(--t-body); cursor: default; }',
    '.load:first-child { padding-top: 0; }',
    '.load:last-child { padding-bottom: 0; border-bottom: 0; }',
    '.load .name span { overflow: visible; white-space: normal; overflow-wrap: anywhere; }',
    '.load .pct { font-size: var(--t-small); }',

    /* ── the figures beside the picture where there is room, or under it. In letters, not in pixels: large ones need the room too ── */
    /* Beside it the two cards end where it ends: the day's rows share the room that is over (_fitScene measures them without it). */
    '@container (min-width: 58.01em) { .sidebar .panel:first-child, .stats { flex: 1 1 auto; display: flex; flex-direction: column; } .stat { max-height: 4em; } }',
    '@container (max-width: 58em) {',
    '  .layout { grid-template-columns: minmax(0, 1fr); }',
    '  .sidebar { flex-direction: row; }',
    '  .sidebar .panel { flex: 1 1 0; }',
    '}',
    '@container (max-width: 36em) { .sidebar { flex-direction: column; } }',
    '@container (max-width: 17em) { .way { grid-template-columns: minmax(0, 1fr); } .way > .d-more { grid-area: auto; justify-content: flex-start; margin: -6px 0; } }',

    /* ── a phone, and a finger ── */
    '@media (max-width: 699px) {',
    '  .panel { padding: 14px 16px; }',
    '  .statnav, .statbar .d-choice { flex: 1 1 100%; }',
    '  .d-choice button { padding: 0 6px; }',
    '}',
    '@media (max-width: 360px) {',
    '  .d-choice button { padding: 0 4px; }',
    '  .node small { font-size: var(--t-caption); }',
    '}',
    '@media (pointer: coarse), (max-width: 699px) {',
    '  #capacity { min-height: 44px; margin-bottom: -10px; }',
    '  .node > button { padding: 6px 0; margin: -6px 0; }',
    '}'
  ].join('\n');

  /* The one way to choose a view: his list of lengths (Day, Week and so on)
     drawn as the pages' own chooser. A press sets his list and tells it so,
     and what it does then is his. */
  function chooser(select) {
    var doc = select.ownerDocument, box = doc.createElement('div'), buttons = [];
    function show() {
      buttons.forEach(function (b) { b.setAttribute('aria-pressed', String(b.value === select.value)); });
    }
    box.className = 'd-choice';
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', select.getAttribute('aria-label') || '');
    Array.prototype.forEach.call(select.options, function (o) {
      var b = doc.createElement('button');
      b.type = 'button';
      b.value = o.value;
      b.textContent = o.textContent;
      b.addEventListener('click', function () {
        if (select.value === o.value) return;
        select.value = o.value;
        select.dispatchEvent(new root.Event('change'));
        show();
      });
      buttons.push(b);
      box.appendChild(b);
    });
    select.hidden = true;
    select.parentNode.insertBefore(box, select.nextSibling);
    show();
    return box;
  }

  /* The pages that say more, by where the way to each stands: at the right of a
     card's name, or at the foot of a window. */
  var WAYS = [
    ['.sidebar .panel + .panel', 'battery.html', 'Battery health'],
    ['.chartpanel > .charthead', 'plan.html', 'Battery plan'],
    ['.statpanel > .charthead', 'energy-history.html', 'Energy history'],
    ['#pvDialog > .dlg', 'solar.html', 'Solar'],
    ['#homeDialog > .dlg', 'plugs.html', 'Plugs']
  ];
  function wayOn(doc, href, text) {
    var a = doc.createElement('a');
    a.className = 'd-more';
    a.href = href;
    a.textContent = text;
    a.insertAdjacentHTML('beforeend', root.DashIcons ? root.DashIcons.svg('next', 16) : '');
    return a;
  }

  /* After each setConfig, which builds the card's insides again. The shared
     blocks go in first, for the chooser and the ways on: nothing else in them
     is in his card. */
  function dress(shadow) {
    if (!shadow || shadow.getElementById('flow-look')) return;
    var doc = shadow.ownerDocument, blocks = doc.createElement('link'), sheet = doc.createElement('style');
    blocks.rel = 'stylesheet';
    blocks.href = 'dashboards-blocks.css';
    sheet.id = 'flow-look';
    sheet.textContent = CSS;
    shadow.appendChild(blocks);
    shadow.appendChild(sheet);
    var range = shadow.getElementById('statRange'), nav = shadow.querySelector('.statnav');
    if (range) chooser(range);
    if (nav) nav.classList.add('d-choice');
    WAYS.forEach(function (w) {
      var at = shadow.querySelector(w[0]), name = at && at.querySelector('h3');
      if (!at) return;
      if (at.className === 'dlg') return at.appendChild(wayOn(doc, w[1], w[2]));
      at.classList.add('way');
      at.insertBefore(wayOn(doc, w[1], w[2]), name.nextSibling);
    });
  }

  root.FlowLook = { css: CSS, dress: dress, _t: { chooser: chooser } };
})(typeof window !== 'undefined' ? window : globalThis);
