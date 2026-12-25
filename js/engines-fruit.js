/* =========================================================
   Фруктовый дождь — ловим фрукты, избегаем бомб
   ========================================================= */
(function () {
  'use strict';
  var PD = window.PD;
  window.PleidomEngines = window.PleidomEngines || {};

  window.PleidomEngines['fruit-rain'] = function (mount, api) {
    var W = 480, H = 660;

    mount.innerHTML =
      '<div class="game-root game-root--fruit">' +
        '<div class="game-hud">' +
          '<div class="hud-chip hud-chip--lime"><span>Счёт</span><strong id="frScore">0</strong></div>' +
          '<div class="hud-chip"><span>Рекорд</span><strong id="frBest">' + PD.fmt(api.getBest()) + '</strong></div>' +
          '<div class="hud-chip"><span>Жизни</span><strong class="hud-lives" id="frLives">❤️❤️❤️</strong></div>' +
          '<div class="hud-chip hud-chip--pink"><span>Комбо</span><strong id="frCombo">×1</strong></div>' +
          '<div class="hud-spacer"></div>' +
          '<button type="button" class="hud-btn hud-btn--icon" id="frPause" aria-label="Пауза" title="Пауза (P)">⏸</button>' +
        '</div>' +
        '<div class="canvas-wrap" id="frWrap"><canvas id="frCanvas" class="fruit-canvas" aria-label="Фруктовый дождь — игровое поле"></canvas></div>' +
        '<div class="game-hint">' +
          '<span><kbd>Мышь</kbd> / палец или <kbd>←</kbd> <kbd>→</kbd> — корзина</span>' +
          '<span><b>3 жизни</b>: берегись бомб!</span>' +
          '<span><kbd>P</kbd> — пауза</span>' +
        '</div>' +
      '</div>';

    var root = mount.querySelector('.game-root');
    var wrap = root.querySelector('#frWrap');
    var canvas = root.querySelector('#frCanvas');
    var scoreEl = root.querySelector('#frScore');
    var bestEl = root.querySelector('#frBest');
    var livesEl = root.querySelector('#frLives');
    var comboEl = root.querySelector('#frCombo');
    var pauseBtn = root.querySelector('#frPause');
    var ctx = PD.setupCanvas(canvas, W, H);

    var TYPES = {
      apple: { emoji: '🍎', pts: 10 }, orange: { emoji: '🍊', pts: 10 }, lemon: { emoji: '🍋', pts: 15 },
      grapes: { emoji: '🍇', pts: 20 }, melon: { emoji: '🍉', pts: 25 }, berry: { emoji: '🍓', pts: 15 },
      star: { emoji: '⭐', pts: 50, rare: true }, bomb: { emoji: '💣', pts: 0, bad: true }
    };
    var FRUIT_KEYS = ['apple', 'orange', 'lemon', 'grapes', 'melon', 'berry'];

    var alive = true, raf = 0, lastTs = performance.now(), cleanups = [];
    var state = 'ready', paused = false, time = 0;
    var score = 0, lives = 3, combo = 0, elapsed = 0;
    var basket = { x: W / 2, targetX: W / 2, y: H - 64, w: 108, h: 58, tilt: 0 };
    var keys = { left: false, right: false };
    var items = [], particles = [], popups = [], clouds = [];
    var spawnTimer = 0.5, bombTimer = 3.2, shake = 0, flashRed = 0;

    for (var ci = 0; ci < 4; ci++) {
      clouds.push({ x: PD.rand(0, W), y: PD.rand(50, 190), s: PD.rand(0.65, 1.15), v: PD.rand(6, 16) });
    }

    function on(target, type, fn, opts) {
      target.addEventListener(type, fn, opts);
      cleanups.push(function () { target.removeEventListener(type, fn, opts); });
    }
    cleanups.push(PD.bindCanvasSize(canvas, wrap, W, H));

    function currentMult() { return 1 + Math.min(3, Math.floor(combo / 5)); }

    function updateHud() {
      scoreEl.textContent = PD.fmt(score);
      bestEl.textContent = PD.fmt(Math.max(api.getBest(), score));
      livesEl.textContent = '❤️'.repeat(Math.max(0, lives)) + '🖤'.repeat(Math.max(0, 3 - lives));
      comboEl.textContent = '×' + currentMult();
    }

    function reset() {
      score = 0; lives = 3; combo = 0; elapsed = 0; spawnTimer = 0.45; bombTimer = 3.4;
      items = []; particles = []; popups = []; shake = 0; flashRed = 0;
      basket.x = W / 2; basket.targetX = W / 2; basket.tilt = 0;
      keys.left = keys.right = false;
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
          text: 'Дождь из фруктов взял паузу. Корзина ждёт.',
          onResume: function () { paused = false; lastTs = performance.now(); },
          onRestart: function () { paused = false; startGame(); }
        });
      } else {
        paused = false; PD.hideScreen(root); lastTs = performance.now();
      }
    }

    function burst(x, y, colors, count) {
      for (var i = 0; i < count; i++) {
        var a = PD.rand(0, Math.PI * 2), sp = PD.rand(45, 210), life = PD.rand(0.3, 0.68);
        particles.push({
          x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 30,
          life: life, maxLife: life, size: PD.rand(2, 4.5),
          color: Array.isArray(colors) ? PD.pick(colors) : colors, gravity: 270
        });
      }
    }

    function addPopup(text, x, y, color) {
      popups.push({ text: text, x: PD.clamp(x, 50, W - 50), y: y - 20, life: 0.9, maxLife: 0.9, color: color || '#FFFFFF' });
    }

    function spawnItem(forceKind) {
      var kind = forceKind || 'fruit';
      if (kind === 'fruit') {
        if (Math.random() < 0.075) kind = 'star';
        else kind = PD.pick(FRUIT_KEYS);
      }
      var t = TYPES[kind];
      var size = kind === 'star' ? 34 : (kind === 'bomb' ? 38 : PD.rand(32, 40));
      var baseVy = Math.min(430, 158 + elapsed * 5.2);
      items.push({
        kind: kind, emoji: t.emoji, pts: t.pts, bad: !!t.bad, x: PD.rand(38, W - 38), y: -40,
        vy: PD.rand(baseVy * 0.88, baseVy * 1.14), vx: PD.rand(-28, 28),
        rot: PD.rand(-0.3, 0.3), vr: PD.rand(-1.6, 1.6), size: size, t: 0, r: size * 0.36, dead: false
      });
    }

    function loseLife(x, y) {
      lives -= 1; combo = 0; shake = 13; flashRed = 0.45;
      burst(x, y, ['#FF5C7A', '#2A2438', '#FFD84D', '#FFFFFF'], 22);
      addPopup(lives > 0 ? 'Бум! −1 жизнь' : 'Последняя жизнь!', x, y, '#FFE1E7');
      api.sfx('hit');
      updateHud();
      if (lives <= 0) gameOver();
    }

    function gameOver() {
      if (state === 'over') return;
      state = 'over'; paused = false;
      var coins = score > 0 ? Math.min(90, 4 + Math.floor(score / 28)) : 0;
      var res = api.endGame(score, coins);
      updateHud();
      PD.showEnd(root, {
        icon: '🍉', kicker: 'Корзина переполнена',
        title: res.isRecord ? 'Новый урожайный рекорд!' : 'Дождь оказался сильнее',
        text: 'Ты собрал ' + combo + ' фруктов подряд в лучшей серии. Лови золотые звёзды — они дают +50 очков!',
        score: score, scoreLabel: 'Собрано очков', best: res.best, isRecord: res.isRecord, coins: coins,
        restartLabel: 'Ещё за урожаем'
      }, { onRestart: startGame, onClose: api.closeGame });
      api.sfx(res.isRecord ? 'win' : 'lose');
    }

    function update(dt) {
      time += dt;
      shake = Math.max(0, shake - dt * 42);
      flashRed = Math.max(0, flashRed - dt);
      PD.updateParticles(particles, dt);
      for (var p = popups.length - 1; p >= 0; p--) {
        popups[p].life -= dt; popups[p].y -= 36 * dt;
        if (popups[p].life <= 0) popups.splice(p, 1);
      }
      for (var c = 0; c < clouds.length; c++) {
        clouds[c].x += clouds[c].v * dt;
        if (clouds[c].x > W + 90) clouds[c].x = -90;
      }
      if (state !== 'playing' || paused) return;
      elapsed += dt;

      // Корзина
      var sp = 470;
      if (keys.left) basket.targetX -= sp * dt;
      if (keys.right) basket.targetX += sp * dt;
      basket.targetX = PD.clamp(basket.targetX, basket.w / 2 + 6, W - basket.w / 2 - 6);
      var prevX = basket.x;
      basket.x += (basket.targetX - basket.x) * (1 - Math.exp(-dt * 20));
      basket.x = PD.clamp(basket.x, basket.w / 2 + 6, W - basket.w / 2 - 6);
      var vel = (basket.x - prevX) / Math.max(dt, 0.001);
      basket.tilt += (PD.clamp(vel / 900, -0.22, 0.22) - basket.tilt) * (1 - Math.exp(-dt * 12));

      // Спавн
      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        spawnItem();
        spawnTimer = Math.max(0.32, 0.74 - elapsed * 0.011) * PD.rand(0.82, 1.2);
      }
      bombTimer -= dt;
      if (bombTimer <= 0) {
        spawnItem('bomb');
        // На высокой сложности иногда летит вторая бомба с задержкой
        bombTimer = Math.max(1.15, 2.9 - elapsed * 0.032) * PD.rand(0.85, 1.25);
      }

      // Объекты
      var catchY = basket.y - 18;
      for (var i = items.length - 1; i >= 0; i--) {
        var it = items[i];
        it.t += dt; it.y += it.vy * dt; it.x += it.vx * dt; it.rot += it.vr * dt;
        if (it.x < 22) { it.x = 22; it.vx = Math.abs(it.vx); }
        if (it.x > W - 22) { it.x = W - 22; it.vx = -Math.abs(it.vx); }

        // Ловим в области корзины
        if (it.y + it.r * 0.4 >= catchY && it.y - it.r * 0.6 <= basket.y + 20 && Math.abs(it.x - basket.x) < basket.w / 2 - 6) {
          items.splice(i, 1);
          if (it.bad) { loseLife(it.x, it.y); if (state === 'over') return; }
          else {
            combo += 1;
            var mult = currentMult();
            var gain = it.pts * mult;
            score += gain;
            addPopup('+' + gain + (it.kind === 'star' ? ' ⭐' : ''), it.x, it.y, it.kind === 'star' ? '#FFE14D' : '#FFFFFF');
            burst(it.x, it.y, it.kind === 'star' ? ['#FFE14D', '#FFFFFF', '#FFB13D'] : ['#FFE1A8', '#FF7A8A', '#B9F34B', '#FFFFFF'], it.kind === 'star' ? 20 : 10);
            api.sfx(it.kind === 'star' ? 'power' : 'point');
            updateHud();
          }
          continue;
        }
        if (it.y > H + 44) {
          items.splice(i, 1);
          if (!it.bad) {
            // Пропущенный фрукт сбрасывает серию, но не жизнь
            if (combo >= 5) addPopup('Серия прервана', basket.x, basket.y - 40, '#FFE1E7');
            if (combo > 0) { combo = 0; updateHud(); }
          }
        }
      }
    }

    function drawSky() {
      var g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#2FA8EE'); g.addColorStop(0.4, '#72D6FF'); g.addColorStop(0.68, '#FFE9A6'); g.addColorStop(1, '#FFD27A');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

      // Солнце
      var sg = ctx.createRadialGradient(388, 108, 6, 388, 108, 100);
      sg.addColorStop(0, 'rgba(255,250,200,.95)'); sg.addColorStop(0.35, 'rgba(255,225,100,.55)'); sg.addColorStop(1, 'rgba(255,216,77,0)');
      ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(388, 108, 100, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#FFE66D'; ctx.beginPath(); ctx.arc(388, 108, 38, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.beginPath(); ctx.arc(377, 97, 11, 0, Math.PI * 2); ctx.fill();

      // Облака
      for (var c = 0; c < clouds.length; c++) {
        var cl = clouds[c];
        ctx.save(); ctx.translate(cl.x, cl.y); ctx.scale(cl.s, cl.s);
        ctx.fillStyle = 'rgba(255,255,255,.8)';
        PD.roundRect(ctx, -42, -9, 84, 22, 11); ctx.fill();
        ctx.beginPath(); ctx.arc(-14, -12, 16, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(12, -16, 21, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(31, -7, 12, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }

      // Холмы
      ctx.fillStyle = '#6DD36B';
      ctx.beginPath(); ctx.moveTo(0, 548); ctx.quadraticCurveTo(100, 466, 240, 536); ctx.quadraticCurveTo(360, 478, W, 528); ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#45B85C';
      ctx.beginPath(); ctx.moveTo(0, 574); ctx.quadraticCurveTo(130, 520, 270, 574); ctx.quadraticCurveTo(400, 530, W, 568); ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();

      // Деревья-кустики
      var trees = [[40, 552, 1], [430, 558, 1.1], [118, 560, 0.8]];
      for (var t = 0; t < trees.length; t++) {
        var tr = trees[t];
        ctx.save(); ctx.translate(tr[0], tr[1]); ctx.scale(tr[2], tr[2]);
        ctx.fillStyle = '#8A5A2B'; PD.roundRect(ctx, -4, -8, 8, 26, 3); ctx.fill();
        ctx.fillStyle = '#2E9E56'; ctx.beginPath(); ctx.arc(0, -22, 20, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#45C46B'; ctx.beginPath(); ctx.arc(-7, -27, 11, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }

      // Трава
      ctx.fillStyle = '#2F9D4C'; ctx.fillRect(0, 592, W, H - 592);
      ctx.strokeStyle = 'rgba(255,255,255,.12)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      for (var gx = 14; gx < W; gx += 34) {
        ctx.beginPath(); ctx.moveTo(gx, 622); ctx.lineTo(gx - 4, 610); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(gx + 6, 628); ctx.lineTo(gx + 9, 616); ctx.stroke();
      }
      // Дорожка
      ctx.fillStyle = 'rgba(255,230,160,.25)';
      ctx.beginPath(); ctx.ellipse(W / 2, basket.y + 32, 180, 26, 0, 0, Math.PI * 2); ctx.fill();
    }

    function drawBasket() {
      ctx.save();
      ctx.translate(basket.x, basket.y + 8);
      ctx.rotate(basket.tilt);
      // тень
      ctx.fillStyle = 'rgba(20,60,30,.22)';
      ctx.beginPath(); ctx.ellipse(0, 44, 58, 11, 0, 0, Math.PI * 2); ctx.fill();
      // задняя ручка
      ctx.strokeStyle = '#B36B28'; ctx.lineWidth = 9; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.ellipse(0, -14, 44, 40, 0, Math.PI * 1.04, Math.PI * 1.96); ctx.stroke();
      ctx.strokeStyle = '#E7A951'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.ellipse(0, -14, 44, 40, 0, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
      // корпус
      var g = ctx.createLinearGradient(0, -22, 0, 42);
      g.addColorStop(0, '#FFC46B'); g.addColorStop(0.55, '#E99A3F'); g.addColorStop(1, '#B96B24');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(-54, -22);
      ctx.lineTo(54, -22);
      ctx.quadraticCurveTo(50, 22, 32, 38);
      ctx.quadraticCurveTo(0, 46, -32, 38);
      ctx.quadraticCurveTo(-50, 22, -54, -22);
      ctx.closePath(); ctx.fill();
      // плетение
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(-54, -22); ctx.lineTo(54, -22);
      ctx.quadraticCurveTo(50, 22, 32, 38);
      ctx.quadraticCurveTo(0, 46, -32, 38);
      ctx.quadraticCurveTo(-50, 22, -54, -22);
      ctx.closePath(); ctx.clip();
      ctx.strokeStyle = 'rgba(110,58,14,.38)'; ctx.lineWidth = 3;
      for (var y = -11; y < 44; y += 13) {
        ctx.beginPath(); ctx.moveTo(-58, y); ctx.quadraticCurveTo(0, y + 4, 58, y); ctx.stroke();
      }
      for (var x = -40; x <= 40; x += 16) {
        ctx.beginPath(); ctx.moveTo(x, -24); ctx.lineTo(x * 0.8, 48); ctx.stroke();
      }
      ctx.restore();
      // ободок
      ctx.fillStyle = '#FFD98A';
      PD.roundRect(ctx, -58, -27, 116, 14, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.42)';
      PD.roundRect(ctx, -54, -25, 108, 4, 2); ctx.fill();
      ctx.restore();
    }

    function drawItems() {
      ctx.save();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (var i = 0; i < items.length; i++) {
        var it = items[i];
        ctx.save();
        ctx.translate(it.x, it.y);
        ctx.rotate(it.rot);
        var pulse = it.kind === 'star' ? 1 + Math.sin(it.t * 9) * 0.1 : 1;
        ctx.scale(pulse, pulse);
        if (it.kind === 'star') { ctx.shadowColor = '#FFE14D'; ctx.shadowBlur = 22; }
        if (it.bad) { ctx.shadowColor = 'rgba(40,10,20,.5)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 6; }
        ctx.font = it.size + 'px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
        ctx.fillText(it.emoji, 0, 0);
        if (it.bad) {
          // красный предупреждающий ореол
          ctx.shadowColor = 'transparent'; ctx.shadowOffsetY = 0;
          ctx.strokeStyle = 'rgba(255,70,90,' + (0.4 + 0.3 * Math.sin(it.t * 12)) + ')';
          ctx.lineWidth = 3;
          ctx.beginPath(); ctx.arc(0, 0, it.size * 0.52, 0, Math.PI * 2); ctx.stroke();
        }
        ctx.restore();
      }
      ctx.restore();
    }

    function draw() {
      ctx.save();
      if (shake > 0.2) ctx.translate(PD.rand(-shake, shake) * 0.6, PD.rand(-shake, shake) * 0.6);
      drawSky();
      drawBasket();
      drawItems();
      PD.drawParticles(ctx, particles);

      ctx.save();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (var i = 0; i < popups.length; i++) {
        var p = popups[i];
        ctx.globalAlpha = Math.min(1, p.life / p.maxLife * 1.8);
        ctx.font = '800 17px Manrope, sans-serif';
        ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(20,40,30,.55)';
        ctx.strokeText(p.text, p.x, p.y);
        ctx.fillStyle = p.color; ctx.fillText(p.text, p.x, p.y);
      }
      ctx.restore();

      if (combo >= 5 && state === 'playing') {
        ctx.save();
        ctx.font = '800 14px Unbounded, Manrope, sans-serif';
        ctx.textAlign = 'left'; ctx.textBaseline = 'top';
        ctx.fillStyle = 'rgba(18,18,24,.55)';
        PD.roundRect(ctx, 14, 14, 196, 34, 17); ctx.fill();
        ctx.fillStyle = '#FFE14D';
        ctx.fillText('🔥 Серия ' + combo + '  ×' + currentMult(), 28, 23);
        ctx.restore();
      }

      if (flashRed > 0) {
        ctx.fillStyle = 'rgba(255,60,90,' + (flashRed * 0.42) + ')';
        ctx.fillRect(0, 0, W, H);
      }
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
      basket.targetX = PD.clamp(p.x, basket.w / 2 + 6, W - basket.w / 2 - 6);
      keys.left = keys.right = false;
    }
    on(canvas, 'pointermove', setPointer);
    on(canvas, 'pointerdown', function (e) { if (e.pointerType !== 'mouse' || e.button === 0) setPointer(e); });

    function onKeyDown(e) {
      if (PD.isTypingTarget(e.target)) return;
      var c = e.code;
      if (c === 'KeyP') { if (state === 'playing') { e.preventDefault(); e.stopPropagation(); togglePause(); } return; }
      if (state !== 'playing' || paused) return;
      if (c === 'ArrowLeft' || c === 'KeyA') { e.preventDefault(); keys.left = true; basket.targetX = basket.x; }
      else if (c === 'ArrowRight' || c === 'KeyD') { e.preventDefault(); keys.right = true; basket.targetX = basket.x; }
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

    reset();
    PD.showStart(root, {
      icon: '🍉', kicker: 'Летний урожай', title: 'Лови фрукты, не бомбы!',
      text: 'Двигай корзину мышью, пальцем или стрелками. Каждые 5 фруктов подряд повышают множитель до ×4, а золотая звезда даёт целых 50 очков.',
      controls: ['Мышь / палец', '← →', 'P — пауза'], button: 'Начать сбор',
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
