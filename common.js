/* Shared helpers for the guest app, bar phone and sign. */
(function () {
  'use strict';

  var CFG = window.SPEAKEASY || {};

  // ---------------------------------------------------------------- API
  function api(action, data) {
    var url = CFG.API_URL;
    if (!url || url.indexOf('PASTE_') === 0) {
      var e0 = new Error('NOT_CONFIGURED'); e0.code = 'NOT_CONFIGURED';
      return Promise.reject(e0);
    }
    var body = Object.assign({ action: action }, data || {});
    // text/plain avoids a CORS pre-flight, which Apps Script cannot answer.
    return fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body)
    }).then(function (res) { return res.json(); }, function () {
      var e = new Error('NETWORK'); e.code = 'NETWORK'; throw e;
    }).then(function (json) {
      if (!json.ok) {
        var e = new Error(json.error || 'SERVER');
        e.code = json.error || 'SERVER';
        e.detail = json.detail;
        throw e;
      }
      return json;
    }, function (err) {
      if (err && err.code) throw err;
      var e = new Error('SERVER'); e.code = 'SERVER'; throw e;
    });
  }

  var MESSAGES = {
    NOT_CONFIGURED: 'The app is not connected yet. Add the Web app URL to config.js.',
    NETWORK: "Can't reach the bar right now. Check your signal and try again.",
    SERVER: 'Something went wrong at the bar. Try again in a moment.',
    BUSY: 'The bar is busy. Try again in a moment.',
    NO_LOBBY: "That bar code doesn't exist. Check the sign and try again.",
    LOBBY_CLOSED: 'The bar is closed.',
    LOBBY_OPEN: 'A lobby is already open.',
    NAME_REQUIRED: 'Please enter your name.',
    NAME_TAKEN: 'Someone has already joined with that name.',
    NO_SUCH_NAME: "Nobody has joined with that name tonight.",
    AUTH: 'You have been signed out on this phone.',
    OUT_OF_STOCK: "Sorry, that's just run out.",
    NOT_ON_MENU: "That drink isn't on the menu any more.",
    EMPTY_ORDER: 'Pick a spirit, a mixer, or both.',
    TOO_LATE: "Too late, the bar has already started on that one.",
    NOT_FOUND: "Couldn't find that order.",
    NOTHING_TO_UNDO: 'Nothing to undo.',
    BAD_PIN: 'Wrong PIN.',
    RUN_SETUP: 'The Sheet is not set up yet. Run setup() in Apps Script.'
  };
  function errorText(err) {
    var code = (err && err.code) || 'SERVER';
    return MESSAGES[code] || MESSAGES.SERVER;
  }

  // ---------------------------------------------------------------- Small utilities
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function store(key, val) {
    try {
      if (val === undefined) return JSON.parse(localStorage.getItem(key) || 'null');
      if (val === null) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(val));
    } catch (e) { return null; }
  }

  function units(n) {
    n = Math.round((n || 0) * 10) / 10;
    return n + (n === 1 ? ' unit' : ' units');
  }
  function clock(ms) {
    if (!ms) return '';
    return new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  }
  function ago(ms) {
    if (!ms) return '';
    var s = Math.max(0, Math.round((Date.now() - ms) / 1000));
    if (s < 45) return 'just now';
    var m = Math.round(s / 60);
    if (m < 60) return m + ' min ago';
    return clock(ms);
  }
  function plural(n, word, many) { return n + ' ' + (n === 1 ? word : (many || word + 's')); }

  // ---------------------------------------------------------------- Toast
  var toastTimer;
  function toast(text, kind) {
    var el = $('#toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'toast';
      el.setAttribute('role', 'status');
      document.body.appendChild(el);
    }
    el.textContent = text;
    el.className = 'show ' + (kind || '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.className = ''; }, 3200);
  }

  // ---------------------------------------------------------------- Sound
  var audioCtx = null;
  function unlockAudio() {
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      return true;
    } catch (e) { return false; }
  }
  function audioReady() { return !!audioCtx && audioCtx.state === 'running'; }
  /** A short two-note chime made in code, so there is no sound file to host. */
  function chime(loud) {
    if (!audioCtx) return;
    var t = audioCtx.currentTime;
    [[880, 0], [1320, 0.16]].concat(loud ? [[1760, 0.32]] : []).forEach(function (n) {
      var osc = audioCtx.createOscillator();
      var gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.value = n[0];
      gain.gain.setValueAtTime(0.0001, t + n[1]);
      gain.gain.exponentialRampToValueAtTime(loud ? 0.6 : 0.25, t + n[1] + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + n[1] + 0.45);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(t + n[1]);
      osc.stop(t + n[1] + 0.5);
    });
  }
  function buzz(pattern) { try { if (navigator.vibrate) navigator.vibrate(pattern); } catch (e) { /* ignore */ } }

  // ---------------------------------------------------------------- Polling that pauses when the tab is hidden
  function poller(fn, ms) {
    var timer = null, running = false, stopped = false;
    function tick() {
      clearTimeout(timer);
      if (stopped) return;
      if (document.visibilityState === 'hidden') { timer = setTimeout(tick, ms); return; }
      if (running) return;
      running = true;
      Promise.resolve().then(fn).catch(function () { /* errors handled inside fn */ }).then(function () {
        running = false;
        if (!stopped) timer = setTimeout(tick, ms);
      });
    }
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible' && !stopped) tick();
    });
    return {
      now: tick,
      stop: function () { stopped = true; clearTimeout(timer); },
      start: function () { stopped = false; tick(); }
    };
  }

  // ---------------------------------------------------------------- Tap/hover tooltips for charts
  var tipEl;
  function showTip(target, x, y) {
    if (!tipEl) {
      tipEl = document.createElement('div');
      tipEl.className = 'chart-tip';
      document.body.appendChild(tipEl);
    }
    tipEl.innerHTML = target.getAttribute('data-tip');
    tipEl.style.display = 'block';
    var w = tipEl.offsetWidth, h = tipEl.offsetHeight;
    var left = Math.min(window.innerWidth - w - 8, Math.max(8, x - w / 2));
    var top = y - h - 14;
    if (top < 8) top = y + 18;
    tipEl.style.left = left + 'px';
    tipEl.style.top = (top + window.scrollY) + 'px';
    $$('.tip-on').forEach(function (el) { el.classList.remove('tip-on'); });
    var group = target.getAttribute('data-group');
    if (group) $$('[data-group="' + group + '"]').forEach(function (el) { el.classList.add('tip-on'); });
    else target.classList.add('tip-on');
  }
  function hideTip() {
    if (tipEl) tipEl.style.display = 'none';
    $$('.tip-on').forEach(function (el) { el.classList.remove('tip-on'); });
  }
  document.addEventListener('pointerover', function (e) {
    if (e.pointerType !== 'mouse') return;
    var t = e.target.closest && e.target.closest('[data-tip]');
    if (t) showTip(t, e.clientX, e.clientY); else hideTip();
  });
  document.addEventListener('pointermove', function (e) {
    if (e.pointerType !== 'mouse' || !tipEl || tipEl.style.display !== 'block') return;
    var t = e.target.closest && e.target.closest('[data-tip]');
    if (t) showTip(t, e.clientX, e.clientY);
  });
  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-tip]');
    if (t) showTip(t, e.clientX, e.clientY); else hideTip();
  });
  window.addEventListener('scroll', hideTip, { passive: true });

  // ---------------------------------------------------------------- Charts (plain SVG, no library)
  // Jewel tones in a fixed order, checked for colour-blind separation against the white card surface.
  var SERIES = ['#b8862a', '#a3304a', '#008f86', '#8a4fb0', '#d9653f', '#3a66c4'];
  var OTHER = '#b3a690';
  var SURFACE = '#ffffff';

  /** Ranked list with a thin bar per person. rows: [{name, emoji, value, sub}] */
  function rankBars(rows, opts) {
    opts = opts || {};
    if (!rows.length) return '<p class="empty">' + esc(opts.empty || 'Nothing yet.') + '</p>';
    var max = Math.max.apply(null, rows.map(function (r) { return r.value; })) || 1;
    return '<ol class="rank">' + rows.map(function (r, i) {
      var pct = Math.max(2, (r.value / max) * 100);
      var medal = ['🥇', '🥈', '🥉'][i] || (i + 1);
      var tip = '<b>' + esc(r.emoji || '') + ' ' + esc(r.name) + '</b><br>' + esc(opts.format(r.value)) + (r.sub ? '<br>' + esc(r.sub) : '');
      return '<li data-tip="' + esc(tip) + '"><span class="rank-pos">' + medal + '</span>' +
        '<span class="rank-body"><span class="rank-line"><span class="rank-name">' + esc(r.emoji || '') + ' ' + esc(r.name) + '</span>' +
        '<span class="rank-val">' + esc(opts.format(r.value)) + '</span></span>' +
        '<span class="rank-track"><span class="rank-fill" style="width:' + pct.toFixed(1) + '%"></span></span></span></li>';
    }).join('') + '</ol>';
  }

  /** Pie of counts with a labelled legend. items: [{name, count}] */
  function pie(items, opts) {
    opts = opts || {};
    if (!items.length) return '<p class="empty">' + esc(opts.empty || 'No spirits ordered yet.') + '</p>';
    var list = items.slice(0, SERIES.length);
    var rest = items.slice(SERIES.length);
    if (rest.length) {
      list = items.slice(0, SERIES.length - 1);
      var otherCount = items.slice(SERIES.length - 1).reduce(function (a, b) { return a + b.count; }, 0);
      list.push({ name: 'Other', count: otherCount, other: true });
    }
    var total = list.reduce(function (a, b) { return a + b.count; }, 0);
    var cx = 100, cy = 100, r = 92, a0 = -Math.PI / 2;
    var slices = list.map(function (it, i) {
      var colour = it.other ? OTHER : SERIES[i];
      var frac = it.count / total;
      var pct = Math.round(frac * 100);
      var tip = '<b>' + esc(it.name) + '</b><br>' + plural(it.count, 'drink') + ' · ' + pct + '%';
      var path;
      if (list.length === 1) {
        path = '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '"';
      } else {
        var a1 = a0 + frac * Math.PI * 2;
        var large = frac > 0.5 ? 1 : 0;
        path = '<path d="M' + cx + ' ' + cy + ' L' + (cx + r * Math.cos(a0)).toFixed(2) + ' ' + (cy + r * Math.sin(a0)).toFixed(2) +
          ' A' + r + ' ' + r + ' 0 ' + large + ' 1 ' + (cx + r * Math.cos(a1)).toFixed(2) + ' ' + (cy + r * Math.sin(a1)).toFixed(2) + ' Z"';
        a0 = a1;
      }
      var g = 'pie-' + i;
      return {
        svg: path + ' fill="' + colour + '" stroke="' + SURFACE + '" stroke-width="2" stroke-linejoin="round" class="pie-slice" data-group="' + g + '" data-tip="' + esc(tip) + '"/>',
        legend: '<li data-group="' + g + '" data-tip="' + esc(tip) + '"><span class="swatch" style="background:' + colour + '"></span>' +
          '<span class="lg-name">' + esc(it.name) + '</span><span class="lg-val">' + pct + '%</span></li>'
      };
    });
    return '<div class="pie-wrap"><svg viewBox="0 0 200 200" class="pie" role="img" aria-label="' + esc(opts.label || 'Pie chart') + '">' +
      slices.map(function (s) { return s.svg; }).join('') + '</svg>' +
      '<ul class="legend">' + slices.map(function (s) { return s.legend; }).join('') + '</ul></div>';
  }

  /** Column chart of orders per time slot between start and end. */
  function timeBars(times, start, end, opts) {
    opts = opts || {};
    if (!times.length) return '<p class="empty">No orders yet.</p>';
    start = start || Math.min.apply(null, times);
    end = Math.max(end || Date.now(), Math.max.apply(null, times));
    var span = end - start;
    var slot = span <= 3 * 3600e3 ? 15 * 60e3 : (span <= 8 * 3600e3 ? 30 * 60e3 : 60 * 60e3);
    var first = Math.floor(start / slot) * slot;
    var n = Math.max(1, Math.ceil((end - first + 1) / slot));
    var counts = new Array(n).fill(0);
    times.forEach(function (t) { var i = Math.floor((t - first) / slot); if (i >= 0 && i < n) counts[i]++; });
    var max = Math.max.apply(null, counts) || 1;
    var W = 320, H = 150, padL = 22, padB = 22, padT = 8;
    var plotW = W - padL - 4, plotH = H - padB - padT;
    var bw = plotW / n;
    var gap = Math.min(4, bw * 0.25);
    var labelEvery = Math.ceil(n / 5);
    var bars = counts.map(function (c, i) {
      var h = c ? Math.max(3, (c / max) * plotH) : 0;
      var x = padL + i * bw + gap / 2;
      var y = padT + plotH - h;
      var w = Math.max(1, bw - gap);
      var tip = '<b>' + clock(first + i * slot) + ' to ' + clock(first + (i + 1) * slot) + '</b><br>' + plural(c, 'order');
      var rr = Math.min(4, w / 2, h);
      var shape = h ? '<path class="col" d="M' + x + ' ' + (y + h) + ' V' + (y + rr) + ' Q' + x + ' ' + y + ' ' + (x + rr) + ' ' + y +
        ' H' + (x + w - rr) + ' Q' + (x + w) + ' ' + y + ' ' + (x + w) + ' ' + (y + rr) + ' V' + (y + h) + ' Z"/>' : '';
      var hit = '<rect class="hit" x="' + (padL + i * bw) + '" y="' + padT + '" width="' + bw + '" height="' + plotH + '" data-tip="' + esc(tip) + '"/>';
      var label = (i % labelEvery === 0) ? '<text class="axis" x="' + (padL + i * bw + bw / 2) + '" y="' + (H - 6) + '" text-anchor="middle">' + clock(first + i * slot) + '</text>' : '';
      return shape + hit + label;
    }).join('');
    var grid = '<line class="grid" x1="' + padL + '" x2="' + (W - 4) + '" y1="' + (padT + plotH) + '" y2="' + (padT + plotH) + '"/>' +
      '<line class="grid faint" x1="' + padL + '" x2="' + (W - 4) + '" y1="' + padT + '" y2="' + padT + '"/>' +
      '<text class="axis" x="' + (padL - 6) + '" y="' + (padT + 4) + '" text-anchor="end">' + max + '</text>' +
      '<text class="axis" x="' + (padL - 6) + '" y="' + (padT + plotH + 4) + '" text-anchor="end">0</text>';
    return '<svg viewBox="0 0 ' + W + ' ' + H + '" class="timebars" role="img" aria-label="' + esc(opts.label || 'Orders over time') + '">' + grid + bars + '</svg>' +
      '<p class="chart-note">Orders per ' + (slot / 60e3) + ' minutes</p>';
  }

  // Register the install helper so phones offer 'Install app' / 'Add to Home Screen'.
  if ('serviceWorker' in navigator && window.isSecureContext) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () { /* fine without it */ }); });
  }

  window.Speakeasy = {
    cfg: CFG, api: api, errorText: errorText, esc: esc, $: $, $$: $$, store: store,
    units: units, clock: clock, ago: ago, plural: plural, toast: toast,
    unlockAudio: unlockAudio, audioReady: audioReady, chime: chime, buzz: buzz, poller: poller,
    charts: { rankBars: rankBars, pie: pie, timeBars: timeBars, SERIES: SERIES }
  };
})();
