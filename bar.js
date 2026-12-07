/* Bar phone: open and close the bar, work the queue, stock, messages and reconnects. */
(function () {
  'use strict';
  var SE = window.Speakeasy, $ = SE.$, $$ = SE.$$, esc = SE.esc;
  var K_PIN = 'speakeasy_pin', K_UNDO = 'speakeasy_undo';

  var S = { pin: SE.store(K_PIN), state: null, seen: null, seenRejoin: null, poll: null, wakeLock: null, busy: {} };

  function api(action, data) { return SE.api(action, Object.assign({ pin: S.pin }, data || {})); }

  function setBarName(name) {
    if (!name) return;
    $$('[data-bar-name]').forEach(function (el) { el.textContent = name; });
  }
  setBarName(SE.cfg.BAR_NAME);

  // ------------------------------------------------------------ PIN
  function showPin(err) {
    if (S.poll) S.poll.stop();
    $('#scrPin').hidden = false;
    $('#scrBar').hidden = true;
    $('#pinError').textContent = err || '';
  }
  $('#pinGo').addEventListener('click', function () {
    var pin = $('#pinInput').value.trim();
    if (!pin) return;
    var btn = this;
    btn.disabled = true;
    SE.unlockAudio();
    keepAwake();
    SE.api('barLogin', { pin: pin }).then(function (res) {
      S.pin = pin;
      SE.store(K_PIN, pin);
      setBarName(res.barName);
      start();
    }).catch(function (e) {
      $('#pinError').textContent = SE.errorText(e);
    }).then(function () { btn.disabled = false; });
  });
  $('#pinInput').addEventListener('keydown', function (e) { if (e.key === 'Enter') $('#pinGo').click(); });

  // ------------------------------------------------------------ Sound and screen
  function keepAwake() {
    if (!('wakeLock' in navigator) || document.visibilityState !== 'visible') return;
    navigator.wakeLock.request('screen').then(function (lock) { S.wakeLock = lock; }).catch(function () { /* not allowed, fine */ });
  }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') keepAwake(); });

  function updateSoundBtn() { $('#soundBtn').hidden = SE.audioReady(); }
  $('#soundBtn').addEventListener('click', function () {
    SE.unlockAudio();
    keepAwake();
    setTimeout(function () { SE.chime(false); updateSoundBtn(); }, 50);
  });
  document.addEventListener('pointerdown', function () {
    if (!SE.audioReady()) { SE.unlockAudio(); setTimeout(updateSoundBtn, 100); }
    if (!S.wakeLock || S.wakeLock.released) keepAwake();
  });

  // ------------------------------------------------------------ Main loop
  function start() {
    $('#scrPin').hidden = true;
    $('#scrBar').hidden = false;
    updateSoundBtn();
    if (S.poll) S.poll.stop();
    S.poll = SE.poller(refresh, 4000);
    S.poll.start();
    showUndo();
  }

  function refresh() {
    return api('barState').then(function (res) {
      S.state = res;
      $('#syncNote').textContent = 'Updated ' + SE.clock(Date.now());
      render();
    }).catch(function (e) {
      if (e.code === 'BAD_PIN') { SE.store(K_PIN, null); S.pin = null; return showPin('The PIN has changed. Enter the new one.'); }
      $('#syncNote').textContent = '⚠️ ' + SE.errorText(e);
    });
  }

  function render() {
    var st = S.state;
    updateSoundBtn();
    $('#noLobby').hidden = !!st.lobby;
    $('#lobbyView').hidden = !st.lobby;
    if (!st.lobby) {
      S.seen = null;
      var last = st.lastLobby;
      $('#lastLobby').hidden = !last;
      if (last) {
        $('#lastLobby').innerHTML = '<h2>Last night</h2><p style="margin:0"><b>' + esc(last.name) + '</b><br><span class="hint">Closed ' +
          (last.closed ? new Date(last.closed).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '') +
          '</span></p><button class="btn ghost small" id="lastStats" style="margin-top:10px">📊 See the stats</button>';
        $('#lastStats').addEventListener('click', function () { openStats(last.code); });
      }
      return;
    }
    var l = st.lobby;
    $('#lobbyTitle').textContent = l.name;
    $('#lobbyCode').textContent = l.code;
    $('#guestCount').textContent = SE.plural(st.guests, 'guest');
    $('#signBtn').href = 'sign.html?lobby=' + encodeURIComponent(l.code);
    $('#currentMsg').innerHTML = l.message ? '<div class="banner"><span class="icon">📣</span><span class="txt"><small>Showing to guests</small>' + esc(l.message) +
      '</span><button aria-label="Clear message" id="clearMsg">×</button></div>' : '';
    if (l.message) $('#clearMsg').addEventListener('click', function () { sendMessage(''); });

    // New order or reconnect alerts
    var ids = st.orders.map(function (o) { return o.id; });
    var fresh = S.seen ? ids.filter(function (id) { return !S.seen[id]; }) : [];
    var rj = st.rejoins.map(function (r) { return r.id; });
    var freshRj = S.seenRejoin ? rj.filter(function (id) { return !S.seenRejoin[id]; }) : [];
    if (fresh.length || freshRj.length) { SE.chime(true); SE.buzz([200, 100, 200]); }
    S.seen = {}; ids.forEach(function (id) { S.seen[id] = true; });
    S.seenRejoin = {}; rj.forEach(function (id) { S.seenRejoin[id] = true; });
    document.title = (st.orders.length ? '(' + st.orders.length + ') ' : '') + 'Bar phone';

    $('#rejoins').innerHTML = st.rejoins.map(function (r) {
      return '<div class="card rejoin"><b>' + esc(r.name) + '</b> wants to reconnect on a new phone.<p class="hint" style="margin:4px 0 10px">Only approve if it really is them, in person.</p>' +
        '<div class="btn-row"><button class="btn gold small" data-rj="' + r.id + '" data-ok="1">Approve</button>' +
        '<button class="btn ghost small" data-rj="' + r.id + '" data-ok="0">Decline</button></div></div>';
    }).join('');

    $('#queueCount').textContent = st.orders.length ? st.orders.length : '';
    $('#queue').innerHTML = st.orders.length ? st.orders.map(function (o) {
      var isNew = fresh.indexOf(o.id) >= 0;
      return '<div class="card order queue-order s-' + o.status + (isNew ? ' new' : '') + '">' +
        '<div class="row1"><span class="who"><span class="qnum">' + o.queuePos + '</span>' + esc(o.emoji) + ' ' + esc(o.guest) + '</span>' +
        '<span class="when">' + SE.ago(o.placed) + '</span></div>' +
        '<div class="drink-name" style="margin-top:6px">' + esc(o.drink) + '</div>' +
        (o.details ? '<div class="det">' + esc(o.details) + '</div>' : '') +
        (o.status === 'Making' ? '<span class="pill Making"><span class="pulse"></span>Making</span>' : '') +
        '<div class="actions">' +
        (o.status === 'Queued' ? '<button class="btn making" data-id="' + o.id + '" data-s="Making">Making</button>' : '') +
        '<button class="btn done" data-id="' + o.id + '" data-s="Done">Done</button>' +
        '<button class="btn danger" data-id="' + o.id + '" data-s="Cancelled" style="flex:0 0 auto">Cancel</button>' +
        '</div></div>';
    }).join('') : '<div class="card center"><p class="empty" style="font-size:16px">All caught up. 🍸</p></div>';

    $('#recent').innerHTML = st.recent.length ? st.recent.map(function (o) {
      return '<div class="order s-' + o.status + '" style="padding:10px 14px"><div class="row1"><span>' + esc(o.emoji) + ' <b>' + esc(o.guest) + '</b>: ' +
        esc(o.drink) + (o.details ? ' <span class="det">(' + esc(o.details) + ')</span>' : '') + '</span>' +
        '<span class="when">' + (o.status === 'Done' ? '✓ ' : '✕ ') + SE.clock(o.updated) + '</span></div></div>';
    }).join('') : '<p class="empty">Nothing yet.</p>';
  }

  // ------------------------------------------------------------ Queue actions
  $('#queue').addEventListener('click', function (e) {
    var b = e.target.closest('[data-s]');
    if (!b) return;
    var id = b.getAttribute('data-id'), status = b.getAttribute('data-s');
    if (S.busy[id]) return;
    var order = S.state.orders.filter(function (o) { return o.id === id; })[0];
    S.busy[id] = true;
    $$('[data-id="' + id + '"]').forEach(function (x) { x.disabled = true; });
    api('setStatus', { orderId: id, status: status }).then(function () {
      var words = { Making: 'Making', Done: 'Done', Cancelled: 'Cancelled' }[status];
      SE.store(K_UNDO, { orderId: id, text: words + ': ' + order.drink + ' for ' + order.guest, at: Date.now() });
      showUndo();
      return refresh();
    }).catch(function (err) {
      SE.toast(SE.errorText(err), 'bad');
      refresh();
    }).then(function () { delete S.busy[id]; });
  });

  function showUndo() {
    var u = SE.store(K_UNDO);
    // Undo stays available for 10 minutes after the last tap.
    if (!u || Date.now() - u.at > 10 * 60e3) { $('#undoBar').hidden = true; return; }
    $('#undoText').textContent = u.text;
    $('#undoBar').hidden = false;
  }
  setInterval(showUndo, 30000);
  $('#undoBtn').addEventListener('click', function () {
    var u = SE.store(K_UNDO);
    if (!u) return;
    var btn = this;
    btn.disabled = true;
    api('undo', { orderId: u.orderId }).then(function () {
      SE.store(K_UNDO, null);
      showUndo();
      SE.toast('Undone');
      return refresh();
    }).catch(function (err) {
      SE.toast(SE.errorText(err), 'bad');
      SE.store(K_UNDO, null);
      showUndo();
    }).then(function () { btn.disabled = false; });
  });

  // ------------------------------------------------------------ Reconnect approvals
  $('#rejoins').addEventListener('click', function (e) {
    var b = e.target.closest('[data-rj]');
    if (!b) return;
    var ok = b.getAttribute('data-ok') === '1';
    b.disabled = true;
    api('rejoinDecision', { requestId: b.getAttribute('data-rj'), approve: ok }).then(function () {
      SE.toast(ok ? 'Reconnected' : 'Declined');
      return refresh();
    }).catch(function (err) { SE.toast(SE.errorText(err), 'bad'); });
  });

  // ------------------------------------------------------------ Open and close
  $('#openBtn').addEventListener('click', function () {
    var btn = this;
    btn.disabled = true;
    SE.unlockAudio();
    keepAwake();
    api('openLobby', { name: $('#lobbyNameInput').value }).then(function (res) {
      $('#lobbyNameInput').value = '';
      SE.store(K_UNDO, null);
      showUndo();
      openSheet('<h3>🍸 The bar is open</h3><p class="sub">Tonight\'s code is <b style="color:var(--gold-ink);letter-spacing:3px">' + esc(res.lobby.code) + '</b>. Print the sign so guests can scan in.</p>' +
        '<div class="btn-row"><button class="btn ghost" data-close>Later</button><a class="btn primary" target="_blank" rel="noopener" href="sign.html?lobby=' +
        encodeURIComponent(res.lobby.code) + '" data-close>🪧 Open sign</a></div>');
      return refresh();
    }).catch(function (e) {
      $('#openError').textContent = SE.errorText(e);
    }).then(function () { btn.disabled = false; });
  });

  $('#closeBtn').addEventListener('click', function () {
    var waiting = S.state.orders.length;
    openSheet('<h3>🔒 Close the bar?</h3><p class="sub">Guests will see their recap of the night.</p>' +
      (waiting
        ? '<p style="color:var(--making);font-weight:600;margin:0 0 6px">' + SE.plural(waiting, 'drink is', 'drinks are') + ' still in the queue.</p>' +
          '<p class="hint" style="margin:0 0 14px">If you made them but didn\'t tap Done, count them as served so they stay in the stats.</p>' +
          '<div class="btn-row" style="margin-bottom:10px"><button class="btn done" data-leftover="done">Count as served, then close</button></div>' +
          '<div class="btn-row" style="margin-bottom:10px"><button class="btn danger" data-leftover="cancel">Cancel them, then close</button></div>' +
          '<div class="btn-row"><button class="btn ghost" data-close>Keep the bar open</button></div>'
        : '<div class="btn-row"><button class="btn ghost" data-close>Keep it open</button><button class="btn primary" data-leftover="done">Close the bar</button></div>'));
    $$('[data-leftover]', $('#sheet')).forEach(function (b) {
      b.addEventListener('click', function () {
        $$('[data-leftover]', $('#sheet')).forEach(function (x) { x.disabled = true; });
        api('closeLobby', { leftover: b.getAttribute('data-leftover') }).then(function (res) {
          closeSheet();
          SE.store(K_UNDO, null);
          showUndo();
          SE.toast("That's last orders. Bar closed.");
          refresh();
          openStats(res.code);
        }).catch(function (e) { SE.toast(SE.errorText(e), 'bad'); closeSheet(); });
      });
    });
  });

  // ------------------------------------------------------------ Message all guests
  $('#msgBtn').addEventListener('click', function () {
    var cur = (S.state.lobby && S.state.lobby.message) || '';
    openSheet('<h3>📣 Message all guests</h3><p class="sub">Appears as a banner on every guest\'s phone.</p>' +
      '<textarea id="msgText" rows="3" maxlength="140" placeholder="e.g. Last orders in 15 minutes!">' + esc(cur) + '</textarea>' +
      '<p class="hint" id="msgCount" style="text-align:right;margin:4px 0 12px"></p>' +
      '<div class="btn-row">' + (cur ? '<button class="btn danger" id="msgClear">Remove</button>' : '<button class="btn ghost" data-close>Back</button>') +
      '<button class="btn primary" id="msgSend">Send</button></div>');
    var t = $('#msgText');
    function count() { $('#msgCount').textContent = t.value.length + ' / 140'; }
    t.addEventListener('input', count); count(); t.focus();
    $('#msgSend').addEventListener('click', function () { if (t.value.trim()) sendMessage(t.value.trim()); });
    if (cur) $('#msgClear').addEventListener('click', function () { sendMessage(''); });
  });
  function sendMessage(text) {
    api('setMessage', { text: text }).then(function () {
      closeSheet();
      SE.toast(text ? 'Message sent to everyone' : 'Message removed');
      refresh();
    }).catch(function (e) { SE.toast(SE.errorText(e), 'bad'); });
  }

  // ------------------------------------------------------------ Stock
  $('#stockBtn').addEventListener('click', function () {
    openSheet('<h3>📦 Stock</h3><p class="sub">Switch anything off when you run out. Guests see it greyed out.</p><div class="spinner"></div>');
    SE.api('menu').then(function (res) { drawStock(res.menu, 'menu'); }).catch(function (e) { SE.toast(SE.errorText(e), 'bad'); closeSheet(); });
  });
  function drawStock(menu, tab) {
    var lists = {
      menu: menu.items.map(function (i) { return { kind: 'item', name: i.name, label: (i.emoji || '') + ' ' + i.name, sub: i.category, on: i.inStock }; }),
      spirit: menu.spirits.map(function (i) { return { kind: 'spirit', name: i.name, label: (i.emoji || '') + ' ' + i.name, on: i.inStock }; }),
      mixer: menu.mixers.map(function (i) { return { kind: 'mixer', name: i.name, label: (i.emoji || '') + ' ' + i.name, on: i.inStock }; })
    };
    openSheet('<h3>📦 Stock</h3><p class="sub">Switch anything off when you run out. Guests see it greyed out.</p>' +
      '<div class="toggle" id="stockTabs">' +
      [['menu', 'Menu'], ['spirit', 'Spirits'], ['mixer', 'Mixers']].map(function (t) {
        return '<button data-t="' + t[0] + '" class="' + (t[0] === tab ? 'on' : '') + '">' + t[1] + '</button>';
      }).join('') + '</div>' +
      '<ul class="stock-list">' + lists[tab].map(function (x, i) {
        return '<li><span>' + esc(x.label) + (x.sub ? '<br><span class="hint" style="font-size:12px">' + esc(x.sub) + '</span>' : '') + '</span>' +
          '<label class="switch"><input type="checkbox" data-k="' + x.kind + '" data-i="' + i + '"' + (x.on ? ' checked' : '') + '><span></span></label></li>';
      }).join('') + '</ul><button class="btn ghost block" data-close style="margin-top:14px">Done</button>');
    $('#stockTabs').addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (b) drawStock(menu, b.getAttribute('data-t'));
    });
    $$('.stock-list input', $('#sheet')).forEach(function (inp) {
      inp.addEventListener('change', function () {
        var x = lists[tab][+inp.getAttribute('data-i')];
        var want = inp.checked;
        inp.disabled = true;
        api('setStock', { kind: x.kind, name: x.name, inStock: want }).then(function () {
          var src = tab === 'menu' ? menu.items : (tab === 'spirit' ? menu.spirits : menu.mixers);
          src.filter(function (s) { return s.name === x.name; })[0].inStock = want;
          SE.toast(x.name + (want ? ' back in stock' : ' marked out of stock'));
        }).catch(function (e) {
          inp.checked = !want;
          SE.toast(SE.errorText(e), 'bad');
        }).then(function () { inp.disabled = false; });
      });
    });
  }

  // ------------------------------------------------------------ Stats
  $('#statsBtn').addEventListener('click', function () { openStats(S.state.lobby.code); });
  function openStats(code) {
    openSheet('<h3>📊 Stats</h3><div class="spinner"></div>');
    SE.api('stats', { code: code }).then(function (res) {
      var mode = 'tonight';
      function draw() {
        openSheet('<h3>📊 ' + esc(res.lobby ? res.lobby.name : 'Stats') + '</h3>' +
          '<div class="toggle" id="barStatsToggle"><button data-mode="tonight" class="' + (mode === 'tonight' ? 'on' : '') + '">Tonight</button>' +
          '<button data-mode="all" class="' + (mode === 'all' ? 'on' : '') + '">All time</button></div>' +
          window.StatsView.render(res, mode) + '<button class="btn ghost block" data-close>Close</button>');
        $('#barStatsToggle').addEventListener('click', function (e) {
          var b = e.target.closest('button');
          if (b) { mode = b.getAttribute('data-mode'); draw(); }
        });
      }
      draw();
    }).catch(function (e) { SE.toast(SE.errorText(e), 'bad'); closeSheet(); });
  }

  // ------------------------------------------------------------ Sheet
  function openSheet(html) {
    $('#sheet').innerHTML = '<div class="grab"></div>' + html;
    $('#sheetBg').classList.add('open');
    $('#sheet').classList.add('open');
  }
  function closeSheet() {
    $('#sheetBg').classList.remove('open');
    $('#sheet').classList.remove('open');
  }
  $('#sheetBg').addEventListener('click', closeSheet);
  $('#sheet').addEventListener('click', function (e) { if (e.target.closest('[data-close]')) closeSheet(); });

  // ------------------------------------------------------------ Go
  if (S.pin) {
    SE.api('barLogin', { pin: S.pin }).then(function (res) { setBarName(res.barName); start(); })
      .catch(function (e) {
        if (e.code === 'BAD_PIN') { SE.store(K_PIN, null); S.pin = null; }
        showPin(e.code === 'BAD_PIN' ? '' : SE.errorText(e));
      });
  } else {
    showPin();
  }
})();
