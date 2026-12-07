/* Builds the Stats screens (tonight and all time) from the 'stats' API response. */
(function () {
  'use strict';
  var SE = window.Speakeasy, esc = SE.esc, C = SE.charts;

  function card(title, inner, note) {
    return '<div class="card"><h2>' + title + '</h2>' + inner + (note ? '<p class="chart-note">' + esc(note) + '</p>' : '') + '</div>';
  }

  function topDrinks(list) {
    if (!list || !list.length) return '<p class="empty">No drinks yet.</p>';
    return '<ol class="top-drinks">' + list.map(function (d, i) {
      return '<li><span>' + (i === 0 ? '👑 ' : '') + esc(d.name) + '</span><span class="n">' + SE.plural(d.count, 'order') + '</span></li>';
    }).join('') + '</ol>';
  }

  function tonight(data) {
    var t = data.tonight;
    if (!t) return '<p class="empty">No nights yet.</p>';
    var lobby = data.lobby || {};
    var board = t.leaderboard.map(function (p) {
      return { name: p.name, emoji: p.emoji, value: p.units, sub: SE.plural(p.drinks, 'alcoholic drink') };
    });
    return '' +
      '<div class="hero-nums">' +
      '<div><b>' + t.drinks + '</b><span>drinks served</span></div>' +
      '<div><b class="word">' + (t.topDrinks[0] ? esc(t.topDrinks[0].name) : 'None yet') + '</b><span>most ordered</span></div>' +
      '</div>' +
      card('Leaderboard', C.rankBars(board, { format: SE.units, empty: 'Nobody is on the board yet.' }), 'Alcoholic drinks only, ranked by units') +
      card('Orders through the night', C.timeBars(t.times || [], lobby.opened, lobby.closed || Date.now(), { label: 'Orders over time' })) +
      card('Most popular spirit', C.pie(t.spirits, { label: 'Spirits ordered tonight' }), 'Cocktails and shots count towards their main spirit') +
      card('Top drinks', topDrinks(t.topDrinks));
  }

  function allTime(data) {
    var a = data.allTime;
    if (!a) return '<p class="empty">No stats yet.</p>';
    var board = a.leaderboard.map(function (p) {
      return { name: p.name, emoji: p.emoji, value: p.units, sub: SE.plural(p.nights, 'night') + ', ' + SE.plural(p.drinks, 'alcoholic drink') };
    });
    var best = (a.bestNights || []).length ? '<ul class="records">' + a.bestNights.map(function (b, i) {
      return '<li><span class="em">' + esc(b.emoji) + '</span><span><span class="who">' + ['🥇', '🥈', '🥉'][i] + ' ' + esc(b.name) + '</span><br>' +
        '<span class="meta">' + esc(b.night) + '</span></span><span class="val">' + esc(SE.units(b.units)) + '</span></li>';
    }).join('') + '</ul>' : '<p class="empty">No records yet.</p>';
    return '' +
      '<div class="hero-nums">' +
      '<div><b>' + a.nights + '</b><span>' + (a.nights === 1 ? 'night' : 'nights') + ' hosted</span></div>' +
      '<div><b>' + a.drinks + '</b><span>drinks served</span></div>' +
      '</div>' +
      card('Hall of fame', C.rankBars(board, { format: SE.units, empty: 'Nobody is on the board yet.' }), 'Alcoholic drinks only. Guests are matched by name across nights.') +
      card('Biggest single nights', best) +
      card('Most popular spirit', C.pie(a.spirits, { label: 'Spirits ordered, all time' })) +
      card('Top drinks of all time', topDrinks(a.topDrinks));
  }

  window.StatsView = {
    render: function (data, mode) { return mode === 'all' ? allTime(data) : tonight(data); }
  };
})();
