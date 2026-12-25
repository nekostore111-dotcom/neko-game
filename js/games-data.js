/* =========================================================
   NEKO GAME — данные каталога, обложки и рейтинги
   ========================================================= */
(function () {
  'use strict';

  var catSvg = [
    '<svg viewBox="0 0 140 140" fill="none" xmlns="http://www.w3.org/2000/svg">',
    '<circle cx="70" cy="70" r="62" fill="#8FDFFF" fill-opacity=".24" stroke="#fff" stroke-width="5"/>',
    '<circle cx="70" cy="70" r="55" stroke="#fff" stroke-opacity=".2" stroke-width="2"/>',
    '<path d="M38 60 L42 22 L65 45 Z" fill="#FF9A3D" stroke="#FF9A3D" stroke-width="7" stroke-linejoin="round"/>',
    '<path d="M102 60 L98 22 L75 45 Z" fill="#FF9A3D" stroke="#FF9A3D" stroke-width="7" stroke-linejoin="round"/>',
    '<path d="M45 47 L47 32 L58 44 Z" fill="#FFC4AE"/>',
    '<path d="M95 47 L93 32 L82 44 Z" fill="#FFC4AE"/>',
    '<ellipse cx="70" cy="76" rx="43" ry="36" fill="#FF9A3D"/>',
    '<path d="M62 48V57M70 46V57M78 48V57" stroke="#E8762C" stroke-width="4" stroke-linecap="round"/>',
    '<ellipse cx="54" cy="77" rx="7.5" ry="10" fill="#1A1335"/>',
    '<ellipse cx="86" cy="77" rx="7.5" ry="10" fill="#1A1335"/>',
    '<circle cx="52" cy="73" r="2.7" fill="#fff"/><circle cx="84" cy="73" r="2.7" fill="#fff"/>',
    '<ellipse cx="39" cy="89" rx="6.5" ry="3.8" fill="#FF5C7A" fill-opacity=".5"/>',
    '<ellipse cx="101" cy="89" rx="6.5" ry="3.8" fill="#FF5C7A" fill-opacity=".5"/>',
    '<path d="M65 86 H75 L70 92 Z" fill="#FF4D7E" stroke="#FF4D7E" stroke-width="2" stroke-linejoin="round"/>',
    '<path d="M70 92 C70 98 64 99 61 98 M70 92 C70 98 76 99 79 98" stroke="#5B2A1E" stroke-width="2.6" stroke-linecap="round"/>',
    '<path d="M34 83 L19 79 M34 90 L18 92 M106 83 L121 79 M106 90 L122 92" stroke="#FFF3D6" stroke-width="2.2" stroke-linecap="round" stroke-opacity=".9"/>',
    '<path d="M30 56 A48 48 0 0 1 61 24" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-opacity=".8"/>',
    '<circle cx="103" cy="35" r="4" fill="#fff" fill-opacity=".55"/>',
    '</svg>'
  ].join('');

  var cursorSvg = [
    '<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg">',
    '<path d="M10 6 L52 28 L33 34 L24 54 Z" fill="#121218" stroke="#fff" stroke-width="4.5" stroke-linejoin="round"/>',
    '</svg>'
  ].join('');

  function build2048() {
    var vals = [2, 4, 8, 16, 32, 64, 128, 256, 512];
    return '<div class="cover-art cover-2048">' +
      '<span class="a2048-watermark">2048</span>' +
      '<span class="a2048-spark a2048-spark--1">✦</span>' +
      '<span class="a2048-spark a2048-spark--2">✦</span>' +
      '<div class="a2048-board">' +
      vals.map(function (v) { return '<span class="a2048-tile c' + v + '">' + v + '</span>'; }).join('') +
      '</div></div>';
  }

  function buildSnake() {
    var pts = [
      [72, 37, 'as-head'], [60.5, 37, ''], [49, 37, ''], [49, 52.5, ''],
      [37.5, 52.5, ''], [26, 52.5, ''], [26, 68, ''], [14.5, 68, '']
    ];
    return '<div class="cover-art cover-snake">' +
      '<span class="as-glow"></span><span class="as-word">SNAKE</span>' +
      '<div class="as-snake">' +
      pts.map(function (p) {
        if (p[2] === 'as-head') {
          return '<span class="as-seg as-head" style="--x:' + p[0] + '%;--y:' + p[1] + '%"><i></i><b></b></span>';
        }
        return '<span class="as-seg" style="--x:' + p[0] + '%;--y:' + p[1] + '%"></span>';
      }).join('') +
      '</div>' +
      '<span class="as-apple"></span>' +
      '<span class="as-spark as-spark--1">✦</span><span class="as-spark as-spark--2">✦</span>' +
      '</div>';
  }

  function buildMines() {
    var cells = [
      'is-open n1|1', '|', '|', 'is-open|',
      'is-open n2|2', 'is-open n1|1', 'is-flag|🚩', 'is-open n1|1',
      '|', 'is-open n1|1', 'is-open n1|1', 'is-open n2|2',
      'is-open|', 'is-open n2|2', 'is-mine|💣', 'is-open n1|1'
    ];
    return '<div class="cover-art cover-mines">' +
      '<span class="am-spark am-spark--1">✦</span><span class="am-spark am-spark--2">✦</span>' +
      '<div class="am-grid">' +
      cells.map(function (c) {
        var parts = c.split('|');
        return '<span class="am-cell ' + parts[0] + '">' + (parts[1] || '') + '</span>';
      }).join('') +
      '</div></div>';
  }

  function buildTetris() {
    var rows = [
      '..........',
      '....t.....',
      '...ttt....',
      '..........',
      '......ss..',
      'lll...ss..',
      'lll.oo..zz',
      'iii.oojjzz'
    ];
    var html = '';
    rows.forEach(function (row) {
      for (var i = 0; i < row.length; i++) {
        var ch = row[i];
        if (ch === '.') html += '<span class="at-block is-empty"></span>';
        else html += '<span class="at-block bt-' + ch + (ch === 't' ? ' is-fall' : '') + '"></span>';
      }
    });
    return '<div class="cover-art cover-tetris">' +
      '<span class="at-glow"></span>' +
      '<span class="at-spark at-spark--1">✦</span><span class="at-spark at-spark--2">✦</span>' +
      '<div class="at-board">' + html + '</div></div>';
  }

  function buildPong() {
    return '<div class="cover-art cover-pong">' +
      '<span class="ap-spark ap-spark--1">✦</span><span class="ap-spark ap-spark--2">✦</span>' +
      '<div class="ap-court">' +
      '<span class="ap-num ap-num--l">3</span><span class="ap-num ap-num--r">5</span>' +
      '<span class="ap-paddle ap-paddle--l"></span><span class="ap-paddle ap-paddle--r"></span>' +
      '</div>' +
      '<span class="ap-trail ap-trail--3"></span><span class="ap-trail ap-trail--2"></span><span class="ap-trail ap-trail--1"></span>' +
      '<span class="ap-ball"></span>' +
      '</div>';
  }

  function buildMemory() {
    var cards = [
      ['front', '🍒'], ['back', '✦'], ['front', '🍋'],
      ['back', '✦'], ['front', '🍇'], ['front', '🍉']
    ];
    return '<div class="cover-art cover-memory">' +
      '<div class="am-glow"></div>' +
      '<span class="am-spark am-spark--1">✦</span><span class="am-spark am-spark--2">✦</span>' +
      '<div class="am-cards">' +
      cards.map(function (c, i) {
        return '<span class="mem-mini ' + (c[0] === 'back' ? 'is-back' : '') + (i === 5 ? ' is-float' : '') + '">' + c[1] + '</span>';
      }).join('') +
      '</div></div>';
  }

  function buildFruit() {
    return '<div class="cover-art cover-fruit">' +
      '<span class="af-sun"></span>' +
      '<span class="af-cloud af-cloud--1"></span><span class="af-cloud af-cloud--2"></span>' +
      '<span class="af-hill af-hill--1"></span><span class="af-hill af-hill--2"></span>' +
      '<span class="af-fruit af-fruit--5">🍓</span>' +
      '<span class="af-fruit af-fruit--2">🍎</span>' +
      '<span class="af-fruit af-fruit--3">🍋</span>' +
      '<span class="af-fruit af-fruit--4">🍇</span>' +
      '<span class="af-fruit af-fruit--6">⭐</span>' +
      '<span class="af-fruit af-fruit--1">🍉</span>' +
      '<span class="af-basket">🧺</span>' +
      '</div>';
  }

  function buildBreakout() {
    var rows = ['111111', '111101', '011110', '111111', '110111'];
    var html = '';
    rows.forEach(function (row, r) {
      for (var i = 0; i < row.length; i++) {
        html += '<span class="ab-brick ab-row-' + (r + 1) + (row[i] === '0' ? ' is-empty' : '') + '"></span>';
      }
    });
    return '<div class="cover-art cover-breakout">' +
      '<span class="ab-glow"></span><span class="ab-word">BREAKOUT</span>' +
      '<div class="ab-bricks">' + html + '</div>' +
      '<span class="ab-trail ab-trail--3"></span><span class="ab-trail ab-trail--2"></span><span class="ab-trail ab-trail--1"></span>' +
      '<span class="ab-ball"></span><span class="ab-paddle"></span>' +
      '</div>';
  }

  function buildClicker() {
    return '<div class="cover-art cover-clicker">' +
      '<span class="ac-target ac-target--2"></span>' +
      '<span class="ac-target ac-target--3"></span>' +
      '<span class="ac-target ac-target--1"></span>' +
      '<span class="ac-spark ac-spark--1">✦</span><span class="ac-spark ac-spark--2">✦</span>' +
      '<span class="ac-cursor">' + cursorSvg + '</span>' +
      '<span class="ac-timer">30 сек</span>' +
      '<span class="ac-score">+10</span>' +
      '</div>';
  }

  var coverArt = {
    'cosmo-cat': '<div class="cover-art cover-cosmo">' +
      '<span class="cs-planet"></span><span class="cs-ring"></span>' +
      '<span class="cs-spark cs-spark--1">✦</span><span class="cs-spark cs-spark--2">✦</span><span class="cs-spark cs-spark--3">✦</span>' +
      '<span class="cs-ufo"><i></i></span>' +
      '<span class="cs-cat">' + catSvg + '</span>' +
      '<span class="cs-rock"></span>' +
      '</div>',
    '2048': build2048(),
    'neon-snake': buildSnake(),
    'tetris': buildTetris(),
    'minesweeper': buildMines(),
    'fruit-rain': buildFruit(),
    'neon-breakout': buildBreakout(),
    'memory': buildMemory(),
    'pong': buildPong(),
    'click-master': buildClicker()
  };

  var GAMES = [
    {
      id: 'cosmo-cat', title: 'Космо-Кот', category: 'Экшен', rating: 4.9, players: '128K',
      badge: 'ХИТ', badgeType: 'hot', isNew: true, date: '2026-12-15', popularity: 100,
      icon: '🐱', iconBg: '#EEE9FF',
      description: 'Управляй звездолётом-котом, сбивай астероиды и пришельцев. Автоогонь уже включён — просто не пропусти удар!',
      controls: 'Мышь / палец или ← → • P — пауза'
    },
    {
      id: '2048', title: '2048', category: 'Головоломки', rating: 4.8, players: '340K',
      badge: 'ТОП', badgeType: 'top', isNew: false, date: '2026-09-12', popularity: 96,
      icon: '🔢', iconBg: '#FFE7D1',
      description: 'Соединяй одинаковые плитки, собирай 2048 и ставь новый рекорд. Классика, которая затягивает с первого свайпа.',
      controls: 'Стрелки / WASD или свайпы'
    },
    {
      id: 'neon-snake', title: 'Неоновая змейка', category: 'Аркады', rating: 4.7, players: '215K',
      badge: 'ХИТ', badgeType: 'hot', isNew: false, date: '2026-08-20', popularity: 92,
      icon: '🐍', iconBg: '#DDFBEA',
      description: 'Собирай неоновые яблоки, расти в длине и не врезайся в стены. Скорость растёт с каждым кусочком!',
      controls: 'Стрелки / WASD или свайпы • P — пауза'
    },
    {
      id: 'tetris', title: 'Тетрис', category: 'Классика', rating: 4.9, players: '410K',
      badge: 'ТОП', badgeType: 'top', isNew: false, date: '2026-07-04', popularity: 88,
      icon: '🧱', iconBg: '#E9E3FF',
      description: 'Складывай фигуры, собирай линии и ускоряйся. Подсказка «призрак», следующий фигуры и любимая классика.',
      controls: '← → — движение • ↑ — поворот • Пробел — сброс • P — пауза'
    },
    {
      id: 'minesweeper', title: 'Сапёр', category: 'Логика', rating: 4.6, players: '96K',
      badge: null, badgeType: null, isNew: false, date: '2026-06-18', popularity: 80,
      icon: '💣', iconBg: '#E3EEFF',
      description: 'Открывай клетки, ставь флажки и вычисляй мины. Первый клик всегда безопасен — можно не бояться.',
      controls: 'ЛКМ — открыть • ПКМ — флажок • Для телефона есть режим флажка'
    },
    {
      id: 'fruit-rain', title: 'Фруктовый дождь', category: 'Казуальные', rating: 4.5, players: '74K',
      badge: null, badgeType: null, isNew: false, date: '2026-10-02', popularity: 76,
      icon: '🍉', iconBg: '#FFE8D2',
      description: 'Лови спелые фрукты корзиной и уворачивайся от бомб. Три жизни, золотые плоды и всё быстрее с каждым очком!',
      controls: 'Мышь / палец или ← → • P — пауза'
    },
    {
      id: 'neon-breakout', title: 'Неон-Арканоид', category: 'Аркады', rating: 4.8, players: '62K',
      badge: 'НОВИНКА', badgeType: 'new', isNew: true, date: '2026-12-18', popularity: 72,
      icon: '🕹️', iconBg: '#E9E3FF',
      description: 'Разбивай неоновые кирпичи, отбивай мяч и переходи на новый уровень. Чем длиннее серия, тем ярче рекорд!',
      controls: 'Мышь / палец или ← → • Пробел — запуск мяча • P — пауза'
    },
    {
      id: 'memory', title: 'Мемори', category: 'Логика', rating: 4.7, players: '88K',
      badge: null, badgeType: null, isNew: false, date: '2026-05-11', popularity: 68,
      icon: '🧠', iconBg: '#FFE2F0',
      description: 'Найди все пары карточек за минимальное число ходов. Тренируй память и соревнуйся с собственным временем.',
      controls: 'Клик или касание по карточке'
    },
    {
      id: 'pong', title: 'Пинг-понг', category: 'Спорт', rating: 4.4, players: '53K',
      badge: null, badgeType: null, isNew: false, date: '2026-04-07', popularity: 64,
      icon: '🏓', iconBg: '#DFF5FF',
      description: 'Классический настольный теннис против умного соперника. Матч до 7 очков — покажи, кто здесь чемпион.',
      controls: 'Мышь / палец или W S / ↑ ↓ • P — пауза'
    },
    {
      id: 'click-master', title: 'Клик-мастер', category: 'Аркады', rating: 4.5, players: '41K',
      badge: 'НОВИНКА', badgeType: 'new', isNew: true, date: '2026-12-22', popularity: 60,
      icon: '🎯', iconBg: '#F1FFC2',
      description: '30 секунд, чтобы разбить как можно больше мишеней. Держи серию — комбо увеличивает каждое попадание!',
      controls: 'Клик / касание по мишеням • Пробел — старт'
    }
  ];

  var COLLECTIONS = {
    quick: { title: 'На 5 минут', ids: ['click-master', '2048', 'memory'] },
    brain: { title: 'Для мозгов', ids: ['2048', 'minesweeper', 'memory', 'neon-snake'] },
    hardcore: { title: 'На пределе скорости', ids: ['cosmo-cat', 'tetris', 'neon-breakout', 'pong'] }
  };

  var LEADERBOARD = {
    week: [
      { name: 'pixel_king', avatar: '👑', bg: '#FFF1BF', pts: 12480, game: 'Космо-Кот' },
      { name: 'mashka_plays', avatar: '🦊', bg: '#FFE3D2', pts: 10940, game: '2048' },
      { name: 'danya_gg', avatar: '🚀', bg: '#E4EEFF', pts: 9870, game: 'Неон-Арканоид' },
      { name: 'lena_2048', avatar: '🌸', bg: '#FFE2F0', pts: 8320, game: 'Мемори' },
      { name: 'maks_tetris', avatar: '🧩', bg: '#EAE2FF', pts: 7610, game: 'Тетрис' }
    ],
    all: [
      { name: 'pixel_king', avatar: '👑', bg: '#FFF1BF', pts: 148200, game: 'Космо-Кот' },
      { name: 'mashka_plays', avatar: '🦊', bg: '#FFE3D2', pts: 132450, game: '2048' },
      { name: 'lena_2048', avatar: '🌸', bg: '#FFE2F0', pts: 119880, game: 'Мемори' },
      { name: 'maks_tetris', avatar: '🧩', bg: '#EAE2FF', pts: 104310, game: 'Тетрис' },
      { name: 'danya_gg', avatar: '🚀', bg: '#E4EEFF', pts: 98740, game: 'Неон-Арканоид' }
    ]
  };

  window.PLEIDOM = {
    GAMES: GAMES,
    COLLECTIONS: COLLECTIONS,
    LEADERBOARD: LEADERBOARD,
    coverArt: function (id) { return coverArt[id] || ''; }
  };
})();
