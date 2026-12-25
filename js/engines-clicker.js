/* =========================================================
   Клик-мастер — 30 секунд на рекорд
   ========================================================= */
(function () {
  'use strict';
  var PD = window.PD;
  window.PleidomEngines = window.PleidomEngines || {};

  window.PleidomEngines['click-master'] = function (mount, api) {
    var DURATION = 30;

    mount.innerHTML =
      '<div class="game-root game-root--clicker">' +
        '<div class="game-hud clicker-hud">' +
          '<div class="hud-chip hud-chip--lime"><span>Счёт</span><strong id="clScore">0</strong></div>' +
          '<div class="hud-chip"><span>Время</span><strong id="clTime">30.0</strong></div>' +
          '<div class="hud-chip hud-chip--pink"><span>Множитель</span><strong id="clMult">×1</strong></div>' +
          '<div class="hud-chip"><span>Рекорд</span><strong id="clBest">' + PD.fmt(api.getBest()) + '</strong></div>' +
        '</div>' +
        '<div class="clicker-progress" aria-hidden="true"><span id="clBar"></span></div>' +
        '<div class="clicker-field" id="clField" aria-label="Игровое поле: нажимай на мишени"></div>' +
        '<div class="game-hint game-hint--dark">' +
          '<span><b>Клик</b> или касание по мишени</span>' +
          '<span>Серия из 4 попаданий повышает множитель до <b>×5</b></span>' +
          '<span>Пустой клик сбрасывает серию</span>' +
        '</div>' +
      '</div>';

    var root = mount.querySelector('.game-root');
    var field = root.querySelector('#clField');
    var scoreEl = root.querySelector('#clScore');
    var timeEl = root.querySelector('#clTime');
    var multEl = root.querySelector('#clMult');
    var bestEl = root.querySelector('#clBest');
    var barEl = root.querySelector('#clBar');

    var alive = true, raf = 0, lastTs = performance.now(), cleanups = [], spawnTimer = null;
    var state = 'ready', paused = false;
    var score = 0, combo = 0, bestCombo = 0, hits = 0, misses = 0, timeLeft = DURATION, elapsed = 0;
    var targetEl = null, target = null;

    function on(targetNode, type, fn, opts) {
      targetNode.addEventListener(type, fn, opts);
      cleanups.push(function () { targetNode.removeEventListener(type, fn, opts); });
    }

    function multiplier() { return 1 + Math.min(4, Math.floor(combo / 4)); }

    function updateHud() {
      scoreEl.textContent = PD.fmt(score);
      multEl.textContent = '×' + multiplier();
      bestEl.textContent = PD.fmt(Math.max(api.getBest(), score));
    }

    function clearField() {
      field.innerHTML = '';
      targetEl = null; target = null;
      if (spawnTimer) { clearTimeout(spawnTimer); spawnTimer = null; }
    }

    function reset() {
      clearField();
      score = 0; combo = 0; bestCombo = 0; hits = 0; misses = 0; elapsed = 0; timeLeft = DURATION;
      barEl.style.transform = 'scaleX(1)';
      timeEl.textContent = '30.0';
      updateHud();
    }

    function startGame() {
      PD.hideScreen(root);
      reset();
      state = 'playing'; paused = false;
      lastTs = performance.now();
      api.sfx('start');
      spawnTarget();
    }

    function spawnTarget() {
      if (state !== 'playing') return;
      spawnTimer = null;
      if (targetEl) return;
      var progress = PD.clamp(elapsed / DURATION, 0, 1);
      var baseSize = PD.lerp(82, 46, progress) + PD.rand(-4, 4);
      var maxLife = PD.lerp(1.75, 1.0, progress);
      var el = document.createElement('button');
      el.type = 'button';
      el.className = 'clicker-target';
      el.setAttribute('aria-label', 'Мишень');
      el.style.left = PD.rand(11, 89) + '%';
      el.style.top = PD.rand(15, 85) + '%';
      el.style.setProperty('--size', baseSize + 'px');
      field.appendChild(el);
      targetEl = el;
      target = { el: el, life: maxLife, maxLife: maxLife, startSize: baseSize, size: baseSize };
    }

    function addFx(html, cls, x, y, parent) {
      var d = document.createElement('div');
      d.className = cls;
      d.style.left = x + 'px'; d.style.top = y + 'px';
      if (html) d.textContent = html;
      (parent || field).appendChild(d);
      setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 700);
    }

    function hitTarget(x, y) {
      if (state !== 'playing' || paused || !target || !targetEl) return;
      var el = targetEl, t = target;
      var cx = el.offsetLeft, cy = el.offsetTop;
      combo += 1; hits += 1;
      if (combo > bestCombo) bestCombo = combo;
      var mult = multiplier();
      var gain = 10 * mult;
      score += gain;
      el.classList.add('is-hit');
      targetEl = null; target = null;
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 260);
      addFx('+' + gain, 'clicker-pop', cx, cy);
      addFx('', 'clicker-ripple', x, y);
      api.sfx(mult >= 3 ? 'power' : 'point');
      updateHud();
      spawnTimer = setTimeout(spawnTarget, 55);
    }

    function missAt(x, y, label) {
      if (state !== 'playing' || paused) return;
      if (combo > 0) {
        combo = 0; updateHud();
        addFx(label || 'Серия сброшена', 'clicker-pop clicker-pop--miss', PD.clamp(x, 70, Math.max(70, field.clientWidth - 70)), y);
        api.sfx('loseSoft');
      } else {
        addFx('', 'clicker-ripple clicker-ripple--miss', x, y);
        api.sfx('click');
      }
      misses += 1;
    }

    function expireTarget() {
      if (!target || !targetEl) return;
      var el = targetEl;
      var cx = el.offsetLeft, cy = el.offsetTop;
      el.remove();
      targetEl = null; target = null;
      combo = 0; misses += 1;
      addFx('Упустил!', 'clicker-pop clicker-pop--miss', PD.clamp(cx, 70, Math.max(70, field.clientWidth - 70)), cy);
      updateHud();
      api.sfx('loseSoft');
      spawnTimer = setTimeout(spawnTarget, 180);
    }

    function finish() {
      if (state === 'over') return;
      state = 'over'; paused = false;
      clearField();
      timeLeft = 0; barEl.style.transform = 'scaleX(0)'; timeEl.textContent = '0.0';
      var coins = score > 0 ? Math.min(100, 4 + Math.floor(score / 60)) : 0;
      var res = api.endGame(score, coins);
      updateHud();
      var title = res.isRecord ? 'Новый рекорд реакции!' : (score >= 1200 ? 'Снайпер кликов!' : (score >= 600 ? 'Отличная реакция!' : 'Разминка для пальцев'));
      api.sfx(res.isRecord ? 'win' : 'lose');
      PD.showEnd(root, {
        icon: '🎯', kicker: 'Время вышло!',
        title: title,
        text: 'Попаданий: ' + hits + ' · промахов: ' + misses + ' · лучшая серия: ' + bestCombo + '. Не сбрасывай серию — множитель растёт до ×5!',
        score: score, scoreLabel: 'Набрано очков', best: res.best, isRecord: res.isRecord, coins: coins,
        restartLabel: 'Ещё 30 секунд'
      }, { onRestart: startGame, onClose: api.closeGame });
    }

    function update(dt) {
      if (state !== 'playing' || paused) return;
      elapsed += dt;
      timeLeft = Math.max(0, DURATION - elapsed);
      timeEl.textContent = timeLeft.toFixed(1);
      barEl.style.transform = 'scaleX(' + (timeLeft / DURATION) + ')';
      if (target && targetEl) {
        target.life -= dt;
        if (target.life <= 0) {
          expireTarget();
        } else {
          var frac = target.life / target.maxLife;
          var size = target.startSize * (0.58 + 0.42 * frac);
          target.size = size;
          targetEl.style.setProperty('--size', size.toFixed(1) + 'px');
        }
      }
      if (timeLeft <= 0) finish();
    }

    function frame(ts) {
      if (!alive) return;
      raf = requestAnimationFrame(frame);
      var dt = (ts - lastTs) / 1000; lastTs = ts;
      if (!isFinite(dt) || dt < 0) dt = 0;
      dt = Math.min(dt, 0.05);
      update(dt);
    }

    on(field, 'pointerdown', function (e) {
      if (state !== 'playing' || paused) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      var rect = field.getBoundingClientRect();
      var x = e.clientX - rect.left, y = e.clientY - rect.top;
      var hit = e.target.closest ? e.target.closest('.clicker-target') : null;
      if (hit && hit === targetEl) {
        e.preventDefault();
        hitTarget(x, y);
      } else if (!hit) {
        e.preventDefault();
        missAt(x, y);
      }
    });
    on(field, 'contextmenu', function (e) { e.preventDefault(); });

    on(document, 'visibilitychange', function () {
      if (state !== 'playing') return;
      if (document.hidden) {
        paused = true;
      } else if (paused) {
        paused = false; lastTs = performance.now();
      }
    });

    reset();
    PD.showStart(root, {
      icon: '🎯', kicker: '30 секунд на рекорд', title: 'Успей накликать максимум',
      text: 'Нажимай на мишени, пока они не исчезли. Каждые 4 попадания подряд повышают множитель — от ×1 до ×5. Пустой клик или потерянная мишень сбрасывают серию!',
      controls: ['Клик / касание', '30 секунд', 'Серия без промахов'], button: 'Старт!',
      onStart: startGame
    });
    raf = requestAnimationFrame(frame);

    return {
      destroy: function () {
        alive = false;
        cancelAnimationFrame(raf);
        if (spawnTimer) clearTimeout(spawnTimer);
        cleanups.forEach(function (fn) { try { fn(); } catch (e) {} });
      }
    };
  };
})();
