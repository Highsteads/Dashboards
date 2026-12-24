/* Filename:    power-picture.js
 * Description: The power now (3.112.0): four round marks, the sun and the grid on
 *              the left, the house and the battery on the right, each with its
 *              name, its figure and a word, and a line between two of them while
 *              one gives to the other.
 *
 *                PowerPicture.draw(box, power, { still })
 *              power  EnergyView.power(src, nowMs); null until something has been
 *                     read: the picture then stands empty, at its full size
 *              still  the readings are old: the lines stay and nothing runs
 *
 *              - A line has the colour of the mark that gives. The tip at its end
 *                says which way, also on paper and with Reduce Motion; its dots
 *                run only while somebody can see them. No line has a figure of
 *                its own: the marks have theirs.
 *              - A mark that this house has not got is left out, and the other
 *                one on its side stands in the middle.
 *              - A screen reader meets one picture that says one sentence.
 *              - The words are HTML, so they grow with the reader's own text. The
 *                lines are SVG laid under them in real pixels, drawn again when
 *                the box or the text changes size: nothing is ever scaled.
 * Author:      CliveS & Claude Opus 5.6
 * Date:        24-12-2026
 * Version:     1.0
 */
(function (root) {
  'use strict';

  var doc = root.document;
  var LEFT = ['sun', 'grid'], ICONS = { sun: 'sun', grid: 'pylon', house: 'house', battery: 'battery' };
  var EMPTY = [['sun', 'Sun'], ['grid', 'Grid'], ['house', 'House'], ['battery', 'Battery']].map(function (m) { return { key: m[0], name: m[1] }; });
  var STEP = 11, GAP = 3, TIP = 9;      // px between two lines at a mark, from the ring to a line, and a tip's length
  var r1 = function (v) { return Math.round(v * 10) / 10; };

  /* The lines, as paths. `at` holds where each ring stands, {x, y, r}, and `mid`
     is halfway between the two sides. Two lines at one mark leave it side by
     side, in the order in which they part, so that they never cross or lie on
     each other: from the top, the one that turns back up to the mark above it,
     those that go across by the height they go to, and the one that turns down.
       [{from, to, line, tip}] */
  function lines(flows, at, mid) {
    var ends = {}, side = function (k) { return at[k].x < mid ? 1 : -1; };
    var known = flows.filter(function (f) { return at[f.from] && at[f.to]; });
    var leaves = function (k, other, i) {
      var turns = side(k) === side(other), below = at[other].y > at[k].y;
      (ends[k] = ends[k] || []).push({ i: i, goes: !turns ? at[other].y : below ? Infinity : -Infinity });
    };
    known.forEach(function (f, i) { leaves(f.from, f.to, i); leaves(f.to, f.from, i); });
    Object.keys(ends).forEach(function (k) { ends[k].sort(function (a, b) { return a.goes < b.goes ? -1 : 1; }); });
    var end = function (k, i) {
      var n = ends[k].map(function (e) { return e.i; }).indexOf(i), off = (n - (ends[k].length - 1) / 2) * STEP;
      return { x: at[k].x + side(k) * (Math.sqrt(Math.max(0, at[k].r * at[k].r - off * off)) + GAP), y: at[k].y + off };
    };
    return known.map(function (f, i) {
      var a = end(f.from, i), b = end(f.to, i), back = side(f.to) * TIP, x = [a.x, mid, mid, b.x + back].map(r1), y = [a.y, b.y].map(r1);
      return { from: f.from, to: f.to, line: 'M' + x[0] + ' ' + y[0] + 'C' + x[1] + ' ' + y[0] + ' ' + x[2] + ' ' + y[1] + ' ' + x[3] + ' ' + y[1],
               tip: 'M' + r1(b.x) + ' ' + y[1] + 'l' + back + ' -5.5v11z' };
    });
  }

  /* The figure's own box, made once: its two observers live as long as it does. */
  function make(box) {
    box.innerHTML = '<div class="pp" role="img"><div class="pp-lines"></div><div class="pp-marks"></div></div>';
    var c = { el: box.firstChild, flows: [], away: false };
    c.lines = c.el.querySelector('.pp-lines');
    c.marks = c.el.querySelector('.pp-marks');
    // In the next frame: to Safari an observer that changes what it watches is an error.
    if (root.ResizeObserver) new root.ResizeObserver(function () { root.requestAnimationFrame(function () { place(c); }); }).observe(c.el);
    if (root.IntersectionObserver) new root.IntersectionObserver(function (seen) { c.away = !seen[seen.length - 1].isIntersecting; rest(c); }).observe(c.el);
    doc.addEventListener('visibilitychange', function () { rest(c); });
    return c;
  }
  function rest(c) { c.el.classList.toggle('pp-still', !!(c.still || c.away || doc.hidden)); }

  function place(c) {
    var box = c.el.getBoundingClientRect(), at = {}, x = { left: 0, right: 0 };
    if (!box.width) return;
    Array.prototype.forEach.call(c.el.querySelectorAll('[data-mark]'), function (m) {
      var r = m.querySelector('.pp-ring').getBoundingClientRect(), k = m.getAttribute('data-mark');
      at[k] = { x: r.left - box.left + r.width / 2, y: r.top - box.top + r.height / 2, r: r.width / 2 };
      x[LEFT.indexOf(k) < 0 ? 'right' : 'left'] = at[k].x;
    });
    var svg = lines(c.flows, at, (x.left + x.right) / 2).map(function (l) {
      return '<g class="pp-from-' + l.from + '"><path class="pp-way" d="' + l.line + '"/><path class="pp-dots d-run" d="' + l.line + '"/><path class="pp-tip" d="' + l.tip + '"/></g>';
    }).join('');
    root.DashUI.draw(c.lines, svg && '<svg viewBox="0 0 ' + r1(box.width) + ' ' + r1(box.height) + '" aria-hidden="true">' + svg + '</svg>');
  }

  function draw(box, power, opts) {
    if (!box) return;
    var ui = root.DashUI, esc = ui.esc, c = box._power || (box._power = make(box)), marks = power ? power.marks : EMPTY;
    var alone = function (m) { var l = LEFT.indexOf(m.key) < 0; return !marks.some(function (o) { return o !== m && LEFT.indexOf(o.key) < 0 === l; }); };
    ui.draw(c.marks, marks.map(function (m) {
      return '<div class="pp-mark pp-' + m.key + (alone(m) ? ' pp-alone' : '') + '" data-mark="' + m.key + '"><span class="pp-ring">' + root.DashIcons.svg(ICONS[m.key], 24) + '</span><div class="pp-says"></div></div>';
    }).join(''));
    marks.forEach(function (m) {
      var el = c.marks.querySelector('[data-mark="' + m.key + '"]');
      // Under 50 W nothing worth a line passes: the mark is grey, and the eye goes to the others.
      el.classList.toggle('pp-on', !!power && m.w != null && m.word !== 'Idle' && m.word !== 'Off');
      el.classList.toggle('pp-sells', m.key === 'grid' && m.w < 0);
      ui.draw(el.lastChild, '<span class="d-s d-dim">' + esc(m.name) + '</span>' + (power
        ? '<span class="d-big">' + esc(m.text) + '</span><span class="d-s">' + esc(m.word) + '</span>'
        : '<span class="d-skel"></span><span class="d-s">&nbsp;</span>'));
    });
    c.el.setAttribute('aria-label', power ? power.say : 'The power now is being read.');
    c.flows = power ? power.flows : [];
    c.still = !!(opts && opts.still);
    rest(c);
    place(c);
  }

  root.PowerPicture = { draw: draw, lines: lines };
})(typeof window !== 'undefined' ? window : globalThis);
