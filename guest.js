/* Guest app: join, order, track orders, stats and the end of night recap. */
(function () {
  'use strict';
  var SE = window.Speakeasy, $ = SE.$, $$ = SE.$$, esc = SE.esc, api = SE.api;

  var EMOJIS = ['🍸', '🍹', '🍺', '🍷', '🥂', '🥃', '🍾', '🧉', '🦊', '🐸', '🐙', '🦄',
    '🐯', '🐼', '🦁', '🐧', '😎', '🤠', '🥳', '👑', '🔥', '⭐', '🎩', '💃'];
  var K_ME = 'speakeasy_me', K_PROFILE = 'speakeasy_profile', K_REJOIN = 'speakeasy_rejoin';

  var S = {
    code: null, me: null, menu: null, lobby: null, orders: [], known: {}, firstLoad: true,
    stats: null, statsMode: 'tonight', closedMode: 'tonight', tab: 'order', cat: null, emoji: null,
    pollers: []
  };

  // ------------------------------------------------------------ Screens
  var SCREENS = ['scrLoading', 'scrCode', 'scrJoin', 'scrWait', 'scrApp', 'scrClosed'];
  function show(id) {
    SCREENS.forEach(function (s) { $('#' + s).hidden = s !== id; });
    $('#tabs').hidden = id !== 'scrApp';
    window.scrollTo(0, 0);
  }
  function stopPolling() { S.pollers.forEach(function (p) { p.stop(); }); S.pollers = []; }

  function setBarName(name) {
    if (!name) return;
    $$('[data-bar-name]').forEach(function (el) { el.textContent = name; });
    document.title = name;
  }
  setBarName(SE.cfg.BAR_NAME);

  // ------------------------------------------------------------ Start
  function boot() {
    var params = new URLSearchParams(location.search);
    var urlCode = (params.get('lobby') || '').trim().toUpperCase();
    S.me = SE.store(K_ME);
    var pending = SE.store(K_REJOIN);
    var code = urlCode || (S.me && S.me.code) || (pending && pending.code);
    if (!code) return showCode();
    S.code = code;
    if (S.me && S.me.code === code) return startApp();
    if (pending && pending.code === code) return showWait();
    showJoin();
  }

  // ------------------------------------------------------------ Enter code
  function showCode(err) {
    stopPolling();
    show('scrCode');
    $('#codeError').textContent = err || '';
    $('#codeInput').focus();
  }
  $('#codeGo').addEventListener('click', function () {
    var c = $('#codeInput').value.trim().toUpperCase();
    if (c.length !== 4) { $('#codeError').textContent = 'The code is 4 letters.'; return; }
    S.code = c;
    history.replaceState(null, '', '?lobby=' + encodeURIComponent(c));
    showJoin();
  });
  $('#codeInput').addEventListener('keydown', function (e) { if (e.key === 'Enter') $('#codeGo').click(); });

  // ------------------------------------------------------------ Join
  function showJoin(err) {
    stopPolling();
    show('scrLoading');
    api('lobbyInfo', { code: S.code }).then(function (res) {
      setBarName(res.barName);
      if (res.lobby.status !== 'Open') {
        // Bar has closed: show the recap for whoever was here, or a closed notice.
        if (S.me && S.me.code === S.code) return startApp();
        return showCode('That bar has closed for the night.');
      }
      $('#joinLobbyName').textContent = res.lobby.name;
      var profile = SE.store(K_PROFILE) || {};
      if (!$('#nameInput').value) $('#nameInput').value = profile.name || '';
      S.emoji = S.emoji || profile.emoji || EMOJIS[Math.floor(Math.random() * 8)];
      renderEmojiGrid();
      $('#joinError').textContent = err || '';
      $('#takenBox').hidden = true;
      show('scrJoin');
    }).catch(function (e) {
      if (e.code === 'NO_LOBBY') return showCode(SE.errorText(e));
      show('scrJoin');
      $('#joinError').textContent = SE.errorText(e);
    });
  }

  function renderEmojiGrid() {
    $('#emojiGrid').innerHTML = EMOJIS.map(function (e) {
      return '<button type="button" data-e="' + e + '" class="' + (e === S.emoji ? 'on' : '') + '" aria-label="' + e + '">' + e + '</button>';
    }).join('');
  }
  $('#emojiGrid').addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    S.emoji = b.getAttribute('data-e');
    renderEmojiGrid();
  });
  $('#nameInput').addEventListener('input', function () { $('#takenBox').hidden = true; $('#joinError').textContent = ''; });
  $('#nameInput').addEventListener('keydown', function (e) { if (e.key === 'Enter') $('#joinBtn').click(); });

  $('#joinBtn').addEventListener('click', function () {
    var name = $('#nameInput').value.trim();
    if (!name) { $('#joinError').textContent = 'Please enter your name.'; return; }
    var btn = this;
    btn.disabled = true;
    SE.unlockAudio();
    api('join', { code: S.code, name: name, emoji: S.emoji }).then(function (res) {
      S.me = { code: S.code, id: res.guest.id, name: res.guest.name, emoji: res.guest.emoji, token: res.guest.token };
      SE.store(K_ME, S.me);
      SE.store(K_PROFILE, { name: res.guest.name, emoji: res.guest.emoji });
      startApp();
    }).catch(function (e) {
      $('#joinError').textContent = SE.errorText(e);
      $('#takenBox').hidden = e.code !== 'NAME_TAKEN';
      if (e.code === 'LOBBY_CLOSED') showCode('That bar has closed for the night.');
    }).then(function () { btn.disabled = false; });
  });

  $('#rejoinBtn').addEventListener('click', function () {
    var name = $('#nameInput').value.trim();
    var btn = this;
    btn.disabled = true;
    api('requestRejoin', { code: S.code, name: name }).then(function (res) {
      SE.store(K_REJOIN, { code: S.code, requestId: res.requestId, token: res.token, name: name });
      showWait();
    }).catch(function (e) {
      $('#joinError').textContent = SE.errorText(e);
    }).then(function () { btn.disabled = false; });
  });

  // ------------------------------------------------------------ Waiting for reconnect approval
  function showWait() {
    stopPolling();
    var p = SE.store(K_REJOIN);
    $('#waitName').textContent = p.name;
    show('scrWait');
    var poll = SE.poller(function () {
      return api('rejoinStatus', { requestId: p.requestId, token: p.token }).then(function (res) {
        if (res.status === 'Approved') {
          poll.stop();
          S.me = { code: res.lobbyCode, id: res.guest.id, name: res.guest.name, emoji: res.guest.emoji, token: res.guest.token };
          S.code = res.lobbyCode;
          SE.store(K_ME, S.me);
          SE.store(K_REJOIN, null);
          SE.store(K_PROFILE, { name: S.me.name, emoji: S.me.emoji });
          SE.toast('Welcome back, ' + S.me.name + '!', 'good');
          startApp();
        } else if (res.status === 'Declined') {
          poll.stop();
          SE.store(K_REJOIN, null);
          showJoin('The bar did not approve the reconnect. Choose a different name or ask the bar.');
        }
      }).catch(function (e) {
        if (e.code === 'AUTH') { poll.stop(); SE.store(K_REJOIN, null); showJoin(); }
      });
    }, 4000);
    S.pollers.push(poll);
    poll.start();
  }
  $('#waitCancel').addEventListener('click', function () { SE.store(K_REJOIN, null); showJoin(); });

  // ------------------------------------------------------------ Main app
  function startApp() {
    stopPolling();
    S.firstLoad = true;
    S.known = {};
    $('#meEmoji').textContent = S.me.emoji;
    $('#meName').textContent = S.me.name;
    $('#lobbyCode').textContent = S.code;
    show('scrLoading');

    var statePoll = SE.poller(refresh, 8000);
    var menuPoll = SE.poller(loadMenu, 30000);
    var statsPoll = SE.poller(function () {
      if (S.tab === 'stats' || (S.lobby && S.lobby.status !== 'Open')) return loadStats();
    }, 20000);
    S.pollers.push(statePoll, menuPoll, statsPoll);
    menuPoll.start();
    statePoll.start();
    statsPoll.start();
  }

  function creds() { return { code: S.code, guestId: S.me.id, token: S.me.token }; }

  function refresh() {
    return api('guestState', creds()).then(function (res) {
      S.lobby = res.lobby;
      $('#lobbyName').textContent = res.lobby.name;
      if (res.lobby.status !== 'Open') return showClosed(res.orders);
      if ($('#scrApp').hidden) { show('scrApp'); setTab(S.tab); }
      noticeChanges(res.orders);
      S.orders = res.orders;
      renderMessage();
      renderMine();
    }).catch(function (e) {
      if (e.code === 'AUTH') {
        SE.store(K_ME, null);
        S.me = null;
        showJoin('You were signed out on this phone because your name was reconnected on another one. Ask the bar if that was not you.');
      } else if (e.code === 'NO_LOBBY') {
        SE.store(K_ME, null);
        showCode(SE.errorText(e));
      } else if (!$('#scrLoading').hidden) {
        show('scrCode');
        $('#codeError').textContent = SE.errorText(e);
      } else {
        SE.toast(SE.errorText(e), 'bad');
      }
    });
  }

  /** Pops a message when the bar starts or finishes one of my drinks. */
  function noticeChanges(orders) {
    orders.forEach(function (o) {
      var before = S.known[o.id];
      if (!S.firstLoad && before && before !== o.status) {
        if (o.status === 'Making') { SE.toast('The bar is making your ' + o.drink + ' 🍸'); SE.buzz(80); }
        if (o.status === 'Done') { SE.toast('Your ' + o.drink + ' is ready! 🎉', 'good'); SE.buzz([120, 80, 120]); SE.chime(false); }
        if (o.status === 'Cancelled' && before !== 'Cancelled') SE.toast('The bar cancelled your ' + o.drink, 'bad');
      }
      S.known[o.id] = o.status;
    });
    S.firstLoad = false;
  }

  function renderMessage() {
    var l = S.lobby;
    var key = 'speakeasy_msg_' + S.code;
    if (!l.message || !l.messageAt || (SE.store(key) || 0) >= l.messageAt) { $('#msgBanner').innerHTML = ''; return; }
    $('#msgBanner').innerHTML = '<div class="banner"><span class="icon">📣</span><span class="txt"><small>From the bar, ' + SE.ago(l.messageAt) +
      '</small>' + esc(l.message) + '</span><button aria-label="Dismiss" id="msgClose">×</button></div>';
    $('#msgClose').addEventListener('click', function () { SE.store(key, l.messageAt); renderMessage(); });
  }

  // ------------------------------------------------------------ Tabs
  function setTab(tab) {
    S.tab = tab;
    $$('#tabs button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-tab') === tab); });
    $('#paneOrder').hidden = tab !== 'order';
    $('#paneMine').hidden = tab !== 'mine';
    $('#paneStats').hidden = tab !== 'stats';
    if (tab === 'stats') { renderStats(); loadStats(); }
    window.scrollTo(0, 0);
  }
  $('#tabs').addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (b) setTab(b.getAttribute('data-tab'));
  });

  // ------------------------------------------------------------ Menu
  function loadMenu() {
    return api('menu').then(function (res) {
      S.menu = res.menu;
      setBarName(res.menu.barName);
      if (!S.cat || S.menu.categories.indexOf(S.cat) < 0) S.cat = S.menu.categories[0];
      renderMenu();
    }).catch(function () { /* next poll will try again */ });
  }

  function renderMenu() {
    if (!S.menu) return;
    $('#catChips').innerHTML = S.menu.categories.map(function (c) {
      return '<button data-cat="' + esc(c) + '" class="' + (c === S.cat ? 'on' : '') + '">' + esc(c) + '</button>';
    }).join('');
    var items = S.menu.items.filter(function (i) { return i.category === S.cat; });
    $('#drinkList').innerHTML = items.map(function (i) {
      var idx = S.menu.items.indexOf(i);
      return '<button class="drink' + (i.inStock ? '' : ' out') + '" data-i="' + idx + '"' + (i.inStock ? '' : ' aria-disabled="true"') + '>' +
        '<span class="em">' + esc(i.emoji || '🍹') + '</span>' +
        '<span><span class="nm">' + esc(i.name) + '</span><br><span class="ds">' + esc(i.description || (i.alcoholic ? '' : 'Non-alcoholic')) + '</span></span>' +
        '<span class="go">' + (i.inStock ? '+' : 'Out') + '</span></button>';
    }).join('') || '<p class="empty">Nothing in this section yet.</p>';
  }
  $('#catChips').addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    S.cat = b.getAttribute('data-cat');
    renderMenu();
  });
  $('#drinkList').addEventListener('click', function (e) {
    var b = e.target.closest('.drink');
    if (!b) return;
    var item = S.menu.items[+b.getAttribute('data-i')];
    if (!item.inStock) { SE.toast("Sorry, that's out of stock"); return; }
    openItem(item, null);
  });
  $('#buildBtn').addEventListener('click', function () { openBuilder(null); });

  // ------------------------------------------------------------ Bottom sheet
  function openSheet(html) {
    $('#sheet').innerHTML = '<div class="grab"></div>' + html;
    $('#sheetBg').classList.add('open');
    $('#sheet').classList.add('open');
    $('#sheet').scrollTop = 0;
  }
  function closeSheet() {
    $('#sheetBg').classList.remove('open');
    $('#sheet').classList.remove('open');
  }
  $('#sheetBg').addEventListener('click', closeSheet);

  function seg(name, options, value) {
    return '<div class="seg" data-seg="' + name + '">' + options.map(function (o) {
      return '<button type="button" data-v="' + o + '" class="' + (o === value ? 'on' : '') + '">' + o + '</button>';
    }).join('') + '</div>';
  }

  // A drink from the menu
  function openItem(item, existing) {
    var st = {
      strength: existing && existing.strength === 'Double' ? 'Double' : 'Single',
      size: existing && existing.size ? existing.size : 'Tall'
    };
    function draw() {
      var u = item.units * (item.allowDouble && st.strength === 'Double' ? 2 : 1);
      var details = [];
      if (item.allowDouble) details.push(st.strength);
      if (item.allowSize) details.push(st.size);
      openSheet(
        '<div class="head"><span class="big-em">' + esc(item.emoji || '🍹') + '</span><div><h3>' + esc(item.name) + '</h3>' +
        '<p class="sub" style="margin:0">' + esc(item.description || item.category) + '</p></div></div>' +
        (item.allowDouble ? '<p class="opt-label">Strength</p>' + seg('strength', ['Single', 'Double'], st.strength) : '') +
        (item.allowSize ? '<p class="opt-label">Size</p>' + seg('size', ['Short', 'Tall'], st.size) : '') +
        '<div class="summary-line"><span class="what">' + esc(item.name) + (details.length ? ' <span class="u">(' + esc(details.join(', ')) + ')</span>' : '') + '</span>' +
        '<span class="u">' + (item.alcoholic ? esc(SE.units(u)) : 'Alcohol free') + '</span></div>' +
        '<p class="error" id="sheetErr"></p>' +
        '<div class="btn-row"><button class="btn ghost" id="sheetCancel">Back</button><button class="btn primary" id="sheetGo">' + (existing ? 'Update order' : 'Order') + '</button></div>'
      );
      bindSegs(st, draw);
      $('#sheetCancel').addEventListener('click', closeSheet);
      $('#sheetGo').addEventListener('click', function () {
        submit({ type: 'menu', item: item.name, strength: st.strength, size: st.size }, existing, this);
      });
    }
    draw();
  }

  // Build your own
  function openBuilder(existing) {
    var b = {
      spirit: existing ? existing.spirit || '' : '',
      mixer: existing ? existing.mixer || '' : '',
      strength: existing && existing.strength === 'Double' ? 'Double' : 'Single',
      size: existing && existing.size ? existing.size : 'Tall'
    };
    function grid(kind, list, value, noneLabel) {
      return '<div class="pick-grid" data-pick="' + kind + '">' +
        '<button type="button" data-v="" class="' + (value === '' ? 'on' : '') + '"><span class="e">🚫</span>' + noneLabel + '</button>' +
        list.map(function (x) {
          return '<button type="button" data-v="' + esc(x.name) + '" class="' + (x.name === value ? 'on' : '') + '"' + (x.inStock ? '' : ' disabled') + '>' +
            '<span class="e">' + esc(x.emoji || '•') + '</span>' + esc(x.name) + '</button>';
        }).join('') + '</div>';
    }
    function draw() {
      var spirit = S.menu.spirits.filter(function (s) { return s.name === b.spirit; })[0];
      var name = b.spirit && b.mixer ? b.spirit + ' & ' + b.mixer : (b.spirit ? b.spirit + ' (neat)' : (b.mixer || 'Pick something'));
      var details = [];
      if (b.spirit) details.push(b.strength);
      if (b.spirit && b.mixer) details.push(b.size);
      var u = spirit ? spirit.units * (b.strength === 'Double' ? 2 : 1) : 0;
      var scroll = $('#sheet').scrollTop;
      openSheet(
        '<h3>🧪 Build your own</h3><p class="sub">A spirit with a mixer, a spirit on its own, or just a mixer.</p>' +
        '<p class="opt-label">Spirit</p>' + grid('spirit', S.menu.spirits, b.spirit, 'No spirit') +
        '<p class="opt-label">Mixer</p>' + grid('mixer', S.menu.mixers, b.mixer, 'Neat') +
        (b.spirit ? '<p class="opt-label">Strength</p>' + seg('strength', ['Single', 'Double'], b.strength) : '') +
        (b.spirit && b.mixer ? '<p class="opt-label">Size</p>' + seg('size', ['Short', 'Tall'], b.size) : '') +
        '<div class="summary-line"><span class="what">' + esc(name) + (details.length ? ' <span class="u">(' + esc(details.join(', ')) + ')</span>' : '') + '</span>' +
        '<span class="u">' + (b.spirit ? esc(SE.units(u)) : (b.mixer ? 'Alcohol free' : '')) + '</span></div>' +
        '<p class="error" id="sheetErr"></p>' +
        '<div class="btn-row"><button class="btn ghost" id="sheetCancel">Back</button><button class="btn primary" id="sheetGo"' +
        (b.spirit || b.mixer ? '' : ' disabled') + '>' + (existing ? 'Update order' : 'Order') + '</button></div>'
      );
      $('#sheet').scrollTop = scroll;
      $$('[data-pick]', $('#sheet')).forEach(function (g) {
        g.addEventListener('click', function (e) {
          var btn = e.target.closest('button');
          if (!btn || btn.disabled) return;
          b[g.getAttribute('data-pick')] = btn.getAttribute('data-v');
          draw();
        });
      });
      bindSegs(b, draw);
      $('#sheetCancel').addEventListener('click', closeSheet);
      $('#sheetGo').addEventListener('click', function () {
        submit({ type: 'custom', spirit: b.spirit, mixer: b.mixer, strength: b.strength, size: b.size }, existing, this);
      });
    }
    draw();
  }

  function bindSegs(state, redraw) {
    $$('[data-seg]', $('#sheet')).forEach(function (s) {
      s.addEventListener('click', function (e) {
        var btn = e.target.closest('button');
        if (!btn) return;
        state[s.getAttribute('data-seg')] = btn.getAttribute('data-v');
        redraw();
      });
    });
  }

  function submit(order, existing, btn) {
    btn.disabled = true;
    SE.unlockAudio();
    var call = existing
      ? api('editOrder', Object.assign(creds(), { orderId: existing.id, order: order }))
      : api('placeOrder', Object.assign(creds(), { order: order }));
    call.then(function (res) {
      closeSheet();
      return refresh().then(function () {
        var id = existing ? existing.id : res.orderId;
        var o = S.orders.filter(function (x) { return x.id === id; })[0];
        var where = o && o.queuePos ? (o.queuePos === 1 ? "You're next in the queue." : "You're number " + o.queuePos + ' in the queue.') : '';
        SE.toast((existing ? 'Order updated. ' : 'Order sent! ') + where, 'good');
        if (!existing) SE.buzz(60);
      });
    }).catch(function (e) {
      var el = $('#sheetErr');
      if (el) el.textContent = SE.errorText(e);
      btn.disabled = false;
      if (e.code === 'OUT_OF_STOCK') loadMenu();
    });
  }

  // ------------------------------------------------------------ My orders
  function statusPill(o) {
    if (o.status === 'Queued') return '<span class="pill Queued">' + (o.queuePos === 1 ? 'Next in the queue' : 'Number ' + o.queuePos + ' in the queue') + '</span>';
    if (o.status === 'Making') return '<span class="pill Making"><span class="pulse"></span>Being made now</span>';
    if (o.status === 'Done') return '<span class="pill Done">✓ Ready</span>';
    return '<span class="pill Cancelled">Cancelled</span>';
  }

  function myTotals(orders) {
    var live = orders.filter(function (o) { return o.status !== 'Cancelled'; });
    var units = live.reduce(function (a, o) { return a + (o.alcoholic ? o.units : 0); }, 0);
    var waiting = orders.filter(function (o) { return o.status === 'Queued' || o.status === 'Making'; }).length;
    return { drinks: live.length, units: Math.round(units * 10) / 10, waiting: waiting, live: live };
  }

  function renderMine() {
    var t = myTotals(S.orders);
    $('#mineDot').hidden = !t.waiting;
    $('#mineDot').textContent = t.waiting;
    $('#myStats').innerHTML =
      '<div><b>' + t.drinks + '</b><span>drinks tonight</span></div>' +
      '<div><b>' + t.units + '</b><span>units</span></div>' +
      '<div><b>' + t.waiting + '</b><span>on the way</span></div>';
    if (!S.orders.length) {
      $('#myOrders').innerHTML = '<div class="card center"><p class="empty">No orders yet. Head to the Order tab and pick something.</p></div>';
      return;
    }
    $('#myOrders').innerHTML = S.orders.map(function (o) {
      return '<div class="order s-' + o.status + '">' +
        '<div class="row1"><span class="drink-name">' + esc(o.drink) + '</span><span class="when">' + SE.clock(o.placed) + '</span></div>' +
        (o.details ? '<div class="det">' + esc(o.details) + '</div>' : '') +
        statusPill(o) +
        (o.status === 'Queued' ? '<div class="actions"><button class="btn small ghost" data-edit="' + o.id + '">Edit</button>' +
          '<button class="btn small danger" data-cancel="' + o.id + '">Cancel</button></div>' : '') +
        '</div>';
    }).join('');
  }

  $('#myOrders').addEventListener('click', function (e) {
    var ed = e.target.closest('[data-edit]');
    var ca = e.target.closest('[data-cancel]');
    if (ed) {
      var o = S.orders.filter(function (x) { return x.id === ed.getAttribute('data-edit'); })[0];
      if (!o || !S.menu) return;
      if (o.type === 'Custom') return openBuilder(o);
      var item = S.menu.items.filter(function (i) { return i.name === o.drink; })[0];
      if (!item) return SE.toast("That drink isn't on the menu any more. Cancel it and order again.", 'bad');
      openItem(item, o);
    }
    if (ca) {
      var oc = S.orders.filter(function (x) { return x.id === ca.getAttribute('data-cancel'); })[0];
      if (!oc || !confirm('Cancel your ' + oc.drink + '?')) return;
      ca.disabled = true;
      api('cancelOrder', Object.assign(creds(), { orderId: oc.id })).then(function () {
        SE.toast('Order cancelled');
        return refresh();
      }).catch(function (err) { SE.toast(SE.errorText(err), 'bad'); refresh(); });
    }
  });

  function leave() {
    if (!confirm('Leave this bar on this phone? You can rejoin with the code, and the bar can reconnect you.')) return;
    stopPolling();
    SE.store(K_ME, null);
    S.me = null;
    history.replaceState(null, '', location.pathname);
    showCode();
  }
  $('#leaveBtn').addEventListener('click', leave);
  $('#closedLeave').addEventListener('click', leave);

  // ------------------------------------------------------------ Stats
  function loadStats() {
    return api('stats', { code: S.code }).then(function (res) {
      S.stats = res;
      renderStats();
      if (S.lobby && S.lobby.status !== 'Open') renderClosedStats();
    }).catch(function () { /* try again next poll */ });
  }
  function renderStats() {
    if (!S.stats) return;
    $('#statsBody').innerHTML = window.StatsView.render(S.stats, S.statsMode);
  }
  function bindToggle(sel, key, after) {
    $(sel).addEventListener('click', function (e) {
      var b = e.target.closest('button');
      if (!b) return;
      S[key] = b.getAttribute('data-mode');
      $$(sel + ' button').forEach(function (x) { x.classList.toggle('on', x === b); });
      after();
    });
  }
  bindToggle('#statsToggle', 'statsMode', renderStats);
  bindToggle('#closedToggle', 'closedMode', renderClosedStats);

  // ------------------------------------------------------------ Closed: recap
  function showClosed(orders) {
    S.orders = orders;
    if ($('#scrClosed').hidden) {
      closeSheet();
      show('scrClosed');
      renderRecap();
      loadStats();
    }
  }

  function favourite(list, key) {
    var c = {};
    list.forEach(function (o) { if (o[key]) c[o[key]] = (c[o[key]] || 0) + 1; });
    var best = Object.keys(c).sort(function (a, b) { return c[b] - c[a]; })[0];
    return best || '';
  }

  function recapData() {
    var t = myTotals(S.orders);
    var times = t.live.map(function (o) { return o.placed; });
    var rank = null;
    if (S.stats && S.stats.tonight) {
      S.stats.tonight.leaderboard.forEach(function (p, i) {
        if (rank === null && p.name.toLowerCase() === S.me.name.toLowerCase()) rank = i + 1;
      });
    }
    return {
      name: S.me.name, emoji: S.me.emoji, night: S.lobby ? S.lobby.name : '',
      drinks: t.drinks, units: t.units,
      fav: favourite(t.live, 'drink') || 'None',
      spirit: favourite(t.live.filter(function (o) { return o.alcoholic; }), 'spirit') || 'None',
      first: times.length ? SE.clock(Math.min.apply(null, times)) : '',
      last: times.length ? SE.clock(Math.max.apply(null, times)) : '',
      rank: rank
    };
  }

  function renderRecap() {
    var d = recapData();
    $('#recap').innerHTML =
      '<div class="card recap-card">' +
      '<div class="big-em">' + esc(d.emoji) + '</div>' +
      '<p class="who">' + esc(d.name) + '</p>' +
      '<p class="hint">' + esc(d.night) + '</p>' +
      '<div class="recap-grid">' +
      '<div><b>' + d.drinks + '</b><span>drinks</span></div>' +
      '<div><b>' + d.units + '</b><span>units</span></div>' +
      '<div><b>' + esc(d.fav) + '</b><span>favourite drink</span></div>' +
      '<div><b>' + esc(d.spirit) + '</b><span>favourite spirit</span></div>' +
      (d.first ? '<div><b>' + d.first + '</b><span>first order</span></div><div><b>' + d.last + '</b><span>last order</span></div>' : '') +
      (d.rank ? '<div style="grid-column:1/-1"><b>' + ordinal(d.rank) + ' on the leaderboard</b><span>tonight</span></div>' : '') +
      '</div>' +
      '<button class="btn primary block" id="shareBtn" style="margin-top:16px">📸 Share my night</button>' +
      '</div>';
    $('#shareBtn').addEventListener('click', shareRecap);
  }

  function renderClosedStats() {
    if (!S.stats) return;
    renderRecap();
    $('#closedStats').innerHTML = window.StatsView.render(S.stats, S.closedMode);
  }

  function ordinal(n) {
    var s = ['th', 'st', 'nd', 'rd'], v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
  }

  // ------------------------------------------------------------ Share image
  function shareRecap() {
    var btn = $('#shareBtn');
    btn.disabled = true;
    var fontLoad = document.fonts && document.fonts.load ? Promise.all([document.fonts.load('600 64px "Cormorant Garamond"'), document.fonts.load('italic 500 40px "Cormorant Garamond"'), document.fonts.load('26px Jost')]).catch(function () {}) : Promise.resolve();
    fontLoad.then(function () {
      var canvas = drawRecap(recapData());
      canvas.toBlob(function (blob) {
        btn.disabled = false;
        if (!blob) return SE.toast("Couldn't make the image on this phone", 'bad');
        var fileName = 'my-night-at-the-speakeasy.png';
        var file = null;
        try { file = new File([blob], fileName, { type: 'image/png' }); } catch (e) { /* older browsers */ }
        if (file && navigator.canShare && navigator.canShare({ files: [file] })) {
          navigator.share({ files: [file], title: 'My night at ' + barName() }).catch(function () { /* user closed share sheet */ });
        } else {
          var a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = fileName;
          document.body.appendChild(a);
          a.click();
          a.remove();
          SE.toast('Image saved. Share it from your photos or downloads.');
        }
      }, 'image/png');
    });
  }

  function barName() { return (S.menu && S.menu.barName) || SE.cfg.BAR_NAME || 'The Speakeasy'; }

  function drawRecap(d) {
    var W = 1080, H = 1350;
    var DISPLAY = '"Cormorant Garamond", Georgia, serif', BODY = 'Jost, system-ui, sans-serif';
    var c = document.createElement('canvas');
    c.width = W; c.height = H;
    var x = c.getContext('2d');
    x.fillStyle = '#faf5ea'; x.fillRect(0, 0, W, H);
    var glow = x.createRadialGradient(W / 2, -100, 10, W / 2, -100, 900);
    glow.addColorStop(0, 'rgba(232,210,160,0.9)'); glow.addColorStop(1, 'rgba(232,210,160,0)');
    x.fillStyle = glow; x.fillRect(0, 0, W, H);

    // Double gold frame
    x.strokeStyle = '#c9a45c'; x.lineWidth = 4;
    roundRect(x, 44, 44, W - 88, H - 88, 28); x.stroke();
    x.strokeStyle = '#e2cfa4'; x.lineWidth = 2;
    roundRect(x, 62, 62, W - 124, H - 124, 18); x.stroke();

    x.textAlign = 'center';
    x.fillStyle = '#8a6420';
    x.font = '500 28px ' + BODY;
    spaced(x, 'AN EVENING AT', W / 2, 160, 8);
    x.fillStyle = '#2b2119';
    fitText(x, barName(), W / 2, 250, W - 200, 88, DISPLAY, '600 ');
    // Ornament
    x.strokeStyle = '#c9a45c'; x.lineWidth = 2;
    x.beginPath(); x.moveTo(W / 2 - 150, 300); x.lineTo(W / 2 - 24, 300); x.moveTo(W / 2 + 24, 300); x.lineTo(W / 2 + 150, 300); x.stroke();
    x.fillStyle = '#b8862a'; x.font = '28px ' + DISPLAY; x.fillText('✦', W / 2, 310);
    x.fillStyle = '#7a6c58'; x.font = '500 30px ' + BODY;
    x.fillText(d.night, W / 2, 365);

    // Guest
    x.fillStyle = '#f1e4c8';
    x.beginPath(); x.arc(W / 2, 480, 86, 0, Math.PI * 2); x.fill();
    x.font = '110px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif';
    x.textBaseline = 'middle'; x.fillText(d.emoji, W / 2, 486); x.textBaseline = 'alphabetic';
    x.fillStyle = '#2b2119';
    fitText(x, d.name, W / 2, 650, W - 220, 80, DISPLAY, '600 ');

    var boxes = [
      [String(d.drinks), 'drinks'], [String(d.units), 'units'],
      [d.fav, 'favourite drink'], [d.spirit, 'favourite spirit']
    ];
    if (d.rank) boxes.push([ordinal(d.rank), 'on the leaderboard']);
    if (d.last) boxes.push([d.last, 'last order']);
    var bw = 420, bh = 140, gx = 36, top = 710;
    boxes.slice(0, 6).forEach(function (b, i) {
      var col = i % 2, row = Math.floor(i / 2);
      var bx = W / 2 - bw - gx / 2 + col * (bw + gx), by = top + row * (bh + 24);
      x.fillStyle = '#ffffff';
      x.strokeStyle = '#e9dec8'; x.lineWidth = 2;
      roundRect(x, bx, by, bw, bh, 16); x.fill(); x.stroke();
      x.fillStyle = '#2b2119';
      // Numbers in the sans serif so they sit level; words in the display serif.
      var numeric = /^[\d.:]/.test(b[0]);
      fitText(x, b[0], bx + bw / 2, by + 76, bw - 40, numeric ? 50 : 58, numeric ? BODY : DISPLAY, numeric ? '500 ' : '600 ');
      x.font = '26px ' + BODY;
      x.fillStyle = '#7a6c58';
      x.fillText(b[1], bx + bw / 2, by + 116);
    });

    x.fillStyle = '#8a6420';
    x.font = 'italic 500 40px ' + DISPLAY;
    x.fillText('Cheers for coming', W / 2, H - 120);
    return c;
  }

  function spaced(x, text, cx, y, gap) {
    var chars = Array.from(text);
    var widths = chars.map(function (ch) { return x.measureText(ch).width; });
    var total = widths.reduce(function (a, b) { return a + b; }, 0) + gap * (chars.length - 1);
    var px = cx - total / 2;
    x.textAlign = 'left';
    chars.forEach(function (ch, i) { x.fillText(ch, px, y); px += widths[i] + gap; });
    x.textAlign = 'center';
  }

  function fitText(x, text, cx, y, maxW, size, family, weight) {
    weight = weight || '';
    var s = size;
    do { x.font = weight + s + 'px ' + family; s -= 2; } while (x.measureText(text).width > maxW && s > 20);
    x.fillText(text, cx, y);
  }

  function roundRect(x, l, t, w, h, r) {
    x.beginPath();
    x.moveTo(l + r, t); x.arcTo(l + w, t, l + w, t + h, r); x.arcTo(l + w, t + h, l, t + h, r);
    x.arcTo(l, t + h, l, t, r); x.arcTo(l, t, l + w, t, r); x.closePath();
  }

  boot();
})();
