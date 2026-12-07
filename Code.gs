/**
 * Steamboat's Speakeasy: Google Apps Script back end.
 *
 * Paste this whole file into Extensions > Apps Script in your Google Sheet.
 * Run setup() once, then deploy as a Web app (see README.md).
 *
 * Every request from the website is a POST with a JSON body: { action: "...", ... }
 */

// ---------------------------------------------------------------------------
// Sheet layout
// ---------------------------------------------------------------------------

var TABS = {
  settings: { name: 'Settings', headers: ['Setting', 'Value'] },
  menu: {
    name: 'Menu',
    headers: ['Category', 'Drink', 'Emoji', 'Units', 'Main spirit', 'Alcoholic',
      'Allow double', 'Allow tall/short', 'In stock', 'Description']
  },
  spirits: { name: 'Spirits', headers: ['Spirit', 'Emoji', 'Units per single', 'In stock'] },
  mixers: { name: 'Mixers', headers: ['Mixer', 'Emoji', 'In stock'] },
  lobbies: { name: 'Lobbies', headers: ['Code', 'Name', 'Opened', 'Closed', 'Status', 'Message', 'Message at'] },
  guests: { name: 'Guests', headers: ['Guest ID', 'Lobby', 'Name', 'Emoji', 'Token', 'Joined'] },
  orders: {
    name: 'Orders',
    headers: ['Order ID', 'Lobby', 'Guest ID', 'Guest', 'Emoji', 'Placed', 'Status', 'Type',
      'Drink', 'Details', 'Category', 'Spirit', 'Mixer', 'Strength', 'Size', 'Units',
      'Alcoholic', 'Updated', 'Previous status']
  },
  rejoin: { name: 'Rejoin requests', headers: ['Request ID', 'Lobby', 'Guest ID', 'Name', 'New token', 'Requested', 'Status'] }
};

var STATUS = { QUEUED: 'Queued', MAKING: 'Making', DONE: 'Done', CANCELLED: 'Cancelled' };
var BUILD_CATEGORY = 'Build your own';

// ---------------------------------------------------------------------------
// One-off setup: run this from the Apps Script editor
// ---------------------------------------------------------------------------

function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(TABS).forEach(function (key) {
    var t = TABS[key];
    var sh = ss.getSheetByName(t.name) || ss.insertSheet(t.name);
    if (sh.getLastRow() === 0) {
      sh.getRange(1, 1, 1, t.headers.length).setValues([t.headers]).setFontWeight('bold');
      sh.setFrozenRows(1);
    }
  });

  var settings = ss.getSheetByName(TABS.settings.name);
  if (settings.getLastRow() < 2) {
    settings.getRange(2, 1, 2, 2).setValues([
      ['Bar PIN', '1234'],
      ['Bar name', "Steamboat's Speakeasy"]
    ]);
    settings.getRange(2, 2, 2, 1).setNumberFormat('@');
  }

  var menu = ss.getSheetByName(TABS.menu.name);
  if (menu.getLastRow() < 2) {
    var rows = [
      // Category, Drink, Emoji, Units, Main spirit, Alcoholic, Allow double, Allow tall/short, In stock, Description
      ['Cocktails', 'Mojito', '🌿', 2, 'White rum', true, false, false, true, 'Rum, lime, mint, soda'],
      ['Cocktails', 'Espresso Martini', '☕', 2.5, 'Vodka', true, false, false, true, 'Vodka, coffee liqueur, espresso'],
      ['Cocktails', 'Margarita', '🍋', 2.5, 'Tequila', true, false, false, true, 'Tequila, triple sec, lime'],
      ['Cocktails', 'Old Fashioned', '🥃', 2, 'Whisky', true, false, false, true, 'Whisky, sugar, bitters'],
      ['Cocktails', 'Aperol Spritz', '🍊', 1.9, 'Aperol', true, false, false, true, 'Aperol, prosecco, soda'],
      ['Beer, cider and wine', 'Lager (pint)', '🍺', 2.3, '', true, false, false, true, '4% pint'],
      ['Beer, cider and wine', 'Bottled beer', '🍺', 1.7, '', true, false, false, true, '330 ml, 5%'],
      ['Beer, cider and wine', 'Cider (pint)', '🍏', 2.6, '', true, false, false, true, '4.5% pint'],
      ['Beer, cider and wine', 'Red wine', '🍷', 2.1, '', true, false, false, true, '175 ml glass'],
      ['Beer, cider and wine', 'White wine', '🥂', 2.1, '', true, false, false, true, '175 ml glass'],
      ['Beer, cider and wine', 'Prosecco', '🍾', 1.4, '', true, false, false, true, '125 ml glass'],
      ['Shots', 'Tequila shot', '🌵', 1, 'Tequila', true, false, false, true, 'With salt and lime'],
      ['Shots', 'Sambuca', '🔥', 1, 'Sambuca', true, false, false, true, ''],
      ['Shots', 'Jägerbomb', '💣', 0.9, 'Jägermeister', true, false, false, true, 'With energy drink'],
      ['Soft drinks and mocktails', 'Cola', '🥤', 0, '', false, false, false, true, ''],
      ['Soft drinks and mocktails', 'Lemonade', '🍋', 0, '', false, false, false, true, ''],
      ['Soft drinks and mocktails', 'Orange juice', '🍊', 0, '', false, false, false, true, ''],
      ['Soft drinks and mocktails', 'Virgin Mojito', '🌱', 0, '', false, false, false, true, 'Lime, mint, soda'],
      ['Soft drinks and mocktails', 'Water', '💧', 0, '', false, false, false, true, '']
    ];
    menu.getRange(2, 1, rows.length, rows[0].length).setValues(rows);
    menu.getRange(2, 6, 200, 4).insertCheckboxes();
  }

  var spirits = ss.getSheetByName(TABS.spirits.name);
  if (spirits.getLastRow() < 2) {
    var s = [
      ['Gin', '🍸', 1, true],
      ['Vodka', '🧊', 1, true],
      ['White rum', '🏝️', 1, true],
      ['Spiced rum', '🏴‍☠️', 0.9, true],
      ['Whisky', '🥃', 1, true],
      ['Tequila', '🌵', 1, true]
    ];
    spirits.getRange(2, 1, s.length, 4).setValues(s);
    spirits.getRange(2, 4, 200, 1).insertCheckboxes();
  }

  var mixers = ss.getSheetByName(TABS.mixers.name);
  if (mixers.getLastRow() < 2) {
    var m = [
      ['Tonic', '🫧', true], ['Slimline tonic', '🫧', true], ['Cola', '🥤', true],
      ['Diet cola', '🥤', true], ['Lemonade', '🍋', true], ['Ginger beer', '🫚', true],
      ['Soda water', '💧', true], ['Orange juice', '🍊', true], ['Cranberry juice', '🍒', true],
      ['Apple juice', '🍏', true]
    ];
    mixers.getRange(2, 1, m.length, 3).setValues(m);
    mixers.getRange(2, 3, 200, 1).insertCheckboxes();
  }

  var unused = ss.getSheetByName('Sheet1');
  if (unused && ss.getSheets().length > 1 && unused.getLastRow() === 0) ss.deleteSheet(unused);
}

// ---------------------------------------------------------------------------
// Web entry points
// ---------------------------------------------------------------------------

function doGet() {
  return json_({ ok: true, app: "Steamboat's Speakeasy", message: 'The bar is set up. Point the website at this URL.' });
}

function doPost(e) {
  var req;
  try {
    req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (err) {
    return json_({ ok: false, error: 'BAD_REQUEST' });
  }
  try {
    ROW_MEMO_ = {};
    var handler = ACTIONS[req.action];
    if (!handler) return json_({ ok: false, error: 'UNKNOWN_ACTION' });
    var result = handler(req) || {};
    if (result.ok === undefined) result.ok = true;
    result.now = Date.now();
    return json_(result);
  } catch (err) {
    var code = String(err && err.message || err);
    if (!/^[A-Z_]+$/.test(code)) {
      console.error(err && err.stack || err);
      return json_({ ok: false, error: 'SERVER', detail: code });
    }
    return json_({ ok: false, error: code });
  }
}

var ACTIONS = {
  // Guests
  menu: function () { return { menu: getMenu_() }; },
  lobbyInfo: function (r) {
    var lobby = findLobby_(r.code);
    if (!lobby) throw new Error('NO_LOBBY');
    return { lobby: publicLobby_(lobby), barName: setting_('Bar name') };
  },
  join: join_,
  requestRejoin: requestRejoin_,
  rejoinStatus: rejoinStatus_,
  guestState: guestState_,
  placeOrder: function (r) { return withLock_(function () { return placeOrder_(r); }); },
  editOrder: function (r) { return withLock_(function () { return editOrder_(r); }); },
  cancelOrder: function (r) { return withLock_(function () { return cancelOrder_(r); }); },
  stats: stats_,

  // Bar phone (all need the PIN)
  barLogin: function (r) { checkPin_(r); return { barName: setting_('Bar name') }; },
  barState: function (r) { checkPin_(r); return barState_(); },
  openLobby: function (r) { checkPin_(r); return withLock_(function () { return openLobby_(r); }); },
  closeLobby: function (r) { checkPin_(r); return withLock_(function () { return closeLobby_(r); }); },
  setStatus: function (r) { checkPin_(r); return withLock_(function () { return setStatus_(r); }); },
  undo: function (r) { checkPin_(r); return withLock_(function () { return undo_(r); }); },
  setMessage: function (r) { checkPin_(r); return withLock_(function () { return setMessage_(r); }); },
  setStock: function (r) { checkPin_(r); return withLock_(function () { return setStock_(r); }); },
  rejoinDecision: function (r) { checkPin_(r); return withLock_(function () { return rejoinDecision_(r); }); }
};

// ---------------------------------------------------------------------------
// Guests
// ---------------------------------------------------------------------------

function join_(r) {
  return withLock_(function () {
    var lobby = findLobby_(r.code);
    if (!lobby) throw new Error('NO_LOBBY');
    if (lobby.Status !== 'Open') throw new Error('LOBBY_CLOSED');
    var name = cleanText_(r.name, 20);
    var emoji = cleanText_(r.emoji, 6) || '🙂';
    if (!name) throw new Error('NAME_REQUIRED');
    var taken = rows_(TABS.guests).some(function (g) {
      return g.Lobby === lobby.Code && sameName_(g.Name, name);
    });
    if (taken) throw new Error('NAME_TAKEN');
    var guest = { id: uid_(), name: name, emoji: emoji, token: uid_() };
    append_(TABS.guests, { 'Guest ID': guest.id, Lobby: lobby.Code, Name: name, Emoji: emoji, Token: guest.token, Joined: new Date() });
    bust_();
    return { guest: guest, lobby: publicLobby_(lobby) };
  });
}

function requestRejoin_(r) {
  return withLock_(function () {
    var lobby = findLobby_(r.code);
    if (!lobby) throw new Error('NO_LOBBY');
    if (lobby.Status !== 'Open') throw new Error('LOBBY_CLOSED');
    var name = cleanText_(r.name, 20);
    var guest = rows_(TABS.guests).filter(function (g) {
      return g.Lobby === lobby.Code && sameName_(g.Name, name);
    })[0];
    if (!guest) throw new Error('NO_SUCH_NAME');
    var req = { id: uid_(), token: uid_() };
    append_(TABS.rejoin, {
      'Request ID': req.id, Lobby: lobby.Code, 'Guest ID': guest['Guest ID'], Name: guest.Name,
      'New token': req.token, Requested: new Date(), Status: 'Pending'
    });
    bust_();
    return { requestId: req.id, token: req.token };
  });
}

function rejoinStatus_(r) {
  var req = rows_(TABS.rejoin).filter(function (x) { return x['Request ID'] === r.requestId; })[0];
  if (!req || req['New token'] !== r.token) throw new Error('AUTH');
  if (req.Status !== 'Approved') return { status: req.Status };
  var g = rows_(TABS.guests).filter(function (x) { return x['Guest ID'] === req['Guest ID']; })[0];
  return { status: 'Approved', guest: { id: g['Guest ID'], name: g.Name, emoji: g.Emoji, token: r.token }, lobbyCode: req.Lobby };
}

function guestState_(r) {
  var lobby = findLobby_(r.code);
  if (!lobby) throw new Error('NO_LOBBY');
  var guest = authGuest_(r, lobby);
  var orders = lobbyOrders_(lobby.Code);
  var active = activeQueue_(orders);
  var mine = orders.filter(function (o) { return o['Guest ID'] === guest['Guest ID']; })
    .map(function (o) { return publicOrder_(o, active); })
    .sort(function (a, b) { return b.placed - a.placed; });
  return {
    lobby: publicLobby_(lobby),
    guest: { id: guest['Guest ID'], name: guest.Name, emoji: guest.Emoji },
    orders: mine,
    queueLength: active.length
  };
}

function placeOrder_(r) {
  var lobby = findLobby_(r.code);
  if (!lobby) throw new Error('NO_LOBBY');
  if (lobby.Status !== 'Open') throw new Error('LOBBY_CLOSED');
  var guest = authGuest_(r, lobby);
  var spec = resolveOrder_(r.order || {});
  var row = Object.assign({
    'Order ID': uid_(), Lobby: lobby.Code, 'Guest ID': guest['Guest ID'], Guest: guest.Name,
    Emoji: guest.Emoji, Placed: new Date(), Status: STATUS.QUEUED, Updated: new Date(), 'Previous status': ''
  }, spec);
  append_(TABS.orders, row);
  bust_();
  return { orderId: row['Order ID'] };
}

function editOrder_(r) {
  var lobby = findLobby_(r.code);
  if (!lobby) throw new Error('NO_LOBBY');
  if (lobby.Status !== 'Open') throw new Error('LOBBY_CLOSED');
  var guest = authGuest_(r, lobby);
  var o = findOrder_(r.orderId);
  if (!o || o['Guest ID'] !== guest['Guest ID']) throw new Error('NOT_FOUND');
  if (o.Status !== STATUS.QUEUED) throw new Error('TOO_LATE');
  var spec = resolveOrder_(r.order || {});
  spec.Updated = new Date();
  update_(TABS.orders, o._row, spec);
  bust_();
  return {};
}

function cancelOrder_(r) {
  var lobby = findLobby_(r.code);
  if (!lobby) throw new Error('NO_LOBBY');
  var guest = authGuest_(r, lobby);
  var o = findOrder_(r.orderId);
  if (!o || o['Guest ID'] !== guest['Guest ID']) throw new Error('NOT_FOUND');
  if (o.Status !== STATUS.QUEUED) throw new Error('TOO_LATE');
  update_(TABS.orders, o._row, { Status: STATUS.CANCELLED, 'Previous status': STATUS.QUEUED, Updated: new Date() });
  bust_();
  return {};
}

/** Turns what the guest picked into a checked order row (units worked out here, never trusted from the phone). */
function resolveOrder_(o) {
  var menu = getMenu_(true);
  var strength = o.strength === 'Double' ? 'Double' : 'Single';
  var size = o.size === 'Tall' ? 'Tall' : (o.size === 'Short' ? 'Short' : '');

  if (o.type === 'menu') {
    var item = menu.items.filter(function (i) { return i.name === o.item; })[0];
    if (!item) throw new Error('NOT_ON_MENU');
    if (!item.inStock) throw new Error('OUT_OF_STOCK');
    if (!item.allowDouble) strength = 'Single';
    if (!item.allowSize) size = '';
    var details = [];
    if (item.allowDouble) details.push(strength);
    if (size) details.push(size);
    return {
      Type: 'Menu', Drink: item.name, Details: details.join(', '), Category: item.category,
      Spirit: item.spirit, Mixer: '', Strength: item.allowDouble ? strength : '', Size: size,
      Units: round1_(item.units * (strength === 'Double' ? 2 : 1)), Alcoholic: item.alcoholic
    };
  }

  if (o.type === 'custom') {
    var spirit = o.spirit ? menu.spirits.filter(function (s) { return s.name === o.spirit; })[0] : null;
    var mixer = o.mixer ? menu.mixers.filter(function (m) { return m.name === o.mixer; })[0] : null;
    if (o.spirit && !spirit) throw new Error('NOT_ON_MENU');
    if (o.mixer && !mixer) throw new Error('NOT_ON_MENU');
    if (!spirit && !mixer) throw new Error('EMPTY_ORDER');
    if ((spirit && !spirit.inStock) || (mixer && !mixer.inStock)) throw new Error('OUT_OF_STOCK');
    var name;
    if (spirit && mixer) name = spirit.name + ' & ' + mixer.name;
    else if (spirit) name = spirit.name + ' (neat)';
    else name = mixer.name;
    if (!spirit) strength = '';
    if (!(spirit && mixer)) size = '';
    var d = [];
    if (strength) d.push(strength);
    if (size) d.push(size);
    return {
      Type: 'Custom', Drink: name, Details: d.join(', '), Category: BUILD_CATEGORY,
      Spirit: spirit ? spirit.name : '', Mixer: mixer ? mixer.name : '', Strength: strength, Size: size,
      Units: spirit ? round1_(spirit.units * (strength === 'Double' ? 2 : 1)) : 0, Alcoholic: !!spirit
    };
  }
  throw new Error('BAD_REQUEST');
}

// ---------------------------------------------------------------------------
// Bar phone
// ---------------------------------------------------------------------------

function barState_() {
  var lobbies = rows_(TABS.lobbies);
  var open = lobbies.filter(function (l) { return l.Status === 'Open'; })[0] || null;
  var last = lobbies.length ? lobbies[lobbies.length - 1] : null;
  var out = { lobby: open ? publicLobby_(open) : null, lastLobby: last ? publicLobby_(last) : null, orders: [], recent: [], rejoins: [], guests: 0 };
  if (!open) return out;
  var orders = lobbyOrders_(open.Code);
  var active = activeQueue_(orders);
  out.orders = active.map(function (o) { return publicOrder_(o, active); });
  out.recent = orders.filter(function (o) { return o.Status === STATUS.DONE || o.Status === STATUS.CANCELLED; })
    .sort(function (a, b) { return ms_(b.Updated) - ms_(a.Updated); })
    .slice(0, 8)
    .map(function (o) { return publicOrder_(o, active); });
  out.rejoins = rows_(TABS.rejoin).filter(function (x) { return x.Lobby === open.Code && x.Status === 'Pending'; })
    .map(function (x) { return { id: x['Request ID'], name: x.Name, at: ms_(x.Requested) }; });
  out.guests = rows_(TABS.guests).filter(function (g) { return g.Lobby === open.Code; }).length;
  return out;
}

function openLobby_(r) {
  var lobbies = rows_(TABS.lobbies);
  if (lobbies.some(function (l) { return l.Status === 'Open'; })) throw new Error('LOBBY_OPEN');
  var used = {};
  lobbies.forEach(function (l) { used[l.Code] = true; });
  var code;
  do { code = randomCode_(4); } while (used[code]);
  var name = cleanText_(r.name, 40) || (Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'EEE d MMM yyyy'));
  append_(TABS.lobbies, { Code: code, Name: name, Opened: new Date(), Closed: '', Status: 'Open', Message: '', 'Message at': '' });
  bust_();
  return { lobby: publicLobby_(findLobby_(code)) };
}

function closeLobby_(r) {
  var open = rows_(TABS.lobbies).filter(function (l) { return l.Status === 'Open'; })[0];
  if (!open) throw new Error('NO_LOBBY');
  update_(TABS.lobbies, open._row, { Status: 'Closed', Closed: new Date() });
  // Anything still in the queue is either counted as served or cancelled, as the bar chose.
  var leftover = r && r.leftover === 'cancel' ? STATUS.CANCELLED : STATUS.DONE;
  lobbyOrders_(open.Code).forEach(function (o) {
    if (o.Status === STATUS.QUEUED || o.Status === STATUS.MAKING) {
      update_(TABS.orders, o._row, { Status: leftover, 'Previous status': o.Status, Updated: new Date() });
    }
  });
  bust_();
  return { code: open.Code };
}

function setStatus_(r) {
  var allowed = [STATUS.MAKING, STATUS.DONE, STATUS.CANCELLED];
  if (allowed.indexOf(r.status) < 0) throw new Error('BAD_REQUEST');
  var o = findOrder_(r.orderId);
  if (!o) throw new Error('NOT_FOUND');
  if (o.Status === r.status) return {};
  update_(TABS.orders, o._row, { Status: r.status, 'Previous status': o.Status, Updated: new Date() });
  bust_();
  return {};
}

function undo_(r) {
  var o = findOrder_(r.orderId);
  if (!o) throw new Error('NOT_FOUND');
  if (!o['Previous status']) throw new Error('NOTHING_TO_UNDO');
  update_(TABS.orders, o._row, { Status: o['Previous status'], 'Previous status': '', Updated: new Date() });
  bust_();
  return {};
}

function setMessage_(r) {
  var open = rows_(TABS.lobbies).filter(function (l) { return l.Status === 'Open'; })[0];
  if (!open) throw new Error('NO_LOBBY');
  var text = cleanText_(r.text, 140);
  update_(TABS.lobbies, open._row, { Message: text, 'Message at': text ? new Date() : '' });
  bust_();
  return {};
}

function setStock_(r) {
  var t = r.kind === 'spirit' ? TABS.spirits : (r.kind === 'mixer' ? TABS.mixers : TABS.menu);
  var key = t.headers[t === TABS.menu ? 1 : 0];
  var row = rows_(t).filter(function (x) { return String(x[key]) === String(r.name); })[0];
  if (!row) throw new Error('NOT_FOUND');
  update_(t, row._row, { 'In stock': !!r.inStock });
  CacheService.getScriptCache().remove('menu');
  return {};
}

function rejoinDecision_(r) {
  var req = rows_(TABS.rejoin).filter(function (x) { return x['Request ID'] === r.requestId; })[0];
  if (!req) throw new Error('NOT_FOUND');
  if (req.Status !== 'Pending') return {};
  if (r.approve) {
    var g = rows_(TABS.guests).filter(function (x) { return x['Guest ID'] === req['Guest ID']; })[0];
    update_(TABS.guests, g._row, { Token: req['New token'] });
  }
  update_(TABS.rejoin, req._row, { Status: r.approve ? 'Approved' : 'Declined' });
  bust_();
  return {};
}

// ---------------------------------------------------------------------------
// Stats
// ---------------------------------------------------------------------------

function stats_(r) {
  var cache = CacheService.getScriptCache();
  var key = 'stats_' + (r.code || 'latest');
  var hit = cache.get(key);
  if (hit) return JSON.parse(hit);

  var lobbies = rows_(TABS.lobbies);
  var lobby = r.code ? findLobby_(r.code) : lobbies[lobbies.length - 1];
  var all = rows_(TABS.orders).filter(function (o) { return o.Status !== STATUS.CANCELLED; });
  var out = { lobby: lobby ? publicLobby_(lobby) : null, tonight: null, allTime: summarise_(all, true) };
  if (lobby) {
    var tonightOrders = all.filter(function (o) { return o.Lobby === lobby.Code; });
    out.tonight = summarise_(tonightOrders, false);
    out.tonight.times = tonightOrders.map(function (o) { return ms_(o.Placed); });
  }
  out.allTime.nights = lobbies.length;
  out.allTime.bestNights = bestNights_(all, lobbies);
  try { cache.put(key, JSON.stringify(out), 15); } catch (e) { /* too big to cache, fine */ }
  return out;
}

/** Leaderboard (alcoholic units only), top drinks and spirit split for a set of orders. */
function summarise_(orders, byName) {
  var people = {}, drinks = {}, spirits = {}, total = 0, units = 0;
  orders.forEach(function (o) {
    total++;
    var dk = o.Drink;
    drinks[dk] = drinks[dk] || { name: dk, count: 0 };
    drinks[dk].count++;
    if (!bool_(o.Alcoholic)) return;
    var u = num_(o.Units);
    units += u;
    var pk = byName ? String(o.Guest).trim().toLowerCase() : o['Guest ID'];
    var p = people[pk] = people[pk] || { name: o.Guest, emoji: o.Emoji, units: 0, drinks: 0, nights: {} };
    p.name = o.Guest; p.emoji = o.Emoji;
    p.units += u; p.drinks++; p.nights[o.Lobby] = true;
    if (o.Spirit) spirits[o.Spirit] = (spirits[o.Spirit] || 0) + 1;
  });
  var board = Object.keys(people).map(function (k) {
    var p = people[k];
    return { name: p.name, emoji: p.emoji, units: round1_(p.units), drinks: p.drinks, nights: Object.keys(p.nights).length };
  }).sort(function (a, b) { return b.units - a.units || b.drinks - a.drinks; });
  var top = Object.keys(drinks).map(function (k) { return drinks[k]; })
    .sort(function (a, b) { return b.count - a.count; }).slice(0, 5);
  var spiritList = Object.keys(spirits).map(function (k) { return { name: k, count: spirits[k] }; })
    .sort(function (a, b) { return b.count - a.count; });
  return { drinks: total, units: round1_(units), leaderboard: board.slice(0, 15), topDrinks: top, spirits: spiritList };
}

function bestNights_(orders, lobbies) {
  var byKey = {};
  orders.forEach(function (o) {
    if (!bool_(o.Alcoholic)) return;
    var k = o.Lobby + '|' + o['Guest ID'];
    var x = byKey[k] = byKey[k] || { name: o.Guest, emoji: o.Emoji, lobby: o.Lobby, units: 0 };
    x.units += num_(o.Units);
  });
  var names = {};
  lobbies.forEach(function (l) { names[l.Code] = l.Name; });
  return Object.keys(byKey).map(function (k) { var x = byKey[k]; x.units = round1_(x.units); x.night = names[x.lobby] || x.lobby; return x; })
    .sort(function (a, b) { return b.units - a.units; }).slice(0, 3);
}

// ---------------------------------------------------------------------------
// Helpers: menu, lobbies, orders
// ---------------------------------------------------------------------------

function getMenu_(fresh) {
  var cache = CacheService.getScriptCache();
  if (!fresh) {
    var hit = cache.get('menu');
    if (hit) return JSON.parse(hit);
  }
  var items = rows_(TABS.menu).filter(function (x) { return String(x.Drink).trim(); }).map(function (x) {
    return {
      category: String(x.Category || 'Other').trim(), name: String(x.Drink).trim(), emoji: String(x.Emoji || ''),
      units: num_(x.Units), spirit: String(x['Main spirit'] || '').trim(), alcoholic: bool_(x.Alcoholic),
      allowDouble: bool_(x['Allow double']), allowSize: bool_(x['Allow tall/short']),
      inStock: bool_(x['In stock']), description: String(x.Description || '')
    };
  });
  var spirits = rows_(TABS.spirits).filter(function (x) { return String(x.Spirit).trim(); }).map(function (x) {
    return { name: String(x.Spirit).trim(), emoji: String(x.Emoji || ''), units: num_(x['Units per single']), inStock: bool_(x['In stock']) };
  });
  var mixers = rows_(TABS.mixers).filter(function (x) { return String(x.Mixer).trim(); }).map(function (x) {
    return { name: String(x.Mixer).trim(), emoji: String(x.Emoji || ''), inStock: bool_(x['In stock']) };
  });
  var cats = [];
  items.forEach(function (i) { if (cats.indexOf(i.category) < 0) cats.push(i.category); });
  var menu = { categories: cats, items: items, spirits: spirits, mixers: mixers, barName: setting_('Bar name') };
  try { cache.put('menu', JSON.stringify(menu), 20); } catch (e) { /* ignore */ }
  return menu;
}

function findLobby_(code) {
  code = String(code || '').trim().toUpperCase();
  if (!code) return null;
  return rows_(TABS.lobbies).filter(function (l) { return l.Code === code; })[0] || null;
}

function publicLobby_(l) {
  return {
    code: l.Code, name: l.Name, status: l.Status, opened: ms_(l.Opened), closed: ms_(l.Closed),
    message: l.Message || '', messageAt: ms_(l['Message at'])
  };
}

function authGuest_(r, lobby) {
  var g = rows_(TABS.guests).filter(function (x) { return x['Guest ID'] === r.guestId; })[0];
  if (!g || g.Lobby !== lobby.Code || !r.token || g.Token !== r.token) throw new Error('AUTH');
  return g;
}

function lobbyOrders_(code) {
  return rows_(TABS.orders).filter(function (o) { return o.Lobby === code; });
}

function activeQueue_(orders) {
  return orders.filter(function (o) { return o.Status === STATUS.QUEUED || o.Status === STATUS.MAKING; })
    .sort(function (a, b) { return ms_(a.Placed) - ms_(b.Placed); });
}

function findOrder_(id) {
  return rows_(TABS.orders).filter(function (o) { return o['Order ID'] === id; })[0] || null;
}

function publicOrder_(o, active) {
  var pos = active.indexOf(o);
  return {
    id: o['Order ID'], guest: o.Guest, emoji: o.Emoji, placed: ms_(o.Placed), updated: ms_(o.Updated),
    status: o.Status, type: o.Type, drink: o.Drink, details: o.Details, category: o.Category,
    spirit: o.Spirit, mixer: o.Mixer, strength: o.Strength, size: o.Size, units: num_(o.Units),
    alcoholic: bool_(o.Alcoholic), queuePos: pos >= 0 ? pos + 1 : null, canUndo: !!o['Previous status']
  };
}

function checkPin_(r) {
  var pin = String(setting_('Bar PIN') || '').trim();
  if (!pin || String(r.pin || '').trim() !== pin) throw new Error('BAD_PIN');
}

function setting_(name) {
  var row = rows_(TABS.settings).filter(function (x) { return x.Setting === name; })[0];
  return row ? row.Value : '';
}

// ---------------------------------------------------------------------------
// Helpers: sheet access
// ---------------------------------------------------------------------------

var ROW_MEMO_ = {};

function sheet_(t) {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(t.name);
  if (!sh) throw new Error('RUN_SETUP');
  return sh;
}

/** All data rows of a tab as objects keyed by header, with _row = sheet row number. */
function rows_(t) {
  if (ROW_MEMO_[t.name]) return ROW_MEMO_[t.name];
  var sh = sheet_(t);
  var values = sh.getDataRange().getValues();
  var headers = values[0] || t.headers;
  var out = [];
  for (var i = 1; i < values.length; i++) {
    var obj = { _row: i + 1 };
    for (var c = 0; c < headers.length; c++) obj[headers[c]] = values[i][c];
    out.push(obj);
  }
  ROW_MEMO_[t.name] = out;
  return out;
}

function append_(t, obj) {
  var sh = sheet_(t);
  var headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  sh.appendRow(headers.map(function (h) { return obj[h] === undefined ? '' : obj[h]; }));
  delete ROW_MEMO_[t.name];
}

function update_(t, rowNum, obj) {
  var sh = sheet_(t);
  var headers = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  Object.keys(obj).forEach(function (k) {
    var c = headers.indexOf(k);
    if (c >= 0) sh.getRange(rowNum, c + 1).setValue(obj[k]);
  });
  delete ROW_MEMO_[t.name];
}

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) throw new Error('BUSY');
  try {
    ROW_MEMO_ = {};
    return fn();
  } finally {
    SpreadsheetApp.flush();
    lock.releaseLock();
  }
}

function bust_() {
  var cache = CacheService.getScriptCache();
  cache.remove('stats_latest');
  rows_(TABS.lobbies).slice(-3).forEach(function (l) { cache.remove('stats_' + l.Code); });
}

// ---------------------------------------------------------------------------
// Helpers: small utilities
// ---------------------------------------------------------------------------

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function uid_() { return Utilities.getUuid(); }

function randomCode_(n) {
  // Consonants only, so a code can never spell a word or be read as a number or date by the Sheet.
  var chars = 'BCDFGHJKLMNPQRSTVWXZ';
  var s = '';
  for (var i = 0; i < n; i++) s += chars.charAt(Math.floor(Math.random() * chars.length));
  return s;
}

/** Trims, shortens and stops text being read as a formula by the Sheet. */
function cleanText_(v, max) {
  var s = String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().replace(/^[=+\-@\s]+/, '');
  return Array.from(s).slice(0, max).join('').trim();
}

function sameName_(a, b) { return String(a).trim().toLowerCase() === String(b).trim().toLowerCase(); }

function bool_(v) {
  if (v === true) return true;
  return ['true', 'yes', 'y', '1', 'x', '✓'].indexOf(String(v).trim().toLowerCase()) >= 0;
}

function num_(v) { var n = parseFloat(v); return isNaN(n) ? 0 : n; }

function round1_(n) { return Math.round(n * 10) / 10; }

function ms_(d) {
  if (!d) return null;
  if (d instanceof Date) return d.getTime();
  var t = new Date(d).getTime();
  return isNaN(t) ? null : t;
}
