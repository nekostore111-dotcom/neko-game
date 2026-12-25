/* =========================================================
   Неон-Арканоид — кирпичи, уровни, жизни
   ========================================================= */
(function () {
  'use strict';
  var PD = window.PD;
  window.PleidomEngines = window.PleidomEngines || {};

  window.PleidomEngines['neon-breakout'] = function (mount, api) {
    var W = 720, H = 480, COLS = 9, MARGIN = 34, TOP = 64;
    var BW = (W - MARGIN * 2 - (COLS - 1) * 6) / COLS, BH = 21, GAP = 6;
    var ROW_COLORS = [
      ['#FF5C9A', '#FFB3D0'], ['#FF8C4C', '#FFC79E'], ['#FFD84D', '#FFF0A8'],
      ['#B9F34B', '#E2FFA6'], ['#45D6FF', '#B4EEFF'], ['#B06BFF', '#E0C8FF']
    ];

    mount.innerHTML =
      '<div class="game-root game-root--breakout">' +
        '<div class="game-hud">' +
          '<div class="hud-chip hud-chip--lime"><span>Счёт</span><strong id="brScore">0</strong></div>' +
          '<div class="hud-chip"><span>Уровень</span><strong id="brLevel">1</strong></div>' +
          '<div class="hud-chip"><span>Жизни</span><strong class="hud-lives" id="brLives">❤️❤️❤️</strong></div>' +
          '<div class="hud-chip"><span>Рекорд</span><strong id="brBest">' + PD.fmt(api.getBest()) + '</strong></div>' +
          '<div class="hud-spacer"></div>' +
          '<button type="button" class="hud-btn hud-btn--icon" id="brPause" aria-label="Пауза" title="Пауза (P)">⏸</button>' +
        '</div>' +
        '<div class="canvas-wrap" id="brWrap"><canvas id="brCanvas" class="breakout-canvas" aria-label="Неон-Арканоид — игровое поле"></canvas></div>' +
        '<div class="game-hint">' +
          '<span><kbd>Мышь</kbd> / палец или <kbd>←</kbd> <kbd>→</kbd> — платформа</span>' +
          '<span><kbd>Пробел</kbd> или клик — запуск мяча</span>' +
          '<span><kbd>P</kbd> — пауза</span>' +
        '</div>' +
      '</div>';

    var root = mount.querySelector('.game-root');
    var wrap = root.querySelector('#brWrap');
    var canvas = root.querySelector('#brCanvas');
    var scoreEl = root.querySelector('#brScore');
    var levelEl = root.querySelector('#brLevel');
    var livesEl = root.querySelector('#brLives');
    var bestEl = root.querySelector('#brBest');
    var pauseBtn = root.querySelector('#brPause');
    var ctx = PD.setupCanvas(canvas, W, H);

    var alive = true, raf = 0, lastTs = performance.now(), cleanups = [];
    var state = 'ready', paused = false, time = 0;
    var score = 0, lives = 3, level = 1, combo = 0;
    var paddle = { x: W / 2, y: H - 34, w: 112, h: 15, targetX: W / 2 };
    var ball = { x: W / 2, y: H - 50, r: 8, vx: 0, vy: 0, speed: 340, stuck: true };
    var bricks = [], particles = [], popups = [], trail = [];
    var keys = { left: false, right: false };
    var shake = 0, levelBanner = 0, bgStars = [];

    for (var i = 0; i < 50; i++) {
      bgStars.push({ x: Math.random() * W, y: Math.random() * H, r: PD.rand(0.5, 1.7), a: PD.rand(0.15, 0.6), tw: PD.rand(0, 6.28) });
    }

    function on(target, type, fn, opts) {
      target.addEventListener(type, fn, opts);
      cleanups.push(function () { target.removeEventListener(type, fn, opts); });
    }
    cleanups.push(PD.bindCanvasSize(canvas, wrap, W, H));

    function updateHud() {
      scoreEl.textContent = PD.fmt(score);
      levelEl.textContent = String(level);
      livesEl.textContent = '❤️'.repeat(Math.max(0, lives)) + '🖤'.repeat(Math.max(0, 3 - lives));
      bestEl.textContent = PD.fmt(Math.max(api.getBest(), score));
    }

    function makeLevel(lv) {
      bricks = [];
      var rows = Math.min(6, 4 + Math.floor((lv - 1) / 2));
      var density = Math.min(0.94, 0.78 + lv * 0.025);
      for (var r = 0; r < rows; r++) {
        // В каждом столбце оставляем хотя бы один кирпич, чтобы уровень был проходим и интересен
        var rowCols = [];
        for (var c = 0; c < COLS; c++) {
          var centerGap = (r > 0 && r < rows - 1 && c > 1 && c < COLS - 2) ? 0.16 : 0;
          if (Math.random() < density - (r === 0 ? 0.05 : 0)) rowCols.push(c);
        }
        // гарантируем заполнение
        if (!rowCols.length) rowCols.push(PD.randInt(0, COLS - 1));
        for (var k = 0; k < rowCols.length; k++) {
          var col = rowCols[k];
          var colors = ROW_COLORS[Math.min(ROW_COLORS.length - 1, r + (lv > 2 ? 1 : 0))];
          var hp = (lv >= 2 && r === 0 && Math.random() < 0.45) ? 2 : 1;
          if (lv >= 4 && r <= 1 && Math.random() < 0.35) hp = 2;
          bricks.push({
            x: MARGIN + col * (BW + GAP), y: TOP + r * (BH + GAP),
            w: BW, h: BH, hp: hp, maxHp: hp, color: colors[0], light: colors[1],
            row: r, col: col, alive: true, flash: 0
          });
        }
      }
      // Проверяем, что в каждом столбце есть хотя бы один кирпич
      for (var cc = 0; cc < COLS; cc++) {
        var has = bricks.some(function (b) { return b.col === cc; });
        if (!has) {
          var rr = PD.randInt(0, rows - 1);
          var cl = ROW_COLORS[Math.min(ROW_COLORS.length - 1, rr)];
          bricks.push({
            x: MARGIN + cc * (BW + GAP), y: TOP + rr * (BH + GAP),
            w: BW, h: BH, hp: 1, maxHp: 1, color: cl[0], light: cl[1],
            row: rr, col: cc, alive: true, flash: 0
          });
        }
      }
    }

    function resetBall() {
      paddle.w = Math.max(88, 116 - (level - 1) * 4);
      ball.stuck = true; ball.vx = 0; ball.vy = 0;
      ball.speed = 330 + (level - 1) * 30;
      ball.x = paddle.x; ball.y = paddle.y - paddle.h / 2 - ball.r - 1;
      trail = [];
    }

    function startLevel(lv) {
      level = lv;
      makeLevel(level);
      paddle.x = W / 2; paddle.targetX = W / 2;
      combo = 0; levelBanner = 1.7;
      resetBall();
      updateHud();
    }

    function startGame() {
      PD.hideScreen(root);
      score = 0; lives = 3; combo = 0; shake = 0; particles = []; popups = [];
      keys.left = keys.right = false;
      startLevel(1);
      state = 'playing'; paused = false;
      lastTs = performance.now();
      api.sfx('start');
    }

    function togglePause() {
      if (state !== 'playing') return;
      if (!paused) {
        paused = true; api.sfx('click');
        PD.showPause(root, {
          text: 'Кирпичи подождут. Мяч и платформа на паузе.',
          onResume: function () { paused = false; lastTs = performance.now(); },
          onRestart: function () { paused = false; startGame(); }
        });
      } else {
        paused = false; PD.hideScreen(root); lastTs = performance.now();
      }
    }

    function burst(x, y, color, count) {
      for (var i2 = 0; i2 < count; i2++) {
        var a = PD.rand(0, Math.PI * 2), sp = PD.rand(50, 220), life = PD.rand(0.28, 0.62);
        particles.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: life, maxLife: life, size: PD.rand(2, 4.4), color: Array.isArray(color) ? PD.pick(color) : color, gravity: 70 });
      }
    }

    function addPopup(text, x, y, color) {
      popups.push({ text: text, x: PD.clamp(x, 50, W - 50), y: y, life: 0.8, maxLife: 0.8, color: color || '#D7FF4F' });
    }

    function gameOver() {
      if (state === 'over') return;
      state = 'over'; paused = false;
      var coins = score > 0 ? Math.min(100, 5 + Math.floor(score / 32)) : 0;
      var res = api.endGame(score, coins);
      updateHud();
      PD.showEnd(root, {
        icon: '🕹️', kicker: 'Все жизни потрачены',
        title: res.isRecord ? 'Новый рекорд в неоне!' : 'Платформа просит реванш',
        text: 'Ты пробился до уровня ' + level + '. Попробуй поймать мяч по центру платформы — так проще строить серии.',
        score: score, scoreLabel: 'Набрано очков', best: res.best, isRecord: res.isRecord, coins: coins,
        restartLabel: 'Ещё партию'
      }, { onRestart: startGame, onClose: api.closeGame });
      api.sfx(res.isRecord ? 'win' : 'lose');
    }

    function launch() {
      if (state !== 'playing' || paused || !ball.stuck) return;
      ball.stuck = false;
      var angle = PD.rand(-0.42, 0.42);
      var sp = ball.speed;
      ball.vx = Math.sin(angle) * sp;
      ball.vy = -Math.cos(angle) * sp;
      api.sfx('paddle');
    }

    function loseLife() {
      lives -= 1;
      combo = 0; shake = 11;
      burst(ball.x, H - 16, ['#FF5C9A', '#FFD84D', '#FFFFFF'], 18);
      updateHud();
      if (lives <= 0) { gameOver(); return; }
      api.sfx('hit');
      resetBall();
    }

    function damageBrick(b, hitX, hitY) {
      b.hp -= 1; b.flash = 0.12;
      if (b.hp <= 0) {
        b.alive = false;
        combo += 1;
        var mult = 1 + Math.min(3, Math.floor(combo / 4));
        var gain = 10 * level * mult;
        score += gain;
        addPopup('+' + gain, b.x + b.w / 2, b.y + b.h / 2, b.light);
        burst(b.x + b.w / 2, b.y + b.h / 2, [b.color, b.light, '#FFFFFF'], 13);
        api.sfx('explode');
        shake = Math.max(shake, 3.5);
      } else {
        score += 5 * level;
        burst(hitX, hitY, [b.light, '#FFFFFF'], 5);
        api.sfx('hit');
      }
      updateHud();
      return b.hp <= 0;
    }

    function nextLevelIfClear() {
      if (bricks.some(function (b) { return b.alive; })) return false;
      score += 100 * level;
      addPopup('Уровень пройден! +' + (100 * level), W / 2, H / 2, '#D7FF4F');
      api.sfx('level');
      updateHud();
      level += 1;
      startLevel(level);
      api.sfx('start');
      return true;
    }

    function update(dt) {
      time += dt; shake = Math.max(0, shake - dt * 30);
      levelBanner = Math.max(0, levelBanner - dt);
      PD.updateParticles(particles, dt);
      for (var p = popups.length - 1; p >= 0; p--) {
        popups[p].life -= dt; popups[p].y -= 34 * dt;
        if (popups[p].life <= 0) popups.splice(p, 1);
      }
      for (var t = trail.length - 1; t >= 0; t--) {
        trail[t].life -= dt;
        if (trail[t].life <= 0) trail.splice(t, 1);
      }
      if (state !== 'playing' || paused) return;

      // Платформа
      var sp = 640;
      if (keys.left) { paddle.targetX -= sp * dt; }
      if (keys.right) { paddle.targetX += sp * dt; }
      paddle.targetX = PD.clamp(paddle.targetX, paddle.w / 2 + 8, W - paddle.w / 2 - 8);
      paddle.x += (paddle.targetX - paddle.x) * (1 - Math.exp(-dt * 24));
      paddle.x = PD.clamp(paddle.x, paddle.w / 2 + 8, W - paddle.w / 2 - 8);

      if (ball.stuck) {
        ball.x = paddle.x;
        ball.y = paddle.y - paddle.h / 2 - ball.r - 1;
        return;
      }

      // Движение мяча с подшагами
      var dist = Math.hypot(ball.vx, ball.vy) * dt;
      var steps = Math.max(1, Math.ceil(dist / 6));
      var sdt = dt / steps;
      for (var s = 0; s < steps && state === 'playing'; s++) {
        var prevX = ball.x;
        ball.x += ball.vx * sdt; ball.y += ball.vy * sdt;

        // Стены
        if (ball.x - ball.r < 10) { ball.x = 10 + ball.r; ball.vx = Math.abs(ball.vx); api.sfx('hit'); }
        if (ball.x + ball.r > W - 10) { ball.x = W - 10 - ball.r; ball.vx = -Math.abs(ball.vx); api.sfx('hit'); }
        if (ball.y - ball.r < 10) { ball.y = 10 + ball.r; ball.vy = Math.abs(ball.vy); api.sfx('hit'); }

        // Платформа
        if (ball.vy > 0 && ball.y + ball.r >= paddle.y - paddle.h / 2 && ball.y - ball.r <= paddle.y + paddle.h / 2 + 4) {
          if (ball.x >= paddle.x - paddle.w / 2 - ball.r && ball.x <= paddle.x + paddle.w / 2 + ball.r) {
            var rel = PD.clamp((ball.x - paddle.x) / (paddle.w / 2), -1, 1);
            var angle = rel * 1.08;
            combo = 0;
            ball.speed = Math.min(640, ball.speed + 6);
            ball.vx = Math.sin(angle) * ball.speed;
            ball.vy = -Math.cos(angle) * ball.speed;
            ball.y = paddle.y - paddle.h / 2 - ball.r - 0.5;
            burst(ball.x, ball.y + ball.r, ['#D7FF4F', '#45D6FF'], 7);
            api.sfx('paddle');
          }
        }

        if (ball.y - ball.r > H + 20) { loseLife(); return; }

        // Кирпичи
        for (var i = 0; i < bricks.length; i++) {
          var b = bricks[i];
          if (!b.alive) continue;
          if (ball.x + ball.r > b.x && ball.x - ball.r < b.x + b.w && ball.y + ball.r > b.y && ball.y - ball.r < b.y + b.h) {
            // Определяем ось столкновения по проникновению
            var overlapL = (ball.x + ball.r) - b.x;
            var overlapR = (b.x + b.w) - (ball.x - ball.r);
            var overlapT = (ball.y + ball.r) - b.y;
            var overlapB = (b.y + b.h) - (ball.y - ball.r);
            var minX = Math.min(overlapL, overlapR), minY = Math.min(overlapT, overlapB);
            if (minX < minY) {
              ball.vx = -ball.vx;
              if (overlapL < overlapR) ball.x = b.x - ball.r - 0.5; else ball.x = b.x + b.w + ball.r + 0.5;
            } else {
              ball.vy = -ball.vy;
              if (overlapT < overlapB) ball.y = b.y - ball.r - 0.5; else ball.y = b.y + b.h + ball.r + 0.5;
            }
            // Слегка ускоряем мяч
            ball.speed = Math.min(660, ball.speed + 2.5);
            var curSp = Math.hypot(ball.vx, ball.vy) || 1;
            ball.vx = ball.vx / curSp * Math.min(curSp + 2.5, 660);
            ball.vy = ball.vy / curSp * Math.min(curSp + 2.5, 660);
            damageBrick(b, ball.x, ball.y);
            if (nextLevelIfClear()) return;
            break;
          }
        }
      }

      trail.push({ x: ball.x, y: ball.y, life: 0.24 });
    }

    function drawBackground() {
      var g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#120D38'); g.addColorStop(0.55, '#0B0923'); g.addColorStop(1, '#060514');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      var rg = ctx.createRadialGradient(W / 2, H * 0.42, 20, W / 2, H * 0.42, 360);
      rg.addColorStop(0, 'rgba(108,77,255,.28)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
      for (var i = 0; i < bgStars.length; i++) {
        var s = bgStars[i];
        ctx.globalAlpha = s.a * (0.6 + 0.4 * Math.sin(time * 2 + s.tw));
        ctx.fillStyle = i % 6 === 0 ? '#D7FF4F' : (i % 5 === 0 ? '#8FE8FF' : '#FFFFFF');
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      // Бортики
      ctx.strokeStyle = 'rgba(255,255,255,.09)'; ctx.lineWidth = 2;
      PD.roundRect(ctx, 10, 10, W - 20, H - 20, 18); ctx.stroke();
    }

    function drawBricks() {
      for (var i = 0; i < bricks.length; i++) {
        var b = bricks[i];
        if (!b.alive) continue;
        ctx.save();
        var isStrong = b.hp > 1;
        ctx.shadowColor = b.color; ctx.shadowBlur = b.flash > 0 ? 26 : 10;
        var g = ctx.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
        if (isStrong) { g.addColorStop(0, '#E9E4FF'); g.addColorStop(0.5, b.color); g.addColorStop(1, '#3A2570'); }
        else { g.addColorStop(0, b.light); g.addColorStop(0.45, b.color); g.addColorStop(1, b.color); }
        ctx.fillStyle = g;
        PD.roundRect(ctx, b.x, b.y, b.w, b.h, 7); ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = 'rgba(255,255,255,.36)';
        PD.roundRect(ctx, b.x + 5, b.y + 4, b.w - 10, 3.5, 2); ctx.fill();
        if (isStrong) {
          ctx.fillStyle = 'rgba(18,18,24,.55)';
          ctx.beginPath(); ctx.arc(b.x + b.w / 2, b.y + b.h / 2 + 1, 4, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 1.8;
          ctx.beginPath(); ctx.arc(b.x + b.w / 2, b.y + b.h / 2 + 1, 6.6, 0, Math.PI * 2); ctx.stroke();
        }
        if (b.flash > 0) {
          b.flash -= 0.02;
          ctx.fillStyle = 'rgba(255,255,255,.45)';
          PD.roundRect(ctx, b.x, b.y, b.w, b.h, 7); ctx.fill();
        }
        ctx.restore();
      }
    }

    function drawPaddle() {
      var x = paddle.x - paddle.w / 2, y = paddle.y - paddle.h / 2;
      ctx.save();
      ctx.shadowColor = 'rgba(75,200,255,.85)'; ctx.shadowBlur = 22;
      var g = ctx.createLinearGradient(x, 0, x + paddle.w, 0);
      g.addColorStop(0, '#D7FF4F'); g.addColorStop(0.55, '#7FE36B'); g.addColorStop(1, '#45D6FF');
      ctx.fillStyle = g;
      PD.roundRect(ctx, x, y, paddle.w, paddle.h, paddle.h / 2); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255,255,255,.5)';
      PD.roundRect(ctx, x + 10, y + 3, paddle.w - 20, 3.5, 2); ctx.fill();
      ctx.restore();
    }

    function drawBall() {
      for (var i = 0; i < trail.length; i++) {
        var tr = trail[i], a = PD.clamp(tr.life / 0.24, 0, 1);
        ctx.globalAlpha = a * 0.32;
        ctx.fillStyle = '#8FE8FF';
        ctx.beginPath(); ctx.arc(tr.x, tr.y, ball.r * (0.3 + 0.7 * a), 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.save();
      ctx.shadowColor = '#7FE8FF'; ctx.shadowBlur = 26;
      var g = ctx.createRadialGradient(ball.x - 2.5, ball.y - 3, 1, ball.x, ball.y, ball.r + 1);
      g.addColorStop(0, '#FFFFFF'); g.addColorStop(0.6, '#E8FBFF'); g.addColorStop(1, '#8FD8FF');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      if (ball.stuck) {
        var pulse = 0.5 + 0.5 * Math.sin(time * 8);
        ctx.save();
        ctx.globalAlpha = 0.45 + 0.35 * pulse;
        ctx.fillStyle = '#D7FF4F';
        ctx.font = '800 13px Manrope, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('ПРОБЕЛ или КЛИК — запустить мяч', W / 2, H - 74);
        ctx.strokeStyle = 'rgba(215,255,79,.6)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(ball.x, ball.y, ball.r + 8 + pulse * 5, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
    }

    function draw() {
      ctx.save();
      if (shake > 0.2) ctx.translate(PD.rand(-shake, shake) * 0.6, PD.rand(-shake, shake) * 0.6);
      drawBackground();
      drawBricks();
      drawPaddle();
      if (state !== 'over' || lives > 0) drawBall();
      PD.drawParticles(ctx, particles);

      ctx.save();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '800 14px Manrope, sans-serif';
      for (var i = 0; i < popups.length; i++) {
        var p = popups[i];
        ctx.globalAlpha = Math.min(1, p.life / p.maxLife * 1.7);
        ctx.font = '800 15px Manrope, sans-serif';
        ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillText(p.text, p.x + 1.5, p.y + 1.5);
        ctx.fillStyle = p.color; ctx.fillText(p.text, p.x, p.y);
      }
      ctx.globalAlpha = 1;

      if (combo >= 4 && state === 'playing') {
        var mult = 1 + Math.min(3, Math.floor(combo / 4));
        ctx.font = '800 15px Unbounded, Manrope, sans-serif';
        ctx.fillStyle = '#D7FF4F';
        ctx.fillText('СЕРИЯ ×' + (combo) + '  ·  МНОЖИТЕЛЬ ×' + mult, W / 2, 34);
      }

      if (levelBanner > 0) {
        var ba = Math.min(1, levelBanner / 0.3);
        ctx.globalAlpha = ba;
        ctx.font = '900 46px Unbounded, Manrope, sans-serif';
        ctx.fillStyle = 'rgba(6,5,20,.55)';
        ctx.fillText('УРОВЕНЬ ' + level, W / 2 + 3, H / 2 + 3);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText('УРОВЕНЬ ' + level, W / 2, H / 2);
        ctx.globalAlpha = 1;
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

    function setPointer(e) {
      if (state !== 'playing' || paused) return;
      var p = PD.pointerPos(canvas, e, W, H);
      paddle.targetX = PD.clamp(p.x, paddle.w / 2 + 8, W - paddle.w / 2 - 8);
      keys.left = keys.right = false;
    }
    on(canvas, 'pointermove', setPointer);
    on(canvas, 'pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (state !== 'playing' || paused) return;
      setPointer(e);
      launch();
    });

    function onKeyDown(e) {
      if (PD.isTypingTarget(e.target)) return;
      var c = e.code;
      if (c === 'KeyP') { if (state === 'playing') { e.preventDefault(); e.stopPropagation(); togglePause(); } return; }
      if (state !== 'playing' || paused) return;
      if (c === 'ArrowLeft' || c === 'KeyA') { e.preventDefault(); keys.left = true; paddle.targetX = paddle.x; }
      else if (c === 'ArrowRight' || c === 'KeyD') { e.preventDefault(); keys.right = true; paddle.targetX = paddle.x; }
      else if (c === 'Space') { e.preventDefault(); launch(); }
    }
    function onKeyUp(e) {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = false;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = false;
    }
    on(window, 'keydown', onKeyDown);
    on(window, 'keyup', onKeyUp);
    on(pauseBtn, 'click', function () { togglePause(); });
    on(document, 'visibilitychange', function () {
      if (document.hidden && state === 'playing' && !paused) togglePause();
    });

    makeLevel(1);
    resetBall();
    updateHud();
    PD.showStart(root, {
      icon: '🕹️', kicker: 'Неоновая аркада', title: 'Разбей все кирпичи',
      text: 'Отбивай мяч платформой и выбивай светящиеся кирпичи. Цепочка попаданий без касания платформы увеличивает множитель очков до ×4!',
      controls: ['Мышь / палец', '← →', 'Пробел — запуск', 'P — пауза'], button: 'Запустить мяч',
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
