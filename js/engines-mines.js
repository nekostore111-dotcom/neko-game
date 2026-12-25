/* =========================================================
   Сапёр — 9×9 и 12×12, первый ход безопасен
   ========================================================= */
(function () {
  'use strict';
  var PD = window.PD;
  window.PleidomEngines = window.PleidomEngines || {};

  window.PleidomEngines['minesweeper'] = function (mount, api) {
    var DIFFS = {
      easy: { cols: 9, rows: 9, mines: 10, base: 500, coinBase: 20, label: '9×9' },
      medium: { cols: 12, rows: 12, mines: 24, base: 1000, coinBase: 45, label: '12×12' }
    };

    mount.innerHTML =
      '<div class="game-root game-root--mines">' +
        '<div class="page-inner ms-inner">' +
          '<div class="ms-bar">' +
            '<span class="ms-stat" title="Осталось мин"><em>💣</em><b id="msMines">10</b></span>' +
            '<span class="ms-stat" title="Время"><em>⏱</em><b id="msTime">0:00</b></span>' +
            '<span class="ms-stat" title="Твой рекорд"><em>🏆</em><b id="msBest">' + PD.fmt(api.getBest()) + '</b></span>' +
            '<button type="button" class="ms-flag-toggle" id="msFlagBtn" aria-pressed="false" title="Режим установки флажков">🚩 <span>Флажок</span></button>' +
            '<div class="ms-diff" role="group" aria-label="Сложность">' +
              '<button type="button" data-diff="easy" class="is-active">9×9</button>' +
              '<button type="button" data-diff="medium">12×12</button>' +
            '</div>' +
            '<button type="button" class="ms-flag-toggle" id="msRestart" title="Начать заново" aria-label="Начать заново">↻</button>' +
          '</div>' +
          '<div class="ms-board" id="msBoard" style="--cols:9" role="grid" aria-label="Поле сапёра"></div>' +
          '<p class="ms-hint"><b>ЛКМ</b> — открыть клетку · <b>ПКМ</b> или долгое касание — флажок<br>Первый ход всегда безопасен. Открой все клетки без мин!</p>' +
        '</div>' +
      '</div>';

    var root = mount.querySelector('.game-root');
    var boardEl = root.querySelector('#msBoard');
    var minesEl = root.querySelector('#msMines');
    var timeEl = root.querySelector('#msTime');
    var bestEl = root.querySelector('#msBest');
    var flagBtn = root.querySelector('#msFlagBtn');
    var restartBtn = root.querySelector('#msRestart');
    var diffBtns = Array.prototype.slice.call(root.querySelectorAll('[data-diff]'));

    var alive = true, cleanups = [], timerId = null;
    var state = 'ready', diffKey = 'easy', cfg = DIFFS.easy;
    var cells = [], firstClick = true, opened = 0, flags = 0, flagMode = false;
    var startedAt = 0, elapsed = 0, over = false;
    var longTimer = null, longCell = -1, longFired = false, downX = 0, downY = 0;

    function on(target, type, fn, opts) {
      target.addEventListener(type, fn, opts);
      cleanups.push(function () { target.removeEventListener(type, fn, opts); });
    }

    function fmtClock(sec) {
      sec = Math.max(0, Math.floor(sec));
      var m = Math.floor(sec / 60), s = sec % 60;
      return m + ':' + (s < 10 ? '0' : '') + s;
    }

    function updateHud() {
      minesEl.textContent = String(Math.max(0, cfg.mines - flags));
      timeEl.textContent = fmtClock(elapsed);
      bestEl.textContent = PD.fmt(api.getBest());
    }

    function stopTimer() {
      if (timerId) { clearInterval(timerId); timerId = null; }
    }

    function tick() {
      if (state === 'playing' && !firstClick) {
        elapsed = (Date.now() - startedAt) / 1000;
        timeEl.textContent = fmtClock(elapsed);
      }
    }

    function setFlagMode(v) {
      flagMode = !!v;
      flagBtn.classList.toggle('is-active', flagMode);
      flagBtn.setAttribute('aria-pressed', flagMode ? 'true' : 'false');
    }

    function neighborIdx(i) {
      var x = i % cfg.cols, y = Math.floor(i / cfg.cols), out = [];
      for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        var nx = x + dx, ny = y + dy;
        if (nx >= 0 && nx < cfg.cols && ny >= 0 && ny < cfg.rows) out.push(ny * cfg.cols + nx);
      }
      return out;
    }

    function placeMines(safeIndex) {
      var total = cfg.cols * cfg.rows;
      var forbidden = {};
      forbidden[safeIndex] = true;
      neighborIdx(safeIndex).forEach(function (n) { forbidden[n] = true; });
      var pool = [];
      for (var i = 0; i < total; i++) if (!forbidden[i]) pool.push(i);
      // перемешивание Фишера — Йетса
      for (var j = pool.length - 1; j > 0; j--) {
        var k = Math.floor(Math.random() * (j + 1));
        var tmp = pool[j]; pool[j] = pool[k]; pool[k] = tmp;
      }
      var mineSet = {};
      for (var m = 0; m < cfg.mines && m < pool.length; m++) mineSet[pool[m]] = true;
      for (var c = 0; c < total; c++) {
        cells[c].mine = !!mineSet[c];
        cells[c].adj = 0;
      }
      for (var c2 = 0; c2 < total; c2++) {
        if (cells[c2].mine) continue;
        var count = 0;
        neighborIdx(c2).forEach(function (n2) { if (cells[n2].mine) count++; });
        cells[c2].adj = count;
      }
    }

    function cellClass(cell) {
      var cls = 'ms-cell';
      if (cell.open) {
        cls += ' is-open';
        if (cell.mine) cls += ' is-mine';
        else if (cell.adj > 0) cls += ' n' + cell.adj;
      } else if (cell.flag) {
        cls += ' is-flag';
      }
      if (cell.wrong) cls += ' is-wrong';
      return cls;
    }

    function cellText(cell) {
      if (cell.wrong) return '✕';
      if (cell.open) {
        if (cell.mine) return '💣';
        return cell.adj > 0 ? String(cell.adj) : '';
      }
      return cell.flag ? '🚩' : '';
    }

    function paintCell(i) {
      var el = boardEl.children[i], cell = cells[i];
      if (!el) return;
      el.className = cellClass(cell);
      el.textContent = cellText(cell);
      el.setAttribute('aria-label', 'Клетка ' + (Math.floor(i / cfg.cols) + 1) + '-' + (i % cfg.cols + 1) + (cell.open ? ' открыта' : (cell.flag ? ' флажок' : ' закрыта')));
    }

    function paintAll() {
      for (var i = 0; i < cells.length; i++) paintCell(i);
    }

    function startGame(key) {
      if (key) diffKey = key;
      cfg = DIFFS[diffKey];
      stopTimer();
      if (longTimer) { clearTimeout(longTimer); longTimer = null; }
      state = 'playing'; over = false; firstClick = true; opened = 0; flags = 0; elapsed = 0;
      startedAt = 0; longFired = false; longCell = -1;
      setFlagMode(false);
      diffBtns.forEach(function (b) { b.classList.toggle('is-active', b.getAttribute('data-diff') === diffKey); });
      cells = [];
      for (var i = 0; i < cfg.cols * cfg.rows; i++) {
        cells.push({ mine: false, adj: 0, open: false, flag: false, wrong: false });
      }
      boardEl.style.setProperty('--cols', cfg.cols);
      boardEl.setAttribute('data-diff', diffKey);
      boardEl.innerHTML = cells.map(function (_, idx) {
        return '<button type="button" class="ms-cell" role="gridcell" data-i="' + idx + '" aria-label="Закрытая клетка"></button>';
      }).join('');
      updateHud();
      PD.hideScreen(root);
    }

    function openCell(i) {
      var cell = cells[i];
      if (cell.open || cell.flag) return;
      cell.open = true;
      opened++;
      paintCell(i);
    }

    function floodOpen(start) {
      var stack = [start];
      while (stack.length) {
        var idx = stack.pop();
        var cell = cells[idx];
        if (!cell.open || cell.mine || cell.adj !== 0) continue;
        neighborIdx(idx).forEach(function (n) {
          var nc = cells[n];
          if (!nc.open && !nc.flag && !nc.mine) {
            nc.open = true; opened++; paintCell(n);
            if (nc.adj === 0) stack.push(n);
          }
        });
      }
    }

    function reveal(i) {
      if (state !== 'playing' || over) return;
      var cell = cells[i];
      if (!cell) return;
      if (cell.flag) { api.sfx('click'); return; }
      if (cell.open) return;

      if (firstClick) {
        firstClick = false;
        placeMines(i);
        startedAt = Date.now();
        stopTimer();
        timerId = setInterval(tick, 200);
      }

      if (cell.mine) {
        // Взрыв
        cell.open = true; cell.wrong = false;
        lose(i);
        return;
      }

      cell.open = true; opened++;
      paintCell(i);
      if (cell.adj === 0) floodOpen(i);
      api.sfx(cell.adj === 0 ? 'pop' : 'point');

      if (opened === cfg.cols * cfg.rows - cfg.mines) win();
    }

    function toggleFlag(i) {
      if (state !== 'playing' || over) return;
      var cell = cells[i];
      if (!cell || cell.open) return;
      if (!cell.flag && flags >= cfg.mines) {
        // Не даём ставить больше флажков, чем мин
        api.sfx('click');
        return;
      }
      cell.flag = !cell.flag;
      flags += cell.flag ? 1 : -1;
      paintCell(i);
      api.sfx('flip');
      updateHud();
    }

    function lose(hitIndex) {
      over = true; state = 'over';
      stopTimer();
      elapsed = startedAt ? (Date.now() - startedAt) / 1000 : 0;
      for (var i = 0; i < cells.length; i++) {
        var c = cells[i];
        if (c.mine && !c.flag) {
          // показываем все мины, взорванную — выделяем
          c.open = true;
          c.wrong = false;
        } else if (!c.mine && c.flag) {
          c.wrong = true; // ошибочный флажок
        }
      }
      paintAll();
      if (hitIndex >= 0 && boardEl.children[hitIndex]) boardEl.children[hitIndex].classList.add('is-mine');
      var score = opened * 3;
      var res = api.endGame(score, 0);
      updateHud();
      api.sfx('hit');
      PD.showEnd(root, {
        icon: '💥', kicker: 'Мина сработала',
        title: 'Почти получилось!',
        text: 'Открыто клеток: ' + opened + ' из ' + (cfg.cols * cfg.rows - cfg.mines) + '. Подсказка: ставь флажки на клетки, где мина очевидна, и открывай соседние.',
        score: score, scoreLabel: 'Очки за открытые клетки', best: res.best, isRecord: res.isRecord, coins: 0,
        restartLabel: 'Ещё поле'
      }, { onRestart: function () { startGame(); }, onClose: api.closeGame });
    }

    function win() {
      over = true; state = 'won';
      stopTimer();
      elapsed = startedAt ? (Date.now() - startedAt) / 1000 : 0;
      // Автоматически ставим флажки на оставшиеся мины
      for (var i = 0; i < cells.length; i++) {
        if (cells[i].mine && !cells[i].flag) { cells[i].flag = true; flags++; }
      }
      paintAll();
      updateHud();
      var timePenalty = Math.floor(elapsed) * 3;
      var score = Math.max(60, cfg.base - timePenalty);
      var timeBonus = Math.max(0, 15 - Math.floor(elapsed / 12));
      var coins = cfg.coinBase + timeBonus;
      var res = api.endGame(score, coins);
      api.sfx('win');
      PD.showEnd(root, {
        icon: '🏆', kicker: 'Поле очищено!',
        title: res.isRecord ? 'Новый рекорд сапёра!' : 'Все мины найдены',
        text: 'Поле ' + cfg.label + ' разминировано за ' + fmtClock(elapsed) + '. Чем быстрее разминируешь — тем больше очков и монет!',
        score: score, scoreLabel: 'Набрано очков', best: res.best, isRecord: res.isRecord, coins: res.coinsEarned != null ? res.coinsEarned : coins,
        restartLabel: 'Новое поле'
      }, { onRestart: function () { startGame(); }, onClose: api.closeGame });
    }

    function clearLong() {
      if (longTimer) { clearTimeout(longTimer); longTimer = null; }
      longCell = -1;
    }

    on(boardEl, 'click', function (e) {
      var btn = e.target.closest('.ms-cell');
      if (!btn) return;
      var i = Number(btn.getAttribute('data-i'));
      if (longFired) { longFired = false; return; }
      if (flagMode) toggleFlag(i); else reveal(i);
    });
    on(boardEl, 'contextmenu', function (e) {
      var btn = e.target.closest('.ms-cell');
      if (!btn) return;
      e.preventDefault();
      toggleFlag(Number(btn.getAttribute('data-i')));
    });
    on(boardEl, 'pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      var btn = e.target.closest('.ms-cell');
      if (!btn) return;
      longFired = false;
      longCell = Number(btn.getAttribute('data-i'));
      downX = e.clientX; downY = e.clientY;
      if (longTimer) clearTimeout(longTimer);
      longTimer = setTimeout(function () {
        if (longCell >= 0) {
          longFired = true;
          toggleFlag(longCell);
          if (navigator.vibrate) { try { navigator.vibrate(18); } catch (err) {} }
        }
        longCell = -1;
      }, 430);
    });
    on(boardEl, 'pointermove', function (e) {
      if (longCell < 0) return;
      if (Math.abs(e.clientX - downX) > 12 || Math.abs(e.clientY - downY) > 12) clearLong();
    });
    on(boardEl, 'pointerup', function () { clearLong(); });
    on(boardEl, 'pointercancel', function () { clearLong(); longFired = false; });
    on(boardEl, 'pointerleave', function () { /* не отменяем: палец может выйти за край клетки */ });

    on(flagBtn, 'click', function () {
      setFlagMode(!flagMode);
      api.sfx('click');
    });
    on(restartBtn, 'click', function () {
      if (state === 'playing' && !firstClick && opened > 0) api.endGame(opened * 3, 0);
      startGame();
    });
    diffBtns.forEach(function (b) {
      on(b, 'click', function () {
        var key = b.getAttribute('data-diff');
        if (key === diffKey && state === 'playing') return;
        if (state === 'playing' && !firstClick && opened > 0 && !over) api.endGame(opened * 3, 0);
        startGame(key);
        api.sfx('start');
      });
    });

    // Начальная отрисовка поля (за оверлеем старта)
    startGame('easy');
    state = 'ready';
    PD.showStart(root, {
      icon: '💣', kicker: 'Классическая логика', title: 'Разминируй поле без ошибок',
      text: 'Открывай клетки и вычисляй мины по числам-подсказкам. Первый ход всегда безопасен, а для телефона есть удобный режим флажка.',
      controls: ['ЛКМ — открыть', 'ПКМ — флажок', 'Долгое касание', 'Режим 🚩'], button: 'Начать разминирование',
      onStart: function () {
        PD.hideScreen(root);
        startGame('easy');
        api.sfx('start');
      }
    });
    updateHud();

    return {
      destroy: function () {
        alive = false;
        stopTimer();
        if (longTimer) clearTimeout(longTimer);
        cleanups.forEach(function (fn) { try { fn(); } catch (e) {} });
      }
    };
  };
})();
