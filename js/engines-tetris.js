/* =========================================================
   Тетрис — 10×20, 7-bag, призрак, следующий фигура
   ========================================================= */
(function () {
  'use strict';
  var PD = window.PD;
  window.PleidomEngines = window.PleidomEngines || {};

  window.PleidomEngines['tetris'] = function (mount, api) {
    var COLS = 10, ROWS = 20, CELL = 28, W = COLS * CELL, H = ROWS * CELL;

    var SHAPES = {
      I: [[0, 0, 0, 0], [1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]],
      O: [[1, 1], [1, 1]],
      T: [[0, 1, 0], [1, 1, 1], [0, 0, 0]],
      S: [[0, 1, 1], [1, 1, 0], [0, 0, 0]],
      Z: [[1, 1, 0], [0, 1, 1], [0, 0, 0]],
      J: [[1, 0, 0], [1, 1, 1], [0, 0, 0]],
      L: [[0, 0, 1], [1, 1, 1], [0, 0, 0]]
    };
    var COLORS = { I: '#39E6FF', O: '#FFE14D', T: '#C183FF', S: '#7BFB6B', Z: '#FF5C8A', J: '#5B7CFF', L: '#FF9F43' };
    var KEYS = Object.keys(SHAPES);

    mount.innerHTML =
      '<div class="game-root game-root--tetris">' +
        '<div class="game-hud">' +
          '<div class="hud-chip hud-chip--lime"><span>Счёт</span><strong id="ttScore">0</strong></div>' +
          '<div class="hud-chip"><span>Уровень</span><strong id="ttLevel">1</strong></div>' +
          '<div class="hud-chip"><span>Линии</span><strong id="ttLines">0</strong></div>' +
          '<div class="hud-next"><div><div class="hud-next__label">Следующая</div><div class="hud-chip" style="border:0;background:none;padding:0;min-width:0"><strong id="ttBest" style="margin-top:2px">' + PD.fmt(api.getBest()) + '</strong></div></div><div class="tetris-next-grid" id="ttNext" aria-hidden="true">' + '<i></i>'.repeat(16) + '</div></div>' +
          '<div class="hud-spacer"></div>' +
          '<button type="button" class="hud-btn hud-btn--icon" id="ttPause" aria-label="Пауза" title="Пауза (P)">⏸</button>' +
        '</div>' +
        '<div class="canvas-wrap" id="ttWrap"><canvas id="ttCanvas" class="tetris-canvas" aria-label="Тетрис — игровое поле"></canvas></div>' +
        '<div class="tetris-controls" aria-label="Кнопки управления">' +
          '<button type="button" class="tetris-btn" data-hold="left" aria-label="Влево">←</button>' +
          '<button type="button" class="tetris-btn" data-hold="down" aria-label="Вниз">↓</button>' +
          '<button type="button" class="tetris-btn" data-hold="right" aria-label="Вправо">→</button>' +
          '<button type="button" class="tetris-btn" data-act="rotate" aria-label="Повернуть">↻ <span>Поворот</span></button>' +
          '<button type="button" class="tetris-btn tetris-btn--wide" data-act="drop" aria-label="Сбросить">⤓ <span>Сброс</span></button>' +
        '</div>' +
        '<div class="game-hint">' +
          '<span><kbd>←</kbd> <kbd>→</kbd> — движение</span><span><kbd>↑</kbd> — поворот</span>' +
          '<span><kbd>Пробел</kbd> — сброс</span><span><kbd>P</kbd> — пауза</span>' +
        '</div>' +
      '</div>';

    var root = mount.querySelector('.game-root');
    var wrap = root.querySelector('#ttWrap');
    var canvas = root.querySelector('#ttCanvas');
    var scoreEl = root.querySelector('#ttScore');
    var levelEl = root.querySelector('#ttLevel');
    var linesEl = root.querySelector('#ttLines');
    var bestEl = root.querySelector('#ttBest');
    var nextEl = root.querySelector('#ttNext');
    var pauseBtn = root.querySelector('#ttPause');
    var holdBtns = Array.prototype.slice.call(root.querySelectorAll('[data-hold]'));
    var actBtns = Array.prototype.slice.call(root.querySelectorAll('[data-act]'));
    var ctx = PD.setupCanvas(canvas, W, H);

    var alive = true, raf = 0, lastTs = performance.now(), cleanups = [];
    var state = 'ready', paused = false, time = 0;
    var board, piece = null, nextQueue = [], bag = [];
    var score = 0, lines = 0, level = 1, dropAcc = 0, softDrop = false, lockDelay = 0;
    var particles = [], popups = [], shake = 0, flashRows = [], flashTimer = 0, pendingClear = null;

    function on(target, type, fn, opts) {
      target.addEventListener(type, fn, opts);
      cleanups.push(function () { target.removeEventListener(type, fn, opts); });
    }
    cleanups.push(PD.bindCanvasSize(canvas, wrap, W, H));

    function emptyBoard() {
      var b = [];
      for (var r = 0; r < ROWS; r++) b.push(new Array(COLS).fill(null));
      return b;
    }

    function refillBag() {
      bag = KEYS.slice();
      for (var i = bag.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var t = bag[i]; bag[i] = bag[j]; bag[j] = t;
      }
    }

    function nextType() {
      if (!bag.length) refillBag();
      return bag.pop();
    }

    function cloneMatrix(m) { return m.map(function (row) { return row.slice(); }); }

    function rotateCW(m) {
      var n = m.length, out = [];
      for (var r = 0; r < n; r++) {
        out.push([]);
        for (var c = 0; c < n; c++) out[r].push(m[n - 1 - c][r]);
      }
      return out;
    }
    function rotateCCW(m) {
      var n = m.length, out = [];
      for (var r = 0; r < n; r++) {
        out.push([]);
        for (var c = 0; c < n; c++) out[r].push(m[c][n - 1 - r]);
      }
      return out;
    }

    function collides(matrix, px, py) {
      for (var r = 0; r < matrix.length; r++) {
        for (var c = 0; c < matrix[r].length; c++) {
          if (!matrix[r][c]) continue;
          var x = px + c, y = py + r;
          if (x < 0 || x >= COLS || y >= ROWS) return true;
          if (y >= 0 && board[y][x]) return true;
        }
      }
      return false;
    }

    function spawnPiece() {
      var type = nextQueue.shift();
      nextQueue.push(nextType());
      var matrix = cloneMatrix(SHAPES[type]);
      var x = Math.floor((COLS - matrix[0].length) / 2);
      var y = type === 'I' ? -1 : 0;
      piece = { type: type, m: matrix, x: x, y: y };
      dropAcc = 0; lockDelay = 0;
      renderNext();
      if (collides(piece.m, piece.x, piece.y + 1) && collides(piece.m, piece.x, piece.y)) {
        // Разрешаем появиться выше поля, если есть место (y<0)
        if (collides(piece.m, piece.x, piece.y)) return false;
      }
      return true;
    }

    function renderNext() {
      var grid = [];
      for (var i = 0; i < 16; i++) grid.push(false);
      var t = nextQueue[0];
      if (t) {
        var m = SHAPES[t];
        var offR = t === 'I' ? 0 : (m.length === 2 ? 0 : 0);
        var offC = m[0].length < 4 ? 0 : 0;
        for (var r = 0; r < m.length; r++) for (var c = 0; c < m[r].length; c++) {
          if (m[r][c]) {
            var rr = r + offR, cc = c + offC;
            if (rr < 4 && cc < 4) grid[rr * 4 + cc] = true;
          }
        }
      }
      nextEl.style.setProperty('--nc', t ? COLORS[t] : '#B06BFF');
      var cells = nextEl.children;
      for (var k = 0; k < 16; k++) cells[k].classList.toggle('on', grid[k]);
    }

    function levelSpeed() { return Math.max(85, 800 * Math.pow(0.84, level - 1)); }

    function updateHud() {
      scoreEl.textContent = PD.fmt(score);
      levelEl.textContent = String(level);
      linesEl.textContent = String(lines);
      bestEl.textContent = PD.fmt(Math.max(api.getBest(), score));
    }

    function reset() {
      board = emptyBoard(); bag = []; nextQueue = [];
      refillBag();
      for (var i = 0; i < 3; i++) nextQueue.push(nextType());
      score = 0; lines = 0; level = 1; dropAcc = 0; softDrop = false; lockDelay = 0;
      particles = []; popups = []; shake = 0; flashRows = []; flashTimer = 0; pendingClear = null;
      piece = null;
      spawnPiece();
      updateHud();
    }

    function startGame() {
      PD.hideScreen(root);
      reset();
      state = 'playing'; paused = false;
      lastTs = performance.now();
      api.sfx('start');
    }

    function togglePause() {
      if (state !== 'playing') return;
      if (pendingClear) return;
      if (!paused) {
        paused = true; api.sfx('click');
        PD.showPause(root, {
          text: 'Стакан на паузе. Фигуры никуда не денутся.',
          onResume: function () { paused = false; lastTs = performance.now(); },
          onRestart: function () { paused = false; startGame(); }
        });
      } else {
        paused = false; PD.hideScreen(root); lastTs = performance.now();
      }
    }

    function addPopup(text, x, y, color) {
      popups.push({ text: text, x: PD.clamp(x, 46, W - 46), y: y, life: 1.05, maxLife: 1.05, color: color || '#D7FF4F' });
    }

    function burstLine(row, colorList) {
      for (var c = 0; c < COLS; c++) {
        for (var k = 0; k < 3; k++) {
          var a = PD.rand(-Math.PI, 0), sp = PD.rand(40, 200), life = PD.rand(0.35, 0.75);
          particles.push({
            x: c * CELL + CELL / 2, y: row * CELL + CELL / 2,
            vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: life, maxLife: life,
            size: PD.rand(2, 4.2), color: PD.pick(colorList), gravity: 320
          });
        }
      }
    }

    function tryMove(dx, dy) {
      if (!piece) return false;
      if (!collides(piece.m, piece.x + dx, piece.y + dy)) {
        piece.x += dx; piece.y += dy;
        if (dy > 0) { score += softDrop ? 1 : 0; if (softDrop) updateHud(); }
        return true;
      }
      return false;
    }

    function tryRotate(dir) {
      if (!piece || piece.type === 'O') return;
      var rotated = dir > 0 ? rotateCW(piece.m) : rotateCCW(piece.m);
      var kicks = [0, -1, 1, -2, 2];
      for (var i = 0; i < kicks.length; i++) {
        if (!collides(rotated, piece.x + kicks[i], piece.y)) {
          piece.m = rotated; piece.x += kicks[i];
          api.sfx('rotate');
          return;
        }
      }
      // Подъём на клетку вверх (актуально у стены/пола)
      if (!collides(rotated, piece.x, piece.y - 1)) {
        piece.m = rotated; piece.y -= 1;
        api.sfx('rotate');
      } else api.sfx('click');
    }

    function hardDrop() {
      if (!piece) return;
      var dist = 0;
      while (!collides(piece.m, piece.x, piece.y + dist + 1)) dist++;
      piece.y += dist;
      score += dist * 2;
      burstAtPiece('#D7FF4F');
      api.sfx('drop');
      lockPiece();
    }

    function burstAtPiece(color) {
      for (var r = 0; r < piece.m.length; r++) for (var c = 0; c < piece.m[r].length; c++) {
        if (!piece.m[r][c]) continue;
        for (var k = 0; k < 4; k++) {
          var a = PD.rand(0, Math.PI * 2), sp = PD.rand(30, 110), life = PD.rand(0.2, 0.45);
          particles.push({
            x: (piece.x + c) * CELL + CELL / 2, y: (piece.y + r) * CELL + CELL / 2,
            vx: Math.cos(a) * sp, vy: Math.abs(Math.sin(a)) * sp, life: life, maxLife: life,
            size: PD.rand(2, 3.6), color: color, gravity: 220
          });
        }
      }
    }

    function ghostY() {
      var d = 0;
      while (!collides(piece.m, piece.x, piece.y + d + 1)) d++;
      return piece.y + d;
    }

    function lockPiece() {
      if (!piece) return;
      var topOut = true;
      for (var r = 0; r < piece.m.length; r++) for (var c = 0; c < piece.m[r].length; c++) {
        if (!piece.m[r][c]) continue;
        var x = piece.x + c, y = piece.y + r;
        if (y >= 0) {
          if (y < ROWS) { board[y][x] = piece.type; topOut = false; }
        }
      }
      // Если все клетки фигуры оказались выше поля — поражение
      var anyVisible = false;
      for (var r2 = 0; r2 < piece.m.length; r2++) for (var c2 = 0; c2 < piece.m[r2].length; c2++) {
        if (piece.m[r2][c2] && piece.y + r2 >= 0) anyVisible = true;
      }
      if (!anyVisible) { gameOver(); return; }

      // Ищем заполненные линии
      var full = [];
      for (var row = 0; row < ROWS; row++) {
        var complete = true;
        for (var col = 0; col < COLS; col++) if (!board[row][col]) { complete = false; break; }
        if (complete) full.push(row);
      }

      if (full.length) {
        var colors = [];
        full.forEach(function (rowIdx) {
          for (var c3 = 0; c3 < COLS; c3++) if (board[rowIdx][c3]) colors.push(COLORS[board[rowIdx][c3]]);
          burstLine(rowIdx, colors);
        });
        flashRows = full; flashTimer = 0.2;
        pendingClear = full;
        piece = null;
        api.sfx(full.length >= 4 ? 'tetris' : 'line');
        var base = full.length === 4 ? 800 : (full.length === 3 ? 500 : (full.length === 2 ? 300 : 100));
        var gained = base * level;
        score += gained;
        shake = Math.max(shake, full.length >= 4 ? 12 : 6);
        addPopup((full.length === 4 ? 'ТЕТРИС! +' : (full.length === 3 ? 'ТРОЙНАЯ! +' : (full.length === 2 ? 'ДВОЙНАЯ! +' : '+')) + gained), W / 2, full[0] * CELL + 10, full.length >= 4 ? '#8FE8FF' : '#D7FF4F');
        updateHud();
        return;
      }

      api.sfx('lock');
      if (!spawnPiece()) { gameOver(); }
    }

    function applyLineClear() {
      var full = pendingClear.slice().sort(function (a, b) { return a - b; });
      pendingClear = null; flashRows = [];
      for (var i = 0; i < full.length; i++) {
        board.splice(full[i], 1);
        board.unshift(new Array(COLS).fill(null));
      }
      lines += full.length;
      var newLevel = 1 + Math.floor(lines / 10);
      if (newLevel > level) {
        level = newLevel;
        addPopup('Уровень ' + level + '!', W / 2, H / 2, '#FFD84D');
        api.sfx('level');
      }
      updateHud();
      if (!spawnPiece()) { gameOver(); }
    }

    function gameOver() {
      if (state === 'over') return;
      state = 'over'; paused = false; piece = null;
      var coins = score > 0 ? Math.min(120, 5 + Math.floor(score / 250) + Math.floor(lines / 3)) : 0;
      var res = api.endGame(score, coins);
      updateHud();
      api.sfx('lose');
      PD.showEnd(root, {
        icon: '🧱', kicker: 'Стакан переполнен',
        title: res.isRecord ? 'Новый рекорд в Тетрисе!' : 'Фигуры победили',
        text: 'Уровень ' + level + ', собрано ' + lines + ' линий. Собирай по 4 линии сразу — «Тетрис» приносит в 8 раз больше очков!',
        score: score, scoreLabel: 'Набрано очков', best: res.best, isRecord: res.isRecord, coins: coins,
        restartLabel: 'Ещё партию'
      }, { onRestart: startGame, onClose: api.closeGame });
      if (res.isRecord) api.sfx('win');
    }

    function update(dt) {
      time += dt; shake = Math.max(0, shake - dt * 36);
      PD.updateParticles(particles, dt);
      for (var p = popups.length - 1; p >= 0; p--) {
        popups[p].life -= dt; popups[p].y -= 24 * dt;
        if (popups[p].life <= 0) popups.splice(p, 1);
      }
      if (state !== 'playing' || paused) return;

      if (pendingClear) {
        flashTimer -= dt;
        if (flashTimer <= 0) applyLineClear();
        return;
      }
      if (!piece) return;

      var interval = softDrop ? Math.min(42, levelSpeed()) : levelSpeed();
      dropAcc += dt * 1000;
      var guard = 0;
      while (dropAcc >= interval && piece && !pendingClear && guard < 4) {
        dropAcc -= interval; guard++;
        if (!collides(piece.m, piece.x, piece.y + 1)) {
          piece.y += 1;
          if (softDrop) { score += 1; updateHud(); }
          lockDelay = 0;
        } else {
          lockDelay += interval;
          if (lockDelay >= 340) { lockPiece(); lockDelay = 0; }
        }
      }
      if (dropAcc > interval * 2) dropAcc = 0;
    }

    /* ---------- Отрисовка ---------- */
    function drawBlock(px, py, color, opts) {
      opts = opts || {};
      var pad = opts.pad != null ? opts.pad : 1.5;
      ctx.save();
      if (opts.alpha != null) ctx.globalAlpha = opts.alpha;
      if (opts.glow) { ctx.shadowColor = color; ctx.shadowBlur = 12; }
      var g = ctx.createLinearGradient(px, py, px, py + CELL);
      if (opts.ghost) {
        ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.globalAlpha = 0.45;
        PD.roundRect(ctx, px + pad + 1, py + pad + 1, CELL - (pad + 1) * 2, CELL - (pad + 1) * 2, 6); ctx.stroke();
        ctx.restore(); return;
      }
      g.addColorStop(0, opts.light || 'rgba(255,255,255,.34)');
      g.addColorStop(0.28, color);
      g.addColorStop(1, opts.dark || 'rgba(0,0,0,.35)');
      ctx.fillStyle = g;
      PD.roundRect(ctx, px + pad, py + pad, CELL - pad * 2, CELL - pad * 2, 6); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255,255,255,.32)';
      PD.roundRect(ctx, px + pad + 4, py + pad + 3.5, CELL - pad * 2 - 8, 3.6, 2); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,.16)';
      PD.roundRect(ctx, px + pad + 4, py + CELL - pad - 7, CELL - pad * 2 - 8, 3.6, 2); ctx.fill();
      ctx.restore();
    }

    function draw() {
      // Фон
      var bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#0D0A28'); bg.addColorStop(0.55, '#090720'); bg.addColorStop(1, '#060416');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

      ctx.save();
      if (shake > 0.2) ctx.translate(PD.rand(-shake, shake) * 0.4, PD.rand(-shake, shake) * 0.4);

      // Сетка
      ctx.strokeStyle = 'rgba(255,255,255,.055)'; ctx.lineWidth = 1;
      for (var c = 1; c < COLS; c++) {
        ctx.beginPath(); ctx.moveTo(c * CELL + 0.5, 0); ctx.lineTo(c * CELL + 0.5, H); ctx.stroke();
      }
      for (var r = 1; r < ROWS; r++) {
        ctx.beginPath(); ctx.moveTo(0, r * CELL + 0.5); ctx.lineTo(W, r * CELL + 0.5); ctx.stroke();
      }

      // Заполненные клетки
      for (var y = 0; y < ROWS; y++) {
        var isFlash = flashRows.indexOf(y) >= 0;
        for (var x = 0; x < COLS; x++) {
          var t = board[y][x];
          if (!t) continue;
          if (isFlash) {
            ctx.save();
            ctx.globalAlpha = 0.85;
            ctx.fillStyle = '#FFFFFF';
            var fi = 1 - flashTimer / 0.2;
            PD.roundRect(ctx, x * CELL + 1.5, y * CELL + 1.5 + fi * 8, CELL - 3, (CELL - 3) * (1 - fi * 0.9), 6);
            ctx.fill();
            ctx.restore();
          } else {
            drawBlock(x * CELL, y * CELL, COLORS[t]);
          }
        }
      }

      if (piece && !pendingClear) {
        // Призрак
        var gy = ghostY();
        if (gy > piece.y) {
          for (var gr = 0; gr < piece.m.length; gr++) for (var gc = 0; gc < piece.m[gr].length; gc++) {
            if (!piece.m[gr][gc]) continue;
            var gyRow = gy + gr;
            if (gyRow >= 0) drawBlock((piece.x + gc) * CELL, gyRow * CELL, COLORS[piece.type], { ghost: true });
          }
        }
        // Активная фигура
        ctx.save();
        ctx.shadowColor = COLORS[piece.type]; ctx.shadowBlur = 16;
        for (var pr = 0; pr < piece.m.length; pr++) for (var pc = 0; pc < piece.m[pr].length; pc++) {
          if (!piece.m[pr][pc]) continue;
          var py = piece.y + pr;
          if (py >= 0) drawBlock((piece.x + pc) * CELL, py * CELL, COLORS[piece.type], { glow: false });
        }
        ctx.restore();
      }

      PD.drawParticles(ctx, particles);

      // Верхняя граница-подсветка
      var topGlow = ctx.createLinearGradient(0, 0, 0, 26);
      topGlow.addColorStop(0, 'rgba(108,77,255,.26)'); topGlow.addColorStop(1, 'rgba(108,77,255,0)');
      ctx.fillStyle = topGlow; ctx.fillRect(0, 0, W, 26);

      // Всплывающие очки
      ctx.save();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (var p = 0; p < popups.length; p++) {
        var po = popups[p];
        ctx.globalAlpha = Math.min(1, po.life / po.maxLife * 1.8);
        ctx.font = '800 15px Unbounded, Manrope, sans-serif';
        ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(6,4,22,.75)';
        ctx.strokeText(po.text, po.x, po.y);
        ctx.fillStyle = po.color; ctx.fillText(po.text, po.x, po.y);
      }
      ctx.restore();

      ctx.restore();
    }

    function frame(ts) {
      if (!alive) return;
      raf = requestAnimationFrame(frame);
      var dt = (ts - lastTs) / 1000; lastTs = ts;
      if (!isFinite(dt) || dt < 0) dt = 0;
      dt = Math.min(dt, 0.05);
      update(dt);
      draw();
    }

    /* ---------- Ввод ---------- */
    function onKeyDown(e) {
      if (PD.isTypingTarget(e.target)) return;
      var c = e.code;
      if (c === 'KeyP') { if (state === 'playing') { e.preventDefault(); e.stopPropagation(); togglePause(); } return; }
      if (state !== 'playing' || paused || pendingClear) return;
      var handled = true;
      if (c === 'ArrowLeft' || c === 'KeyA') { tryMove(-1, 0); api.sfx('click'); }
      else if (c === 'ArrowRight' || c === 'KeyD') { tryMove(1, 0); api.sfx('click'); }
      else if (c === 'ArrowDown' || c === 'KeyS') { softDrop = true; if (tryMove(0, 1)) { if (!e.repeat) score += 0; } }
      else if (c === 'ArrowUp' || c === 'KeyW' || c === 'KeyX') { if (!e.repeat) tryRotate(1); }
      else if (c === 'KeyZ') { if (!e.repeat) tryRotate(-1); }
      else if (c === 'Space') { if (!e.repeat) hardDrop(); }
      else handled = false;
      if (handled) e.preventDefault();
    }
    function onKeyUp(e) {
      if (e.code === 'ArrowDown' || e.code === 'KeyS') softDrop = false;
    }
    on(window, 'keydown', onKeyDown);
    on(window, 'keyup', onKeyUp);
    on(window, 'blur', function () { softDrop = false; });
    on(pauseBtn, 'click', function () { togglePause(); });
    on(document, 'visibilitychange', function () {
      if (document.hidden && state === 'playing' && !paused) togglePause();
    });

    function doHold(kind) {
      if (state !== 'playing' || paused || pendingClear) return;
      if (kind === 'left') { tryMove(-1, 0); api.sfx('click'); }
      else if (kind === 'right') { tryMove(1, 0); api.sfx('click'); }
      else if (kind === 'down') { softDrop = true; tryMove(0, 1); }
    }

    holdBtns.forEach(function (btn) {
      var repeatTimer = null, startTimer = null;
      function clear() {
        if (startTimer) { clearTimeout(startTimer); startTimer = null; }
        if (repeatTimer) { clearInterval(repeatTimer); repeatTimer = null; }
        if (btn.getAttribute('data-hold') === 'down') softDrop = false;
      }
      btn.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        if (btn.setPointerCapture) { try { btn.setPointerCapture(e.pointerId); } catch (err) {} }
        doHold(btn.getAttribute('data-hold'));
        startTimer = setTimeout(function () {
          repeatTimer = setInterval(function () { doHold(btn.getAttribute('data-hold')); }, 85);
        }, 230);
      });
      btn.addEventListener('pointerup', clear);
      btn.addEventListener('pointercancel', clear);
      btn.addEventListener('lostpointercapture', clear);
      cleanups.push(function () { clear(); });
    });
    actBtns.forEach(function (btn) {
      var act = btn.getAttribute('data-act');
      btn.addEventListener('click', function () {
        if (state !== 'playing' || paused || pendingClear) return;
        if (act === 'rotate') tryRotate(1);
        else if (act === 'drop') hardDrop();
      });
    });

    // Начальная отрисовка
    reset();
    state = 'ready';
    PD.showStart(root, {
      icon: '🧱', kicker: 'Легендарная классика', title: 'Собирай линии и ускоряйся',
      text: 'Поворачивай фигуры, заполняй горизонтальные ряды и не позволяй стакану переполниться. Каждые 10 линий — новый уровень скорости!',
      controls: ['← → — движение', '↑ — поворот', 'Пробел — сброс', 'P — пауза'], button: 'Начать игру',
      onStart: startGame
    });
    updateHud();
    raf = requestAnimationFrame(frame);

    return {
      destroy: function () {
        alive = false;
        cancelAnimationFrame(raf);
        cleanups.forEach(function (fn) { try { fn(); } catch (e) {} });
      }
    };
  };
})();
