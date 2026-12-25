/* =========================================================
   Мемори — 16 карточек, 8 пар
   ========================================================= */
(function () {
  'use strict';
  var PD = window.PD;
  window.PleidomEngines = window.PleidomEngines || {};

  window.PleidomEngines['memory'] = function (mount, api) {
    var ICONS = ['🍒', '🍋', '🍇', '🍉', '🍓', '🥝', '🍍', '🥑'];

    mount.innerHTML =
      '<div class="game-root game-root--memory">' +
        '<div class="page-inner mem-inner">' +
          '<div class="page-hud">' +
            '<div class="page-stat"><span>Ходы</span><strong id="memMoves">0</strong></div>' +
            '<div class="page-stat"><span>Время</span><strong id="memTime">0:00</strong></div>' +
            '<div class="page-stat"><span>Рекорд</span><strong id="memBest">' + PD.fmt(api.getBest()) + '</strong></div>' +
            '<button type="button" class="page-btn g2048-new" id="memRestart" style="margin-left:auto">Заново</button>' +
          '</div>' +
          '<div class="mem-board" id="memBoard" role="grid" aria-label="Игровое поле Мемори"></div>' +
          '<p class="mem-hint">Открывай по две карточки и запоминай, где прячутся одинаковые фрукты.<br>Чем меньше ходов и времени — тем выше счёт!</p>' +
        '</div>' +
      '</div>';

    var root = mount.querySelector('.game-root');
    var boardEl = root.querySelector('#memBoard');
    var movesEl = root.querySelector('#memMoves');
    var timeEl = root.querySelector('#memTime');
    var bestEl = root.querySelector('#memBest');
    var restartBtn = root.querySelector('#memRestart');

    var alive = true, cleanups = [], timerId = null, flipTimer = null;
    var state = 'ready', deck = [], firstCard = null, secondCard = null, busy = false;
    var moves = 0, matched = 0, elapsed = 0, startedAt = 0, started = false;

    function on(target, type, fn, opts) {
      target.addEventListener(type, fn, opts);
      cleanups.push(function () { target.removeEventListener(type, fn, opts); });
    }

    function fmtClock(sec) {
      sec = Math.max(0, Math.floor(sec));
      return Math.floor(sec / 60) + ':' + (sec % 60 < 10 ? '0' : '') + (sec % 60);
    }

    function updateHud() {
      movesEl.textContent = String(moves);
      timeEl.textContent = fmtClock(elapsed);
      bestEl.textContent = PD.fmt(Math.max(api.getBest(), state === 'won' ? calcScore() : 0));
    }

    function calcScore() {
      return Math.max(100, 1000 - moves * 22 - Math.floor(elapsed) * 4);
    }

    function stopTimer() { if (timerId) { clearInterval(timerId); timerId = null; } }

    function startTimer() {
      started = true; startedAt = Date.now();
      stopTimer();
      timerId = setInterval(function () {
        if (state !== 'playing') return;
        elapsed = (Date.now() - startedAt) / 1000;
        timeEl.textContent = fmtClock(elapsed);
      }, 250);
    }

    function shuffle(arr) {
      for (var i = arr.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
      }
      return arr;
    }

    function buildDeck() {
      var vals = ICONS.concat(ICONS);
      shuffle(vals);
      deck = vals.map(function (icon, i) {
        return { icon: icon, matched: false, flipped: false, id: i };
      });
      boardEl.innerHTML = deck.map(function (c, i) {
        return '<button type="button" class="mem-card" role="gridcell" data-i="' + i + '" aria-label="Карточка ' + (i + 1) + '">' +
          '<span class="mem-card__inner">' +
            '<span class="mem-card__face mem-card__face--back" aria-hidden="true">✦</span>' +
            '<span class="mem-card__face mem-card__face--front" aria-hidden="true">' + c.icon + '</span>' +
          '</span></button>';
      }).join('');
    }

    function startGame() {
      if (flipTimer) { clearTimeout(flipTimer); flipTimer = null; }
      stopTimer();
      state = 'playing'; firstCard = null; secondCard = null; busy = false;
      moves = 0; matched = 0; elapsed = 0; started = false; startedAt = 0;
      buildDeck();
      updateHud();
      PD.hideScreen(root);
    }

    function cardEl(i) { return boardEl.children[i]; }

    function flipBack() {
      [firstCard, secondCard].forEach(function (i) {
        if (i == null) return;
        deck[i].flipped = false;
        var el = cardEl(i);
        if (el) { el.classList.remove('is-flipped', 'is-wrong'); }
      });
      firstCard = null; secondCard = null; busy = false;
    }

    function finish() {
      state = 'won';
      stopTimer();
      finalize();
    }

    function finalize() {
      elapsed = started ? (Date.now() - startedAt) / 1000 : elapsed;
      var score = calcScore();
      var coins = Math.max(10, Math.min(70, 12 + Math.floor(score / 60)));
      var res = api.endGame(score, coins);
      updateHud();
      api.sfx('win');
      PD.showEnd(root, {
        icon: '🧠', kicker: 'Все пары найдены!',
        title: res.isRecord ? 'Новый рекорд памяти!' : 'Отличная тренировка памяти',
        text: 'Ты справился за ' + moves + ' ходов и ' + fmtClock(elapsed) + '. Попробуй пройти поле быстрее и с меньшим числом ошибок.',
        score: score, scoreLabel: 'Набрано очков', best: res.best, isRecord: res.isRecord,
        coins: res.coinsEarned != null ? res.coinsEarned : coins,
        restartLabel: 'Ещё партия'
      }, { onRestart: startGame, onClose: api.closeGame });
    }

    function onCardClick(i) {
      if (state !== 'playing' || busy) return;
      var c = deck[i];
      if (!c || c.matched || c.flipped) return;
      if (!started) startTimer();
      c.flipped = true;
      var el = cardEl(i);
      el.classList.add('is-flipped');
      el.setAttribute('aria-label', 'Карточка открыта');
      api.sfx('flip');

      if (firstCard == null) {
        firstCard = i;
        return;
      }
      // Вторая карточка
      secondCard = i;
      moves += 1;
      busy = true;
      updateHud();
      var a = firstCard, b = secondCard;

      if (deck[a].icon === deck[b].icon) {
        // Совпадение
        flipTimer = setTimeout(function () {
          deck[a].matched = true; deck[b].matched = true;
          cardEl(a).classList.add('is-matched');
          cardEl(b).classList.add('is-matched');
          cardEl(a).classList.remove('is-flipped');
          cardEl(b).classList.remove('is-flipped');
          matched += 1;
          firstCard = null; secondCard = null; busy = false;
          api.sfx('point');
          if (matched === ICONS.length) finish();
        }, 380);
      } else {
        // Не совпало — показываем красную рамку и переворачиваем обратно
        cardEl(a).classList.add('is-wrong');
        cardEl(b).classList.add('is-wrong');
        api.sfx('loseSoft');
        flipTimer = setTimeout(flipBack, 760);
      }
    }

    on(boardEl, 'click', function (e) {
      var btn = e.target.closest('.mem-card');
      if (!btn) return;
      onCardClick(Number(btn.getAttribute('data-i')));
    });
    on(restartBtn, 'click', function () {
      if (state === 'playing' && moves > 0) api.endGame(calcScore(), 0, { silent: true });
      startGame();
      api.sfx('start');
    });

    buildDeck();
    updateHud();
    PD.showStart(root, {
      icon: '🧠', kicker: 'Тренировка памяти', title: 'Найди все 8 пар',
      text: 'Переворачивай по две карточки за ход. Если фрукты совпали — они остаются открытыми. Чем меньше ходов и времени ты потратишь, тем выше результат.',
      controls: ['Клик / касание', '8 пар', 'Без спешки'], button: 'Перевернуть первую',
      onStart: function () {
        startGame();
        api.sfx('start');
      }
    });

    return {
      destroy: function () {
        alive = false;
        stopTimer();
        if (flipTimer) clearTimeout(flipTimer);
        cleanups.forEach(function (fn) { try { fn(); } catch (e) {} });
      }
    };
  };
})();
