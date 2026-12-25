/* =========================================================
   NEKO GAME — логика портала
   ========================================================= */
(function () {
  'use strict';

  var DATA = window.PLEIDOM || {};
  var GAMES = DATA.GAMES || [];
  var COLLECTIONS = DATA.COLLECTIONS || {};
  var LEADERBOARD = DATA.LEADERBOARD || { week: [], all: [] };
  var PD = window.PD;
  var fmt = PD.fmt;
  var STORAGE_KEY = 'pleidom_state_v1';
  var BONUS_AMOUNT = 50;
  var DEFAULT_STATE = {
    coins: 350, xp: 240, favorites: [], recent: [], scores: {},
    plays: 0, bonusDate: null, sound: true, name: 'Игрок'
  };
  var reducedMotion = false;
  try { reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}

  /* ---------- Утилиты ---------- */
  function $(id) { return document.getElementById(id); }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }
  function norm(s) {
    return String(s == null ? '' : s).toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
  }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function icon(name, cls) {
    return '<svg class="icon' + (cls ? ' ' + cls : '') + '" aria-hidden="true"><use href="#i-' + name + '"/></svg>';
  }
  function getGame(id) {
    for (var i = 0; i < GAMES.length; i++) if (GAMES[i].id === id) return GAMES[i];
    return null;
  }
  function getBest(id) {
    return Math.max(0, Math.round(Number(state.scores[id]) || 0));
  }
  function levelOf(xp) { return Math.floor(Math.max(0, xp) / 500) + 1; }
  function initialOf(name) {
    var t = String(name || '').trim();
    return (t ? t.charAt(0) : 'И').toUpperCase();
  }
  function todayKey() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function todayHuman() {
    try {
      return new Date().toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
    } catch (e) { return 'сегодня'; }
  }

  /* ---------- Состояние ---------- */
  var state = loadState();
  function loadState() {
    var s = JSON.parse(JSON.stringify(DEFAULT_STATE));
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return s;
      var p = JSON.parse(raw);
      if (!p || typeof p !== 'object') return s;
      if (typeof p.coins === 'number' && isFinite(p.coins)) s.coins = Math.max(0, Math.round(p.coins));
      if (typeof p.xp === 'number' && isFinite(p.xp)) s.xp = Math.max(0, Math.round(p.xp));
      if (typeof p.plays === 'number' && isFinite(p.plays)) s.plays = Math.max(0, Math.round(p.plays));
      if (typeof p.sound === 'boolean') s.sound = p.sound;
      if (typeof p.name === 'string' && p.name.trim()) s.name = p.name.trim().slice(0, 18);
      if (typeof p.bonusDate === 'string') s.bonusDate = p.bonusDate;
      if (Array.isArray(p.favorites)) {
        var seen = {};
        s.favorites = p.favorites.filter(function (id) {
          if (!getGame(id) || seen[id]) return false;
          seen[id] = true; return true;
        }).slice(0, 30);
      }
      if (Array.isArray(p.recent)) {
        var seenR = {};
        s.recent = p.recent.filter(function (id) {
          if (!getGame(id) || seenR[id]) return false;
          seenR[id] = true; return true;
        }).slice(0, 6);
      }
      if (p.scores && typeof p.scores === 'object') {
        Object.keys(p.scores).forEach(function (id) {
          var v = Number(p.scores[id]);
          if (getGame(id) && isFinite(v) && v > 0) s.scores[id] = Math.max(0, Math.round(v));
        });
      }
    } catch (e) { /* localStorage недоступен или повреждён — используем значения по умолчанию */ }
    return s;
  }
  function saveState() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
  }

  /* ---------- Ссылки на DOM ---------- */
  var body = document.body;
  var header = document.querySelector('.site-header');
  var hero = document.querySelector('.hero');
  var heroArt = $('heroArt');
  var catalogEl = $('catalog');
  var sortSelect = $('sortSelect');
  var filterChips = $('filterChips');
  var catalogStatus = $('catalogStatus');
  var resetFiltersBtn = $('resetFilters');
  var gamesGrid = $('gamesGrid');
  var emptyState = $('emptyState');
  var emptyResetBtn = $('emptyResetBtn');
  var continueSection = $('continueSection');
  var continueRow = $('continueRow');
  var searchWrap = $('headerSearch');
  var searchInput = $('searchInput');
  var searchClear = $('searchClear');
  var searchSuggest = $('searchSuggest');
  var mobileSearchToggle = $('mobileSearchToggle');
  var mobileSearchBar = $('mobileSearchBar');
  var mobileSearchForm = $('mobileSearchForm');
  var mobileSearchInput = $('mobileSearchInput');
  var mobileSearchCancel = $('mobileSearchCancel');
  var coinPill = $('coinPill');
  var coinCount = $('coinCount');
  var avatarBtn = $('avatarBtn');
  var avatarInitial = $('avatarInitial');
  var menuBtn = $('menuBtn');
  var menuOverlay = $('menuOverlay');
  var mobileMenu = $('mobileMenu');
  var menuCloseBtn = $('menuCloseBtn');
  var menuQuick = $('menuQuick');
  var leaderboardTitle = $('leaderboardTitle');
  var leaderboardList = $('leaderboardList');
  var leaderboardYou = $('leaderboardYou');
  var lbPlayBtn = $('lbPlayBtn');
  var lbTabs = Array.prototype.slice.call(document.querySelectorAll('.lb-tab[data-lb]'));
  var gameOverlay = $('gameOverlay');
  var gameShell = $('gameShell');
  var gameIcon = $('gameIcon');
  var gameTitle = $('gameTitle');
  var gameMeta = $('gameMeta');
  var gameBestTop = $('gameBestTop');
  var gameSoundBtn = $('gameSoundBtn');
  var gameFavBtn = $('gameFavBtn');
  var gameFullBtn = $('gameFullBtn');
  var gameCloseBtn = $('gameCloseBtn');
  var gameMount = $('gameMount');
  var profileOverlay = $('profileOverlay');
  var profileShell = $('profileShell');
  var profileCloseBtn = $('profileCloseBtn');
  var profileAvatar = $('profileAvatar');
  var profileName = $('profileName');
  var profileContent = $('profileContent');
  var toastsEl = $('toasts');
  var confettiLayer = $('confettiLayer');

  /* ---------- Интерфейсное состояние ---------- */
  var ui = {
    filter: 'all',      // all | категория | new | favorites | collection:<key>
    query: '',
    sort: 'popular'
  };
  var currentLb = 'week';
  var currentGame = null;
  var currentEngine = null;
  var sessionEnded = false;
  var lastFocusedBeforeGame = null;
  var menuReturnFocus = null;
  var profileReturnFocus = null;

  /* ---------- Звук (Web Audio, без внешних файлов) ---------- */
  var Sound = (function () {
    var ctx = null, master = null;

    function ensure() {
      if (ctx) return ctx;
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = 0.72;
        master.connect(ctx.destination);
      } catch (e) { ctx = null; master = null; }
      return ctx;
    }

    function tone(freq, dur, o) {
      o = o || {};
      var c = ensure(); if (!c) return;
      var t0 = c.currentTime + (o.delay || 0);
      var osc = c.createOscillator(), g = c.createGain();
      osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(Math.max(20, freq), t0);
      if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t0 + dur);
      var peak = Math.max(0.0002, (o.gain == null ? 1 : o.gain) * 0.3);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(peak, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g); g.connect(master);
      osc.start(t0); osc.stop(t0 + dur + 0.04);
    }

    function noise(dur, o) {
      o = o || {};
      var c = ensure(); if (!c) return;
      var t0 = c.currentTime + (o.delay || 0);
      var len = Math.max(1, Math.floor(c.sampleRate * dur));
      var buf = c.createBuffer(1, len, c.sampleRate);
      var data = buf.getChannelData(0);
      for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      var src = c.createBufferSource(); src.buffer = buf;
      var f = c.createBiquadFilter();
      f.type = o.filter || 'lowpass';
      f.frequency.setValueAtTime(o.freq || 900, t0);
      if (o.to) f.frequency.exponentialRampToValueAtTime(Math.max(40, o.to), t0 + dur);
      f.Q.value = o.q || 0.9;
      var g = c.createGain();
      var peak = Math.max(0.0002, (o.gain == null ? 0.5 : o.gain) * 0.3);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(peak, t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f); f.connect(g); g.connect(master);
      src.start(t0); src.stop(t0 + dur + 0.03);
    }

    var recipes = {
      click: function () { tone(680, 0.045, { type: 'triangle', gain: 0.55 }); },
      point: function () { tone(880, 0.07, { type: 'triangle', gain: 0.8 }); tone(1320, 0.11, { type: 'triangle', gain: 0.7, delay: 0.055 }); },
      coin: function () { tone(1318, 0.07, { type: 'triangle', gain: 0.8 }); tone(1760, 0.14, { type: 'triangle', gain: 0.7, delay: 0.065 }); },
      flip: function () { tone(460, 0.055, { type: 'triangle', gain: 0.6 }); tone(720, 0.065, { type: 'triangle', gain: 0.55, delay: 0.04 }); },
      pop: function () { tone(340, 0.09, { type: 'sine', gain: 0.9, to: 760 }); },
      merge: function () { tone(560, 0.08, { type: 'triangle', gain: 0.75, to: 780 }); tone(990, 0.1, { type: 'triangle', gain: 0.5, delay: 0.05 }); },
      rotate: function () { tone(320, 0.05, { type: 'square', gain: 0.28, to: 420 }); },
      lock: function () { tone(170, 0.06, { type: 'square', gain: 0.32 }); },
      drop: function () { tone(240, 0.13, { type: 'sawtooth', gain: 0.38, to: 85 }); noise(0.1, { gain: 0.45, freq: 420, to: 120 }); },
      line: function () { tone(660, 0.09, { type: 'triangle', gain: 0.65 }); tone(880, 0.09, { type: 'triangle', gain: 0.65, delay: 0.06 }); tone(1150, 0.14, { type: 'triangle', gain: 0.7, delay: 0.12 }); },
      tetris: function () { [523, 659, 784, 1046, 1318].forEach(function (f, i) { tone(f, 0.16, { type: 'triangle', gain: 0.75, delay: i * 0.06 }); }); noise(0.35, { filter: 'highpass', freq: 3200, gain: 0.3, delay: 0.08 }); },
      level: function () { [523, 659, 784, 1046, 1318].forEach(function (f, i) { tone(f, 0.14, { type: 'triangle', gain: 0.65, delay: i * 0.075 }); }); },
      paddle: function () { tone(520, 0.055, { type: 'sine', gain: 0.8 }); tone(760, 0.06, { type: 'sine', gain: 0.55, delay: 0.025 }); },
      hit: function () { noise(0.09, { gain: 0.55, freq: 1800, to: 500, filter: 'bandpass' }); tone(190, 0.09, { type: 'square', gain: 0.42, to: 110 }); },
      explode: function () { noise(0.2, { gain: 0.7, freq: 1600, to: 220, filter: 'lowpass' }); tone(150, 0.18, { type: 'sine', gain: 0.7, to: 48 }); },
      explodeBig: function () { noise(0.32, { gain: 0.8, freq: 1800, to: 140, filter: 'lowpass' }); tone(190, 0.3, { type: 'sawtooth', gain: 0.45, to: 42 }); tone(90, 0.34, { type: 'sine', gain: 0.8, to: 36 }); },
      enemyShoot: function () { tone(460, 0.14, { type: 'sawtooth', gain: 0.32, to: 200 }); },
      power: function () { [660, 880, 1320].forEach(function (f, i) { tone(f, 0.11, { type: 'triangle', gain: 0.72, delay: i * 0.055 }); }); },
      start: function () { [440, 660, 880].forEach(function (f, i) { tone(f, 0.11, { type: 'triangle', gain: 0.68, delay: i * 0.075 }); }); },
      win: function () { [523, 659, 784, 1046, 1318, 1568].forEach(function (f, i) { tone(f, i === 5 ? 0.48 : 0.15, { type: 'triangle', gain: 0.75, delay: i * 0.085 }); }); noise(0.45, { filter: 'highpass', freq: 3800, gain: 0.22, delay: 0.2 }); },
      lose: function () { tone(330, 0.3, { type: 'sawtooth', gain: 0.38, to: 196 }); tone(220, 0.38, { type: 'sawtooth', gain: 0.32, to: 110, delay: 0.2 }); },
      loseSoft: function () { tone(240, 0.14, { type: 'square', gain: 0.3, to: 150 }); }
    };

    function play(name) {
      if (!state.sound) return;
      var c = ensure(); if (!c) return;
      try {
        if (c.state === 'suspended') c.resume();
        var fn = recipes[name] || recipes.click;
        fn();
      } catch (e) { /* звук не критичен */ }
    }
    return { play: play };
  })();

  /* ---------- Тосты и конфетти ---------- */
  function showToast(message, iconChar, duration) {
    if (!toastsEl) return;
    var t = document.createElement('div');
    t.className = 'toast';
    var ic = document.createElement('span');
    ic.className = 'toast__icon'; ic.setAttribute('aria-hidden', 'true'); ic.textContent = iconChar || '✨';
    var tx = document.createElement('span');
    tx.textContent = message;
    t.appendChild(ic); t.appendChild(tx);
    toastsEl.appendChild(t);
    while (toastsEl.children.length > 3) toastsEl.removeChild(toastsEl.firstChild);
    var ms = duration || 2900;
    setTimeout(function () {
      t.classList.add('is-out');
      setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 320);
    }, ms);
  }

  var CONFETTI_COLORS = ['#D7FF4F', '#6C4DFF', '#FF7A3D', '#FF5C9A', '#45D6FF', '#FFD84D', '#FFFFFF'];
  function confetti(count) {
    if (!confettiLayer) return;
    count = count || 48;
    if (reducedMotion) count = Math.min(count, 12);
    var vw = window.innerWidth, vh = window.innerHeight;
    for (var i = 0; i < count; i++) {
      var p = document.createElement('span');
      p.className = 'confetti';
      var size = 6 + Math.random() * 8;
      p.style.left = (Math.random() * vw) + 'px';
      p.style.top = (vh * (0.18 + Math.random() * 0.5)) + 'px';
      p.style.setProperty('--c', CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)]);
      p.style.setProperty('--w', size.toFixed(1) + 'px');
      p.style.setProperty('--h', (size * (0.7 + Math.random() * 1.2)).toFixed(1) + 'px');
      p.style.setProperty('--r', Math.random() < 0.35 ? '50%' : '2px');
      p.style.setProperty('--dx', ((Math.random() - 0.5) * 520).toFixed(0) + 'px');
      p.style.setProperty('--dy', ((Math.random() - 0.35) * 520).toFixed(0) + 'px');
      p.style.setProperty('--rot', (Math.random() * 1000 - 500).toFixed(0) + 'deg');
      var dur = (0.9 + Math.random() * 0.9);
      p.style.setProperty('--dur', dur.toFixed(2) + 's');
      confettiLayer.appendChild(p);
      (function (node, ms) { setTimeout(function () { if (node.parentNode) node.parentNode.removeChild(node); }, ms); })(p, dur * 1000 + 120);
    }
  }

  /* ---------- Оформление шапки, монеты, имя ---------- */
  function updateCoins(bump) {
    coinCount.textContent = fmt(state.coins);
    if (bump) {
      coinPill.classList.remove('bump');
      void coinPill.offsetWidth;
      coinPill.classList.add('bump');
      setTimeout(function () { coinPill.classList.remove('bump'); }, 560);
    }
  }

  function updateIdentity() {
    var init = initialOf(state.name);
    avatarInitial.textContent = init;
    profileName.textContent = state.name;
    profileAvatar.textContent = init;
    avatarBtn.setAttribute('aria-label', 'Открыть профиль: ' + state.name);
  }

  function updateSoundUI() {
    if (gameSoundBtn) {
      var use = gameSoundBtn.querySelector('use');
      if (use) use.setAttribute('href', state.sound ? '#i-volume' : '#i-mute');
      gameSoundBtn.setAttribute('aria-label', state.sound ? 'Выключить звук' : 'Включить звук');
      gameSoundBtn.title = state.sound ? 'Звук включён' : 'Звук выключен';
    }
    var sw = $('profileSoundToggle');
    if (sw) sw.checked = !!state.sound;
  }

  function setSound(on) {
    state.sound = !!on;
    saveState();
    updateSoundUI();
    if (state.sound) Sound.play('click');
    showToast(state.sound ? 'Звук включён' : 'Звук выключен', state.sound ? '🔊' : '🔇', 1800);
  }

  /* ---------- Ежедневный бонус ---------- */
  function isBonusClaimed() { return state.bonusDate === todayKey(); }

  function syncBonusUI() {
    var claimed = isBonusClaimed();
    var panels = document.querySelectorAll('.bonus');
    for (var i = 0; i < panels.length; i++) panels[i].classList.toggle('is-claimed', claimed);
    var btns = document.querySelectorAll('[data-bonus-btn]');
    for (var j = 0; j < btns.length; j++) {
      var b = btns[j];
      b.disabled = claimed;
      if (b.closest('.profile-bonus-row')) b.textContent = claimed ? 'Получено' : '+' + BONUS_AMOUNT;
      else b.textContent = claimed ? 'Бонус получен ✓' : 'Забрать +' + BONUS_AMOUNT;
    }
  }

  function claimBonus() {
    if (isBonusClaimed()) return;
    state.bonusDate = todayKey();
    state.coins += BONUS_AMOUNT;
    state.xp += 10;
    saveState();
    updateCoins(true);
    syncBonusUI();
    renderLeaderboard();
    if (!profileOverlay.hidden) renderProfileContent();
    Sound.play('coin');
    confetti(42);
    showToast('Ежедневный бонус получен: +' + BONUS_AMOUNT + ' монет!', '🎁', 3200);
  }

  /* ---------- Каталог: фильтры, чипы, карточки ---------- */
  function categories() {
    var out = [];
    GAMES.forEach(function (g) { if (out.indexOf(g.category) === -1) out.push(g.category); });
    return out;
  }

  function renderChips() {
    if (!filterChips) return;
    var chips = [{ key: 'all', label: 'Все игры', count: GAMES.length }];
    categories().forEach(function (cat) {
      chips.push({ key: cat, label: cat, count: GAMES.filter(function (g) { return g.category === cat; }).length });
    });
    chips.push({ key: 'new', label: 'Новинки', count: GAMES.filter(function (g) { return g.isNew; }).length });
    chips.push({ key: 'favorites', label: 'Избранное', icon: 'heart', count: state.favorites.length });

    filterChips.innerHTML = chips.map(function (c) {
      var active = ui.filter === c.key ? ' is-active' : '';
      return '<button type="button" class="chip' + active + '" data-filter="' + esc(c.key) + '" aria-pressed="' + (active ? 'true' : 'false') + '">' +
        (c.icon ? icon(c.icon) : '') + '<span>' + esc(c.label) + '</span><span class="chip__count">' + c.count + '</span></button>';
    }).join('');
  }

  function tokensOf(str) {
    var n = norm(str);
    return n ? n.split(/[^a-zа-я0-9]+/).filter(Boolean) : [];
  }

  // Синонимы и разговорные названия: запрос → подходящие слова в данных игры
  var SEARCH_ALIASES = {
    'котик': ['кот'], 'космос': ['космо', 'космический'], 'космический': ['космо'], 'космо': ['космо', 'кот'],
    'cat': ['кот'], 'cosmo': ['космо'], 'кошка': ['кот'],
    'сапер': ['minesweeper', 'мины', 'мина'], 'мины': ['minesweeper', 'мина'], 'mines': ['minesweeper'], 'minesweeper': ['minesweeper'],
    'арканоид': ['арканоид', 'breakout'], 'breakout': ['breakout'],
    'snake': ['змейка', 'snake'], 'змейка': ['змейка', 'snake'],
    'tetris': ['тетрис'], 'тетрис': ['тетрис'],
    'кликер': ['клик', 'мастер'], 'clicker': ['клик', 'мастер'], 'мишени': ['клик', 'мастер'], 'мишень': ['клик', 'мастер'],
    'фрукты': ['фруктовый'], 'яблоки': ['фруктовый'], 'арбуз': ['фруктовый']
  };

  function tokenMatches(queryToken, hayTokens) {
    var accepted = [queryToken].concat(SEARCH_ALIASES[queryToken] || []);
    for (var a = 0; a < accepted.length; a++) {
      var t = accepted[a];
      for (var i = 0; i < hayTokens.length; i++) {
        if (hayTokens[i] === t) return true;
        if (a === 0 && t.length >= 4 && hayTokens[i].indexOf(t) === 0) return true;
      }
    }
    return false;
  }

  function matchesQuery(g, q) {
    if (!q) return true;
    var hay = tokensOf([g.title, g.category, g.description, g.id, g.badge || '', g.controls || ''].join(' '));
    var queryTokens = tokensOf(q);
    if (!queryTokens.length) return true;
    return queryTokens.every(function (tok) { return tokenMatches(tok, hay); });
  }

  function filteredGames() {
    var list = GAMES.slice();
    var f = ui.filter;
    if (f.indexOf('collection:') === 0) {
      var col = COLLECTIONS[f.slice('collection:'.length)];
      if (col) list = list.filter(function (g) { return col.ids.indexOf(g.id) !== -1; });
    } else if (f === 'new') {
      list = list.filter(function (g) { return g.isNew; });
    } else if (f === 'favorites') {
      list = list.filter(function (g) { return state.favorites.indexOf(g.id) !== -1; });
    } else if (f !== 'all') {
      list = list.filter(function (g) { return g.category === f; });
    }
    var q = norm(ui.query);
    if (q) list = list.filter(function (g) { return matchesQuery(g, q); });

    var sort = ui.sort;
    list.sort(function (a, b) {
      if (sort === 'new') return (b.date || '').localeCompare(a.date || '') || b.popularity - a.popularity;
      if (sort === 'rating') return b.rating - a.rating || b.popularity - a.popularity;
      if (sort === 'title') return a.title.localeCompare(b.title, 'ru');
      return b.popularity - a.popularity;
    });
    return list;
  }

  function cardHTML(g, i) {
    var fav = state.favorites.indexOf(g.id) !== -1;
    var best = getBest(g.id);
    var art = DATA.coverArt ? DATA.coverArt(g.id) : '';
    var badge = g.badge ? '<span class="game-card__badge game-card__badge--' + esc(g.badgeType || 'new') + '">' + esc(g.badge) + '</span>' : '';
    var record = best > 0 ? '<span class="game-card__record">🏆 <b>' + fmt(best) + '</b></span>' : '';
    var sub = '<div class="game-sub">' +
      '<span>' + esc(g.category) + '</span>' +
      '<span class="game-sub__dot">·</span>' +
      '<span class="game-sub__rating">' + icon('star') + esc(g.rating.toFixed(1)) + '</span>' +
      (g.isNew ? '<span class="game-sub__dot">·</span><span class="game-sub__new">Новинка</span>' : '') +
      '</div>';
    return '<article class="game-card" style="--i:' + i + '">' +
      '<div class="game-cover" role="button" tabindex="0" data-open-game="' + esc(g.id) + '" aria-label="Играть в игру ' + esc(g.title) + '">' +
        art + badge +
        '<button type="button" class="game-card__fav' + (fav ? ' is-fav' : '') + '" data-fav="' + esc(g.id) + '" aria-label="' + (fav ? 'Убрать из избранного' : 'Добавить в избранное') + '" aria-pressed="' + (fav ? 'true' : 'false') + '" title="' + (fav ? 'Убрать из избранного' : 'В избранное') + '">' + icon('heart') + '</button>' +
        record +
        '<span class="game-cover__play"><i>' + icon('play') + '</i> Играть</span>' +
      '</div>' +
      '<div class="game-meta">' +
        '<div class="game-meta__text">' +
          '<button type="button" class="game-title-btn" data-open-game="' + esc(g.id) + '">' + esc(g.title) + '</button>' +
          sub +
        '</div>' +
        '<button type="button" class="game-meta__arrow" data-open-game="' + esc(g.id) + '" aria-label="Открыть игру ' + esc(g.title) + '">' + icon('arrow-right') + '</button>' +
      '</div>' +
    '</article>';
  }

  function statusText(list) {
    var total = GAMES.length;
    var s = 'Показано ' + list.length + ' из ' + total + ' игр';
    if (norm(ui.query)) s += ' · поиск «' + esc(ui.query.trim()) + '»';
    else if (ui.filter.indexOf('collection:') === 0) {
      var col = COLLECTIONS[ui.filter.slice('collection:'.length)];
      if (col) s += ' · подборка «' + esc(col.title) + '»';
    } else if (ui.filter === 'new') s += ' · новинки';
    else if (ui.filter === 'favorites') s += ' · избранное';
    else if (ui.filter !== 'all') s += ' · ' + esc(ui.filter);
    return s;
  }

  function renderCatalog() {
    var list = filteredGames();
    gamesGrid.innerHTML = list.map(function (g, i) { return cardHTML(g, i); }).join('');
    emptyState.hidden = list.length > 0;
    if (list.length === 0) {
      var art = emptyState.querySelector('.empty-state__art');
      var title = emptyState.querySelector('h3');
      var p = emptyState.querySelector('p');
      if (ui.filter === 'favorites' && !norm(ui.query)) {
        if (art) art.textContent = '💔';
        if (title) title.textContent = 'В избранном пока пусто';
        if (p) p.textContent = 'Нажми на сердечко на обложке любой игры — она появится здесь и будет всегда под рукой.';
      } else if (norm(ui.query)) {
        if (art) art.textContent = '🔍';
        if (title) title.textContent = 'Ничего не нашлось';
        if (p) p.textContent = 'Попробуй изменить запрос или выбрать другую категорию — в каталоге точно найдётся что-то по душе.';
      } else {
        if (art) art.textContent = '👾';
        if (title) title.textContent = 'Здесь пока пусто';
        if (p) p.textContent = 'Попробуй выбрать другую категорию или сбросить фильтры.';
      }
    }
    catalogStatus.innerHTML = statusText(list);
    var active = !!norm(ui.query) || ui.filter !== 'all' || ui.sort !== 'popular';
    resetFiltersBtn.hidden = !active;
  }

  function syncSearchInputs(value) {
    if (searchInput && searchInput.value !== value) searchInput.value = value;
    if (mobileSearchInput && mobileSearchInput.value !== value) mobileSearchInput.value = value;
    if (searchClear) searchClear.hidden = !value;
  }

  function hideSuggest() {
    if (searchSuggest) { searchSuggest.hidden = true; searchSuggest.innerHTML = ''; }
  }

  function renderSuggest() {
    if (!searchSuggest) return;
    var q = norm(ui.query);
    if (!q) { hideSuggest(); return; }
    var list = GAMES.filter(function (g) { return matchesQuery(g, q); }).slice(0, 5);
    if (!list.length) {
      searchSuggest.innerHTML = '<div class="suggest-empty">Ничего не нашлось по запросу «' + esc(ui.query.trim()) + '».<br>Попробуй «кот», «2048» или «змейка».</div>';
    } else {
      searchSuggest.innerHTML = '<div class="suggest-title">Найдено игр: ' + GAMES.filter(function (g) { return matchesQuery(g, q); }).length + '</div>' +
        list.map(function (g) {
          return '<button type="button" class="suggest-item" data-open-game="' + esc(g.id) + '">' +
            '<span class="suggest-item__icon" style="--suggest-bg:' + esc(g.iconBg || '#EEE9FF') + '">' + g.icon + '</span>' +
            '<span class="suggest-item__info"><strong>' + esc(g.title) + '</strong><small>' + esc(g.category) + ' · ★ ' + g.rating.toFixed(1) + ' · ' + esc(g.players) + ' игроков</small></span>' +
            '<span class="suggest-item__go">Играть →</span></button>';
        }).join('');
    }
    searchSuggest.hidden = false;
  }

  function setQuery(value, opts) {
    opts = opts || {};
    ui.query = String(value == null ? '' : value);
    syncSearchInputs(ui.query);
    renderCatalog();
    if (opts.suggest) renderSuggest(); else hideSuggest();
  }

  /* ---------- Прокрутка и фильтры ---------- */
  function scrollToEl(el) {
    if (!el) return;
    var top = el.getBoundingClientRect().top + window.pageYOffset - (header ? header.offsetHeight : 0) - 18;
    try {
      window.scrollTo({ top: Math.max(0, top), behavior: reducedMotion ? 'auto' : 'smooth' });
    } catch (e) { window.scrollTo(0, Math.max(0, top)); }
  }

  function applyFilter(key, opts) {
    opts = opts || {};
    if (key !== 'all' && key !== 'new' && key !== 'favorites' && categories().indexOf(key) === -1) key = 'all';
    ui.filter = key;
    if (opts.clearQuery) {
      ui.query = '';
      syncSearchInputs('');
    }
    if (opts.sort) {
      ui.sort = opts.sort;
      if (sortSelect) sortSelect.value = opts.sort;
    }
    hideSuggest();
    renderChips();
    renderCatalog();
  }

  function applyCollection(key) {
    var col = COLLECTIONS[key];
    if (!col) return;
    ui.filter = 'collection:' + key;
    ui.query = '';
    syncSearchInputs('');
    hideSuggest();
    renderChips();
    renderCatalog();
    Sound.play('click');
    scrollToEl(catalogEl);
  }

  function resetFilters() {
    ui.filter = 'all';
    ui.query = '';
    ui.sort = 'popular';
    if (sortSelect) sortSelect.value = 'popular';
    syncSearchInputs('');
    hideSuggest();
    renderChips();
    renderCatalog();
    Sound.play('click');
  }

  /* ---------- Недавние игры ---------- */
  function renderContinue() {
    if (!continueSection || !continueRow) return;
    var list = state.recent.map(getGame).filter(Boolean);
    continueSection.hidden = list.length === 0;
    continueRow.innerHTML = list.map(function (g) {
      var best = getBest(g.id);
      var sub = best > 0
        ? 'Лучший счёт: <b>' + fmt(best) + '</b>'
        : 'Рекорда пока нет — самое время!';
      return '<button type="button" class="continue-card" data-open-game="' + esc(g.id) + '" aria-label="Продолжить игру ' + esc(g.title) + '">' +
        '<span class="continue-card__cover" aria-hidden="true"><span class="game-cover" style="display:block">' + (DATA.coverArt ? DATA.coverArt(g.id) : '') + '</span></span>' +
        '<span class="continue-card__info"><strong>' + esc(g.title) + '</strong><small>' + sub + '</small></span>' +
        '<span class="continue-card__play" aria-hidden="true">' + icon('play') + '</span>' +
      '</button>';
    }).join('');
  }

  function renderMenuQuick() {
    if (!menuQuick) return;
    var ids = ['cosmo-cat', '2048', 'neon-snake', 'click-master'];
    var list = ids.map(getGame).filter(Boolean);
    if (list.length < 4) {
      GAMES.forEach(function (g) { if (list.length < 4 && list.indexOf(g) === -1) list.push(g); });
    }
    menuQuick.innerHTML = list.map(function (g) {
      return '<button type="button" data-open-game="' + esc(g.id) + '"><span aria-hidden="true">' + g.icon + '</span>' + esc(g.title) + '</button>';
    }).join('');
  }

  /* ---------- Рейтинг ---------- */
  function setLeaderboardTab(tab) {
    if (tab !== 'week' && tab !== 'all') tab = 'week';
    currentLb = tab;
    lbTabs.forEach(function (b) {
      var active = b.getAttribute('data-lb') === tab;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    if (leaderboardTitle) leaderboardTitle.textContent = tab === 'week' ? 'Топ недели' : 'Топ за всё время';
    renderLeaderboard();
  }

  function renderLeaderboard() {
    if (!leaderboardList || !leaderboardYou) return;
    var rows = LEADERBOARD[currentLb] || [];
    leaderboardList.innerHTML = rows.map(function (row, i) {
      return '<li class="lb-row" style="--i:' + i + '">' +
        '<span class="lb-rank">' + (i + 1) + '</span>' +
        '<span class="lb-avatar" style="--lb-bg:' + esc(row.bg || '#EEE9FF') + '" aria-hidden="true">' + row.avatar + '</span>' +
        '<span class="lb-info"><strong>' + esc(row.name) + '</strong><small>' + esc(row.game) + '</small></span>' +
        '<span class="lb-score">' + fmt(row.pts) + '</span>' +
      '</li>';
    }).join('');
    var lvl = levelOf(state.xp);
    leaderboardYou.innerHTML =
      '<span class="lb-you__avatar" aria-hidden="true">' + esc(initialOf(state.name)) + '</span>' +
      '<span class="lb-you__info"><small>Ты · уровень ' + lvl + '</small><strong>' + esc(state.name) + '</strong></span>' +
      '<span class="lb-you__score">' + fmt(state.xp) + ' XP</span>';
  }

  /* ---------- Поиск ---------- */
  function openMobileSearch() {
    if (!mobileSearchBar) return;
    mobileSearchBar.hidden = false;
    if (mobileSearchToggle) mobileSearchToggle.setAttribute('aria-expanded', 'true');
    if (mobileSearchInput) {
      mobileSearchInput.value = ui.query;
      setTimeout(function () {
        try { mobileSearchInput.focus(); mobileSearchInput.select(); } catch (e) {}
      }, 30);
    }
  }

  function closeMobileSearch(clear) {
    if (!mobileSearchBar) return;
    if (clear) {
      ui.query = '';
      if (mobileSearchInput) mobileSearchInput.value = '';
      syncSearchInputs('');
      renderCatalog();
      hideSuggest();
    }
    mobileSearchBar.hidden = true;
    if (mobileSearchToggle) mobileSearchToggle.setAttribute('aria-expanded', 'false');
  }

  function isMobileLayout() {
    try { return window.matchMedia('(max-width: 960px)').matches; } catch (e) { return window.innerWidth <= 960; }
  }

  function focusFirstSuggestion() {
    if (!searchSuggest || searchSuggest.hidden) return false;
    var first = searchSuggest.querySelector('.suggest-item');
    if (first) { first.focus(); return true; }
    return false;
  }

  /* ---------- Меню ---------- */
  function openMenu() {
    if (!menuOverlay || !menuOverlay.hidden) return;
    menuReturnFocus = document.activeElement && document.activeElement !== document.body ? document.activeElement : menuBtn;
    renderMenuQuick();
    menuOverlay.hidden = false;
    if (menuBtn) menuBtn.setAttribute('aria-expanded', 'true');
    syncBodyLock();
    setTimeout(function () {
      if (menuCloseBtn) { try { menuCloseBtn.focus({ preventScroll: true }); } catch (e) {} }
    }, 20);
  }

  function closeMenu(restoreFocus) {
    if (!menuOverlay || menuOverlay.hidden) return;
    menuOverlay.hidden = true;
    if (menuBtn) menuBtn.setAttribute('aria-expanded', 'false');
    syncBodyLock();
    if (restoreFocus !== false) {
      var target = menuReturnFocus || menuBtn;
      if (target && document.body.contains(target)) { try { target.focus({ preventScroll: true }); } catch (e) {} }
    }
    menuReturnFocus = null;
  }

  /* ---------- Профиль ---------- */
  var profileResetTimer = null;

  function renderProfileContent() {
    if (!profileContent) return;
    var claimed = isBonusClaimed();
    var lvl = levelOf(state.xp);
    var records = GAMES.filter(function (g) { return getBest(g.id) > 0; }).sort(function (a, b) {
      return getBest(b.id) - getBest(a.id) || a.title.localeCompare(b.title, 'ru');
    });
    var recordsHTML = records.length
      ? records.map(function (g) {
          return '<button type="button" class="record-row" data-open-game="' + esc(g.id) + '" style="border:0;width:100%;text-align:left;color:var(--ink);cursor:pointer;font:inherit" aria-label="Играть в игру ' + esc(g.title) + ', рекорд ' + fmt(getBest(g.id)) + ' очков">' +
            '<span class="record-row__icon" style="background:' + esc(g.iconBg || '#EEE9FF') + '" aria-hidden="true">' + g.icon + '</span>' +
            '<span class="record-row__info"><strong>' + esc(g.title) + '</strong><small>' + esc(g.category) + ' · лучший результат</small></span>' +
            '<span class="record-row__score">' + fmt(getBest(g.id)) + '</span>' +
          '</button>';
        }).join('')
      : '<div class="records-empty">Пока нет рекордов. Сыграй в любую игру — и твой лучший результат появится здесь.</div>';

    profileContent.innerHTML =
      '<div class="profile-stats">' +
        '<div class="pstat pstat--coin"><span>Монеты</span><strong>' + fmt(state.coins) + '</strong></div>' +
        '<div class="pstat pstat--xp"><span>Опыт</span><strong>' + fmt(state.xp) + ' XP</strong></div>' +
        '<div class="pstat"><span>Уровень</span><strong>' + lvl + '</strong></div>' +
      '</div>' +

      '<div>' +
        '<div class="profile-section__head"><h3>Имя игрока</h3></div>' +
        '<form class="profile-name-form" id="profileNameForm" novalidate>' +
          '<input type="text" id="profileNameInput" maxlength="18" value="' + esc(state.name) + '" placeholder="Как тебя звать?" aria-label="Имя игрока" autocomplete="nickname" spellcheck="false">' +
          '<button type="submit" class="btn btn--dark">Сохранить</button>' +
        '</form>' +
      '</div>' +

      '<div>' +
        '<div class="profile-section__head"><h3>Ежедневный бонус</h3></div>' +
        '<div class="profile-bonus-row' + (claimed ? ' is-claimed' : '') + '">' +
          '<span class="profile-bonus-row__icon" aria-hidden="true">🎁</span>' +
          '<span class="profile-bonus-row__text">' +
            '<strong>' + (claimed ? 'Бонус на сегодня получен' : 'Забрать +' + BONUS_AMOUNT + ' монет') + '</strong>' +
            '<small>' + (claimed ? 'Возвращайся завтра — подарок снова будет ждать.' : 'Каждый день — новый подарок. Не пропускай!') + '</small>' +
          '</span>' +
          '<button type="button" class="btn btn--dark" data-bonus-btn' + (claimed ? ' disabled' : '') + '>' + (claimed ? 'Получено' : '+' + BONUS_AMOUNT) + '</button>' +
        '</div>' +
      '</div>' +

      '<div>' +
        '<div class="profile-section__head"><h3>Мои рекорды</h3>' +
          '<span style="font-size:12px;font-weight:700;color:var(--muted)">Партий сыграно: ' + fmt(state.plays) + '</span>' +
        '</div>' +
        '<div class="profile-records">' + recordsHTML + '</div>' +
      '</div>' +

      '<div class="profile-settings">' +
        '<div class="setting-row">' +
          '<span class="setting-row__text"><strong>Звук в играх</strong><small>Короткие сигналы и мелодии без загрузки файлов</small></span>' +
          '<label class="switch" title="Переключить звук">' +
            '<input type="checkbox" id="profileSoundToggle"' + (state.sound ? ' checked' : '') + ' aria-label="Звук в играх">' +
            '<span class="switch__track"></span>' +
          '</label>' +
        '</div>' +
        '<button type="button" class="link-danger" id="resetProgressBtn">Сбросить весь прогресс</button>' +
      '</div>';

    updateSoundUI();
  }

  function resetProgress() {
    if (profileResetTimer) { clearTimeout(profileResetTimer); profileResetTimer = null; }
    state = JSON.parse(JSON.stringify(DEFAULT_STATE));
    saveState();
    updateCoins(false);
    updateIdentity();
    updateSoundUI();
    renderChips();
    renderCatalog();
    renderContinue();
    renderLeaderboard();
    syncBonusUI();
    renderProfileContent();
    showToast('Прогресс сброшен — начинаем с чистого листа!', '🔄', 2800);
    Sound.play('click');
  }

  function openProfile(trigger) {
    if (!profileOverlay || !profileOverlay.hidden) return;
    var wasInMenu = !!(trigger && menuOverlay && menuOverlay.contains(trigger));
    if (menuOverlay && !menuOverlay.hidden) closeMenu(false);
    var returnEl = wasInMenu ? menuBtn : (trigger && trigger !== document.body ? trigger : document.activeElement);
    if (!returnEl || returnEl === document.body) returnEl = avatarBtn;
    profileReturnFocus = returnEl;
    renderProfileContent();
    profileOverlay.hidden = false;
    syncBodyLock();
    Sound.play('click');
    setTimeout(function () {
      if (profileOverlay.hidden || !profileShell) return;
      try { profileShell.focus({ preventScroll: true }); } catch (e) {}
    }, 20);
  }

  function closeProfile(restoreFocus) {
    if (!profileOverlay || profileOverlay.hidden) return;
    if (profileResetTimer) { clearTimeout(profileResetTimer); profileResetTimer = null; }
    profileOverlay.hidden = true;
    syncBodyLock();
    if (restoreFocus !== false) {
      var target = profileReturnFocus || avatarBtn;
      if (target && document.body.contains(target) && target.offsetParent !== null) {
        try { target.focus({ preventScroll: true }); } catch (e) {}
      } else if (avatarBtn) {
        try { avatarBtn.focus({ preventScroll: true }); } catch (e) {}
      }
    }
    profileReturnFocus = null;
  }

  /* ---------- Блокировка прокрутки ---------- */
  function syncBodyLock() {
    var locked = (gameOverlay && !gameOverlay.hidden) ||
                 (profileOverlay && !profileOverlay.hidden) ||
                 (menuOverlay && !menuOverlay.hidden);
    body.classList.toggle('modal-open', !!locked);
  }

  /* ---------- Избранное ---------- */
  function updateFavButtons(id) {
    var fav = state.favorites.indexOf(id) !== -1;
    var btns = document.querySelectorAll('.game-card__fav');
    for (var i = 0; i < btns.length; i++) {
      if (btns[i].getAttribute('data-fav') !== id) continue;
      btns[i].classList.toggle('is-fav', fav);
      btns[i].setAttribute('aria-pressed', fav ? 'true' : 'false');
      btns[i].setAttribute('aria-label', fav ? 'Убрать из избранного' : 'Добавить в избранное');
      btns[i].title = fav ? 'Убрать из избранного' : 'В избранное';
    }
  }

  function syncGameFavBtn() {
    if (!gameFavBtn) return;
    var fav = !!(currentGame && state.favorites.indexOf(currentGame.id) !== -1);
    gameFavBtn.classList.toggle('is-active', fav);
    gameFavBtn.setAttribute('aria-pressed', fav ? 'true' : 'false');
    gameFavBtn.setAttribute('aria-label', fav ? 'Убрать из избранного' : 'Добавить в избранное');
    gameFavBtn.title = fav ? 'В избранном' : 'В избранное';
  }

  function toggleFavorite(id) {
    var g = getGame(id);
    if (!g) return;
    var idx = state.favorites.indexOf(id);
    var added = idx === -1;
    if (added) state.favorites.push(id); else state.favorites.splice(idx, 1);
    saveState();
    renderChips();
    if (ui.filter === 'favorites') renderCatalog(); else updateFavButtons(id);
    syncGameFavBtn();
    Sound.play(added ? 'point' : 'click');
    showToast(added ? '«' + g.title + '» в избранном' : '«' + g.title + '» убрана из избранного', added ? '❤️' : '💔', 2000);
  }

  /* ---------- Полноэкранный режим ---------- */
  function updateFullscreenUI() {
    if (!gameFullBtn) return;
    var isFs = !!document.fullscreenElement;
    var use = gameFullBtn.querySelector('use');
    if (use) use.setAttribute('href', isFs ? '#i-close' : '#i-expand');
    gameFullBtn.setAttribute('aria-label', isFs ? 'Выйти из полноэкранного режима' : 'Открыть на весь экран');
    gameFullBtn.title = isFs ? 'Выйти из полноэкранного режима' : 'На весь экран';
  }

  function toggleFullscreen() {
    if (document.fullscreenElement) {
      try {
        var p0 = document.exitFullscreen();
        if (p0 && p0.catch) p0.catch(function () {});
      } catch (e) {}
      return;
    }
    if (!gameOverlay || !gameOverlay.requestFullscreen) {
      showToast('Полноэкранный режим недоступен в этом браузере', '⚠️', 2400);
      return;
    }
    try {
      var p = gameOverlay.requestFullscreen();
      if (p && p.catch) p.catch(function () {
        showToast('Не удалось открыть игру на весь экран', '⚠️', 2400);
      });
    } catch (e) {
      showToast('Не удалось открыть игру на весь экран', '⚠️', 2400);
    }
  }

  /* ---------- Игровое окно ---------- */
  var sessionAwarded = false;

  function handleEndGame(g, score, coins, opts) {
    opts = opts || {};
    score = Math.max(0, Math.round(Number(score) || 0));
    coins = Math.max(0, Math.min(500, Math.round(Number(coins) || 0)));
    var prevBest = getBest(g.id);
    var isRecord = score > prevBest && score > 0;
    var newBest = Math.max(prevBest, score);
    if (newBest > prevBest) state.scores[g.id] = newBest;

    var coinsEarned = 0, xpEarned = 0;
    if (!opts.silent) {
      coinsEarned = coins;
      if (score > 0 && (coinsEarned > 0 || !sessionAwarded)) {
        xpEarned = coinsEarned > 0
          ? clamp(Math.round(score / 50) + 10, 10, 80)
          : clamp(Math.round(score / 80), 5, 25);
        state.xp += xpEarned;
        sessionAwarded = true;
      }
      state.coins += coinsEarned;
      sessionEnded = true;
    }
    saveState();

    if (coinsEarned > 0) updateCoins(true);
    if (gameBestTop && currentGame && currentGame.id === g.id) gameBestTop.textContent = fmt(newBest);
    renderCatalog();
    renderLeaderboard();
    renderContinue();

    if (!opts.silent && isRecord) {
      showToast('Новый рекорд в «' + g.title + '»: ' + fmt(score) + '!', '🏆', 3400);
      confetti(64);
    }
    return {
      isRecord: isRecord,
      prevBest: prevBest,
      best: newBest,
      coinsEarned: coinsEarned,
      xpEarned: xpEarned
    };
  }

  function makeApi(g) {
    return {
      getBest: function () { return getBest(g.id); },
      sfx: function (name) { Sound.play(name); },
      endGame: function (score, coins, opts) { return handleEndGame(g, score, coins, opts); },
      closeGame: function () { closeGame(); }
    };
  }

  function openGame(id) {
    var g = getGame(id);
    if (!g) return;
    var factory = window.PleidomEngines && window.PleidomEngines[g.id];
    if (typeof factory !== 'function') {
      showToast('Игра «' + g.title + '» временно недоступна', '⚠️', 2600);
      return;
    }
    if (gameOverlay && !gameOverlay.hidden) return;

    var active = document.activeElement;
    var returnEl = active;
    if (searchSuggest && active && searchSuggest.contains(active)) returnEl = isMobileLayout() ? mobileSearchInput : searchInput;
    if (menuOverlay && !menuOverlay.hidden) {
      returnEl = menuBtn;
      closeMenu(false);
    }
    var fromProfile = profileOverlay && !profileOverlay.hidden;
    if (fromProfile) {
      returnEl = profileReturnFocus || avatarBtn;
      closeProfile(false);
    }
    if (mobileSearchBar && !mobileSearchBar.hidden) {
      // Скрываем мобильную строку поиска, чтобы не занимать экран
      mobileSearchBar.hidden = true;
      if (mobileSearchToggle) mobileSearchToggle.setAttribute('aria-expanded', 'false');
      mobileSearchInput.blur();
      returnEl = mobileSearchToggle;
    }
    hideSuggest();
    if (searchInput && document.activeElement === searchInput) searchInput.blur();
    lastFocusedBeforeGame = returnEl && returnEl !== document.body ? returnEl : avatarBtn;

    currentGame = g;
    currentEngine = null;
    sessionEnded = false;
    sessionAwarded = false;

    state.plays += 1;
    state.recent = [g.id].concat(state.recent.filter(function (x) { return x !== g.id; })).slice(0, 6);
    saveState();
    renderContinue();

    // Шапка игрового окна
    if (gameIcon) {
      gameIcon.textContent = g.icon;
      gameIcon.style.background = g.iconBg || '';
    }
    if (gameTitle) gameTitle.textContent = g.title;
    if (gameMeta) gameMeta.textContent = g.category + ' · ★ ' + g.rating.toFixed(1) + ' · ' + g.players + ' игроков';
    if (gameBestTop) gameBestTop.textContent = fmt(getBest(g.id));
    if (gameShell) gameShell.setAttribute('data-game', g.id);
    syncGameFavBtn();
    updateSoundUI();
    updateFullscreenUI();

    if (gameMount) gameMount.innerHTML = '';
    gameOverlay.hidden = false;
    syncBodyLock();

    try {
      currentEngine = factory(gameMount, makeApi(g)) || null;
    } catch (err) {
      if (window.console && console.error) console.error('Ошибка запуска игры ' + g.id, err);
      currentEngine = null;
      gameMount.innerHTML = '';
      gameOverlay.hidden = true;
      currentGame = null;
      syncBodyLock();
      showToast('Не удалось запустить игру. Попробуй ещё раз.', '⚠️', 2800);
      return;
    }

    // Страховка фокуса: движок обычно сам фокусирует кнопку старта
    setTimeout(function () {
      if (gameOverlay.hidden) return;
      if (!gameOverlay.contains(document.activeElement)) {
        var first = gameMount.querySelector('button');
        try { (first || gameShell || gameOverlay).focus({ preventScroll: true }); } catch (e) {}
      }
    }, 40);
  }

  function closeGame() {
    if (!gameOverlay || gameOverlay.hidden) return;
    if (currentEngine && typeof currentEngine.destroy === 'function') {
      try { currentEngine.destroy(); } catch (e) { if (window.console && console.warn) console.warn(e); }
    }
    currentEngine = null;
    if (document.fullscreenElement) {
      try {
        var p = document.exitFullscreen();
        if (p && p.catch) p.catch(function () {});
      } catch (e) {}
    }
    if (gameMount) gameMount.innerHTML = '';
    gameOverlay.hidden = true;
    currentGame = null;
    syncBodyLock();
    updateFullscreenUI();
    var target = lastFocusedBeforeGame;
    lastFocusedBeforeGame = null;
    setTimeout(function () {
      if (target && document.body.contains(target) && target.offsetParent !== null) {
        try { target.focus({ preventScroll: true }); } catch (e) {}
      } else if (avatarBtn) {
        try { avatarBtn.focus({ preventScroll: true }); } catch (e) {}
      }
    }, 30);
  }

  function openRandomGame() {
    if (!GAMES.length) return;
    var pool = GAMES.filter(function (g) { return !currentGame || g.id !== currentGame.id; });
    if (!pool.length) pool = GAMES;
    var g = pool[Math.floor(Math.random() * pool.length)];
    openGame(g.id);
  }

  /* ---------- Клавиатура и фокус ---------- */
  function trapFocus(e, container) {
    if (!container) return;
    var nodes = container.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])');
    var list = [];
    for (var i = 0; i < nodes.length; i++) {
      if (nodes[i].getClientRects().length > 0) list.push(nodes[i]);
    }
    if (!list.length) { e.preventDefault(); return; }
    var first = list[0], last = list[list.length - 1], activeEl = document.activeElement;
    if (e.shiftKey) {
      if (activeEl === first || !container.contains(activeEl)) { e.preventDefault(); try { last.focus(); } catch (err) {} }
    } else if (activeEl === last || !container.contains(activeEl)) {
      e.preventDefault(); try { first.focus(); } catch (err) {}
    }
  }

  function onDocKeyDown(e) {
    var key = e.key;
    if (key === 'Escape') {
      if (gameOverlay && !gameOverlay.hidden) { e.preventDefault(); closeGame(); return; }
      if (profileOverlay && !profileOverlay.hidden) { e.preventDefault(); closeProfile(); return; }
      if (menuOverlay && !menuOverlay.hidden) { e.preventDefault(); closeMenu(); return; }
      if (searchSuggest && !searchSuggest.hidden) {
        e.preventDefault(); hideSuggest();
        if (searchInput) { try { searchInput.focus(); } catch (err) {} }
        return;
      }
      if (mobileSearchBar && !mobileSearchBar.hidden) {
        e.preventDefault(); closeMobileSearch(true);
        if (mobileSearchToggle) { try { mobileSearchToggle.focus(); } catch (err) {} }
        return;
      }
      return;
    }

    if (key === 'Tab') {
      if (gameOverlay && !gameOverlay.hidden) trapFocus(e, gameShell);
      else if (profileOverlay && !profileOverlay.hidden) trapFocus(e, profileShell);
      else if (menuOverlay && !menuOverlay.hidden) trapFocus(e, mobileMenu);
      return;
    }

    if (key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (PD.isTypingTarget(e.target)) return;
      if ((gameOverlay && !gameOverlay.hidden) || (profileOverlay && !profileOverlay.hidden)) return;
      if (menuOverlay && !menuOverlay.hidden) return;
      e.preventDefault();
      if (isMobileLayout()) {
        openMobileSearch();
      } else if (searchInput) {
        try { searchInput.focus(); searchInput.select(); } catch (err) {}
      }
      return;
    }

    if ((key === 'Enter' || key === ' ') && e.target && e.target.matches && e.target.matches('.game-cover[data-open-game]')) {
      e.preventDefault();
      openGame(e.target.getAttribute('data-open-game'));
    }
  }

  function onSearchKeyDown(e) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (searchSuggest && searchSuggest.hidden) {
        ui.query = searchInput.value;
        if (norm(ui.query)) renderSuggest();
      }
      focusFirstSuggestion();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      hideSuggest();
      if (norm(searchInput.value)) { scrollToEl(catalogEl); }
      searchInput.blur();
    }
  }

  function onSuggestKeyDown(e) {
    if (!searchSuggest) return;
    var items = Array.prototype.slice.call(searchSuggest.querySelectorAll('.suggest-item'));
    if (!items.length) return;
    var idx = items.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      items[(idx + 1) % items.length].focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (idx <= 0) { if (searchInput) searchInput.focus(); }
      else items[idx - 1].focus();
    }
  }

  /* ---------- Клики по документу ---------- */
  function onDocClick(e) {
    var t = e.target;
    if (!t || !t.closest) return;

    // Клик вне поиска — закрываем подсказки
    if (searchSuggest && !searchSuggest.hidden && searchWrap && !searchWrap.contains(t)) hideSuggest();

    // Закрытие мобильного меню
    var closer = t.closest('[data-close-menu], #menuCloseBtn');
    if (closer) {
      var isLink = closer.tagName === 'A';
      closeMenu(!isLink);
      return;
    }

    // Якорные ссылки
    var anchor = t.closest('a[href]');
    if (anchor) {
      var href = anchor.getAttribute('href');
      if (href === '#catalog') {
        e.preventDefault();
        if (menuOverlay && !menuOverlay.hidden) closeMenu(false);
        scrollToEl(catalogEl);
        return;
      }
    }

    // Кнопки игрового окна
    if (t.closest('#gameCloseBtn')) { e.preventDefault(); closeGame(); return; }
    if (t.closest('#gameSoundBtn')) { e.preventDefault(); setSound(!state.sound); return; }
    if (t.closest('#gameFavBtn')) { e.preventDefault(); if (currentGame) toggleFavorite(currentGame.id); return; }
    if (t.closest('#gameFullBtn')) { e.preventDefault(); toggleFullscreen(); return; }
    if (gameOverlay && t === gameOverlay) { closeGame(); return; }

    // Профиль
    if (t.closest('#profileCloseBtn')) { e.preventDefault(); closeProfile(); return; }
    if (profileOverlay && t === profileOverlay) { closeProfile(); return; }

    // Избранное на карточке (до открытия игры)
    var favBtn = t.closest('[data-fav]');
    if (favBtn) {
      e.preventDefault();
      toggleFavorite(favBtn.getAttribute('data-fav'));
      return;
    }

    // Подборки
    var colBtn = t.closest('[data-special]');
    if (colBtn) {
      e.preventDefault();
      applyCollection(colBtn.getAttribute('data-special'));
      return;
    }

    // Открытие игры (карточки, «продолжить», подсказки, быстрый старт, рекорды)
    var openBtn = t.closest('[data-open-game]');
    if (openBtn) {
      e.preventDefault();
      openGame(openBtn.getAttribute('data-open-game'));
      return;
    }

    // Фильтры-чипы
    var chip = t.closest('[data-filter]');
    if (chip) {
      e.preventDefault();
      Sound.play('click');
      applyFilter(chip.getAttribute('data-filter'));
      return;
    }

    // Бонус
    var bonusBtn = t.closest('[data-bonus-btn]');
    if (bonusBtn) {
      e.preventDefault();
      if (!bonusBtn.disabled) claimBonus();
      return;
    }

    // Рейтинг
    var lbTab = t.closest('.lb-tab[data-lb]');
    if (lbTab) {
      e.preventDefault();
      Sound.play('click');
      setLeaderboardTab(lbTab.getAttribute('data-lb'));
      return;
    }
    if (t.closest('#lbPlayBtn')) {
      e.preventDefault();
      var names = (LEADERBOARD[currentLb] || []).map(function (row) { return row.game; });
      var candidates = GAMES.filter(function (g) { return names.indexOf(g.title) !== -1; });
      var pickGame = candidates.length ? candidates[Math.floor(Math.random() * candidates.length)] : GAMES[0];
      if (pickGame) openGame(pickGame.id);
      return;
    }

    // Герой и случайная игра
    if (t.closest('#heroPlayBtn')) { e.preventDefault(); openGame('cosmo-cat'); return; }
    if (t.closest('#randomGameBtn')) { e.preventDefault(); Sound.play('click'); openRandomGame(); return; }

    // Профиль из шапки и подвала
    var profTrigger = t.closest('[data-open-profile], #avatarBtn, #coinPill');
    if (profTrigger) {
      e.preventDefault();
      openProfile(profTrigger);
      return;
    }

    // Меню
    if (t.closest('#menuBtn')) { e.preventDefault(); openMenu(); return; }

    // Навигация (шапка, подвал, мобильное меню)
    var navEl = t.closest('[data-menu-action], [data-nav]');
    if (navEl) {
      var action = navEl.getAttribute('data-menu-action') || navEl.getAttribute('data-nav');
      if (action === 'profile') {
        e.preventDefault();
        openProfile(navEl);
        return;
      }
      if (action === 'catalog') {
        e.preventDefault();
        if (menuOverlay && !menuOverlay.hidden) closeMenu(false);
        scrollToEl(catalogEl);
        return;
      }
      if (action === 'new') {
        e.preventDefault();
        if (menuOverlay && !menuOverlay.hidden) closeMenu(false);
        Sound.play('click');
        applyFilter('new', { sort: 'new', clearQuery: true });
        scrollToEl(catalogEl);
        return;
      }
      if (action === 'top') {
        e.preventDefault();
        if (menuOverlay && !menuOverlay.hidden) closeMenu(false);
        Sound.play('click');
        setLeaderboardTab('week');
        scrollToEl($('leaderboard'));
        return;
      }
    }
  }

  /* ---------- Привязка событий ---------- */
  function bindEvents() {
    document.addEventListener('click', onDocClick);
    document.addEventListener('keydown', onDocKeyDown);

    if (searchInput) {
      searchInput.addEventListener('input', function () { setQuery(searchInput.value, { suggest: true }); });
      searchInput.addEventListener('focus', function () {
        if (searchInput.value.trim()) { ui.query = searchInput.value; renderSuggest(); }
      });
      searchInput.addEventListener('keydown', onSearchKeyDown);
    }
    if (searchClear) {
      searchClear.addEventListener('click', function () {
        setQuery('');
        hideSuggest();
        if (searchInput) searchInput.focus();
      });
    }
    if (searchSuggest) searchSuggest.addEventListener('keydown', onSuggestKeyDown);

    if (mobileSearchToggle) {
      mobileSearchToggle.addEventListener('click', function () {
        if (!mobileSearchBar) return;
        if (mobileSearchBar.hidden) openMobileSearch(); else closeMobileSearch(false);
      });
    }
    if (mobileSearchInput) {
      mobileSearchInput.addEventListener('input', function () { setQuery(mobileSearchInput.value, { suggest: false }); });
    }
    if (mobileSearchForm) {
      mobileSearchForm.addEventListener('submit', function (e) {
        e.preventDefault();
        setQuery(mobileSearchInput ? mobileSearchInput.value : '');
        hideSuggest();
        if (mobileSearchInput) mobileSearchInput.blur();
        if (norm(ui.query)) scrollToEl(catalogEl);
      });
    }
    if (mobileSearchCancel) {
      mobileSearchCancel.addEventListener('click', function () {
        closeMobileSearch(true);
        if (mobileSearchToggle) { try { mobileSearchToggle.focus(); } catch (e) {} }
      });
    }

    if (sortSelect) {
      sortSelect.addEventListener('change', function () {
        ui.sort = sortSelect.value;
        hideSuggest();
        renderCatalog();
      });
    }
    if (resetFiltersBtn) resetFiltersBtn.addEventListener('click', resetFilters);
    if (emptyResetBtn) emptyResetBtn.addEventListener('click', resetFilters);

    if (profileContent) {
      profileContent.addEventListener('submit', function (e) {
        var form = e.target;
        if (!form || form.id !== 'profileNameForm') return;
        e.preventDefault();
        var input = $('profileNameInput');
        if (!input) return;
        var val = String(input.value || '').replace(/\s+/g, ' ').trim().slice(0, 18);
        if (val.length < 2) {
          showToast('Имя должно содержать хотя бы 2 символа', '✏️', 2200);
          try { input.focus(); } catch (err) {}
          return;
        }
        if (val === state.name) {
          showToast('Это твоё текущее имя', '✏️', 1800);
          return;
        }
        state.name = val;
        saveState();
        updateIdentity();
        renderLeaderboard();
        renderProfileContent();
        showToast('Приятно познакомиться, ' + val + '!', '👋', 2400);
        Sound.play('point');
      });
      profileContent.addEventListener('change', function (e) {
        if (e.target && e.target.id === 'profileSoundToggle') setSound(e.target.checked);
      });
      profileContent.addEventListener('click', function (e) {
        var btn = e.target.closest ? e.target.closest('#resetProgressBtn') : null;
        if (!btn) return;
        if (btn.classList.contains('is-confirming')) {
          resetProgress();
          return;
        }
        btn.classList.add('is-confirming');
        btn.textContent = 'Точно сбросить всё?';
        Sound.play('click');
        if (profileResetTimer) clearTimeout(profileResetTimer);
        profileResetTimer = setTimeout(function () {
          profileResetTimer = null;
          if (btn && document.body.contains(btn)) {
            btn.classList.remove('is-confirming');
            btn.textContent = 'Сбросить весь прогресс';
          }
        }, 3600);
      });
    }

    document.addEventListener('fullscreenchange', updateFullscreenUI);
    document.addEventListener('webkitfullscreenchange', updateFullscreenUI);

    // Тень у шапки при прокрутке
    var onScroll = function () {
      if (header) header.classList.toggle('is-scrolled', (window.pageYOffset || document.documentElement.scrollTop || 0) > 8);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    // Лёгкий параллакс иллюстрации героя
    if (hero && heroArt && !reducedMotion) {
      hero.addEventListener('pointermove', function (e) {
        if (e.pointerType && e.pointerType !== 'mouse') return;
        var r = hero.getBoundingClientRect();
        if (!r.width || !r.height) return;
        var hx = clamp(((e.clientX - r.left) / r.width - 0.5) * 2, -1, 1);
        var hy = clamp(((e.clientY - r.top) / r.height - 0.5) * 2, -1, 1);
        hero.style.setProperty('--hx', hx.toFixed(3));
        hero.style.setProperty('--hy', hy.toFixed(3));
      });
      hero.addEventListener('pointerleave', function () {
        hero.style.setProperty('--hx', '0');
        hero.style.setProperty('--hy', '0');
      });
    }
  }

  /* ---------- Запуск ---------- */
  function init() {
    updateCoins(false);
    updateIdentity();
    renderChips();
    renderCatalog();
    renderContinue();
    setLeaderboardTab('week');
    renderMenuQuick();
    syncBonusUI();
    updateSoundUI();
    updateFullscreenUI();
    bindEvents();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
