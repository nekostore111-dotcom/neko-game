/* =========================================================
   Неоновая змейка
   ========================================================= */
(function () {
  'use strict';
  var PD = window.PD;
  window.PleidomEngines = window.PleidomEngines || {};

  window.PleidomEngines['neon-snake'] = function (mount, api) {
    var W = 520, H = 520, COLS = 20, ROWS = 20, CELL = W / COLS;

    mount.innerHTML =
      '<div class="game-root game-root--snake">' +
        '<div class="game-hud">' +
          '<div class="hud-chip hud-chip--lime"><span>Счёт</span><strong id="snScore">0</strong></div>' +
          '<div class="hud-chip"><span>Рекорд</span><strong id="snBest">' + PD.fmt(api.getBest()) + '</strong></div>' +
          '<div class="hud-chip"><span>Длина</span><strong id="snLen">3</strong></div>' +
          '<div class="hud-spacer"></div>' +
          '<button type="button" class="hud-btn hud-btn--icon" id="snPause" aria-label="Пауза" title="Пауза (P)">⏸</button>' +
        '</div>' +
        '<div class="canvas-wrap" id="snWrap"><canvas id="snCanvas" class="snake-canvas" aria-label="Неоновая змейка — игровое поле"></canvas></div>' +
        '<div class="game-hint">' +
          '<span><kbd>←</kbd><kbd>↑</kbd><kbd>↓</kbd><kbd>→</kbd> или <kbd>WASD</kbd> — поворот</span>' +
          '<span><b>Свайпы</b> на телефоне</span>' +
          '<span><kbd>P</kbd> — пауза</span>' +
        '</div>' +
      '</div>';

    var root = mount.querySelector('.game-root');
    var wrap = root.querySelector('#snWrap');
    var canvas = root.querySelector('#snCanvas');
    var scoreEl = root.querySelector('#snScore');
    var bestEl = root.querySelector('#snBest');
    var lenEl = root.querySelector('#snLen');
    var pauseBtn = root.querySelector('#snPause');
    var ctx = PD.setupCanvas(canvas, W, H);

    var alive = true, raf = 0, lastTs = performance.now(), cleanups = [];
    var state = 'ready', paused = false;
    var snake = [], dir = { x: 1, y: 0 }, queue = [], grow = 0;
    var food = { x: 14, y: 10, bonus: false }, score = 0, eaten = 0, stepMs = 150, acc = 0, time = 0;
    var particles = [], popups = [];

    function on(target, type, fn, opts) {
      target.addEventListener(type, fn, opts);
      cleanups.push(function () { target.removeEventListener(type, fn, opts); });
    }
    cleanups.push(PD.bindCanvasSize(canvas, wrap, W, H));

    function updateHud() {
      scoreEl.textContent = PD.fmt(score);
      bestEl.textContent = PD.fmt(Math.max(api.getBest(), score));
      lenEl.textContent = String(snake.length + grow);
    }

    function placeFood() {
      var taken = {};
      snake.forEach(function (s) { taken[s.x + ',' + s.y] = true; });
      var free = [];
      for (var y = 0; y < ROWS; y++) for (var x = 0; x < COLS; x++) if (!taken[x + ',' + y]) free.push({ x: x, y: y });
      if (!free.length) { food = null; return; }
      var p = PD.pick(free);
      food = { x: p.x, y: p.y, bonus: eaten > 0 && eaten % 5 === 0 };
    }

    function reset() {
      snake = [{ x: 7, y: 10 }, { x: 6, y: 10 }, { x: 5, y: 10 }];
      dir = { x: 1, y: 0 }; queue = []; grow = 0; score = 0; eaten = 0;
      stepMs = 150; acc = 0; particles = []; popups = [];
      placeFood();
      updateHud();
    }

    function startGame() {
      PD.hideScreen(root);
      reset();
      state = 'playing'; paused = false;
      lastTs = performance.now();
      api.sfx('start');
    }

    function togglePause(forceResume) {
      if (state !== 'playing') return;
      if (!paused && !forceResume) {
        paused = true;
        api.sfx('click');
        PD.showPause(root, {
          text: 'Змейка замерла и ждёт твоего сигнала.',
          onResume: function () { paused = false; lastTs = performance.now(); },
          onRestart: function () { paused = false; startGame(); }
        });
      } else if (paused) {
        paused = false; PD.hideScreen(root); lastTs = performance.now();
      }
    }

    function burst(x, y, color, count) {
      for (var i = 0; i < (count || 12); i++) {
        var a = PD.rand(0, Math.PI * 2), sp = PD.rand(40, 180), life = PD.rand(0.3, 0.7);
        particles.push({
          x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          life: life, maxLife: life, size: PD.rand(2, 4.4), color: color, gravity: 40
        });
      }
    }

    function addPopup(text, x, y, color) {
      popups.push({ text: text, x: PD.clamp(x, 40, W - 40), y: y - 10, life: 0.85, maxLife: 0.85, color: color || '#D7FF4F' });
    }

    function pushDir(nx, ny) {
      if (state !== 'playing' || paused) return;
      var last = queue.length ? queue[queue.length - 1] : dir;
      if (nx === -last.x && ny === -last.y) return;
      if (nx === last.x && ny === last.y) return;
      if (queue.length < 2) queue.push({ x: nx, y: ny });
    }

    function gameOver(reason) {
      if (state === 'over') return;
      state = 'over'; paused = false;
      api.sfx('hit');
      var coins = score > 0 ? Math.min(80, Math.floor(score / 25)) : 0;
      var res = api.endGame(score, coins);
      updateHud();
      PD.showEnd(root, {
        icon: '🐍', kicker: reason || 'Столкновение',
        title: res.isRecord ? 'Новый рекорд длины!' : 'Змейка ушла на перезарядку',
        text: 'Неоновая трасса коварна, но ты уже почти поймал ритм. Ещё один заход — и рекорд твой.',
        score: score, scoreLabel: 'Съедено очков', best: res.best, isRecord: res.isRecord, coins: coins,
        restartLabel: 'Ещё попытка'
      }, { onRestart: startGame, onClose: api.closeGame });
      api.sfx(res.isRecord ? 'win' : 'lose');
    }

    function step() {
      if (queue.length) dir = queue.shift();
      var head = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };
      if (head.x < 0 || head.y < 0 || head.x >= COLS || head.y >= ROWS) {
        burst(snake[0].x * CELL + CELL / 2, snake[0].y * CELL + CELL / 2, '#D7FF4F', 16);
        gameOver('Врезался в стену'); return;
      }
      for (var i = 0; i < snake.length - 1; i++) {
        if (snake[i].x === head.x && snake[i].y === head.y) {
          burst(head.x * CELL + CELL / 2, head.y * CELL + CELL / 2, '#FF5C7A', 16);
          gameOver('Поймал собственный хвост'); return;
        }
      }
      snake.unshift(head);
      var ate = food && head.x === food.x && head.y === food.y;
      if (ate) {
        var wasBonus = food.bonus;
        var pts = wasBonus ? 30 : 10;
        score += pts; eaten += 1;
        grow += wasBonus ? 2 : 1;
        stepMs = Math.max(62, 150 - eaten * 4.2);
        addPopup('+' + pts, head.x * CELL + CELL / 2, head.y * CELL + CELL / 2, wasBonus ? '#FFD84D' : '#D7FF4F');
        burst(food.x * CELL + CELL / 2, food.y * CELL + CELL / 2, wasBonus ? '#FFD84D' : '#FF5C7A', wasBonus ? 20 : 11);
        api.sfx(wasBonus ? 'power' : 'point');
        placeFood();
        updateHud();
      }
      if (grow > 0) grow -= 1; else snake.pop();
    }

    function update(dt) {
      time += dt;
      PD.updateParticles(particles, dt);
      for (var i = popups.length - 1; i >= 0; i--) {
        popups[i].life -= dt; popups[i].y -= 28 * dt;
        if (popups[i].life <= 0) popups.splice(i, 1);
      }
      if (state !== 'playing' || paused) return;
      acc += dt * 1000;
      var guard = 0;
      while (acc >= stepMs && state === 'playing' && guard < 4) {
        acc -= stepMs; guard++;
        step();
      }
      if (acc > stepMs * 2) acc = 0;
    }

    function drawBackground() {
      var g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, '#071B14'); g.addColorStop(1, '#04100C');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      var rg = ctx.createRadialGradient(W * 0.76, H * 0.2, 10, W * 0.76, H * 0.2, 330);
      rg.addColorStop(0, 'rgba(65,230,160,.18)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(127,255,180,.075)'; ctx.lineWidth = 1;
      for (var i = 1; i < COLS; i++) {
        ctx.beginPath(); ctx.moveTo(i * CELL, 0); ctx.lineTo(i * CELL, H); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, i * CELL); ctx.lineTo(W, i * CELL); ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(215,255,79,.18)'; ctx.lineWidth = 2;
      PD.roundRect(ctx, 1, 1, W - 2, H - 2, 4); ctx.stroke();
    }

    function drawFood() {
      if (!food) return;
      var cx = food.x * CELL + CELL / 2, cy = food.y * CELL + CELL / 2;
      var pulse = 1 + Math.sin(time * 6) * 0.08;
      var col = food.bonus ? '#FFD84D' : '#FF5C7A';
      ctx.save();
      ctx.translate(cx, cy); ctx.scale(pulse, pulse);
      ctx.shadowColor = col; ctx.shadowBlur = 22;
      var g = ctx.createRadialGradient(-CELL * 0.16, -CELL * 0.2, 1, 0, 0, CELL * 0.42);
      if (food.bonus) { g.addColorStop(0, '#FFF6C2'); g.addColorStop(0.55, '#FFD84D'); g.addColorStop(1, '#F09A00'); }
      else { g.addColorStop(0, '#FFC4BE'); g.addColorStop(0.5, '#FF5C6E'); g.addColorStop(1, '#C9183D'); }
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, 2, CELL * 0.36, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#C9853E'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, -CELL * 0.3); ctx.quadraticCurveTo(2, -CELL * 0.46, 6, -CELL * 0.5); ctx.stroke();
      ctx.fillStyle = '#9CFF57';
      ctx.beginPath(); ctx.ellipse(CELL * 0.2, -CELL * 0.42, CELL * 0.2, CELL * 0.1, -0.5, 0, Math.PI * 2); ctx.fill();
      if (food.bonus) {
        ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 2;
        for (var k = 0; k < 4; k++) {
          var a = time * 2 + k * Math.PI / 2;
          ctx.beginPath(); ctx.moveTo(Math.cos(a) * CELL * 0.56, Math.sin(a) * CELL * 0.56);
          ctx.lineTo(Math.cos(a) * CELL * 0.72, Math.sin(a) * CELL * 0.72); ctx.stroke();
        }
      }
      ctx.restore();
    }

    function drawSnake() {
      var n = snake.length;
      for (var i = n - 1; i >= 0; i--) {
        var s = snake[i];
        var x = s.x * CELL, y = s.y * CELL;
        var t = i / Math.max(1, n - 1);
        var pad = 2.4 + (i === 0 ? 0.4 : 1.2);
        ctx.save();
        ctx.shadowColor = i === 0 ? 'rgba(180,255,110,.9)' : 'rgba(70,235,150,.55)';
        ctx.shadowBlur = i === 0 ? 24 : 14;
        var g = ctx.createLinearGradient(x, y, x + CELL, y + CELL);
        if (i === 0) { g.addColorStop(0, '#F2FF9A'); g.addColorStop(0.55, '#9BF65A'); g.addColorStop(1, '#2FE09B'); }
        else {
          g.addColorStop(0, '#DBFF63'); g.addColorStop(0.55, t < 0.5 ? '#74EF58' : '#42DD7C');
          g.addColorStop(1, t < 0.5 ? '#29CC94' : '#159E86');
        }
        ctx.fillStyle = g;
        PD.roundRect(ctx, x + pad, y + pad, CELL - pad * 2, CELL - pad * 2, i === 0 ? 9 : 7);
        ctx.fill();
        ctx.shadowBlur = 0;
        if (i === 0) {
          // Глаза смотрят по направлению движения
          var cx = x + CELL / 2, cy = y + CELL / 2;
          var px = -dir.y, py = dir.x;
          var fx = dir.x * 4.3, fy = dir.y * 4.3;
          for (var e = -1; e <= 1; e += 2) {
            var ex = cx + fx + px * e * 4.6, ey = cy + fy + py * e * 4.6;
            ctx.fillStyle = '#071B14';
            ctx.beginPath(); ctx.arc(ex, ey, 3.1, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#FFFFFF';
            ctx.beginPath(); ctx.arc(ex + dir.x * 1 + 0.6, ey + dir.y * 1 - 0.6, 1.05, 0, Math.PI * 2); ctx.fill();
          }
        } else if (i % 2 === 0) {
          ctx.fillStyle = 'rgba(255,255,255,.13)';
          ctx.beginPath(); ctx.ellipse(x + CELL * 0.4, y + CELL * 0.36, CELL * 0.16, CELL * 0.1, -0.6, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
      }
    }

    function draw() {
      drawBackground();
      drawFood();
      drawSnake();
      PD.drawParticles(ctx, particles);
      ctx.save();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '800 15px Manrope, sans-serif';
      for (var i = 0; i < popups.length; i++) {
        var p = popups[i];
        ctx.globalAlpha = Math.min(1, p.life / p.maxLife * 1.7);
        ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillText(p.text, p.x + 1.5, p.y + 1.5);
        ctx.fillStyle = p.color; ctx.fillText(p.text, p.x, p.y);
      }
      ctx.restore();
    }

    function frame(ts) {
      if (!alive) return;
      raf = requestAnimationFrame(frame);
      var dt = (ts - lastTs) / 1000; lastTs = ts;
      if (!isFinite(dt) || dt < 0) dt = 0;
      dt = Math.min(dt, 0.05);
      if (!paused) update(dt);
      draw();
    }

    function onKeyDown(e) {
      if (PD.isTypingTarget(e.target)) return;
      var c = e.code;
      if (c === 'KeyP' || c === 'Escape') {
        if (c === 'KeyP' && state === 'playing') { e.preventDefault(); e.stopPropagation(); togglePause(); }
        return;
      }
      if (state !== 'playing' || paused) return;
      if (c === 'ArrowUp' || c === 'KeyW') { e.preventDefault(); pushDir(0, -1); }
      else if (c === 'ArrowDown' || c === 'KeyS') { e.preventDefault(); pushDir(0, 1); }
      else if (c === 'ArrowLeft' || c === 'KeyA') { e.preventDefault(); pushDir(-1, 0); }
      else if (c === 'ArrowRight' || c === 'KeyD') { e.preventDefault(); pushDir(1, 0); }
    }
    on(window, 'keydown', onKeyDown);
    cleanups.push(PD.bindSwipe(canvas, function (d) {
      if (d === 'up') pushDir(0, -1);
      else if (d === 'down') pushDir(0, 1);
      else if (d === 'left') pushDir(-1, 0);
      else pushDir(1, 0);
    }, 22));
    on(pauseBtn, 'click', function () { togglePause(); });
    on(document, 'visibilitychange', function () {
      if (document.hidden && state === 'playing' && !paused) togglePause();
    });

    reset();
    PD.showStart(root, {
      icon: '🐍', kicker: 'Неоновая трасса', title: 'Расти и не кусай себя за хвост',
      text: 'Собирай светящиеся яблоки: обычные дают 10 очков, золотые — 30 и два сегмента роста. С каждым яблоком змейка ускоряется.',
      controls: ['← ↑ ↓ →', 'WASD', 'Свайпы', 'P — пауза'], button: 'Поползли!',
      onStart: startGame
    });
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
