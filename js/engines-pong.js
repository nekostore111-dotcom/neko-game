/* =========================================================
   Пинг-понг — матч до 7 очков против ИИ
   ========================================================= */
(function () {
  'use strict';
  var PD = window.PD;
  window.PleidomEngines = window.PleidomEngines || {};

  window.PleidomEngines['pong'] = function (mount, api) {
    var W = 720, H = 480, WIN = 7;

    mount.innerHTML =
      '<div class="game-root game-root--pong">' +
        '<div class="game-hud">' +
          '<div class="hud-chip hud-chip--lime"><span>Ты</span><strong id="pgYou">0</strong></div>' +
          '<div class="hud-chip hud-chip--pink"><span>Соперник</span><strong id="pgAi">0</strong></div>' +
          '<div class="hud-chip"><span>Рекорд</span><strong id="pgBest">' + PD.fmt(api.getBest()) + '</strong></div>' +
          '<div class="hud-spacer"></div>' +
          '<button type="button" class="hud-btn hud-btn--icon" id="pgPause" aria-label="Пауза" title="Пауза (P)">⏸</button>' +
        '</div>' +
        '<div class="canvas-wrap" id="pgWrap"><canvas id="pgCanvas" class="pong-canvas" aria-label="Пинг-понг — игровое поле"></canvas></div>' +
        '<div class="game-hint">' +
          '<span><kbd>Мышь</kbd> / палец или <kbd>W</kbd> <kbd>S</kbd> / <kbd>↑</kbd> <kbd>↓</kbd> — ракетка</span>' +
          '<span>Матч до <b>7 очков</b></span>' +
          '<span><kbd>P</kbd> — пауза</span>' +
        '</div>' +
      '</div>';

    var root = mount.querySelector('.game-root');
    var wrap = root.querySelector('#pgWrap');
    var canvas = root.querySelector('#pgCanvas');
    var youEl = root.querySelector('#pgYou');
    var aiEl = root.querySelector('#pgAi');
    var bestEl = root.querySelector('#pgBest');
    var pauseBtn = root.querySelector('#pgPause');
    var ctx = PD.setupCanvas(canvas, W, H);

    var alive = true, raf = 0, lastTs = performance.now(), cleanups = [];
    var state = 'ready', paused = false, time = 0;
    var you = 0, ai = 0, targetY = H / 2, useKeys = { up: false, down: false };
    var paddle = { x: 34, y: H / 2, w: 14, h: 88, vy: 0 };
    var aiPaddle = { x: W - 34 - 14, y: H / 2, w: 14, h: 88, vy: 0, think: 0 };
    var ball = { x: W / 2, y: H / 2, vx: 0, vy: 0, r: 9, speed: 320, rally: 0 };
    var serveTimer = 0, serveDir = 1, shake = 0, trail = [], particles = [], flash = { you: 0, ai: 0 };

    function on(target, type, fn, opts) {
      target.addEventListener(type, fn, opts);
      cleanups.push(function () { target.removeEventListener(type, fn, opts); });
    }
    cleanups.push(PD.bindCanvasSize(canvas, wrap, W, H));

    function updateHud() {
      youEl.textContent = String(you);
      aiEl.textContent = String(ai);
      bestEl.textContent = PD.fmt(Math.max(api.getBest(), calcScore()));
    }

    function calcScore() {
      if (you >= WIN) return 700 + Math.max(0, WIN - ai) * 100;
      return you * 50;
    }

    function resetBall(dir) {
      ball.x = W / 2; ball.y = H / 2;
      ball.vx = 0; ball.vy = 0; ball.rally = 0; ball.speed = 320;
      serveDir = dir || (Math.random() < 0.5 ? 1 : -1);
      serveTimer = 0.95;
      trail = [];
    }

    function reset() {
      you = 0; ai = 0; time = 0; shake = 0; particles = [];
      paddle.y = H / 2; aiPaddle.y = H / 2; targetY = H / 2;
      useKeys.up = useKeys.down = false;
      resetBall(Math.random() < 0.5 ? 1 : -1);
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
      if (!paused) {
        paused = true; api.sfx('click');
        PD.showPause(root, {
          text: 'Мяч притих. Продолжим матч?',
          onResume: function () { paused = false; lastTs = performance.now(); },
          onRestart: function () { paused = false; startGame(); }
        });
      } else {
        paused = false; PD.hideScreen(root); lastTs = performance.now();
      }
    }

    function burst(x, y, color, count) {
      for (var i = 0; i < count; i++) {
        var a = PD.rand(0, Math.PI * 2), sp = PD.rand(50, 220), life = PD.rand(0.25, 0.6);
        particles.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: life, maxLife: life, size: PD.rand(2, 4.2), color: color, gravity: 40 });
      }
    }

    function finishMatch() {
      if (state === 'over') return;
      state = 'over'; paused = false;
      var won = you > ai;
      var score = calcScore();
      var coins = won ? Math.min(90, 30 + Math.max(0, WIN - ai) * 8) : (you > 0 ? Math.min(30, you * 4) : 0);
      var res = api.endGame(score, coins);
      updateHud();
      PD.showEnd(root, {
        icon: won ? '🏆' : '🏓', kicker: won ? 'Победа!' : 'Матч завершён',
        title: won ? (ai === 0 ? 'Сухая победа!' : 'Ты обыграл соперника!') : 'Соперник оказался быстрее',
        text: won ? 'Отличная реакция! Попробуй выиграть матч, не отдав сопернику ни одного очка.' : 'Счёт ' + you + ' : ' + ai + '. Ещё пара тренировок — и реванш будет за тобой.',
        score: score, scoreLabel: 'Рейтинговые очки', best: res.best, isRecord: res.isRecord, coins: coins,
        restartLabel: 'Матч-реванш'
      }, { onRestart: startGame, onClose: api.closeGame });
      api.sfx(won ? 'win' : 'lose');
    }

    function point(who) {
      if (who === 'you') {
        you++; flash.you = 0.5; burst(ball.x, ball.y, '#FFD84D', 20); api.sfx('point');
      } else {
        ai++; flash.ai = 0.5; burst(ball.x, ball.y, '#FF5C9A', 16); api.sfx('enemyShoot');
      }
      shake = 6;
      updateHud();
      if (you >= WIN || ai >= WIN) { finishMatch(); return; }
      resetBall(who === 'you' ? 1 : -1);
    }

    function launchBall() {
      serveTimer = 0;
      ball.vx = serveDir * ball.speed;
      ball.vy = PD.rand(-0.55, 0.55) * ball.speed;
      api.sfx('click');
    }

    function clampPaddle(p) { p.y = PD.clamp(p.y, p.h / 2 + 6, H - p.h / 2 - 6); }

    function updatePlayer(dt) {
      var keySpeed = 520;
      if (useKeys.up) targetY -= keySpeed * dt;
      if (useKeys.down) targetY += keySpeed * dt;
      targetY = PD.clamp(targetY, paddle.h / 2 + 6, H - paddle.h / 2 - 6);
      var prev = paddle.y;
      paddle.y += (targetY - paddle.y) * (1 - Math.exp(-dt * 22));
      clampPaddle(paddle);
      paddle.vy = (paddle.y - prev) / Math.max(dt, 0.001);
    }

    function updateAi(dt) {
      var p = aiPaddle;
      var active = ball.vx > 0 || serveTimer > 0;
      var predicted = H / 2;
      if (ball.vx > 0) {
        var t = (p.x - ball.x) / Math.max(60, ball.vx);
        predicted = ball.y + ball.vy * t;
        // отражения от стен
        var span = H - ball.r * 2;
        var yy = ((predicted - ball.r) % (2 * span) + 2 * span) % (2 * span);
        predicted = ball.r + (yy > span ? 2 * span - yy : yy);
      } else if (serveTimer > 0) {
        predicted = H / 2 + (you - ai) * 12;
      }
      var difficulty = 0.76 + Math.min(0.15, (you + ai) * 0.012);
      var aim = predicted + Math.sin(time * 1.7) * 24 * (1.05 - difficulty);
      // Соперник слегка запаздывает и ошибается на высокой скорости
      var maxSpeed = 300 + (ball.speed - 320) * 0.42;
      var diff = (active || serveTimer > 0 ? aim : H / 2) - p.y;
      var move = PD.clamp(diff * 7.2, -maxSpeed, maxSpeed);
      p.y += move * dt;
      clampPaddle(p);
    }

    function update(dt) {
      time += dt; shake = Math.max(0, shake - dt * 26);
      flash.you = Math.max(0, flash.you - dt); flash.ai = Math.max(0, flash.ai - dt);
      PD.updateParticles(particles, dt);
      if (state !== 'playing' || paused) return;

      updatePlayer(dt); updateAi(dt);

      if (serveTimer > 0) {
        serveTimer -= dt;
        ball.x = W / 2; ball.y = H / 2 + Math.sin(time * 3) * 4;
        if (serveTimer <= 0) launchBall();
        return;
      }

      // Движение мяча с подшагами против «протыкания»
      var steps = Math.max(1, Math.ceil(Math.abs(ball.vx * dt) / 8));
      var sdt = dt / steps;
      for (var s = 0; s < steps; s++) {
        ball.x += ball.vx * sdt; ball.y += ball.vy * sdt;

        if (ball.y - ball.r < 8) { ball.y = 8 + ball.r; ball.vy = Math.abs(ball.vy); api.sfx('hit'); burst(ball.x, 8, '#8FE8FF', 5); }
        if (ball.y + ball.r > H - 8) { ball.y = H - 8 - ball.r; ball.vy = -Math.abs(ball.vy); api.sfx('hit'); burst(ball.x, H - 8, '#8FE8FF', 5); }

        // Ракетка игрока
        if (ball.vx < 0 && ball.x - ball.r < paddle.x + paddle.w && ball.x + ball.r > paddle.x - 2) {
          if (ball.y > paddle.y - paddle.h / 2 - ball.r && ball.y < paddle.y + paddle.h / 2 + ball.r) {
            ball.x = paddle.x + paddle.w + ball.r;
            bounce(paddle, 1, true);
          }
        }
        // Ракетка ИИ
        if (ball.vx > 0 && ball.x + ball.r > aiPaddle.x && ball.x - ball.r < aiPaddle.x + aiPaddle.w + 2) {
          if (ball.y > aiPaddle.y - aiPaddle.h / 2 - ball.r && ball.y < aiPaddle.y + aiPaddle.h / 2 + ball.r) {
            ball.x = aiPaddle.x - ball.r;
            bounce(aiPaddle, -1, false);
          }
        }

        if (ball.x < -24) { point('ai'); break; }
        if (ball.x > W + 24) { point('you'); break; }
      }

      if (state === 'playing') {
        trail.push({ x: ball.x, y: ball.y, life: 0.28 });
        if (ball.vx === 0) trail = [];
      }
      for (var i = trail.length - 1; i >= 0; i--) {
        trail[i].life -= dt;
        if (trail[i].life <= 0) trail.splice(i, 1);
      }
    }

    function bounce(pad, direction, isPlayer) {
      var rel = PD.clamp((ball.y - pad.y) / (pad.h / 2), -1, 1);
      var angle = rel * 1.03; // до ~59 градусов
      ball.rally += 1;
      ball.speed = Math.min(690, ball.speed + (isPlayer ? 17 : 13));
      var sp = ball.speed;
      ball.vx = direction * Math.cos(angle) * sp;
      ball.vy = Math.sin(angle) * sp + (isPlayer ? pad.vy * 0.16 : 0);
      if (Math.abs(ball.vx) < sp * 0.42) ball.vx = direction * sp * 0.42;
      // ограничим вертикальную скорость
      var maxVy = sp * 0.86;
      if (Math.abs(ball.vy) > maxVy) ball.vy = Math.sign(ball.vy) * maxVy;
      api.sfx(isPlayer ? 'paddle' : 'hit');
      burst(ball.x, ball.y, isPlayer ? '#D7FF4F' : '#FF9A5C', 8);
    }

    function drawCourt() {
      var g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, '#08222F'); g.addColorStop(0.5, '#0A1A2B'); g.addColorStop(1, '#17102F');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

      var glowL = ctx.createRadialGradient(120, H * 0.4, 10, 120, H * 0.4, 320);
      glowL.addColorStop(0, 'rgba(75,200,255,.2)'); glowL.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glowL; ctx.fillRect(0, 0, W, H);
      var glowR = ctx.createRadialGradient(W - 110, H * 0.6, 10, W - 110, H * 0.6, 320);
      glowR.addColorStop(0, 'rgba(255,122,61,.2)'); glowR.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glowR; ctx.fillRect(0, 0, W, H);

      // Сетка-точки
      ctx.fillStyle = 'rgba(255,255,255,.06)';
      for (var y = 34; y < H; y += 34) for (var x = 34; x < W; x += 34) {
        ctx.beginPath(); ctx.arc(x, y, 1.3, 0, Math.PI * 2); ctx.fill();
      }

      // Рамка
      ctx.strokeStyle = 'rgba(255,255,255,.1)'; ctx.lineWidth = 2;
      PD.roundRect(ctx, 10, 10, W - 20, H - 20, 22); ctx.stroke();

      // Центральная линия
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,.14)'; ctx.lineWidth = 2.5; ctx.setLineDash([11, 13]);
      ctx.beginPath(); ctx.moveTo(W / 2, 24); ctx.lineTo(W / 2, H - 24); ctx.stroke();
      ctx.restore();

      // Круг
      ctx.strokeStyle = 'rgba(255,255,255,.09)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(W / 2, H / 2, 64, 0, Math.PI * 2); ctx.stroke();

      // Счёт
      ctx.save();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '900 116px Unbounded, Manrope, sans-serif';
      ctx.fillStyle = flash.you > 0 ? 'rgba(215,255,79,.55)' : 'rgba(255,255,255,.13)';
      ctx.fillText(String(you), W / 2 - 126, H / 2 + 4);
      ctx.fillStyle = flash.ai > 0 ? 'rgba(255,92,154,.6)' : 'rgba(255,255,255,.13)';
      ctx.fillText(String(ai), W / 2 + 126, H / 2 + 4);
      ctx.font = '800 12px Manrope, sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,.38)';
      ctx.fillText('ТЫ', W / 2 - 126, H / 2 - 82);
      ctx.fillText('СОПЕРНИК', W / 2 + 126, H / 2 - 82);
      ctx.restore();
    }

    function drawPaddle(p, color, glow, isLeft) {
      ctx.save();
      ctx.shadowColor = glow; ctx.shadowBlur = 24;
      var g = ctx.createLinearGradient(p.x, 0, p.x + p.w, 0);
      if (isLeft) { g.addColorStop(0, '#E8FF8A'); g.addColorStop(1, color); }
      else { g.addColorStop(0, color); g.addColorStop(1, '#FFD0B8'); }
      ctx.fillStyle = g;
      PD.roundRect(ctx, p.x, p.y - p.h / 2, p.w, p.h, p.w / 2); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255,255,255,.45)';
      PD.roundRect(ctx, p.x + 3, p.y - p.h / 2 + 7, 3.5, p.h - 14, 2); ctx.fill();
      ctx.restore();
    }

    function draw() {
      ctx.save();
      if (shake > 0.2) ctx.translate(PD.rand(-shake, shake), PD.rand(-shake, shake));
      drawCourt();

      drawPaddle(paddle, '#BDF24A', 'rgba(215,255,79,.8)', true);
      drawPaddle(aiPaddle, '#FF8448', 'rgba(255,132,72,.8)', false);

      // Шлейф мяча
      for (var i = 0; i < trail.length; i++) {
        var tr = trail[i], a = PD.clamp(tr.life / 0.28, 0, 1);
        ctx.globalAlpha = a * 0.35;
        ctx.fillStyle = serveDir > 0 ? '#FFE27A' : '#8FE8FF';
        ctx.beginPath(); ctx.arc(tr.x, tr.y, ball.r * (0.35 + 0.65 * a), 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Мяч / предпросмотр подачи
      if (serveTimer > 0) {
        var pulse = 0.55 + 0.45 * Math.sin(time * 12);
        ctx.save();
        ctx.globalAlpha = 0.5 + 0.35 * pulse;
        ctx.strokeStyle = '#D7FF4F'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(W / 2, ball.y, ball.r + 9 + pulse * 5, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
      ctx.save();
      ctx.shadowColor = '#FFFFFF'; ctx.shadowBlur = 26;
      var bg = ctx.createRadialGradient(ball.x - 3, ball.y - 3.5, 1, ball.x, ball.y, ball.r + 1);
      bg.addColorStop(0, '#FFFFFF'); bg.addColorStop(0.65, '#F2FFF0'); bg.addColorStop(1, '#B9D8FF');
      ctx.fillStyle = bg;
      ctx.beginPath(); ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      // След от удара у ракеток
      if (flash.you > 0) { ctx.strokeStyle = 'rgba(215,255,79,' + (flash.you * 1.2) + ')'; ctx.lineWidth = 4; PD.roundRect(ctx, 28, 16, W - 56, H - 32, 24); ctx.stroke(); }
      if (flash.ai > 0) { ctx.strokeStyle = 'rgba(255,92,154,' + (flash.ai * 1.2) + ')'; ctx.lineWidth = 4; PD.roundRect(ctx, 28, 16, W - 56, H - 32, 24); ctx.stroke(); }

      PD.drawParticles(ctx, particles);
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
      targetY = p.y; useKeys.up = useKeys.down = false;
    }
    on(canvas, 'pointermove', setPointer);
    on(canvas, 'pointerdown', function (e) { if (e.pointerType !== 'mouse' || e.button === 0) setPointer(e); });

    function onKeyDown(e) {
      if (PD.isTypingTarget(e.target)) return;
      var c = e.code;
      if (c === 'KeyP') { if (state === 'playing') { e.preventDefault(); e.stopPropagation(); togglePause(); } return; }
      if (state !== 'playing' || paused) return;
      if (c === 'KeyW' || c === 'ArrowUp') { e.preventDefault(); useKeys.up = true; targetY = paddle.y; }
      else if (c === 'KeyS' || c === 'ArrowDown') { e.preventDefault(); useKeys.down = true; targetY = paddle.y; }
      else if (c === 'Space' && serveTimer > 0.25) { e.preventDefault(); serveTimer = Math.min(serveTimer, 0.05); }
    }
    function onKeyUp(e) {
      if (e.code === 'KeyW' || e.code === 'ArrowUp') useKeys.up = false;
      if (e.code === 'KeyS' || e.code === 'ArrowDown') useKeys.down = false;
    }
    on(window, 'keydown', onKeyDown);
    on(window, 'keyup', onKeyUp);
    on(pauseBtn, 'click', function () { togglePause(); });
    on(document, 'visibilitychange', function () {
      if (document.hidden && state === 'playing' && !paused) togglePause();
    });

    reset();
    PD.showStart(root, {
      icon: '🏓', kicker: 'Настольный теннис', title: 'Матч до семи очков',
      text: 'Управляй левой ракеткой и отбивай мяч так, чтобы соперник не успел. С каждым ударом мяч летит быстрее!',
      controls: ['Мышь / палец', 'W S', '↑ ↓', 'P — пауза'], button: 'Подача!',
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
