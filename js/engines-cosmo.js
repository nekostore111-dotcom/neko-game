/* =========================================================
   Космо-Кот — космический шутер с автоогнём
   ========================================================= */
(function () {
  'use strict';
  var PD = window.PD;
  window.PleidomEngines = window.PleidomEngines || {};

  window.PleidomEngines['cosmo-cat'] = function (mount, api) {
    var W = 480, H = 720;
    mount.innerHTML =
      '<div class="game-root game-root--cosmo">' +
        '<div class="game-hud">' +
          '<div class="hud-chip hud-chip--lime"><span>Счёт</span><strong id="ccScore">0</strong></div>' +
          '<div class="hud-chip"><span>Рекорд</span><strong id="ccBest">' + PD.fmt(api.getBest()) + '</strong></div>' +
          '<div class="hud-chip"><span>Жизни</span><strong class="hud-lives" id="ccLives">❤️❤️❤️</strong></div>' +
          '<div class="hud-spacer"></div>' +
          '<button type="button" class="hud-btn hud-btn--icon" id="ccPause" aria-label="Пауза" title="Пауза (P)">⏸</button>' +
        '</div>' +
        '<div class="canvas-wrap" id="ccWrap"><canvas id="ccCanvas" class="cosmo-canvas" aria-label="Космо-Кот — игровое поле"></canvas></div>' +
        '<div class="game-hint">' +
          '<span><kbd>Мышь</kbd> или <kbd>←</kbd> <kbd>→</kbd> — движение</span>' +
          '<span><b>Автоогонь</b> включён</span>' +
          '<span><kbd>P</kbd> — пауза</span>' +
        '</div>' +
      '</div>';

    var root = mount.querySelector('.game-root');
    var wrap = root.querySelector('#ccWrap');
    var canvas = root.querySelector('#ccCanvas');
    var scoreEl = root.querySelector('#ccScore');
    var bestEl = root.querySelector('#ccBest');
    var livesEl = root.querySelector('#ccLives');
    var pauseBtn = root.querySelector('#ccPause');
    var ctx = PD.setupCanvas(canvas, W, H);

    var alive = true, raf = 0, lastTs = performance.now(), cleanups = [];
    var state = 'ready', paused = false;
    var bgTime = 0, elapsed = 0, score = 0, lives = 3, spawnTimer = 0.7, ufoTimer = 6.5, shake = 0, tier = 1;
    var player = { x: W / 2, y: H - 98, r: 19, cool: 0, invuln: 0 };
    var keys = { left: false, right: false, up: false, down: false };
    var pointerActive = false, pointerX = W / 2, pointerY = H - 98;
    var bullets = [], enemies = [], ebullets = [], drops = [], particles = [], popups = [];

    var stars = [];
    (function () {
      for (var i = 0; i < 64; i++) {
        stars.push({
          x: Math.random() * W, y: Math.random() * H,
          r: PD.rand(0.5, 1.9), speed: PD.rand(8, 46),
          a: PD.rand(0.25, 0.9), tw: PD.rand(0, 6.28)
        });
      }
    })();

    function on(target, type, fn, opts) {
      target.addEventListener(type, fn, opts);
      cleanups.push(function () { target.removeEventListener(type, fn, opts); });
    }
    cleanups.push(PD.bindCanvasSize(canvas, wrap, W, H));

    function updateHud() {
      scoreEl.textContent = PD.fmt(score);
      bestEl.textContent = PD.fmt(Math.max(api.getBest(), score));
      livesEl.textContent = '❤️'.repeat(Math.max(0, lives)) + '🖤'.repeat(Math.max(0, 3 - lives));
    }

    function currentTier() { return score >= 900 ? 3 : (score >= 350 ? 2 : 1); }

    function reset() {
      elapsed = 0; score = 0; lives = 3; spawnTimer = 0.6; ufoTimer = 6.5; shake = 0; tier = 1;
      bullets = []; enemies = []; ebullets = []; drops = []; particles = []; popups = [];
      player.x = W / 2; player.y = H - 98; player.cool = 0; player.invuln = 1.5;
      pointerActive = false; pointerX = player.x; pointerY = player.y;
      keys.left = keys.right = keys.up = keys.down = false;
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
        paused = true;
        PD.showPause(root, {
          text: 'Космос подождёт. Продолжим, когда будешь готов.',
          onResume: function () { paused = false; lastTs = performance.now(); },
          onRestart: function () { paused = false; startGame(); }
        });
      } else {
        paused = false;
        PD.hideScreen(root);
        lastTs = performance.now();
      }
    }

    function spawnExplosion(x, y, colors, count) {
      colors = colors || ['#D7FF4F', '#FFD84D', '#FF7A3D', '#FFFFFF'];
      for (var i = 0; i < (count || 14); i++) {
        var a = PD.rand(0, Math.PI * 2), sp = PD.rand(50, 230);
        var life = PD.rand(0.3, 0.75);
        particles.push({
          x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          life: life, maxLife: life, size: PD.rand(2, 4.6),
          color: PD.pick(colors), gravity: 70
        });
      }
    }

    function addPopup(text, x, y, color) {
      popups.push({ text: text, x: PD.clamp(x, 60, W - 60), y: y, life: 0.9, maxLife: 0.9, color: color || '#D7FF4F' });
    }

    function updatePopups(dt) {
      for (var i = popups.length - 1; i >= 0; i--) {
        popups[i].life -= dt;
        popups[i].y -= 30 * dt;
        if (popups[i].life <= 0) popups.splice(i, 1);
      }
    }

    function spawnAsteroid() {
      var big = Math.random() < 0.34;
      var r = big ? PD.rand(23, 29) : PD.rand(14, 21);
      var shape = [];
      for (var i = 0; i < 9; i++) shape.push(PD.rand(0.8, 1.16));
      var craters = [];
      for (var c = 0; c < (big ? 3 : 2); c++) {
        craters.push({ x: PD.rand(-0.45, 0.45), y: PD.rand(-0.45, 0.45), r: PD.rand(0.12, 0.24) });
      }
      enemies.push({
        kind: 'asteroid', x: PD.rand(34, W - 34), y: -44, r: r,
        vx: PD.rand(-26, 26), vy: Math.min(270, PD.rand(92, 142) + elapsed * 1.45),
        hp: big ? 2 : 1, maxHp: big ? 2 : 1, rot: PD.rand(0, 6.28), spin: PD.rand(-1.6, 1.6),
        shape: shape, craters: craters, points: big ? 15 : 10, flash: 0
      });
    }

    function spawnUfo() {
      enemies.push({
        kind: 'ufo', x: PD.rand(70, W - 70), y: -56, r: 27,
        targetY: PD.rand(88, 168), vy: 96, hp: 3, maxHp: 3,
        rot: PD.rand(-0.2, 0.2), spin: PD.rand(-0.4, 0.4), phase: PD.rand(0, 6.28),
        shoot: PD.rand(0.9, 1.5), points: 30, flash: 0
      });
    }

    function dropLoot(x, y, chance) {
      if (Math.random() < chance) {
        drops.push({ x: x, y: y, vy: 108, type: Math.random() < 0.3 ? 'heart' : 'star', t: 0, r: 15 });
      }
    }

    function killEnemy(index, byPlayer) {
      var en = enemies[index];
      if (!en) return;
      enemies.splice(index, 1);
      if (byPlayer) {
        score += en.points;
        addPopup('+' + en.points, en.x, en.y - 14, en.kind === 'ufo' ? '#8FE8FF' : '#D7FF4F');
        shake = Math.max(shake, en.kind === 'ufo' ? 8 : 4);
        sfxSafe(en.kind === 'ufo' ? 'explodeBig' : 'explode');
        spawnExplosion(en.x, en.y, en.kind === 'ufo' ? ['#8FE8FF', '#D7FF4F', '#FFFFFF', '#6C4DFF'] : ['#FFD84D', '#FF7A3D', '#FFFFFF', '#9B8BFF'], en.kind === 'ufo' ? 22 : 13);
        dropLoot(en.x, en.y, en.kind === 'ufo' ? 0.55 : 0.055);
        updateHud();
      }
    }

    function sfxSafe(name) { try { api.sfx(name); } catch (e) { /* звук не критичен */ } }

    function hitPlayer() {
      if (player.invuln > 0 || state !== 'playing') return;
      lives -= 1;
      player.invuln = 1.9;
      shake = 14;
      sfxSafe('hit');
      spawnExplosion(player.x, player.y, ['#FF5C7A', '#FF9A3D', '#FFFFFF'], 16);
      updateHud();
      if (lives <= 0) gameOver();
      else addPopup('Ой!', player.x, player.y - 44, '#FF9CAE');
    }

    function gameOver() {
      if (state === 'over') return;
      state = 'over'; paused = false;
      var coins = score > 0 ? Math.min(100, 3 + Math.floor(score / 55)) : 0;
      var res = api.endGame(score, coins);
      updateHud();
      PD.showEnd(root, {
        icon: '🐱', kicker: 'Полёт завершён',
        title: res.isRecord ? 'Новый космический рекорд!' : 'Кот возвращается на базу',
        text: 'Астероиды повержены, но галактика всё ещё ждёт героя. Готов к следующему вылету?',
        score: score, scoreLabel: 'Счёт за вылет', best: res.best, isRecord: res.isRecord, coins: coins,
        restartLabel: 'Ещё вылет'
      }, { onRestart: startGame, onClose: api.closeGame });
      sfxSafe(res.isRecord ? 'win' : 'lose');
    }

    function fire() {
      var t = currentTier();
      if (t > tier) {
        tier = t;
        addPopup('Орудие мощнее!', player.x, player.y - 55, '#8FE8FF');
        sfxSafe('power');
      }
      var cooldown = t === 3 ? 0.155 : (t === 2 ? 0.18 : 0.205);
      player.cool = cooldown;
      var y = player.y - 32;
      if (t === 1) bullets.push({ x: player.x, y: y, vx: 0, vy: -660, dmg: 1 });
      else if (t === 2) {
        bullets.push({ x: player.x - 14, y: y + 8, vx: -18, vy: -650, dmg: 1 });
        bullets.push({ x: player.x + 14, y: y + 8, vx: 18, vy: -650, dmg: 1 });
      } else {
        bullets.push({ x: player.x, y: y - 4, vx: 0, vy: -710, dmg: 2 });
        bullets.push({ x: player.x - 16, y: y + 10, vx: -70, vy: -640, dmg: 1 });
        bullets.push({ x: player.x + 16, y: y + 10, vx: 70, vy: -640, dmg: 1 });
      }
    }

    function update(dt) {
      bgTime += dt; elapsed += dt;
      shake = Math.max(0, shake - dt * 38);
      player.invuln = Math.max(0, player.invuln - dt);
      updatePopups(dt);
      PD.updateParticles(particles, dt);

      // Управление
      var sp = 410;
      if (keys.left) player.x -= sp * dt;
      if (keys.right) player.x += sp * dt;
      if (keys.up) player.y -= sp * dt;
      if (keys.down) player.y += sp * dt;
      if (pointerActive) {
        player.x += (pointerX - player.x) * (1 - Math.exp(-dt * 16));
        player.y += (pointerY - player.y) * (1 - Math.exp(-dt * 11));
      }
      player.x = PD.clamp(player.x, 28, W - 28);
      player.y = PD.clamp(player.y, H * 0.45, H - 46);

      // Автоогонь
      player.cool -= dt;
      if (player.cool <= 0) fire();

      // Пули игрока
      for (var i = bullets.length - 1; i >= 0; i--) {
        var b = bullets[i];
        b.x += b.vx * dt; b.y += b.vy * dt;
        if (b.y < -30 || b.x < -20 || b.x > W + 20) { bullets.splice(i, 1); continue; }
        for (var j = enemies.length - 1; j >= 0; j--) {
          var en = enemies[j];
          var rr = en.r * (en.kind === 'ufo' ? 0.92 : 0.86) + 4;
          var dx = b.x - en.x, dy = b.y - en.y;
          if (dx * dx + dy * dy < rr * rr) {
            en.hp -= b.dmg; en.flash = 0.09;
            bullets.splice(i, 1);
            spawnExplosion(b.x, b.y, en.kind === 'ufo' ? ['#8FE8FF', '#FFFFFF'] : ['#FFD84D', '#FF7A3D'], 4);
            if (en.hp <= 0) killEnemy(j, true);
            break;
          }
        }
      }

      // Враги
      for (var k = enemies.length - 1; k >= 0; k--) {
        var e = enemies[k];
        e.flash = Math.max(0, e.flash - dt);
        if (e.kind === 'ufo') {
          if (e.y < e.targetY) {
            e.y += e.vy * dt;
          } else {
            e.x += Math.sin(bgTime * 1.5 + e.phase) * 62 * dt;
            e.y = e.targetY + Math.sin(bgTime * 2.1 + e.phase) * 8;
            e.shoot -= dt;
            if (e.shoot <= 0 && state === 'playing') {
              e.shoot = PD.rand(1.45, 2.15);
              var ddx = player.x - e.x, ddy = player.y - (e.y + 16);
              var len = Math.hypot(ddx, ddy) || 1;
              var bsp = Math.min(260, 168 + elapsed * 1.2);
              ebullets.push({ x: e.x, y: e.y + 14, vx: ddx / len * bsp, vy: ddy / len * bsp, r: 5 });
              sfxSafe('enemyShoot');
            }
          }
          e.rot = Math.sin(bgTime * 2 + e.phase) * 0.08;
        } else {
          e.x += e.vx * dt; e.y += e.vy * dt; e.rot += e.spin * dt;
          if (e.x < e.r) { e.x = e.r; e.vx = Math.abs(e.vx); }
          if (e.x > W - e.r) { e.x = W - e.r; e.vx = -Math.abs(e.vx); }
        }

        if (state === 'playing' && player.invuln <= 0) {
          var pr = e.r * (e.kind === 'ufo' ? 0.82 : 0.8) + player.r;
          var ddx2 = player.x - e.x, ddy2 = player.y - e.y;
          if (ddx2 * ddx2 + ddy2 * ddy2 < pr * pr) {
            spawnExplosion(e.x, e.y, ['#FF9A3D', '#FF5C7A', '#FFD84D'], 14);
            enemies.splice(k, 1);
            hitPlayer();
            continue;
          }
        }
        if (e.y > H + 70 || (e.kind === 'ufo' && e.y >= e.targetY && (e.x < -110 || e.x > W + 110))) {
          enemies.splice(k, 1);
        }
      }

      // Вражеские пули
      for (var m = ebullets.length - 1; m >= 0; m--) {
        var eb = ebullets[m];
        eb.x += eb.vx * dt; eb.y += eb.vy * dt;
        if (eb.y > H + 30 || eb.y < -30 || eb.x < -30 || eb.x > W + 30) { ebullets.splice(m, 1); continue; }
        if (state === 'playing' && player.invuln <= 0) {
          var pdx = player.x - eb.x, pdy = player.y - eb.y;
          if (pdx * pdx + pdy * pdy < (player.r + 3) * (player.r + 3)) {
            ebullets.splice(m, 1);
            hitPlayer();
          }
        }
      }

      // Бонусы
      for (var d = drops.length - 1; d >= 0; d--) {
        var dr = drops[d];
        dr.t += dt; dr.y += dr.vy * dt;
        if (dr.y > H + 30) { drops.splice(d, 1); continue; }
        var ddx3 = player.x - dr.x, ddy3 = player.y - dr.y;
        if (state === 'playing' && ddx3 * ddx3 + ddy3 * ddy3 < 36 * 36) {
          if (dr.type === 'heart') {
            if (lives < 3) { lives += 1; addPopup('+1 жизнь', dr.x, dr.y - 18, '#FF9AC1'); }
            else { score += 150; addPopup('+150', dr.x, dr.y - 18, '#FF9AC1'); }
            spawnExplosion(dr.x, dr.y, ['#FF5C9A', '#FF9AC1', '#FFFFFF'], 12);
          } else {
            score += 100;
            addPopup('+100', dr.x, dr.y - 18, '#D7FF4F');
            spawnExplosion(dr.x, dr.y, ['#D7FF4F', '#FFFFFF', '#8FE8FF'], 12);
          }
          sfxSafe('power');
          drops.splice(d, 1);
          updateHud();
        }
      }

      // Спавн
      if (enemies.length < 14) {
        spawnTimer -= dt;
        if (spawnTimer <= 0) {
          spawnAsteroid();
          spawnTimer = Math.max(0.36, 0.95 - elapsed * 0.011 - score * 0.00008) * PD.rand(0.8, 1.2);
        }
      }
      ufoTimer -= dt;
      if (ufoTimer <= 0) {
        var hasUfo = enemies.some(function (e2) { return e2.kind === 'ufo'; });
        if (!hasUfo) spawnUfo();
        ufoTimer = PD.rand(7.5, 11) * Math.max(0.58, 1 - elapsed * 0.006);
      }
    }

    /* ---------- Отрисовка ---------- */
    function drawBackground() {
      var bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, '#0C0828'); bg.addColorStop(0.5, '#140D40'); bg.addColorStop(1, '#070514');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

      var rg = ctx.createRadialGradient(W * 0.82, H * 0.22, 8, W * 0.82, H * 0.22, 300);
      rg.addColorStop(0, 'rgba(108,77,255,.38)'); rg.addColorStop(0.55, 'rgba(255,92,154,.1)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);

      var rg2 = ctx.createRadialGradient(W * 0.08, H * 0.88, 8, W * 0.08, H * 0.88, 260);
      rg2.addColorStop(0, 'rgba(75,200,255,.16)'); rg2.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rg2; ctx.fillRect(0, 0, W, H);

      // Далёкая планета
      ctx.save();
      ctx.globalAlpha = 0.85;
      var pg = ctx.createRadialGradient(W * 0.16, H * 0.16, 6, W * 0.16, H * 0.16, 88);
      pg.addColorStop(0, '#7B5CFF'); pg.addColorStop(0.6, '#3A1FBF'); pg.addColorStop(1, '#190D59');
      ctx.fillStyle = pg;
      ctx.beginPath(); ctx.arc(W * 0.16, H * 0.16, 62, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = '#D7FF4F'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.ellipse(W * 0.16, H * 0.16, 92, 22, -0.38, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();

      for (var i = 0; i < stars.length; i++) {
        var s = stars[i];
        var y = ((s.y + bgTime * s.speed) % (H + 20) + (H + 20)) % (H + 20) - 10;
        var a = s.a * (0.6 + 0.4 * Math.sin(bgTime * 2 + s.tw));
        ctx.globalAlpha = a;
        ctx.fillStyle = i % 9 === 0 ? '#D7FF4F' : (i % 7 === 0 ? '#8FE8FF' : '#FFFFFF');
        ctx.beginPath(); ctx.arc(s.x, y, s.r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    function drawShip(x, y, t, alpha) {
      ctx.save();
      ctx.translate(x, y);
      ctx.globalAlpha = alpha;

      // Пламя двигателя
      var fl = 21 + Math.sin(t * 38) * 5;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      var fg = ctx.createLinearGradient(0, 24, 0, 28 + fl);
      fg.addColorStop(0, 'rgba(255,216,77,.95)'); fg.addColorStop(0.45, 'rgba(255,122,61,.8)'); fg.addColorStop(1, 'rgba(255,92,154,0)');
      ctx.fillStyle = fg;
      ctx.beginPath(); ctx.moveTo(-11, 24); ctx.quadraticCurveTo(-12, 25 + fl * 0.65, 0, 27 + fl);
      ctx.quadraticCurveTo(12, 25 + fl * 0.65, 11, 24); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      ctx.beginPath(); ctx.moveTo(-4, 26); ctx.quadraticCurveTo(Math.sin(t * 45) * 2, 38 + Math.sin(t * 45) * 3, 4, 26); ctx.closePath(); ctx.fill();
      ctx.restore();

      // Крылья
      ctx.fillStyle = '#6C4DFF'; ctx.strokeStyle = '#AA96FF'; ctx.lineWidth = 2; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(-17, 9); ctx.lineTo(-35, 24); ctx.lineTo(-31, 35); ctx.lineTo(-14, 25); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(17, 9); ctx.lineTo(35, 24); ctx.lineTo(31, 35); ctx.lineTo(14, 25); ctx.closePath(); ctx.fill(); ctx.stroke();

      // Корпус
      ctx.save();
      ctx.shadowColor = '#D7FF4F'; ctx.shadowBlur = 20;
      var hg = ctx.createLinearGradient(0, -24, 0, 38);
      hg.addColorStop(0, '#FFFEF8'); hg.addColorStop(1, '#D9CEFF');
      ctx.fillStyle = hg;
      ctx.beginPath(); ctx.ellipse(0, 7, 22, 30, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      ctx.fillStyle = 'rgba(215,255,79,.9)';
      ctx.beginPath(); ctx.ellipse(0, 28, 7, 7.5, 0, 0, Math.PI * 2); ctx.fill();

      // Шлем
      ctx.fillStyle = 'rgba(139,232,255,.26)'; ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, -3, 21, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      // Уши кота
      ctx.fillStyle = '#FF9A3D'; ctx.strokeStyle = '#FF9A3D'; ctx.lineWidth = 4; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(-14, -10); ctx.lineTo(-15, -24); ctx.lineTo(-2, -15); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(14, -10); ctx.lineTo(15, -24); ctx.lineTo(2, -15); ctx.closePath(); ctx.fill(); ctx.stroke();

      // Голова
      ctx.fillStyle = '#FF9A3D';
      ctx.beginPath(); ctx.ellipse(0, 0, 14, 12, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#1A1335';
      ctx.beginPath(); ctx.ellipse(-5.5, 0, 2.4, 3.2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(5.5, 0, 2.4, 3.2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath(); ctx.arc(-6, -1, 1, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(5, -1, 1, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#FF4D7E';
      ctx.beginPath(); ctx.moveTo(-1.8, 4); ctx.lineTo(1.8, 4); ctx.lineTo(0, 6.2); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(0, -3, 16, -2.45, -1.6); ctx.stroke();
      ctx.restore();
    }

    function drawAsteroid(e) {
      ctx.save();
      ctx.translate(e.x, e.y); ctx.rotate(e.rot);
      ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 7;
      var g = ctx.createRadialGradient(-e.r * 0.3, -e.r * 0.35, 2, 0, 0, e.r * 1.15);
      if (e.flash > 0) { g.addColorStop(0, '#FFFFFF'); g.addColorStop(1, '#FFD84D'); }
      else { g.addColorStop(0, '#A69BE0'); g.addColorStop(0.55, '#665C9F'); g.addColorStop(1, '#3B3469'); }
      ctx.fillStyle = g;
      ctx.beginPath();
      for (var i = 0; i < e.shape.length; i++) {
        var a = i / e.shape.length * Math.PI * 2;
        var rr = e.r * e.shape[i];
        var px = Math.cos(a) * rr, py = Math.sin(a) * rr;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.fill();
      ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
      ctx.strokeStyle = e.flash > 0 ? '#FFFFFF' : 'rgba(200,192,255,.55)'; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = 'rgba(40,32,86,.55)';
      for (var c = 0; c < e.craters.length; c++) {
        var cr = e.craters[c];
        ctx.beginPath(); ctx.arc(cr.x * e.r, cr.y * e.r, cr.r * e.r, 0, Math.PI * 2); ctx.fill();
      }
      if (e.maxHp > 1 && e.hp === 1) {
        ctx.strokeStyle = 'rgba(255,216,77,.55)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(-e.r * 0.35, -e.r * 0.2); ctx.lineTo(-e.r * 0.05, 0); ctx.lineTo(-e.r * 0.25, e.r * 0.3); ctx.stroke();
      }
      ctx.restore();
    }

    function drawUfo(e) {
      ctx.save();
      ctx.translate(e.x, e.y); ctx.rotate(e.rot);
      // луч
      var beam = ctx.createLinearGradient(0, 6, 0, 86);
      beam.addColorStop(0, 'rgba(215,255,79,.28)'); beam.addColorStop(1, 'rgba(215,255,79,0)');
      ctx.fillStyle = beam;
      ctx.beginPath(); ctx.moveTo(-15, 8); ctx.lineTo(15, 8); ctx.lineTo(38, 86); ctx.lineTo(-38, 86); ctx.closePath(); ctx.fill();
      // купол
      ctx.save();
      ctx.shadowColor = '#8FE8FF'; ctx.shadowBlur = 14;
      var dg = ctx.createLinearGradient(0, -26, 0, 4);
      dg.addColorStop(0, '#D5F9FF'); dg.addColorStop(1, '#4FC9F5');
      ctx.fillStyle = e.flash > 0 ? '#FFFFFF' : dg;
      ctx.beginPath(); ctx.moveTo(-17, 2); ctx.quadraticCurveTo(0, -34, 17, 2); ctx.closePath(); ctx.fill();
      ctx.restore();
      // корпус
      ctx.save();
      ctx.shadowColor = '#D7FF4F'; ctx.shadowBlur = 16;
      var bg = ctx.createLinearGradient(0, -4, 0, 14);
      bg.addColorStop(0, '#ECFF8E'); bg.addColorStop(1, '#86D42A');
      ctx.fillStyle = bg;
      ctx.beginPath(); ctx.ellipse(0, 2, 29, 11, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      ctx.strokeStyle = 'rgba(18,18,24,.55)'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-23, 5); ctx.quadraticCurveTo(0, 15, 23, 5); ctx.stroke();
      var lights = ['#6C4DFF', '#FF5C9A', '#FFFFFF', '#6C4DFF'];
      for (var i = 0; i < 4; i++) {
        ctx.fillStyle = lights[i];
        ctx.beginPath(); ctx.arc(-15 + i * 10, 8 + Math.sin(i) * 1.2, 2.7, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = '#D7FF4F';
      ctx.beginPath(); ctx.arc(0, -27, 3.4, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    function drawDrop(d) {
      ctx.save();
      ctx.translate(d.x, d.y);
      var pulse = 1 + Math.sin(d.t * 6) * 0.08;
      ctx.scale(pulse, pulse);
      ctx.shadowColor = d.type === 'heart' ? '#FF5C9A' : '#D7FF4F';
      ctx.shadowBlur = 20;
      var g = ctx.createRadialGradient(-4, -5, 1, 0, 0, 16);
      if (d.type === 'heart') { g.addColorStop(0, '#FFD0E0'); g.addColorStop(1, '#FF4D8D'); }
      else { g.addColorStop(0, '#F6FFB8'); g.addColorStop(1, '#B6E62E'); }
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(0, 0, 15, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = d.type === 'heart' ? '#FFFFFF' : '#1B2A08';
      ctx.font = '800 16px Manrope, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(d.type === 'heart' ? '♥' : '★', 0, 1.5);
      ctx.restore();
    }

    function draw() {
      ctx.save();
      if (shake > 0.2) ctx.translate(PD.rand(-shake, shake) * 0.55, PD.rand(-shake, shake) * 0.55);
      drawBackground();

      // Пули игрока
      for (var i = 0; i < bullets.length; i++) {
        var b = bullets[i];
        ctx.save();
        ctx.shadowColor = '#D7FF4F'; ctx.shadowBlur = 14;
        ctx.fillStyle = '#E8FF8A';
        PD.roundRect(ctx, b.x - 2.6, b.y - 9, 5.2, 18, 2.6); ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        PD.roundRect(ctx, b.x - 1, b.y - 7, 2, 9, 1); ctx.fill();
        ctx.restore();
      }

      // Враги
      for (var j = 0; j < enemies.length; j++) {
        var e = enemies[j];
        if (e.kind === 'ufo') drawUfo(e); else drawAsteroid(e);
      }

      // Вражеские пули
      for (var k = 0; k < ebullets.length; k++) {
        var eb = ebullets[k];
        ctx.save();
        ctx.shadowColor = '#FF5C9A'; ctx.shadowBlur = 14;
        ctx.fillStyle = '#FF6B9E';
        ctx.beginPath(); ctx.arc(eb.x, eb.y, 5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#FFF2F7';
        ctx.beginPath(); ctx.arc(eb.x - 1.2, eb.y - 1.5, 1.8, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }

      // Бонусы
      for (var d = 0; d < drops.length; d++) drawDrop(drops[d]);

      // Корабль
      if (state !== 'over' || lives > 0) {
        var alpha = 1;
        if (player.invuln > 0 && state === 'playing') alpha = Math.floor(bgTime * 16) % 2 === 0 ? 0.35 : 1;
        if (state === 'ready') alpha = 1;
        if (state !== 'over' || lives > 0) drawShip(player.x, player.y, bgTime, alpha);
      }

      // Частицы
      PD.drawParticles(ctx, particles);

      // Всплывающие очки
      ctx.save();
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (var p = 0; p < popups.length; p++) {
        var po = popups[p];
        ctx.globalAlpha = Math.min(1, po.life / po.maxLife * 1.6);
        ctx.font = '800 15px Manrope, sans-serif';
        ctx.fillStyle = 'rgba(0,0,0,.45)';
        ctx.fillText(po.text, po.x + 1.5, po.y + 2);
        ctx.fillStyle = po.color;
        ctx.fillText(po.text, po.x, po.y);
      }
      ctx.restore();

      // Виньетка
      var vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.32, W / 2, H / 2, H * 0.72);
      vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.4)');
      ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    function frame(ts) {
      if (!alive) return;
      raf = requestAnimationFrame(frame);
      var dt = (ts - lastTs) / 1000;
      lastTs = ts;
      if (!isFinite(dt) || dt < 0) dt = 0;
      dt = Math.min(dt, 0.033);
      if (state === 'playing' && !paused) {
        update(dt);
      } else {
        bgTime += dt;
        updatePopups(dt);
        PD.updateParticles(particles, dt);
        shake = Math.max(0, shake - dt * 38);
      }
      draw();
    }

    /* ---------- Ввод ---------- */
    function setPointer(e) {
      if (state !== 'playing' || paused) return;
      var p = PD.pointerPos(canvas, e, W, H);
      pointerActive = true;
      pointerX = PD.clamp(p.x, 28, W - 28);
      pointerY = PD.clamp(p.y, H * 0.45, H - 46);
    }
    on(canvas, 'pointermove', setPointer);
    on(canvas, 'pointerdown', function (e) { if (e.pointerType !== 'mouse' || e.button === 0) setPointer(e); });

    function onKeyDown(e) {
      if (PD.isTypingTarget(e.target)) return;
      var c = e.code;
      if (c === 'KeyP') {
        if (state === 'playing') { e.preventDefault(); togglePause(); }
        return;
      }
      if (state !== 'playing' || paused) return;
      var handled = true;
      if (c === 'ArrowLeft' || c === 'KeyA') { keys.left = true; pointerActive = false; }
      else if (c === 'ArrowRight' || c === 'KeyD') { keys.right = true; pointerActive = false; }
      else if (c === 'ArrowUp' || c === 'KeyW') { keys.up = true; pointerActive = false; }
      else if (c === 'ArrowDown' || c === 'KeyS') { keys.down = true; pointerActive = false; }
      else handled = false;
      if (handled) e.preventDefault();
    }
    function onKeyUp(e) {
      var c = e.code;
      if (c === 'ArrowLeft' || c === 'KeyA') keys.left = false;
      else if (c === 'ArrowRight' || c === 'KeyD') keys.right = false;
      else if (c === 'ArrowUp' || c === 'KeyW') keys.up = false;
      else if (c === 'ArrowDown' || c === 'KeyS') keys.down = false;
    }
    function clearKeys() { keys.left = keys.right = keys.up = keys.down = false; }
    on(window, 'keydown', onKeyDown);
    on(window, 'keyup', onKeyUp);
    on(window, 'blur', clearKeys);
    on(pauseBtn, 'click', togglePause);
    on(document, 'visibilitychange', function () {
      if (document.hidden && state === 'playing' && !paused) togglePause();
    });

    PD.showStart(root, {
      icon: '🐱', kicker: 'Игра недели', title: 'Космо-Кот спешит на помощь',
      text: 'Управляй звездолётом, уворачивайся от астероидов и сбивай пришельцев. Корабль стреляет сам!',
      controls: ['Мышь / палец', '← →', 'P — пауза'], button: 'В бой!',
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
