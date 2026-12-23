/* Filename:    savings-view.js
 * Description: The Savings page's words and drawings (3.71.0). Pure functions
 *              of the savingsReport reply, so tests/test_savings_view.mjs can
 *              run them under Node with no browser.
 * Author:      CliveS & Claude Opus 5.5
 * Date:        21-11-2026
 *              1.1 (22-12-2026): the look of 3.109.0. The steps are drawn at
 *              their card's real width and a step's figure stands under its
 *              bar, so two never meet; money is in the text colour; the three
 *              parts of "paid on top" are named (F-093); a week that lost
 *              money says so and the axis goes below nought for it (F-094).
 * Version:     1.1
 */
(function (root) {
  'use strict';

  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
                'August', 'September', 'October', 'November', 'December'];
  var SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var TARIFFS = { tracker: 'Octopus Tracker', agile: 'Agile Octopus', flux: 'Octopus Flux',
                  go: 'Octopus Go', flexible: 'Flexible Octopus', cosy: 'Cosy Octopus' };
  var PERIODS = [['1m', 'Month'], ['3m', '3 months'], ['ytd', 'This year'], ['all', 'All']];
  var STEPS = ['nokit', 'solar', 'tariff', 'battery', 'extras', 'paid'];
  var STEP_LABEL = { nokit: 'No kit', solar: 'Solar', tariff: 'Tariff', battery: 'Battery',
                     extras: 'Extras', paid: 'Paid' };

  function esc(t) {
    return String(t === null || t === undefined ? '' : t)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function commas(n) {
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  // Pounds as a person writes them: £1,834 for big sums, £4.01 for small ones,
  // 42p under a pound. Always the size; callers say which way it went.
  function gbp(x) {
    if (x === null || x === undefined || !isFinite(x)) return '—';
    var a = Math.abs(x);
    if (a < 0.995) return Math.round(a * 100) + 'p';
    if (a >= 100) return '£' + commas(Math.round(a));
    return '£' + a.toFixed(2);
  }

  // [figure, word after it] for a saving, which can be a loss (3.73.8). gbp()
  // gives the size alone, so a loss used to read as "£12.34 saved".
  function savedWords(x) {
    if (x === null || x === undefined || !isFinite(x)) return ['—', 'saved'];
    return [gbp(x), x < 0 ? 'more spent than' : 'saved'];
  }

  function kwh(x) {
    if (x === null || x === undefined || !isFinite(x)) return '—';
    return commas(Math.round(x)) + ' kWh';
  }

  function pct(x) {
    return (x === null || x === undefined || !isFinite(x)) ? '—' : Math.round(x) + '%';
  }

  function pence(x) {
    if (x === null || x === undefined || !isFinite(x)) return '—';
    return Math.abs(x).toFixed(1) + 'p';
  }

  /* ' 2026' when that year is not the house's current one (F-199). */
  function yearTail(year, nowMs) {
    var ui = root.DashUI;
    if (ui && ui.yearTail) return ui.yearTail(year, nowMs);
    return Number(year) === new Date(nowMs == null ? Date.now() : nowMs).getFullYear() ? '' : ' ' + year;
  }

  function dateWords(iso, withYear, nowMs) {
    if (!iso) return '';
    var p = String(iso).split('-');
    var s = Number(p[2]) + ' ' + MONTHS[Number(p[1]) - 1];
    return withYear ? s + ' ' + p[0] : s + yearTail(p[0], nowMs);
  }

  // Day and month alone, for a chart's axis.
  function axisDate(iso) {
    var p = String(iso).split('-');
    return Number(p[2]) + ' ' + SHORT[Number(p[1]) - 1];
  }

  function shortDate(iso, nowMs) {
    return axisDate(iso) + yearTail(String(iso).split('-')[0], nowMs);
  }

  function monthYear(iso) {
    var p = String(iso).split('-');
    return MONTHS[Number(p[1]) - 1] + ' ' + p[0];
  }

  function tariffName(key) {
    var k = String(key || '').toLowerCase();
    return TARIFFS[k] || ('"' + String(key || 'unknown') + '"');
  }

  function listWords(items) {
    if (items.length < 2) return items.join('');
    return items.slice(0, -1).join(', ') + ' and ' + items[items.length - 1];
  }

  function plural(n, one, many) {
    var words = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
    var w = n <= 10 ? words[n] : commas(n);
    return w + ' ' + (n === 1 ? one : (many || one + 's'));
  }

  function periodWords(key, p) {
    if (key === '1m') return 'in the last 30 days';
    if (key === '3m') return 'in the last three months';
    if (key === 'ytd') return 'so far this year';
    return 'since ' + dateWords(p.first);
  }

  // The house's figure as the sums use it. It is what is left over from the
  // other meters, so it holds what the battery system loses: the server takes
  // that off where the records can measure it (lossKwh), and says null where
  // they cannot.
  function lossWords(p) {
    return p.lossKwh > 0.5 ? 'That leaves out about ' + kwh(p.lossKwh) + ' lost in turning power round for the battery, ' +
      'which you would not have without it.' : '';
  }

  // What a step took off or put on. One that came to nothing says so.
  function off(v) {
    return Math.abs(v) < 0.005 ? 'nothing off' : gbp(v) + (v > 0 ? ' off' : ' more');
  }

  // What each step means, in a sentence or two, with its figure.
  function stepWords(step, p) {
    var s = p.steps;
    var names = (p.eras || []).map(function (e) { return esc(tariffName(e.name)); });
    var unique = names.filter(function (n, i) { return names.indexOf(n) === i; });
    switch (step) {
      case 'nokit':
        return { head: 'With no solar and no battery', fig: gbp(s.nokit),
          text: 'Start with the electricity the house ' + (lossWords(p) ? 'used, about ' : 'really used, ') + kwh(p.energy.home) +
                (lossWords(p) ? '. ' + lossWords(p) + ' The loss is measured from your own half-hourly records. Buy every kWh'
                              : ', every kWh bought') +
                ' at the standard capped price (Flexible Octopus) with its daily standing charge. ' +
                (p.lossKwh === null ? 'The house\'s figure includes what the battery system loses, so the saving may be a little high. ' : '') +
                'That would have been the bill.' };
      case 'solar':
        var limit = p._limit === null || p._limit === undefined ? '' : ', no faster than your ' + p._limit + ' kW limit';
        return { head: 'Add the panels', fig: (limit && Math.abs(s.solar) >= 0.005 ? 'about ' : '') + off(s.solar),
          text: 'Now the panels, with no battery. Each half hour the house uses what the panels are making, ' +
                'buys any shortfall at the standard price and sells what is left at the standard export price ' +
                '(Outgoing Octopus)' + limit + '. On its own that would have covered ' + pct(p.solarOnlySelfUsePct) +
                ' of what the house used.' };
      case 'tariff':
        return { head: 'Your tariff' + (unique.length > 1 ? 's' : ''),
          fig: off(s.tariff),
          text: 'The same energy, priced at the tariff' + (unique.length > 1 ? 's' : '') + ' you were really on (' +
                listWords(unique) + ') instead of the standard ones, standing charges included. ' +
                (Math.abs(s.tariff) < 0.005 ? 'That on its own made no difference.'
                  : s.tariff > 0 ? 'That on its own was cheaper by ' + gbp(s.tariff) + '.'
                  : 'That on its own cost ' + gbp(s.tariff) + ' more.') };
      case 'battery':
        return { head: 'Add the battery', fig: off(s.battery),
          text: 'Now what the meters really recorded, with the battery keeping daytime solar for the evening and, ' +
                'on a time-of-use tariff, filling up cheap and selling at the dear times. ' +
                (p.billedDays ? 'Where Octopus has settled a day, the settled figures are used. ' : '') +
                (Math.abs(s.battery) < 0.005 ? 'The battery made no difference.'
                  : 'The battery took ' + gbp(s.battery) + (s.battery > 0 ? ' off.' : ' on.')) };
      case 'extras':
        // At the start of a year nothing has been paid yet.
        if (!(p.events > 0) && !(p.credits > 0)) {
          return { head: 'Paid on top', fig: off(s.extras),
            text: 'Nothing has been paid on top ' + periodWords(p._key, p) + '. This step is for money paid for helping the grid, ' +
                  'such as Axle\'s grid events and monthly top-ups, and for Octopus\'s free-hour credits.' };
        }
        return { head: 'Paid on top', fig: off(s.extras),
          text: 'Money paid for helping the grid: Axle\'s grid events and monthly top-ups' +
                (p.credits ? ', and Octopus\'s free-hour credits' : '') + '. ' +
                gbp(p.events) + ' from Axle' + (p.credits ? ' and ' + gbp(p.credits) + ' from Octopus.' : '.') };
      default:
        return { head: 'What it really cost', fig: s.paid < 0 ? gbp(s.paid) + ' in credit' : gbp(s.paid),
          text: s.paid < 0
            ? 'After all of that, the electricity paid you ' + gbp(s.paid) + ' ' + periodWords(p._key, p) + ', standing charges and all. ' +
              'Against the ' + gbp(s.nokit) + ' it would have cost, that is ' + gbp(p.saved) + ' better off.'
            : 'After all of that, the electricity cost ' + gbp(s.paid) + ', standing charges and all, against ' +
              gbp(s.nokit) + ' with no kit: ' + gbp(p.saved) + ' saved.' };
    }
  }

  // The five steps as floating bars: each starts where the last one ended.
  // Drawn at `width`, the card's own, so the words keep their size. What a step
  // took off stands under its bar: above it, it met the figure beside it.
  function waterfall(p, chosen, width) {
    var s = p.steps;
    var levels = [0, s.nokit];
    var bars = [{ k: 'nokit', a: 0, b: s.nokit, colour: 'var(--e-buy)' }];
    var run = s.nokit;
    [['solar', s.solar, 'var(--e-solar)'], ['tariff', s.tariff, 'var(--c-rest)'],
     ['battery', s.battery, 'var(--e-battery)'], ['extras', s.extras, 'var(--c-rest)']].forEach(function (x) {
      var next = run - x[1];
      bars.push({ k: x[0], a: run, b: next, colour: x[2] });
      levels.push(next);
      run = next;
    });
    bars.push({ k: 'paid', a: 0, b: s.paid, colour: 'var(--text-2)' });
    levels.push(s.paid);
    var top = Math.max.apply(null, levels), bot = Math.min.apply(null, levels);
    var W = Math.max(240, Math.round(width || 600)), narrow = W < 520, H = narrow ? 270 : 300;
    // Room at the foot for a figure under the lowest step, when it has one.
    var deep = bars.some(function (b, i) { return i > 0 && i < 5 && b.b <= b.a && b.b === bot; });
    var padT = 22, padB = deep ? 46 : 32, slot = W / bars.length, bw = Math.min(96, slot * 0.62);
    var span = (top - bot) || 1;
    var y = function (v) { return padT + (top - v) / span * (H - padT - padB); };
    // Whole pounds on a phone: six values share 300-odd pixels. Not for a few
    // pounds in all, as on the first days of a year: "£10, 31p, 79p, £9".
    var money = narrow && Math.max(top, -bot) >= 20 ? function (v) { var a = Math.abs(v); return a >= 1 ? '£' + commas(Math.round(a)) : gbp(v); } : gbp;
    var out = ['<svg class="wf" viewBox="0 0 ' + W + ' ' + H + '" font-size="' + (W < 300 ? 12 : 13) + '" role="group" aria-label="The saving, step by step">'];
    out.push('<line x1="0" x2="' + W + '" y1="' + y(0).toFixed(1) + '" y2="' + y(0).toFixed(1) +
             '" stroke="var(--line)" stroke-width="1"/>');
    bars.forEach(function (b, i) {
      var x = i * slot + (slot - bw) / 2;
      var y1 = y(Math.max(b.a, b.b)), y2 = y(Math.min(b.a, b.b));
      var h = Math.max(y2 - y1, 2);
      // A step of nothing has no sign: "-0p" is no figure.
      var whole = b.k === 'nokit' || b.k === 'paid', under = !whole && b.b <= b.a;
      var val = whole ? money(b.b) : Math.abs(b.a - b.b) < 0.005 ? '0p' : (under ? '−' : '+') + money(b.a - b.b);
      var label = STEP_LABEL[b.k];
      if (b.k === 'paid' && b.b < 0) { val = money(b.b); label = 'Credit'; }
      out.push('<g class="wf-bar" data-step="' + b.k +
               '" tabindex="0" role="button" aria-pressed="' + (chosen === b.k) + '" aria-label="' +
               esc(label + ' ' + val) + '">');
      out.push('<rect class="wf-hit" x="' + (i * slot).toFixed(1) + '" y="0" width="' + slot.toFixed(1) + '" height="' + H + '"/>');
      out.push('<rect x="' + x.toFixed(1) + '" y="' + y1.toFixed(1) + '" width="' + bw.toFixed(1) +
               '" height="' + h.toFixed(1) + '" rx="3" fill="' + b.colour + '"/>');
      if (i < bars.length - 1) {
        out.push('<line x1="' + (x + bw).toFixed(1) + '" x2="' + ((i + 1) * slot + (slot - bw) / 2).toFixed(1) +
                 '" y1="' + y(b.b).toFixed(1) + '" y2="' + y(b.b).toFixed(1) +
                 '" stroke="var(--edge)" stroke-dasharray="3 3" stroke-width="1"/>');
      }
      out.push('<text class="wf-val" x="' + (x + bw / 2).toFixed(1) + '" y="' + (under ? y2 + 16 : y1 - 8).toFixed(1) +
               '" text-anchor="middle">' + esc(val) + '</text>');
      out.push('<text class="wf-label" x="' + (x + bw / 2).toFixed(1) + '" y="' + (H - 6) +
               '" text-anchor="middle">' + label + '</text>');
      out.push('</g>');
    });
    out.push('</svg>');
    return out.join('');
  }

  function tile(k, v, s, barPct, barColour, basePct) {
    var bar = function (n, colour) {
      return n === undefined ? '' : '<div class="track"><span style="width:' + Math.max(0, Math.min(100, n)) + '%;background:' + colour + '"></span></div>';
    };
    return '<section class="card" aria-label="' + k + '"><div class="tile-k">' + k + '</div><div class="tile-v">' + v + '</div>' +
      bar(barPct, barColour) + bar(basePct, 'var(--text-2)') + '<div class="tile-s">' + s + '</div></section>';
  }

  /* What was paid on top, each part named (F-093): "£132 from Axle (28 paid
     grid events, £26.92 of monthly top-ups and a credit) and £34.54 back for
     Octopus free hours". An event that came to nothing is not a paid one, and
     a payment with no kWh is a credit. */
  function extraWords(p) {
    var got = (p.extrasList || []).filter(function (x) { return x.counted && x.gbp > 0; });
    var grid = got.filter(function (x) { return x.kind === 'grid_event'; });
    var events = grid.filter(function (x) { return x.kwh !== null && x.kwh !== undefined; }).length;
    var ups = got.reduce(function (a, x) { return a + (x.kind === 'top_up' ? x.gbp : 0); }, 0);
    var others = grid.length - events + got.filter(function (x) { return x.kind === 'other'; }).length;
    var parts = [];
    if (events) parts.push(plural(events, 'paid grid event'));
    if (ups) parts.push(gbp(ups) + ' of monthly top-ups');
    if (others) parts.push(others === 1 ? 'a credit' : plural(others, 'credit'));
    var from = [];
    if (p.events > 0) from.push(gbp(p.events) + ' from Axle' + (parts.length ? ' (' + listWords(parts) + ')' : ''));
    if (p.credits > 0) from.push(gbp(p.credits) + ' back for Octopus free hours');
    return (from.length ? from.join(' and ') : 'Nothing paid on top') + ', ' + periodWords(p._key, p) + '.';
  }

  function tiles(p) {
    var self = tile('Your own solar', pct(p.selfSufficiencyPct),
      'of what the house used came from its own panels, straight away or through the battery. ' +
      'With no battery it would have been about ' + pct(p.solarOnlySelfUsePct) + '.',
      p.selfSufficiencyPct, 'var(--e-solar)', p.solarOnlySelfUsePct);
    var priceWords = p.pricePaidP < 0
      ? 'On average each kWh the house used earned you ' + pence(p.pricePaidP) + ', against the ' +
        pence(p.priceNoKitP) + ' it would have cost on the standard tariff.'
      : 'On average each kWh the house used cost ' + pence(p.pricePaidP) + ', against ' +
        pence(p.priceNoKitP) + ' on the standard tariff.';
    var price = tile('Price per kWh', (p.pricePaidP < 0 ? '−' : '') + pence(p.pricePaidP), priceWords);
    var extra = tile('Paid on top', gbp(p.steps.extras), extraWords(p));
    return '<div class="tiles">' + self + price + extra + '</div>';
  }

  // What the yearly figure is made of, written from the fill that was used.
  function yearNote(pr) {
    var span = function (n) { return n < 14 ? plural(n, 'day') : 'about ' + plural(Math.round(n / 7), 'week'); };
    var cap = function (t) { return t.charAt(0).toUpperCase() + t.slice(1); };
    var mirror = 'the same distance the other side of 21 December';
    if (pr.uncoveredDays) {
      return 'There is no yearly figure yet. A day with no record is filled from the day ' + mirror + ', and for ' +
        span(pr.uncoveredDays) + ' of the year there is no record of either day.';
    }
    var n = pr.filledDays, old = pr.yearEarlierDays || 0;
    if (!n && !old) return '"On course for" is the last 365 days, as recorded.';
    var season = n >= 14 && (pr.from === 'autumn' || pr.from === 'spring') ? pr.from + ' ' : '';
    var text = '"On course for" is a full year, day by day. ';
    if (n) {
      text += cap(span(n)) + ' with no record ' + (n === 1 ? 'is' : 'are') + ' taken from the matching ' +
        season + (n < 14 ? (n === 1 ? 'day' : 'days') : 'weeks') + ', ' + mirror + '. ';
    }
    if (old) {
      text += cap(span(old)) + ' with no record, and none for the matching day either, ' +
        (old === 1 ? 'is' : 'are') + ' taken from the same date a year earlier. ';
    }
    text += (n + old === 1 ? 'It counts' : 'Each day counts') +
      ' the solar and the saving of the day it comes from, at that day\'s prices, with any money paid on top.';
    if (n < 14) return text;
    if (pr.from === 'autumn') {
      return text + ' The weeks after 21 December are usually sunnier than the ones that mirror them, so treat this as a cautious figure.';
    }
    if (pr.from === 'spring') {
      return text + ' Spring is usually sunnier than autumn, so this figure may be on the high side.';
    }
    return text + ' Treat this as a rough figure.';
  }

  function payback(d) {
    var pb = d.payback, q = d.quote, pr = d.projection;
    if (!pb && !q) {
      return '<section class="card"><h2>Paying for itself</h2>' +
        '<div class="note">Put what the system cost on the <a href="settings.html">Settings page</a> ' +
        '(Savings) to see how far it has paid for itself.</div></section>';
    }
    var html = '<section class="card" aria-label="Paying for itself"><h2>Paying for itself</h2>';
    if (pb) {
      html += '<div class="track" role="img" aria-label="' + pct(pb.pct) + ' paid back"><span style="width:' +
        Math.max(1, Math.min(100, pb.pct)) + '%"></span></div>';
      html += '<div class="pay-line">' + gbp(pb.savedSoFar) + ' of the ' + gbp(pb.cost) + ' it cost is back, ' +
        pct(pb.pct) + '. ';
      if (pb.paidOffDate) {
        html += 'At this pace it pays for itself in about ' + pb.yearsTotal + ' years, around ' +
          monthYear(pb.paidOffDate) + '.';
      }
      html += '</div>';
    }
    if (q && pr) {
      var rows = [];
      var cmp = function (label, promised, now, fmt, higherBetter) {
        if (promised === null || promised === undefined || now === null || now === undefined) return;
        var good = higherBetter ? now >= promised : now <= promised;
        rows.push('<tr><td>' + label + '</td><td>' + fmt(promised) + '</td><td>' + fmt(now) +
          '<span class="avg' + (good ? ' good">ahead' : '">behind') + '</span></td></tr>');
      };
      cmp('Saving a year', q.annualSaving, pr.saved, gbp, true);
      cmp('Solar a year', q.annualKwh, pr.pv, kwh, true);
      if (pb && pb.yearsTotal) cmp('Payback', q.paybackYears, pb.yearsTotal, function (v) { return v + ' years'; }, false);
      if (rows.length) {
        html += '<table class="period-table"><thead><tr><th>The quote</th><th>Promised</th><th>On course for</th></tr></thead><tbody>' +
          rows.join('') + '</tbody></table>';
      }
    }
    if (pr) html += '<div class="note">' + yearNote(pr) + '</div>';
    return html + '</section>';
  }

  // What a ranked day's figure holds. A free hour's own refund is in it and is
  // said, or a day made mostly of one would read as no payment at all.
  function beforeWords(p, day, plain) {
    var hours = (p.extrasList || []).filter(function (x) { return x.kind === 'free_hour' && x.date === day.date; }).length;
    return day.ownCredit > 0
      ? ', including ' + gbp(day.ownCredit) + ' back for its free hour' + (hours > 1 ? 's' : '') + ' and before ' + plain.replace('grid', 'other grid')
      : ' before ' + plain;
  }

  function weeksCard(p) {
    var best = p.best, worst = p.worst;
    return '<section class="card" aria-label="Week by week"><h2>Week by week</h2>' +
      '<div class="legend"><span><i style="background:var(--text-2)"></i>Saved each week</span><span><i style="background:var(--e-solar)"></i>Solar made</span></div>' +
      '<div class="chart-box"><canvas id="weeks-chart" role="img" aria-label="Saved each week, with the solar made"></canvas></div>' +
      (best && worst ? '<div class="note">The best day was ' + dateWords(best.date) + ', ' +
        (best.saved < 0 ? 'cost ' + gbp(best.saved) + ' more' : gbp(best.saved) + ' saved') +
        beforeWords(p, best, 'any grid payments') + ', with ' + kwh(best.pv) + ' of solar. The poorest was ' + dateWords(worst.date) + ', ' +
        (worst.saved < 0 ? 'cost ' + gbp(worst.saved) + ' more' : gbp(worst.saved)) + beforeWords(p, worst, 'grid payments') + ', with ' + kwh(worst.pv) + '. The line is the solar made each week, so a poor week shows whether the sky was to blame.' +
        ((p.weeks || []).some(function (w) { return w.days < 7; }) ? ' A paler bar is a week with fewer than seven days in it.' : '') + '</div>' : '') +
      '</section>';
  }

  function erasCard(p) {
    var eras = p.eras || [];
    if (!eras.length) return '';
    var rows = eras.map(function (e) {
      return ['<tr><td>' + esc(tariffName(e.name)) + '<span class="avg">' + shortDate(e.first) + ' to ' + shortDate(e.last) +
        '</span></td>', '<td class="tdays" data-l="Days">' + commas(e.days), '<td data-l="Saved">' + gbp(e.saved),
        '<td data-l="A day">' + gbp(e.saved / e.days), '<td data-l="Solar a day">' + kwh(e.pv / e.days)].join('</td>').replace('</td></td>', '</td>') + '</td></tr>';
    }).join('');
    return '<section class="card" aria-label="Tariff by tariff"><h2>Tariff by tariff</h2>' +
      '<table class="period-table table-stack"><thead><tr><th>Tariff</th><th>Days</th><th>Saved</th><th>A day</th><th>Solar a day</th></tr></thead><tbody>' +
      rows + '</tbody></table><div class="note">A summer tariff and a winter one cannot be compared by the pound alone: ' +
      'the solar a day says how much sun each one had to work with.</div></section>';
  }

  function stack(parts) {
    var total = parts.reduce(function (a, x) { return a + Math.max(0, x[1]); }, 0) || 1;
    return '<div class="stack">' + parts.map(function (x) {
      return '<i style="width:' + (100 * Math.max(0, x[1]) / total).toFixed(2) + '%;background:' + x[2] + '"></i>';
    }).join('') + '</div><div class="legend">' + parts.map(function (x) {
      return '<span><i style="background:' + x[2] + '"></i>' + x[0] + ' <b class="num">' + kwh(x[1]) + '</b></span>';
    }).join('') + '</div>';
  }

  function energyCard(p) {
    var e = p.energy;
    var viaBattery = Math.max(0, e.home_solar - e.direct);
    // Where the solar went is as the meters had it, so that it adds up to what
    // was made. An older server sends only the house's figure.
    var went = e.solar_direct === undefined ? e.direct : e.solar_direct;
    return '<section class="card" aria-label="Every kWh"><h2>Every kWh</h2>' +
      '<div class="sub-head"><span>Where the house\'s electricity came from</span><span>' + kwh(e.home) + ' used</span></div>' +
      stack([['Solar, as it was made', e.direct, 'var(--e-solar)'], ['Solar, through the battery', viaBattery, 'var(--e-battery)'],
             ['Grid, through the battery', e.home_grid_battery, 'var(--bat-in)'], ['Grid, as it was used', e.home_grid_direct, 'var(--e-buy)']]) +
      '<div class="sub-head"><span>Where the solar went</span><span>' + kwh(e.pv) + ' made</span></div>' +
      stack([['Used straight away', went, 'var(--e-solar)'], ['Stored in the battery', e.solar_stored, 'var(--e-battery)'],
             ['Sold', e.solar_exported, 'var(--e-sell)']]) +
      (e.batt_export > 1 ? '<div class="note">The battery also sold ' + kwh(e.batt_export) + ' it had stored.</div>' : '') +
      (lossWords(p) ? '<div class="note">' + lossWords(p) +
        (went - e.direct >= 0.5 ? ' Where the solar went is shown as the meters had it, so the solar used straight away ' +
          'is a little more there than in the house\'s figures.' : '') + '</div>' : '') +
      '</section>';
  }

  function extrasCard(p, showAll) {
    var list = (p.extrasList || []).slice().reverse();
    if (!list.length) return '';
    var KIND = { grid_event: 'Axle grid event', top_up: 'Axle monthly top-up', free_hour: 'Octopus free hour', other: 'Axle' };
    var shown = showAll ? list : list.slice(0, 8);
    var rows = shown.map(function (x) {
      var what = x.kind === 'top_up' ? 'Axle top-up for ' + MONTHS[Number(x.date.split('-')[1]) - 1]
               : (x.kind === 'grid_event' && !x.kwh && x.gbp ? 'Axle credit' : KIND[x.kind] || x.kind) + (x.label ? ' (' + esc(x.label) + ')' : '') +
                 (x.paid && x.paid !== x.date ? ', paid ' + dateWords(x.paid) : '');
      var energy = x.kwh ? x.kwh.toFixed(1) + ' kWh' : '';
      return '<tr><td>' + shortDate(x.date) + '</td><td class="what">' + what + (energy ? '<span class="avg only-narrow">' + energy + '</span>' : '') +
        '</td><td class="hide-narrow">' + energy + '</td><td' + (x.counted ? '' : ' class="muted"') + '>' +
        gbp(x.gbp) + (x.counted ? '' : '<span class="avg">not counted, ' + esc(x.why || '') + '</span>') + '</td></tr>';
    }).join('');
    return '<section class="card" aria-label="Paid on top"><h2>Paid on top, line by line</h2>' +
      '<table class="period-table"><thead><tr><th>Date</th><th class="what">What</th><th class="hide-narrow">Energy</th><th>Paid</th></tr></thead><tbody>' +
      rows + '</tbody></table>' +
      (list.length > 8 ? '<div class="note"><button type="button" class="d-btn" data-all-extras="1" aria-expanded="' + !!showAll + '">' +
        (showAll ? 'Show the latest eight' : 'Show all ' + commas(list.length)) + '</button></div>' : '') +
      '</section>';
  }

  function notesCard(d, p) {
    var lines = [];
    lines.push('Records run from ' + dateWords(d.first, true) + ' to ' + dateWords(d.last, true) +
      (d.daysBeforeRecords ? '. The system started ' + plural(d.daysBeforeRecords, 'day') +
        ' before that, which are not counted' : '') + '.');
    if (p.estimatedDays) {
      lines.push(plural(p.estimatedDays, 'day') + ' in this period ' + (p.estimatedDays === 1 ? 'has' : 'have') +
        ' less than 20 hours of half hours, so how much solar the house used as it was made is estimated for ' +
        (p.estimatedDays === 1 ? 'it' : 'them') + ' from the nearest month that has enough of them.');
    }
    if (p.missingDays) {
      lines.push(plural(p.missingDays, 'day') + ' had records that do not add up (the solar is missing), so ' +
        (p.missingDays === 1 ? 'it is' : 'they are') + ' left out.');
    }
    if (p.noRecordDays > 0) {
      lines.push(plural(p.noRecordDays, 'day') + ' in this period ' + (p.noRecordDays === 1 ? 'has' : 'have') +
        ' no record at all, so ' + (p.noRecordDays === 1 ? 'it is' : 'they are') + ' not counted.');
    }
    if (p.unpricedDays) {
      lines.push(plural(p.unpricedDays, 'day') + ' could not be priced, because no price was on record for ' +
        (p.unpricedDays === 1 ? 'it' : 'them') + ', and ' + (p.unpricedDays === 1 ? 'is' : 'are') +
        ' left out of the figures above.');
    }
    if (p.billCheck) {
      var gap = Math.abs(p.billCheck.model - p.billCheck.octopus);
      // F-083: the settled sum is SigenEnergyManager's, not a statement from Octopus.
      lines.push('On the ' + plural(p.billedDays, 'day') + ' Octopus has settled, SigenEnergyManager\'s sum for the ' +
        'settled day is used. It is not Octopus\'s own statement. Worked out from the meters instead, ' +
        (p.billedDays === 1 ? 'that day comes' : 'those days come') + ' to ' + gbp(p.billCheck.model) +
        (p.billCheck.model < 0 ? ' in credit' : '') + ' against ' + gbp(p.billCheck.octopus) +
        (p.billCheck.octopus < 0 ? ' in credit' : '') + ', ' + gbp(gap) +
        ' apart, which is how far to trust the days that are not settled yet.');
    }
    lines.push('Each day\'s half hours are scaled to that day\'s own totals, so a gap in them loses nothing.');
    if (p.lossKwh === null) {
      lines.push('The house\'s figure includes what the battery system loses, so the saving may be a little high.');
    } else if (lossWords(p)) {
      lines.push(lossWords(p) + ' The loss is measured from your own half-hourly records, so it is a little less ' +
        'than the Energy page\'s figure.');
    }
    lines.push('Electricity only: gas is not counted. Battery wear is not counted either, and nor are OctoPoints.');
    if (d.rates && d.rates.fetched) {
      var ui = root.DashUI, ms = d.rates.fetched * 1000;
      var when = ui && ui.houseDate ? ui.houseDate(ms) : new Date(ms);
      lines.push('Standard prices are Octopus\'s own published Flexible Octopus and Outgoing Octopus prices' +
        ((d.rates.products || {}).region ? ' for region ' + esc(d.rates.products.region) : '') + ', read ' + when.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }) + yearTail(when.getFullYear()) +
        (d.rates.stale ? ', the last copy, because Octopus could not be reached since' : '') + '.');
    }
    return '<section class="card" aria-label="How this is worked out"><h2>How this is worked out</h2>' +
      lines.map(function (l) { return '<div class="note">' + l.charAt(0).toUpperCase() + l.slice(1) + '</div>'; }).join('') + '</section>';
  }

  function page(d, key, step, showAll, width) {
    var p = d.periods[key];
    p._key = key;
    p._limit = d.exportLimitKw;
    if (STEPS.indexOf(step) < 0) step = 'nokit';
    var w = stepWords(step, p);
    var chips = PERIODS.filter(function (x) { return d.periods[x[0]]; }).map(function (x) {
      return '<button type="button" data-period="' + x[0] + '" aria-pressed="' + (x[0] === key) + '">' + x[1] + '</button>';
    }).join('');
    var hero = '<section class="card" aria-label="What was saved"><div class="d-choice" role="group" aria-label="Which days">' + chips + '</div>' +
      '<div class="saved-top"><div><div class="saved-big num">' + savedWords(p.saved)[0] + '</div><p>' + (p.saved < 0
        ? 'more spent ' + periodWords(key, p) + ' than the same house would have with no solar or battery on the standard tariff.'
        : 'saved ' + periodWords(key, p) + ', against the same house with no solar or battery on the standard tariff.') + '</p></div>' +
      '<div><div class="saved-side num">' + pct(p.selfSufficiencyPct) + '</div><p>of the electricity the house used came from its own panels.</p></div></div></section>';
    var steps = '<section class="card" aria-label="Step by step"><h2>Step by step <span class="h2sub">press a bar to see what it means</span></h2>' +
      '<div class="wf-box">' + waterfall(p, step, width) + '</div>' +
      '<div class="wf-explain" aria-live="polite"><div class="head"><span>' + esc(w.head) + '</span><span class="num">' +
      esc(w.fig) + '</span></div>' + w.text + '</div></section>';
    return hero + steps + tiles(p) + payback(d) + weeksCard(p) + erasCard(p) + energyCard(p) +
      extrasCard(p, showAll) + notesCard(d, p);
  }

  // "£40", "50p", "−£5": an axis goes in round sums.
  function axisMoney(v) {
    return (v < 0 ? '−' : '') + (v === Math.round(v) ? '£' + commas(Math.abs(v)) : gbp(v));
  }

  function drawWeeks(canvas, p) {
    if (!canvas || !p || typeof DashUI === 'undefined' || !DashUI.chartRender) return;
    var weeks = p.weeks || [];
    var css = getComputedStyle(document.documentElement);
    var saved = css.getPropertyValue('--text-2').trim();
    var solar = css.getPropertyValue('--e-solar').trim();
    var muted = css.getPropertyValue('--text-2').trim();
    var grid = css.getPropertyValue('--line').trim();
    // A week can lose money. The axis then goes below nought, and the solar's
    // with it, so that the two noughts stay on one line (F-094).
    var low = Math.min.apply(null, [0].concat(weeks.map(function (w) { return w.saved; })));
    var high = Math.max.apply(null, [1].concat(weeks.map(function (w) { return w.saved; }))) * 1.05;
    var sun = Math.max.apply(null, [1].concat(weeks.map(function (w) { return w.pv; }))) * 1.05;
    var pounds = low < 0 ? { min: low * 1.05, max: high } : { min: 0 };
    var solarSpan = low < 0 ? { min: low * 1.05 * sun / high, max: sun } : { min: 0 };
    DashUI.chartRender(canvas, {
      type: 'bar',
      data: {
        labels: weeks.map(function (w) { return w.week; }),
        datasets: [
          { type: 'bar', label: 'Saved', data: weeks.map(function (w) { return w.saved; }), yAxisID: 'y',
            backgroundColor: weeks.map(function (w) { return w.days < 7 ? saved + '77' : saved; }), borderRadius: 3, order: 2 },
          { type: 'line', label: 'Solar', data: weeks.map(function (w) { return w.pv; }), yAxisID: 'y2',
            borderColor: solar, backgroundColor: solar, pointRadius: 0, borderWidth: 2, tension: 0.3, order: 1 },
        ],
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: {
            title: function (items) {
              if (!items.length) return '';
              var w = weeks[items[0].dataIndex];
              return 'Week of ' + dateWords(w.week) + (w.days < 7 ? ' (' + plural(w.days, 'day') + ')' : '');
            },
            label: function (item) {
              var w = weeks[item.dataIndex];
              return item.dataset.label === 'Saved' ? gbp(w.saved) + (w.saved < 0 ? ' more spent' : ' saved') : kwh(w.pv) + ' of solar';
            },
          } },
        },
        scales: {
          x: { grid: { display: false }, ticks: { color: muted, maxTicksLimit: 8, autoSkip: true, autoSkipPadding: 14, maxRotation: 0,
               callback: function (_v, i) { return axisDate(weeks[i].week); } } },
          y: Object.assign(pounds, { grid: { color: grid }, ticks: { color: muted, maxTicksLimit: 5, callback: axisMoney } }),
          y2: Object.assign(solarSpan, { position: 'right', grid: { display: false },
                ticks: { color: muted, maxTicksLimit: 5, callback: function (v) { return v < 0 ? '' : commas(Math.round(v)) + ' kWh'; } } }),
        },
      },
    });
  }

  root.SavingsView = { page: page, drawWeeks: drawWeeks,
                       _t: { gbp: gbp, kwh: kwh, pence: pence, stepWords: stepWords, waterfall: waterfall,
                             tariffName: tariffName, dateWords: dateWords, plural: plural, listWords: listWords,
                             payback: payback, yearNote: yearNote, extraWords: extraWords, axisMoney: axisMoney, notesCard: notesCard, savedWords: savedWords,
                             erasCard: erasCard } };
})(typeof window !== 'undefined' ? window : globalThis);
