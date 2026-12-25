/* =========================================================
   NEKO GAME — общие помощники игровых движков
   ========================================================= */
(function () {
  'use strict';

  var engines = {};

  function fmt(n) {
    n = Math.round(Number(n) || 0);
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0');
  }

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function randInt(a, b) { return Math.floor(rand(a, b + 1)); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

  function setupCanvas(canvas, bw, bh) {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(bw * dpr);
    canvas.height = Math.round(bh * dpr);
    var ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return ctx;
  }

  function fitCanvas(canvas, wrap, bw, bh) {
    var rect = wrap.getBoundingClientRect();
    if (rect.width < 20 || rect.height < 20) return;
    var scale = Math.min(rect.width / bw, rect.height / bh);
    canvas.style.width = Math.floor(bw * scale) + 'px';
    canvas.style.height = Math.floor(bh * scale) + 'px';
  }

  /* Подгоняет canvas под контейнер и следит за изменением размера */
  function bindCanvasSize(canvas, wrap, bw, bh) {
    fitCanvas(canvas, wrap, bw, bh);
    var ro = null;
    if (window.ResizeObserver) {
      ro = new ResizeObserver(function () { fitCanvas(canvas, wrap, bw, bh); });
      ro.observe(wrap);
    }
    var onResize = function () { fitCanvas(canvas, wrap, bw, bh); };
    window.addEventListener('resize', onResize);
    // Подстраховка на случай, если контейнер появился с задержкой
    var t1 = setTimeout(onResize, 60);
    var t2 = setTimeout(onResize, 280);
    return function cleanup() {
      if (ro) ro.disconnect();
      window.removeEventListener('resize', onResize);
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }

  function roundRect(ctx, x, y, w, h, r) {
    var rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }

  function formatTime(sec) {
    sec = Math.max(0, Math.round(sec));
    var m = Math.floor(sec / 60);
    var s = sec % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  function pointerPos(canvas, ev, bw, bh) {
    var r = canvas.getBoundingClientRect();
    return {
      x: (ev.clientX - r.left) / r.width * bw,
      y: (ev.clientY - r.top) / r.height * bh
    };
  }

  /* Свайпы для мыши/тача */
  function bindSwipe(el, cb, threshold) {
    threshold = threshold || 24;
    var sx = 0, sy = 0, active = false, pid = null;
    function down(e) {
      if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
      active = true; pid = e.pointerId; sx = e.clientX; sy = e.clientY;
    }
    function up(e) {
      if (!active || e.pointerId !== pid) return;
      active = false;
      var dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.abs(dx) < threshold && Math.abs(dy) < threshold) return;
      if (Math.abs(dx) > Math.abs(dy)) cb(dx > 0 ? 'right' : 'left');
      else cb(dy > 0 ? 'down' : 'up');
    }
    function cancel() { active = false; }
    el.addEventListener('pointerdown', down);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    return function () {
      el.removeEventListener('pointerdown', down);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
    };
  }

  /* --- Оверлеи внутри игры --- */
  function screenEl(root) {
    var s = root.querySelector(':scope > .game-screen');
    if (!s) {
      s = document.createElement('div');
      s.className = 'game-screen';
      root.appendChild(s);
    }
    return s;
  }

  function hideScreen(root) {
    var s = root.querySelector(':scope > .game-screen');
    if (s) s.remove();
  }

  function bindActions(screen, handlers) {
    screen.querySelectorAll('[data-action]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var fn = handlers[btn.getAttribute('data-action')];
        if (fn) fn(btn);
      });
    });
  }

  function showStart(root, opts) {
    var s = screenEl(root);
    var keys = (opts.controls || []).map(function (k) { return '<span class="gs-key">' + k + '</span>'; }).join('');
    s.innerHTML =
      '<div class="game-screen__card" role="document">' +
        '<div class="game-screen__icon" aria-hidden="true">' + (opts.icon || '🎮') + '</div>' +
        '<span class="game-screen__kicker">' + (opts.kicker || 'Готов к старту?') + '</span>' +
        '<h3>' + opts.title + '</h3>' +
        '<p>' + opts.text + '</p>' +
        (keys ? '<div class="gs-controls">' + keys + '</div>' : '') +
        '<div class="gs-actions"><button type="button" class="btn btn--dark" data-action="start">' + (opts.button || 'Играть') + '</button></div>' +
      '</div>';
    bindActions(s, { start: function () { hideScreen(root); opts.onStart(); } });
    var btn = s.querySelector('[data-action="start"]');
    if (btn) btn.focus({ preventScroll: true });
    return s;
  }

  function showEnd(root, opts, handlers) {
    var s = screenEl(root);
    var badges = '';
    if (opts.isRecord) badges += '<span class="gs-badge gs-badge--record">🏆 Новый рекорд!</span>';
    else badges += '<span class="gs-badge">Рекорд: ' + fmt(opts.best) + '</span>';
    if (opts.coins > 0) badges += '<span class="gs-badge gs-badge--coins"><span class="coin" aria-hidden="true">✦</span> +' + fmt(opts.coins) + ' монет</span>';
    s.innerHTML =
      '<div class="game-screen__card" role="document">' +
        '<div class="game-screen__icon" aria-hidden="true">' + (opts.icon || '🎮') + '</div>' +
        '<span class="game-screen__kicker">' + (opts.kicker || 'Игра окончена') + '</span>' +
        '<h3>' + opts.title + '</h3>' +
        '<p>' + opts.text + '</p>' +
        '<div class="gs-score"><span>' + (opts.scoreLabel || 'Твой счёт') + '</span><strong>' + fmt(opts.score) + '</strong></div>' +
        '<div class="gs-badges">' + badges + '</div>' +
        '<div class="gs-actions">' +
          '<button type="button" class="btn btn--dark" data-action="restart">' + (opts.restartLabel || 'Играть ещё') + '</button>' +
          '<button type="button" class="btn btn--soft" data-action="close">К другим играм</button>' +
        '</div>' +
      '</div>';
    bindActions(s, {
      restart: function () { hideScreen(root); if (handlers && handlers.onRestart) handlers.onRestart(); },
      close: function () { if (handlers && handlers.onClose) handlers.onClose(); }
    });
    var btn = s.querySelector('[data-action="restart"]');
    if (btn) btn.focus({ preventScroll: true });
    return s;
  }

  function showPause(root, opts) {
    var s = screenEl(root);
    s.innerHTML =
      '<div class="game-screen__card" role="document">' +
        '<div class="game-screen__icon" aria-hidden="true">⏸️</div>' +
        '<span class="game-screen__kicker">Перерыв</span>' +
        '<h3>Пауза</h3>' +
        '<p>' + (opts.text || 'Переведи дыхание — игра никуда не убежит.') + '</p>' +
        '<div class="gs-actions" style="margin-top:18px">' +
          '<button type="button" class="btn btn--dark" data-action="resume">Продолжить</button>' +
          '<button type="button" class="btn btn--soft" data-action="restart">Заново</button>' +
        '</div>' +
      '</div>';
    bindActions(s, {
      resume: function () { hideScreen(root); if (opts.onResume) opts.onResume(); },
      restart: function () { hideScreen(root); if (opts.onRestart) opts.onRestart(); }
    });
    var btn = s.querySelector('[data-action="resume"]');
    if (btn) btn.focus({ preventScroll: true });
    return s;
  }

  /* Безопасная проверка клавиш: не реагируем, если фокус в поле ввода */
  function isTypingTarget(target) {
    if (!target) return false;
    var tag = target.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
  }

  /* Частицы для canvas-игр */
  function spawnParticles(list, x, y, opts) {
    opts = opts || {};
    var count = opts.count || 10;
    for (var i = 0; i < count; i++) {
      var a = rand(0, Math.PI * 2);
      var sp = rand(opts.speedMin || 40, opts.speedMax || 180);
      list.push({
        x: x, y: y,
        vx: Math.cos(a) * sp + (opts.vx || 0),
        vy: Math.sin(a) * sp + (opts.vy || 0),
        life: rand((opts.lifeMin || .35), (opts.lifeMax || .8)),
        maxLife: 1,
        size: rand(opts.sizeMin || 2, opts.sizeMax || 5),
        color: opts.color || '#D7FF4F',
        gravity: opts.gravity || 0
      });
    }
    // normalize maxLife
    for (var j = list.length - count; j < list.length; j++) list[j].maxLife = list[j].life;
  }

  function updateParticles(list, dt) {
    for (var i = list.length - 1; i >= 0; i--) {
      var p = list[i];
      p.life -= dt;
      if (p.life <= 0) { list.splice(i, 1); continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.gravity * dt;
      p.vx *= (1 - 1.8 * dt);
      p.vy *= (1 - 1.8 * dt);
    }
  }

  function drawParticles(ctx, list) {
    for (var i = 0; i < list.length; i++) {
      var p = list[i];
      var a = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.4 + 0.6 * a), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  window.PD = {
    fmt: fmt, clamp: clamp, lerp: lerp, rand: rand, randInt: randInt, pick: pick,
    setupCanvas: setupCanvas, fitCanvas: fitCanvas, bindCanvasSize: bindCanvasSize,
    roundRect: roundRect, formatTime: formatTime, pointerPos: pointerPos, bindSwipe: bindSwipe,
    showStart: showStart, showEnd: showEnd, showPause: showPause, hideScreen: hideScreen,
    isTypingTarget: isTypingTarget, spawnParticles: spawnParticles, updateParticles: updateParticles, drawParticles: drawParticles
  };
  window.PleidomEngines = engines;
})();
