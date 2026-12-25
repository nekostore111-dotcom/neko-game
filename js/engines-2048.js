/* =========================================================
   2048 — классическая головоломка с плитками
   ========================================================= */
(function () {
  'use strict';
  var PD = window.PD;
  window.PleidomEngines = window.PleidomEngines || {};

  window.PleidomEngines['2048'] = function (mount, api) {
    mount.innerHTML =
      '<div class="game-root game-root--2048">' +
        '<div class="page-inner g2048-inner">' +
          '<div class="page-hud g2048-hud">' +
            '<div class="page-stat"><span>Счёт</span><strong id="gScore">0</strong></div>' +
            '<div class="page-stat"><span>Рекорд</span><strong id="gBest">' + PD.fmt(api.getBest()) + '</strong></div>' +
            '<button type="button" class="page-btn g2048-new" id="gNew">Новая игра</button>' +
          '</div>' +
          '<div class="g2048-board" id="gBoard" aria-label="Игровое поле 2048">' +
            '<div class="g2048-grid">' + '<div class="g2048-cell"></div>'.repeat(16) + '</div>' +
            '<div class="g2048-tiles" id="gTiles"></div>' +
            '<div class="g2048-banner" id="gBanner" hidden></div>' +
          '</div>' +
          '<p class="g2048-hint"><b>Стрелки</b>, <b>WASD</b> или свайпы двигают плитки. Соединяй одинаковые — цель <b>2048</b>!</p>' +
        '</div>' +
      '</div>';

    var root = mount.querySelector('.game-root');
    var tilesEl = root.querySelector('#gTiles');
    var boardEl = root.querySelector('#gBoard');
    var scoreEl = root.querySelector('#gScore');
    var bestEl = root.querySelector('#gBest');
    var newBtn = root.querySelector('#gNew');
    var bannerEl = root.querySelector('#gBanner');

    var alive = true, cleanups = [], state = 'ready';
    var grid = [], score = 0, won = false, keepPlaying = false, bannerTimer = null;

    function on(target, type, fn, opts) {
      target.addEventListener(type, fn, opts);
      cleanups.push(function () { target.removeEventListener(type, fn, opts); });
    }

    function updateHud() {
      scoreEl.textContent = PD.fmt(score);
      bestEl.textContent = PD.fmt(Math.max(api.getBest(), score));
    }

    function emptyGrid() {
      grid = [];
      for (var r = 0; r < 4; r++) grid.push([0, 0, 0, 0]);
    }

    function emptyCells() {
      var list = [];
      for (var r = 0; r < 4; r++) for (var c = 0; c < 4; c++) if (!grid[r][c]) list.push({ r: r, c: c });
      return list;
    }

    function addRandom() {
      var free = emptyCells();
      if (!free.length) return null;
      var p = PD.pick(free);
      grid[p.r][p.c] = Math.random() < 0.9 ? 2 : 4;
      return p;
    }

    function tileClass(v) {
      if (v <= 2) return 't2048--2';
      if (v <= 4) return 't2048--4';
      if (v <= 8) return 't2048--8';
      if (v <= 16) return 't2048--16';
      if (v <= 32) return 't2048--32';
      if (v <= 64) return 't2048--64';
      if (v <= 128) return 't2048--128';
      if (v <= 256) return 't2048--256';
      if (v <= 512) return 't2048--512';
      if (v <= 1024) return 't2048--1024';
      if (v <= 2048) return 't2048--2048';
      return 't2048--super';
    }

    function render(merged, spawned) {
      var html = '';
      for (var r = 0; r < 4; r++) {
        for (var c = 0; c < 4; c++) {
          var v = grid[r][c];
          if (!v) continue;
          var key = r + ',' + c;
          var isMerged = merged && merged[key];
          var isSpawn = spawned && spawned.r === r && spawned.c === c;
          var style = 'grid-row:' + (r + 1) + ';grid-column:' + (c + 1) + ';';
          if (!isMerged && !isSpawn) style += 'animation:none;';
          html += '<div class="t2048 ' + tileClass(v) + (isMerged ? ' is-merged' : '') + '" style="' + style + '">' + v + '</div>';
        }
      }
      tilesEl.innerHTML = html;
    }

    function showBanner(html, ms) {
      bannerEl.innerHTML = html;
      bannerEl.hidden = false;
      if (bannerTimer) clearTimeout(bannerTimer);
      if (ms) bannerTimer = setTimeout(function () { bannerEl.hidden = true; }, ms);
    }

    function canMove() {
      if (emptyCells().length) return true;
      for (var r = 0; r < 4; r++) {
        for (var c = 0; c < 4; c++) {
          var v = grid[r][c];
          if (c < 3 && grid[r][c + 1] === v) return true;
          if (r < 3 && grid[r + 1][c] === v) return true;
        }
      }
      return false;
    }

    function maxTile() {
      var m = 0;
      for (var r = 0; r < 4; r++) for (var c = 0; c < 4; c++) if (grid[r][c] > m) m = grid[r][c];
      return m;
    }

    /* Сжимает и сливает одну строку слева направо */
    function processLine(line) {
      var nums = line.filter(function (v) { return v > 0; });
      var out = [], mergedFlags = [], gained = 0;
      var i = 0;
      while (i < nums.length) {
        if (i + 1 < nums.length && nums[i] === nums[i + 1]) {
          var mergedVal = nums[i] * 2;
          out.push(mergedVal); mergedFlags.push(true); gained += mergedVal;
          i += 2;
        } else {
          out.push(nums[i]); mergedFlags.push(false); i += 1;
        }
      }
      while (out.length < 4) { out.push(0); mergedFlags.push(false); }
      return { out: out, merged: mergedFlags, gained: gained };
    }

    function move(dir) {
      if (state !== 'playing') return;
      var moved = false, gained = 0, merged = {};
      var r, c, res;
      if (dir === 'left' || dir === 'right') {
        for (r = 0; r < 4; r++) {
          var line = [grid[r][0], grid[r][1], grid[r][2], grid[r][3]];
          var rev = dir === 'right';
          if (rev) line.reverse();
          res = processLine(line);
          if (rev) { res.out.reverse(); res.merged.reverse(); }
          for (c = 0; c < 4; c++) {
            if (res.out[c] !== grid[r][c]) moved = true;
            if (res.merged[c]) merged[r + ',' + c] = true;
            grid[r][c] = res.out[c];
          }
          gained += res.gained;
        }
      } else {
        for (c = 0; c < 4; c++) {
          var col = [grid[0][c], grid[1][c], grid[2][c], grid[3][c]];
          var revC = dir === 'down';
          if (revC) col.reverse();
          res = processLine(col);
          if (revC) { res.out.reverse(); res.merged.reverse(); }
          for (r = 0; r < 4; r++) {
            if (res.out[r] !== grid[r][c]) moved = true;
            if (res.merged[r]) merged[r + ',' + c] = true;
            grid[r][c] = res.out[r];
          }
          gained += res.gained;
        }
      }
      if (!moved) {
        api.sfx('click');
        return;
      }
      score += gained;
      var spawned = addRandom();
      render(merged, spawned);
      updateHud();
      if (gained > 0) {
        api.sfx('merge');
        if (score > api.getBest()) api.sfx('point');
      } else api.sfx('click');

      if (!won && maxTile() >= 2048) {
        won = true;
        // Победа: фиксируем результат, но даём продолжить
        var coinsWin = Math.min(120, 20 + Math.floor(score / 400));
        api.endGame(score, coinsWin);
        api.sfx('win');
        showBanner('🎉 <b>2048 собрано!</b> Ты победил. Можно продолжать ради рекорда!', 6000);
        updateHud();
      }
      if (!canMove()) {
        finish();
      }
    }

    function finish() {
      state = 'over';
      var coins = Math.min(100, 4 + Math.floor(score / 350));
      // Если победа уже была зафиксирована, api.endGame просто обновит рекорд, но не начислит монеты повторно?
      // Начисляем только разницу честно: передаём 0, если победа уже была.
      var res = api.endGame(score, won ? 0 : coins);
      updateHud();
      PD.showEnd(root, {
        icon: '🔢', kicker: 'Ходов больше нет',
        title: res.isRecord ? 'Новый рекорд в 2048!' : (won ? 'Ты собрал 2048!' : 'Плитки закончились'),
        text: 'Максимальная плитка — ' + maxTile() + '. До рекорда рукой подать: попробуй держать крупные числа в одном углу.',
        score: score, scoreLabel: 'Набрано очков', best: res.best, isRecord: res.isRecord, coins: won ? 0 : coins,
        restartLabel: 'Новая партия'
      }, { onRestart: startGame, onClose: api.closeGame });
      if (!won || !res.isRecord) api.sfx(res.isRecord ? 'win' : 'lose');
    }

    function startGame() {
      if (bannerTimer) { clearTimeout(bannerTimer); bannerTimer = null; }
      bannerEl.hidden = true;
      emptyGrid();
      score = 0; won = false; keepPlaying = false;
      addRandom(); var sp = addRandom();
      render(null, sp);
      updateHud();
      PD.hideScreen(root);
      state = 'playing';
      api.sfx('start');
    }

    function onKeyDown(e) {
      if (state !== 'playing') return;
      if (PD.isTypingTarget(e.target)) return;
      var c = e.code, dir = null;
      if (c === 'ArrowLeft' || c === 'KeyA') dir = 'left';
      else if (c === 'ArrowRight' || c === 'KeyD') dir = 'right';
      else if (c === 'ArrowUp' || c === 'KeyW') dir = 'up';
      else if (c === 'ArrowDown' || c === 'KeyS') dir = 'down';
      if (!dir) return;
      e.preventDefault();
      e.stopPropagation();
      move(dir);
    }
    on(window, 'keydown', onKeyDown);
    cleanups.push(PD.bindSwipe(boardEl, function (d) { move(d); }, 26));
    on(newBtn, 'click', function () {
      if (state === 'playing' && score > 0 && !won) {
        // Сохраняем рекорд перед перезапуском, без начисления монет
        api.endGame(score, 0);
      }
      startGame();
    });

    emptyGrid();
    addRandom(); addRandom();
    render(null, { r: 0, c: 0 });
    updateHud();
    PD.showStart(root, {
      icon: '🔢', kicker: 'Классика на все времена', title: 'Собери плитку 2048',
      text: 'Двигай плитки в четырёх направлениях: одинаковые числа при встрече складываются. Каждый ход появляется новая плитка 2 или 4.',
      controls: ['← ↑ ↓ →', 'WASD', 'Свайпы'], button: 'Начать партию',
      onStart: startGame
    });

    return {
      destroy: function () {
        alive = false;
        if (bannerTimer) clearTimeout(bannerTimer);
        cleanups.forEach(function (fn) { try { fn(); } catch (e) {} });
      }
    };
  };
})();
