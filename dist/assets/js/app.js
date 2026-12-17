/* ═══════════════════════════════════════════════════════════════
   威风锣鼓 · 晋南非遗数字志
   Interaction layer: sound, drum, instruments, score sequencer,
   map tabs, drum lots, sharing, dialogs and navigation.
   No dependencies. All content and sound are local.
   ═══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var sound = window.WeifengSound || null;
  var soundSupported = !!(sound && sound.supported);
  var soundOn = false;
  var reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }

  /* ── Toast ─────────────────────────────────────────────── */
  var toastEl = $('#toast');
  var toastTimer = null;
  function toast(msg, ms) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('is-visible');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      toastEl.classList.remove('is-visible');
    }, ms || 2600);
  }

  /* ── Sound state ───────────────────────────────────────── */
  var soundToggle = $('#sound-toggle');
  var soundIntroShown = false;
  function updateSoundUI() {
    if (!soundToggle) return;
    soundToggle.setAttribute('aria-pressed', soundOn ? 'true' : 'false');
    soundToggle.setAttribute('aria-label', soundOn ? '声效 开 · 关闭声音' : '声效 关 · 开启声音');
    var label = $('.sound-toggle__label', soundToggle);
    if (label) label.textContent = soundOn ? '声效 开' : '声效 关';
  }
  function ensureSound(showToast) {
    if (!soundSupported) {
      if (showToast !== false) toast('当前浏览器不支持实时音频合成，画面互动仍可体验');
      return false;
    }
    if (!soundOn) {
      var ok = false;
      try { ok = sound.setEnabled(true); } catch (e) { ok = false; }
      if (!ok) {
        if (showToast !== false) toast('声音未能开启，请再点一次试试');
        return false;
      }
      soundOn = true;
      updateSoundUI();
      if (!soundIntroShown) {
        soundIntroShown = true;
        toast('声效已开启 · 听听四器的声音', 1900);
      }
    } else {
      // make sure the context wakes up after tab switching
      try { if (sound.ctx && sound.ctx.state === 'suspended') sound.ctx.resume(); } catch (e) {}
    }
    return true;
  }
  if (soundToggle) {
    soundToggle.addEventListener('click', function () {
      if (!soundSupported) {
        toast('当前浏览器不支持实时音频合成，画面互动仍可体验');
        return;
      }
      if (soundOn) {
        try { sound.setEnabled(false); } catch (e) {}
        soundOn = false;
        updateSoundUI();
        toast('声效已关闭', 1500);
      } else {
        soundIntroShown = true;
        var ok = ensureSound(false);
        if (ok) toast('声效已开启 · 听听四器的声音', 1800);
      }
    });
  }
  updateSoundUI();

  /* ── Scroll: header state, progress, active nav, to-top ── */
  var header = $('[data-header]');
  var progressBar = $('#scroll-progress-bar');
  var toTop = $('#to-top');
  var navLinks = $$('.site-nav a[data-nav]');
  var navSections = ['origin', 'instruments', 'rhythm', 'terroir', 'keepers', 'journey'].map(function (id) {
    return { id: id, el: document.getElementById(id) };
  }).filter(function (item) { return item.el; });
  var ticking = false;

  function onScrollFrame() {
    ticking = false;
    var y = window.pageYOffset || document.documentElement.scrollTop || 0;
    if (header) header.classList.toggle('is-scrolled', y > 24);

    var doc = document.documentElement;
    var scrollable = Math.max(1, doc.scrollHeight - window.innerHeight);
    var p = clamp(y / scrollable, 0, 1);
    if (progressBar) progressBar.style.transform = 'scaleX(' + p.toFixed(4) + ')';
    if (toTop) toTop.classList.toggle('is-visible', y > 760);

    var active = null;
    var marker = window.innerHeight * 0.38 + 74;
    for (var i = 0; i < navSections.length; i++) {
      var r = navSections[i].el.getBoundingClientRect();
      if (r.top <= marker && r.bottom > marker) { active = navSections[i].id; break; }
    }
    navLinks.forEach(function (a) {
      var on = active && a.getAttribute('data-nav') === active;
      a.classList.toggle('is-current', !!on);
      if (on) a.setAttribute('aria-current', 'location');
      else a.removeAttribute('aria-current');
    });
  }
  function requestScrollFrame() {
    if (!ticking) {
      ticking = true;
      window.requestAnimationFrame(onScrollFrame);
    }
  }
  window.addEventListener('scroll', requestScrollFrame, { passive: true });
  window.addEventListener('resize', requestScrollFrame, { passive: true });
  onScrollFrame();

  if (toTop) {
    toTop.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
    });
  }
  // top links: fixed header makes an explicit scroll more reliable
  $$('a[href="#top"]').forEach(function (a) {
    a.addEventListener('click', function (ev) {
      ev.preventDefault();
      window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' });
      if (history.replaceState) history.replaceState(null, '', window.location.pathname + window.location.search);
    });
  });

  /* ── Mobile menu ──────────────────────────────────────── */
  var menu = $('#mobile-menu');
  var menuToggle = $('#menu-toggle');
  var menuClose = $('#menu-close');
  var menuIsOpen = false;
  var lastFocusedBeforeMenu = null;

  function focusablesInMenu() {
    if (!menu) return [];
    return $$('a[href], button:not([disabled])', menu).filter(function (el) {
      return el.offsetParent !== null;
    });
  }
  function openMenu() {
    if (!menu || !menuToggle) return;
    lastFocusedBeforeMenu = document.activeElement;
    menuIsOpen = true;
    menu.classList.add('is-open');
    menu.setAttribute('aria-hidden', 'false');
    menuToggle.setAttribute('aria-expanded', 'true');
    menuToggle.setAttribute('aria-label', '菜单 · 关闭导航菜单');
    document.body.classList.add('menu-open');
    window.setTimeout(function () { if (menuClose) menuClose.focus(); }, 60);
  }
  function closeMenu(restoreFocus) {
    if (!menu || !menuToggle) return;
    menuIsOpen = false;
    menu.classList.remove('is-open');
    menu.setAttribute('aria-hidden', 'true');
    menuToggle.setAttribute('aria-expanded', 'false');
    menuToggle.setAttribute('aria-label', '菜单 · 打开导航菜单');
    document.body.classList.remove('menu-open');
    if (restoreFocus !== false) {
      var back = (lastFocusedBeforeMenu && document.contains(lastFocusedBeforeMenu)) ? lastFocusedBeforeMenu : menuToggle;
      window.setTimeout(function () { try { back.focus(); } catch (e) {} }, 50);
    }
  }
  if (menuToggle) menuToggle.addEventListener('click', openMenu);
  if (menuClose) menuClose.addEventListener('click', function () { closeMenu(); });
  if (menu) {
    $$('[data-menu-link]', menu).forEach(function (a) {
      a.addEventListener('click', function () { closeMenu(false); });
    });
    menu.addEventListener('click', function (e) {
      if (e.target === menu) closeMenu();
    });
    document.addEventListener('keydown', function (e) {
      if (!menuIsOpen) return;
      if (e.key === 'Escape' || e.key === 'Esc') {
        e.preventDefault();
        closeMenu();
        return;
      }
      if (e.key === 'Tab') {
        var f = focusablesInMenu();
        if (!f.length) return;
        var first = f[0], last = f[f.length - 1];
        if (e.shiftKey) {
          if (document.activeElement === first || !menu.contains(document.activeElement)) {
            e.preventDefault(); last.focus();
          }
        } else if (document.activeElement === last) {
          e.preventDefault(); first.focus();
        }
      }
    });
    window.addEventListener('resize', function () {
      if (menuIsOpen && window.innerWidth > 1100) closeMenu(false);
    });
  }

  /* ── Reveal on scroll ─────────────────────────────────── */
  (function setupReveal() {
    var els = $$('.reveal');
    if (!els.length) return;
    if (reducedMotion) {
      els.forEach(function (el) { el.classList.add('is-in'); });
      return;
    }
    // stagger siblings for a more composed entrance
    [['.timeline__item', 55], ['.number', 70], ['.way', 55], ['.guide-item', 45], ['.form-note', 75]].forEach(function (pair) {
      $$(pair[0]).forEach(function (el, i) {
        if (!el.style.getPropertyValue('--reveal-delay')) el.style.setProperty('--reveal-delay', (i * pair[1]) + 'ms');
      });
    });
    if (!('IntersectionObserver' in window)) {
      els.forEach(function (el) { el.classList.add('is-in'); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-in');
          io.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -9% 0px', threshold: 0.08 });
    els.forEach(function (el) { io.observe(el); });
  })();

  /* ── Hero: drum, ripples, particles, roll ─────────────── */
  var heroDrum = $('#hero-drum');
  var heroHit = $('#hero-hit');
  var rippleLayer = $('#drum-ripples');
  var particleLayer = $('#drum-particles');
  var heroTimers = [];
  var hitTimer = null;

  function spawnRipples() {
    if (!rippleLayer || reducedMotion) return;
    // keep a small pool so repeated hits stay smooth
    for (var i = 0; i < 3; i++) {
      var r = document.createElement('span');
      r.className = 'drum-ripple';
      rippleLayer.appendChild(r);
      (function (node) {
        window.setTimeout(function () { if (node.parentNode) node.parentNode.removeChild(node); }, 1700);
      })(r);
    }
  }
  function spawnParticles() {
    if (!particleLayer || reducedMotion) return;
    particleLayer.innerHTML = '';
    var count = 14;
    for (var i = 0; i < count; i++) {
      var p = document.createElement('span');
      p.className = 'drum-particle';
      var angle = (-Math.PI * 0.92) + Math.random() * Math.PI * 0.84;
      var dist = 130 + Math.random() * 230;
      p.style.setProperty('--dx', (Math.cos(angle) * dist).toFixed(1) + 'px');
      p.style.setProperty('--dy', (Math.sin(angle) * dist).toFixed(1) + 'px');
      p.style.setProperty('--s', (2.5 + Math.random() * 4.5).toFixed(1) + 'px');
      p.style.setProperty('--sc', (0.2 + Math.random() * 0.6).toFixed(2));
      p.style.animationDelay = (Math.random() * 0.07).toFixed(2) + 's';
      p.style.animationDuration = (0.8 + Math.random() * 0.5).toFixed(2) + 's';
      particleLayer.appendChild(p);
    }
    window.setTimeout(function () {
      if (particleLayer) particleLayer.innerHTML = '';
    }, 1500);
  }
  function visualHit(strength) {
    if (!heroDrum) return;
    heroDrum.classList.remove('is-hit');
    // force reflow so the animation can be restarted on rapid taps
    void heroDrum.offsetWidth;
    heroDrum.classList.add('is-hit');
    window.clearTimeout(hitTimer);
    hitTimer = window.setTimeout(function () {
      if (heroDrum) heroDrum.classList.remove('is-hit');
    }, strength === 'soft' ? 500 : 700);
    spawnRipples();
    if (strength !== 'soft') spawnParticles();
  }
  function clearHeroTimers() {
    heroTimers.forEach(function (t) { window.clearTimeout(t); });
    heroTimers = [];
  }
  if (heroDrum) {
    heroDrum.addEventListener('click', function () {
      ensureSound(false);
      if (soundSupported && soundOn) {
        try { sound.heroHit(undefined, 0.95); } catch (e) {}
      }
      visualHit('strong');
    });
  }
  if (heroHit) {
    heroHit.addEventListener('click', function () {
      ensureSound(false);
      clearHeroTimers();
      var offsets = null;
      if (soundSupported && soundOn) {
        try { offsets = sound.heroRoll(); } catch (e) { offsets = null; }
      }
      var times = offsets || [0, 170, 360, 760];
      times.forEach(function (ms, i) {
        var t = window.setTimeout(function () {
          visualHit(i === times.length - 1 ? 'soft' : 'normal');
        }, ms);
        heroTimers.push(t);
      });
    });
  }

  /* ── Instruments ──────────────────────────────────────── */
  var instruments = {
    drum: {
      name: '鼓', en: 'GU', role: '号令 · 定节拍', sound: '咚',
      tone: '低沉 · 饱满 · 有穿透力',
      desc: '一槌落定，万声随之。鼓是威风锣鼓的指挥，起、承、转、合，全由它领起。鼓手多将圆形大鼓挎于身前，双槌轮击，以鼓点领起全阵，是整支鼓队的心跳。'
    },
    gong: {
      name: '锣', en: 'LUO', role: '主奏 · 立气势', sound: '哐',
      tone: '浑厚 · 宽广 · 悠长',
      desc: '锣声厚重而开阔，是威风锣鼓的主奏声部。它一响，场面便有了山岳般的分量。锣阵齐鸣，与鼓点咬合，撑起整支乐队的骨架与气势。'
    },
    nao: {
      name: '铙', en: 'NAO', role: '声部 · 铺声浪', sound: '锵',
      tone: '洪亮 · 绵长 · 有金属余韵',
      desc: '铜片相击，声如潮涌。铙的形制较大、余音较长，与镲分作两个声部，交替对奏。一开一合之间，鼓乐的层次被一层层推开。'
    },
    cha: {
      name: '镲', en: 'CHA', role: '点染 · 添清亮', sound: '嚓',
      tone: '清脆 · 细密 · 利落',
      desc: '清亮而短促的镲声，像落在鼓面上的雨点。它与铙相互应和、交替对奏，以细密的节奏穿插在鼓与锣之间，让厚重的声势更有光泽。'
    }
  };
  var instCards = $$('.inst-card');
  var instPanel = $('#inst-panel');
  var currentInst = 'drum';
  var instSoundTimer = null;
  var ensembleTimer = null;

  function setInstrument(key, opts) {
    if (!instruments[key]) return;
    currentInst = key;
    var data = instruments[key];
    instCards.forEach(function (card) {
      var on = card.getAttribute('data-instrument') === key;
      card.classList.toggle('is-active', on);
      card.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    var set = function (id, txt) { var el = document.getElementById(id); if (el) el.textContent = txt; };
    set('inst-char', data.sound);
    set('inst-name', data.name);
    set('inst-en', data.en);
    set('inst-role', data.role);
    set('inst-desc', data.desc);
    set('inst-tone', data.tone);
    set('inst-play-label', '听一声「' + data.sound + '」');
    if (opts && opts.play) playCurrentInst();
  }
  function pulseInstrumentPanel(ms) {
    if (!instPanel) return;
    instPanel.classList.remove('is-sounding');
    void instPanel.offsetWidth;
    instPanel.classList.add('is-sounding');
    window.clearTimeout(instSoundTimer);
    instSoundTimer = window.setTimeout(function () {
      if (instPanel) instPanel.classList.remove('is-sounding');
    }, ms || 620);
  }
  function playCurrentInst() {
    ensureSound(false);
    if (soundSupported && soundOn) {
      try { sound.trigger(currentInst, undefined, 1); } catch (e) {}
    }
    pulseInstrumentPanel(650);
  }
  instCards.forEach(function (card, idx) {
    card.addEventListener('click', function () {
      var key = card.getAttribute('data-instrument');
      setInstrument(key, { play: true });
    });
    card.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft' && e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault();
      var dir = (e.key === 'ArrowRight' || e.key === 'ArrowDown') ? 1 : -1;
      var next = instCards[(idx + dir + instCards.length) % instCards.length];
      if (next) { next.focus(); next.click(); }
    });
  });
  var instPlay = $('#inst-play');
  if (instPlay) instPlay.addEventListener('click', function () { playCurrentInst(); });
  var instEnsemble = $('#inst-ensemble');
  if (instEnsemble) {
    instEnsemble.addEventListener('click', function () {
      ensureSound(false);
      var dur = 0;
      if (soundSupported && soundOn) {
        try { dur = sound.ensemble(112); } catch (e) { dur = 0; }
      }
      pulseInstrumentPanel(Math.min(Math.max(dur, 800), 4600));
      window.clearTimeout(ensembleTimer);
      ensembleTimer = window.setTimeout(function () {
        if (instPanel) instPanel.classList.remove('is-sounding');
      }, Math.min(Math.max(dur, 800), 4600));
    });
  }
  setInstrument('drum');

  /* ── Rhythm sequencer ─────────────────────────────────── */
  var rhythmRows = [
    { id: 'drum', name: '鼓', glyph: '鼓', sound: '咚', role: '号令' },
    { id: 'gong', name: '锣', glyph: '锣', sound: '哐', role: '主奏' },
    { id: 'nao', name: '铙', glyph: '铙', sound: '锵', role: '声部' },
    { id: 'cha', name: '镲', glyph: '镲', sound: '嚓', role: '点染' }
  ];
  var rhythmPresets = {
    qishi: {
      title: '起势', en: 'OPENING', bpm: 96,
      desc: '由疏入密，先声夺人。像晨雾里落下的第一槌，敲醒沉睡的黄土塬。',
      patterns: {
        drum: '1001001010101110',
        gong: '1000100010001001',
        nao: '0000100010001010',
        cha: '0011001100110111'
      }
    },
    xingzhen: {
      title: '行阵', en: 'MARCH', bpm: 108,
      desc: '一步一槌，整齐如潮。像一支队伍踏歌而行，整齐里自有威风。',
      patterns: {
        drum: '1010101010101011',
        gong: '1000100010001000',
        nao: '0010001000100010',
        cha: '0101010101010101'
      }
    },
    duilei: {
      title: '对擂', en: 'DIALOGUE', bpm: 124,
      desc: '铙镲相催，锣鼓应答。两股声浪此起彼伏，越敲越急，越敲越热。',
      patterns: {
        drum: '1011001110110011',
        gong: '1000101010001010',
        nao: '0110010110011010',
        cha: '0101010101010101'
      }
    },
    shoushu: {
      title: '收束', en: 'FINALE', bpm: 112,
      desc: '三声重槌，干脆落定。让翻涌的声浪，稳稳收在最后一拍。',
      patterns: {
        drum: '1010101010101011',
        gong: '1000100010001001',
        nao: '0010001000101010',
        cha: '0101010101010101'
      }
    }
  };
  // copy patterns into editable state
  var rhythmState = {};
  Object.keys(rhythmPresets).forEach(function (k) {
    rhythmState[k] = {};
    Object.keys(rhythmPresets[k].patterns).forEach(function (row) {
      rhythmState[k][row] = rhythmPresets[k].patterns[row].split('').map(function (c) { return c === '1' ? 1 : 0; });
    });
  });

  var beatGrid = $('#beat-grid');
  var rhythmPlay = $('#rhythm-play');
  var rhythmPlayLabel = $('#rhythm-play-label');
  var rhythmReset = $('#rhythm-reset');
  var rhythmTempo = $('#rhythm-tempo');
  var bpmOutput = $('#bpm-output');
  var rhythmStatus = $('#rhythm-status');
  var score = $('#score');
  var scoreTitle = $('#score-title');
  var scoreEn = $('#score-en');
  var scoreDesc = $('#score-desc');
  var scoreLive = $('#score-live');
  var presetButtons = $$('#rhythm-presets .preset');
  var currentPreset = 'qishi';
  var isPlayingRhythm = false;
  var rhythmStep = 0;
  var rhythmTimer = null;
  var nextTickAt = 0;
  var rhythmBusy = false;

  function buildBeatGrid() {
    if (!beatGrid) return;
    beatGrid.innerHTML = '';
    var head = document.createElement('div');
    head.className = 'beat-row beat-row--head';
    head.setAttribute('aria-hidden', 'true');
    var headHTML = '<div class="beat-row__corner">拍 / BEAT</div>';
    for (var s = 0; s < 16; s++) {
      headHTML += '<span class="beat-num" data-step="' + s + '">' + (s + 1) + '</span>';
    }
    head.innerHTML = headHTML;
    beatGrid.appendChild(head);

    rhythmRows.forEach(function (row) {
      var rowEl = document.createElement('div');
      rowEl.className = 'beat-row';
      rowEl.setAttribute('data-row', row.id);
      var labelHTML = '<div class="beat-row__label"><span class="beat-row__glyph" aria-hidden="true">' + row.glyph + '</span>' +
        '<span class="beat-row__text"><b>' + row.name + '</b><small>' + row.sound + ' · ' + row.role + '</small></span></div>';
      rowEl.innerHTML = labelHTML;
      for (var i = 0; i < 16; i++) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'beat';
        btn.setAttribute('data-row', row.id);
        btn.setAttribute('data-step', String(i));
        btn.setAttribute('aria-label', row.name + '，第 ' + (i + 1) + ' 拍');
        btn.setAttribute('aria-pressed', 'false');
        btn.innerHTML = '<span class="beat__glyph" aria-hidden="true">' + row.sound + '</span>';
        rowEl.appendChild(btn);
      }
      beatGrid.appendChild(rowEl);
    });
  }
  function syncGridFromState() {
    if (!beatGrid) return;
    var pat = rhythmState[currentPreset];
    $$('.beat', beatGrid).forEach(function (btn) {
      var r = btn.getAttribute('data-row');
      var s = Number(btn.getAttribute('data-step'));
      var on = !!(pat[r] && pat[r][s]);
      btn.classList.toggle('is-on', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }
  function updateTempoUI(val) {
    if (!rhythmTempo) return;
    var min = Number(rhythmTempo.min), max = Number(rhythmTempo.max);
    var pct = ((val - min) / (max - min)) * 100;
    rhythmTempo.style.setProperty('--fill', pct.toFixed(1) + '%');
    if (bpmOutput) bpmOutput.innerHTML = val + ' <small>BPM</small>';
    rhythmTempo.setAttribute('aria-valuetext', val + ' BPM');
  }
  function setPreset(key, opts) {
    if (!rhythmPresets[key]) return;
    var wasPlaying = isPlayingRhythm;
    if (wasPlaying) stopRhythm(true);
    currentPreset = key;
    var p = rhythmPresets[key];
    presetButtons.forEach(function (btn) {
      var on = btn.getAttribute('data-preset') === key;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    if (scoreTitle) scoreTitle.textContent = p.title;
    if (scoreEn) scoreEn.textContent = p.en;
    if (scoreDesc) scoreDesc.textContent = p.desc;
    if (rhythmTempo) rhythmTempo.value = String(p.bpm);
    updateTempoUI(p.bpm);
    syncGridFromState();
    clearCurrentHighlight();
    if (scoreLive) scoreLive.textContent = '等待你的第一槌';
    if (opts && opts.restart && wasPlaying) {
      startRhythm();
    } else if (!wasPlaying && rhythmStatus) {
      rhythmStatus.textContent = '已选择节奏：' + p.title;
    }
  }
  function clearCurrentHighlight() {
    $$('.beat.is-current', beatGrid || document).forEach(function (el) { el.classList.remove('is-current'); });
    $$('.beat-num.is-current', beatGrid || document).forEach(function (el) { el.classList.remove('is-current'); });
  }
  function highlightStep(step) {
    if (!beatGrid) return;
    $$('.beat.is-current', beatGrid).forEach(function (el) { el.classList.remove('is-current'); });
    $$('.beat-num.is-current', beatGrid).forEach(function (el) { el.classList.remove('is-current'); });
    if (step < 0) return;
    $$('.beat[data-step="' + step + '"]', beatGrid).forEach(function (el) { el.classList.add('is-current'); });
    var num = $('.beat-num[data-step="' + step + '"]', beatGrid);
    if (num) num.classList.add('is-current');
  }
  function playStep(step) {
    var pat = rhythmState[currentPreset];
    highlightStep(step);
    rhythmRows.forEach(function (row) {
      if (pat[row.id] && pat[row.id][step]) {
        var vel = row.id === 'drum' ? (step % 8 === 0 ? 1.0 : 0.8)
          : row.id === 'gong' ? (step % 8 === 0 ? 0.8 : 0.65)
          : row.id === 'nao' ? 0.62 : (step % 4 === 3 ? 0.6 : 0.48);
        if (soundSupported && soundOn) {
          try { sound.trigger(row.id, undefined, vel); } catch (e) {}
        }
      }
    });
    if (scoreLive) scoreLive.textContent = rhythmPresets[currentPreset].title + ' · 第 ' + (step + 1) + ' 拍';
  }
  function rhythmTick() {
    if (!isPlayingRhythm) return;
    var bpm = Number(rhythmTempo ? rhythmTempo.value : 96);
    var stepMs = 60000 / bpm / 4;
    var wait = Math.max(0, nextTickAt - performance.now());
    rhythmTimer = window.setTimeout(function () {
      if (!isPlayingRhythm) return;
      playStep(rhythmStep);
      rhythmStep = (rhythmStep + 1) % 16;
      nextTickAt += stepMs;
      var now = performance.now();
      if (nextTickAt < now - stepMs) nextTickAt = now + stepMs;
      rhythmTick();
    }, wait);
  }
  function startRhythm() {
    if (isPlayingRhythm) return;
    ensureSound(false);
    isPlayingRhythm = true;
    rhythmBusy = false;
    rhythmStep = 0;
    if (score) score.classList.add('is-playing');
    if (rhythmPlay) {
      rhythmPlay.classList.add('is-playing');
      rhythmPlay.setAttribute('aria-pressed', 'true');
      rhythmPlay.setAttribute('aria-label', '暂停节奏');
    }
    if (rhythmPlayLabel) rhythmPlayLabel.textContent = '暂歇 · 听鼓';
    if (rhythmStatus) rhythmStatus.textContent = '正在播放：' + rhythmPresets[currentPreset].title + '；共16拍，循环播放。';
    nextTickAt = performance.now() + 40;
    rhythmTick();
  }
  function stopRhythm(silent) {
    isPlayingRhythm = false;
    window.clearTimeout(rhythmTimer);
    rhythmTimer = null;
    clearCurrentHighlight();
    if (score) score.classList.remove('is-playing');
    if (rhythmPlay) {
      rhythmPlay.classList.remove('is-playing');
      rhythmPlay.setAttribute('aria-pressed', 'false');
      rhythmPlay.setAttribute('aria-label', '播放节奏');
    }
    if (rhythmPlayLabel) rhythmPlayLabel.textContent = '听这一谱';
    if (scoreLive) scoreLive.textContent = '已停拍 · 等你再起一槌';
    if (rhythmStatus && silent !== true) rhythmStatus.textContent = '已停止播放。';
  }
  function toggleBeat(btn) {
    var row = btn.getAttribute('data-row');
    var step = Number(btn.getAttribute('data-step'));
    if (!row || isNaN(step)) return;
    var pat = rhythmState[currentPreset];
    if (!pat[row]) return;
    var newState = pat[row][step] ? 0 : 1;
    pat[row][step] = newState;
    btn.classList.toggle('is-on', !!newState);
    btn.setAttribute('aria-pressed', newState ? 'true' : 'false');
    if (newState) {
      ensureSound(false);
      if (soundSupported && soundOn) {
        try { sound.trigger(row, undefined, 0.72); } catch (e) {}
      }
    }
    if (rhythmStatus) {
      rhythmStatus.textContent = (newState ? '已点亮' : '已熄灭') + rhythmRows.filter(function (r) { return r.id === row; })[0].name + '第 ' + (step + 1) + '拍。';
    }
  }
  buildBeatGrid();
  if (beatGrid) {
    beatGrid.addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('.beat') : null;
      if (!btn) return;
      toggleBeat(btn);
    });
  }
  presetButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      var key = btn.getAttribute('data-preset');
      if (key === currentPreset) {
        var wasPlaying = isPlayingRhythm;
        if (wasPlaying) stopRhythm(true);
        syncGridFromState();
        clearCurrentHighlight();
        if (wasPlaying) startRhythm();
        return;
      }
      var wasPlaying = isPlayingRhythm;
      setPreset(key);
      if (wasPlaying) startRhythm();
    });
  });
  if (rhythmPlay) {
    rhythmPlay.addEventListener('click', function () {
      if (isPlayingRhythm) stopRhythm();
      else startRhythm();
    });
  }
  if (rhythmTempo) {
    rhythmTempo.addEventListener('input', function () {
      var val = Number(rhythmTempo.value);
      updateTempoUI(val);
      if (isPlayingRhythm) {
        window.clearTimeout(rhythmTimer);
        nextTickAt = performance.now() + 36;
        rhythmTick();
        if (rhythmStatus) rhythmStatus.textContent = '速度调整为 ' + val + ' BPM。';
      }
    });
  }
  if (rhythmReset) {
    rhythmReset.addEventListener('click', function () {
      var base = rhythmPresets[currentPreset];
      var wasPlaying = isPlayingRhythm;
      if (wasPlaying) stopRhythm(true);
      rhythmState[currentPreset] = {};
      Object.keys(base.patterns).forEach(function (row) { rhythmState[currentPreset][row] = base.patterns[row].split('').map(function (c) { return c === '1' ? 1 : 0; }); });
      syncGridFromState();
      if (rhythmTempo) rhythmTempo.value = String(base.bpm);
      updateTempoUI(base.bpm);
      clearCurrentHighlight();
      if (wasPlaying) startRhythm();
      toast('已还原「' + base.title + '」的编排', 1600);
      if (rhythmStatus) rhythmStatus.textContent = '已还原当前鼓谱。';
    });
  }
  setPreset('qishi');
  updateTempoUI(Number(rhythmTempo ? rhythmTempo.value : 96));

  /* ── Terroir map tabs ─────────────────────────────────── */
  var regionData = {
    huozhou: {
      en: 'HUOZHOU · 01', tag: '沉稳大气', title: '霍州',
      desc: '霍州威风锣鼓是晋南威风锣鼓的优秀代表之一。打法沉稳大气，步伐身姿舒展矫健。从1988年首届全国农民运动会，到1990年北京亚运会、1997年香港回归庆典，霍州鼓队一次次把黄土高原的声势带上国家舞台。',
      fact: '2万+ 人 · 霍州熟练演奏者（2025年报道）'
    },
    hongtong: {
      en: 'HONGTONG · 02', tag: '根脉悠长', title: '洪洞',
      desc: '洪洞是国家级非遗名录页面所载的主要流布地之一。年节社火、庙会庆典，都少不了鼓队的身影。2024年春节前，洪洞县威风锣鼓研究会19位平均年龄超过60岁的艺人登上“村晚”，一曲传统锣鼓依然打得虎虎生风。',
      fact: '19 位 · 平均年龄60+的村晚鼓手（2024年）'
    },
    fushan: {
      en: 'FUSHAN · 03', tag: '架子鼓', title: '浮山',
      desc: '浮山一带盛行“架子鼓”表演：鼓被安放在木架上，鼓手在行进中边走边打。队形变化较少，却自有一股从容的行进节奏——这是威风锣鼓另一种生动的打开方式。',
      fact: '架子鼓 · 盛行于浮山的表演形式'
    },
    yaodu: {
      en: 'YAODU · 04', tag: '挎鼓成阵', title: '尧都',
      desc: '临汾古称平阳，世称尧都。平阳大多数地方流行“挎鼓表演”：鼓手将一面圆形大鼓挎在身前，双槌起落，边击边舞。鼓声在这里不只是音乐，也是年节与社火里最隆重的开场。',
      fact: '挎鼓 · 平阳大多数地方的表演形式'
    }
  };
  var regionTabs = $$('.region-tab');
  var regionDetail = $('#region-detail');
  var currentRegion = 'huozhou';
  var regionSwitchTimer = null;

  function paintRegion(key, focusPanel) {
    if (!regionData[key]) return;
    currentRegion = key;
    var data = regionData[key];
    regionTabs.forEach(function (tab) {
      var on = tab.getAttribute('data-region') === key;
      tab.classList.toggle('is-active', on);
      tab.setAttribute('aria-selected', on ? 'true' : 'false');
      tab.setAttribute('tabindex', on ? '0' : '-1');
    });
    $$('.map-region').forEach(function (g) { g.classList.toggle('is-active', g.getAttribute('data-region') === key); });
    $$('.map-label').forEach(function (g) { g.classList.toggle('is-active', g.getAttribute('data-region') === key); });
    if (!regionDetail) return;
    var update = function () {
      var set = function (id, txt) { var el = document.getElementById(id); if (el) el.textContent = txt; };
      set('region-en', data.en);
      set('region-tag', data.tag);
      set('region-title', data.title);
      set('region-desc', data.desc);
      set('region-fact', data.fact);
      regionDetail.setAttribute('aria-labelledby', 'tab-' + key);
      regionDetail.classList.remove('is-switching');
      if (focusPanel) { try { regionDetail.focus({ preventScroll: true }); } catch (e) {} }
    };
    if (reducedMotion) { update(); return; }
    regionDetail.classList.add('is-switching');
    window.clearTimeout(regionSwitchTimer);
    regionSwitchTimer = window.setTimeout(update, 150);
  }
  regionTabs.forEach(function (tab, idx) {
    tab.addEventListener('click', function () {
      var key = tab.getAttribute('data-region');
      if (key === currentRegion) return;
      paintRegion(key, false);
    });
    tab.addEventListener('keydown', function (e) {
      var key = e.key;
      if (key !== 'ArrowRight' && key !== 'ArrowLeft' && key !== 'Home' && key !== 'End') return;
      e.preventDefault();
      var nextIdx = key === 'ArrowRight' ? (idx + 1) % regionTabs.length
        : key === 'ArrowLeft' ? (idx - 1 + regionTabs.length) % regionTabs.length
        : key === 'Home' ? 0 : regionTabs.length - 1;
      var next = regionTabs[nextIdx];
      if (next) { next.focus(); next.click(); }
    });
  });

  /* ── Drum lots (威风鼓签) ─────────────────────────────── */
  var fortunes = [
    { phrase: '一鼓作气', eyebrow: '今日宜 · 出发 / 开始', bless: '愿你心里有鼓点，脚下有风声，把想做的事，一口气敲响。' },
    { phrase: '声震山河', eyebrow: '今日宜 · 表达 / 远行', bless: '愿你不怯场、不低头，开口有回声，迈步有山河。' },
    { phrase: '有板有眼', eyebrow: '今日宜 · 专注 / 笃定', bless: '愿你忙而不乱，急而不慌，把每一步都踩在自己的节拍上。' },
    { phrase: '威风八面', eyebrow: '今日宜 · 自信 / 亮相', bless: '愿你走到哪里，都自带鼓点；认真生活的人，最有威风。' },
    { phrase: '锣鼓喧天', eyebrow: '今日宜 · 相聚 / 欢庆', bless: '愿你的日子常有热闹与好消息，也总有人为你击鼓喝彩。' },
    { phrase: '余音绕梁', eyebrow: '今日宜 · 回味 / 想念', bless: '愿所有认真都有回响，所有热爱都不止于此刻。' }
  ];
  var fortuneIndex = 0;
  var fortuneCard = $('#fortune-card');
  var fortuneDraw = $('#fortune-draw');
  var fortuneDrawLabel = $('#fortune-draw-label');
  var fortuneSave = $('#fortune-save');
  var fortuneZone = document.querySelector('.fortune-zone');
  var fortunePulseTimer = null;

  function updateFortune(idx, animate) {
    var f = fortunes[idx];
    if (!f) return;
    fortuneIndex = idx;
    var set = function (id, txt) { var el = document.getElementById(id); if (el) el.textContent = txt; };
    set('fortune-no', String(idx + 1).padStart(2, '0'));
    set('fortune-eyebrow', f.eyebrow);
    set('fortune-phrase', f.phrase);
    set('fortune-bless', f.bless);
    if (fortuneDrawLabel) fortuneDrawLabel.textContent = '再擂一声 · 换支鼓签';
    if (fortuneCard && animate && !reducedMotion) {
      fortuneCard.classList.remove('is-drawn');
      void fortuneCard.offsetWidth;
      fortuneCard.classList.add('is-drawn');
      window.setTimeout(function () { if (fortuneCard) fortuneCard.classList.remove('is-drawn'); }, 800);
    }
  }
  if (fortuneDraw) {
    fortuneDraw.addEventListener('click', function () {
      ensureSound(false);
      var next = (fortuneIndex + 1 + Math.floor(Math.random() * (fortunes.length - 1))) % fortunes.length;
      updateFortune(next, true);
      if (fortuneZone) {
        fortuneZone.classList.add('is-sounding');
        window.clearTimeout(fortunePulseTimer);
        fortunePulseTimer = window.setTimeout(function () { if (fortuneZone) fortuneZone.classList.remove('is-sounding'); }, 900);
      }
      if (soundSupported && soundOn) {
        try { sound.fortuneRoll(); } catch (e) {}
      }
    });
  }

  function drawFortuneCard() {
    var f = fortunes[fortuneIndex];
    var W = 1080, H = 1440;
    var canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    var ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // paper ground
    ctx.fillStyle = '#f5eddb';
    ctx.fillRect(0, 0, W, H);
    var grad = ctx.createRadialGradient(220, 120, 40, 220, 120, 1100);
    grad.addColorStop(0, 'rgba(255,252,242,.96)');
    grad.addColorStop(0.45, 'rgba(245,237,219,0)');
    grad.addColorStop(1, 'rgba(176,43,30,.09)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    // soft paper flecks
    for (var i = 0; i < 5200; i++) {
      ctx.fillStyle = 'rgba(' + (70 + Math.floor(Math.random() * 50)) + ',' + (50 + Math.floor(Math.random() * 40)) + ',' + (30 + Math.floor(Math.random() * 30)) + ',' + (Math.random() * 0.05).toFixed(3) + ')';
      var x = Math.random() * W, y = Math.random() * H, r = Math.random() * 1.6 + .3;
      ctx.fillRect(x, y, r, r);
    }
    // rings, bottom right
    ctx.save();
    ctx.strokeStyle = 'rgba(171,43,31,.12)';
    ctx.lineWidth = 2;
    for (var rr = 0; rr < 4; rr++) {
      ctx.beginPath();
      ctx.arc(1050, 1310, 150 + rr * 54, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // borders
    ctx.strokeStyle = '#ab2b1f';
    ctx.lineWidth = 3;
    ctx.strokeRect(48, 48, W - 96, H - 96);
    ctx.strokeStyle = 'rgba(171,43,31,.36)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(68, 68, W - 136, H - 136);

    // top labels
    if ('letterSpacing' in ctx) ctx.letterSpacing = '5px';
    ctx.fillStyle = '#1c1510';
    ctx.textBaseline = 'top';
    ctx.font = '700 40px "Noto Serif SC", "Songti SC", "SimSun", serif';
    ctx.fillText('威风鼓签', 120, 118);
    ctx.fillStyle = '#8a7560';
    ctx.font = '500 18px "Noto Sans SC", "Microsoft YaHei", sans-serif';
    if ('letterSpacing' in ctx) ctx.letterSpacing = '4px';
    ctx.fillText('WEIFENG DRUM LOT  ·  晋南威风锣鼓', 122, 176);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#806b55';
    ctx.font = '400 27px "Cormorant Garamond", Georgia, serif';
    if ('letterSpacing' in ctx) ctx.letterSpacing = '2px';
    ctx.fillText('NO. ' + String(fortuneIndex + 1).padStart(2, '0') + ' / 06', W - 122, 128);
    ctx.textAlign = 'left';

    // seal top-right
    ctx.save();
    ctx.translate(W - 182, 186);
    ctx.rotate(0.06);
    ctx.fillStyle = '#b53021';
    ctx.fillRect(0, 0, 62, 62);
    ctx.strokeStyle = 'rgba(255,236,205,.7)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(5, 5, 52, 52);
    ctx.fillStyle = '#f9e9ca';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 21px "Noto Serif SC", "SimSun", serif';
    if ('letterSpacing' in ctx) ctx.letterSpacing = '3px';
    ctx.fillText('晋', 31, 21);
    ctx.fillText('南', 31, 43);
    ctx.restore();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    // eyebrow
    ctx.fillStyle = '#ab2b1f';
    ctx.font = '500 26px "Noto Sans SC", "Microsoft YaHei", sans-serif';
    if ('letterSpacing' in ctx) ctx.letterSpacing = '7px';
    ctx.fillText(f.eyebrow, 120, 370);

    // main brush phrase — fit to width
    ctx.fillStyle = '#1b1510';
    if ('letterSpacing' in ctx) ctx.letterSpacing = '8px';
    ctx.textBaseline = 'middle';
    var phraseSize = 220;
    ctx.font = '400 ' + phraseSize + 'px "Ma Shan Zheng", "KaiTi", "STKaiti", serif';
    while (ctx.measureText(f.phrase).width > W - 250 && phraseSize > 120) {
      phraseSize -= 6;
      ctx.font = '400 ' + phraseSize + 'px "Ma Shan Zheng", "KaiTi", "STKaiti", serif';
    }
    ctx.fillText(f.phrase, 108, 590);

    // red brush underline
    ctx.strokeStyle = 'rgba(171,43,31,.65)';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(118, 736);
    ctx.bezierCurveTo(280, 748, 530, 724, 790, 738);
    ctx.stroke();

    // blessing, wrapped
    ctx.fillStyle = '#3d3026';
    ctx.font = '600 39px "Noto Serif SC", "Songti SC", "SimSun", serif';
    if ('letterSpacing' in ctx) ctx.letterSpacing = '2px';
    ctx.textBaseline = 'top';
    var chars = Array.from(f.bless);
    var line = '', ly = 810, maxW = W - 250, lineH = 72;
    for (var ci = 0; ci < chars.length; ci++) {
      var test = line + chars[ci];
      if (ctx.measureText(test).width > maxW && line.length) {
        ctx.fillText(line, 120, ly);
        line = chars[ci];
        ly += lineH;
      } else {
        line = test;
      }
    }
    if (line) { ctx.fillText(line, 120, ly); ly += lineH; }

    // dashed foot rule
    ctx.save();
    ctx.strokeStyle = 'rgba(27,21,16,.3)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 11]);
    ctx.beginPath();
    ctx.moveTo(120, 1180);
    ctx.lineTo(W - 120, 1180);
    ctx.stroke();
    ctx.restore();

    // footer
    ctx.fillStyle = '#7f6a55';
    ctx.font = '500 22px "Noto Sans SC", "Microsoft YaHei", sans-serif';
    if ('letterSpacing' in ctx) ctx.letterSpacing = '4px';
    ctx.fillText('晋南威风锣鼓 · 非遗数字志', 120, 1240);
    ctx.font = '400 18px "Cormorant Garamond", Georgia, serif';
    if ('letterSpacing' in ctx) ctx.letterSpacing = '3px';
    ctx.fillStyle = '#a08c75';
    ctx.fillText('A SIGN FROM THE LOESS PLATEAU  ·  2026', 120, 1290);

    // seal bottom right
    ctx.save();
    ctx.translate(W - 190, 1218);
    ctx.rotate(-0.035);
    ctx.fillStyle = '#b12d20';
    ctx.beginPath();
    ctx.arc(48, 48, 48, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,234,200,.65)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(48, 48, 41, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#f9e9cc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 48px "Noto Serif SC", "SimSun", serif';
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    ctx.fillText('鼓', 48, 51);
    ctx.restore();

    return canvas;
  }
  if (fortuneSave) {
    fortuneSave.addEventListener('click', function () {
      var canvas;
      try { canvas = drawFortuneCard(); } catch (e) { canvas = null; }
      if (!canvas) { toast('保存图片未能完成，请稍后再试或截图保存'); return; }
      var f = fortunes[fortuneIndex];
      var filename = '威风鼓签-' + f.phrase + '.png';
      if (canvas.toBlob) {
        canvas.toBlob(function (blob) {
          if (!blob) { toast('保存图片未能完成，请稍后再试或截图保存'); return; }
          var url = URL.createObjectURL(blob);
          var a = document.createElement('a');
          a.href = url; a.download = filename;
          document.body.appendChild(a);
          a.click();
          window.setTimeout(function () {
            if (a.parentNode) a.parentNode.removeChild(a);
            URL.revokeObjectURL(url);
          }, 800);
          toast('鼓签已保存 · 愿这声威风陪你一程', 2600);
        }, 'image/png');
      } else {
        var a2 = document.createElement('a');
        a2.href = canvas.toDataURL('image/png'); a2.download = filename;
        document.body.appendChild(a2); a2.click(); a2.remove();
        toast('鼓签已保存 · 愿这声威风陪你一程', 2600);
      }
    });
  }

  /* ── Share ────────────────────────────────────────────── */
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(function () { return true; }).catch(function () { return legacyCopy(text); });
    }
    return Promise.resolve(legacyCopy(text));
  }
  function legacyCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.left = '-9999px'; ta.style.top = '0';
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return !!ok;
    } catch (e) { return false; }
  }
  var shareInFlight = false;
  function sharePage() {
    if (shareInFlight) return;
    var url = window.location.href;
    var title = '威风锣鼓 · 一声鼓响，山河皆震';
    var text = '鼓、锣、铙、镲四器同鸣，百人成阵。来听一声晋南威风锣鼓。';
    var isCoarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    if (navigator.share && isCoarse) {
      shareInFlight = true;
      navigator.share({ title: title, text: text, url: url }).then(function () {
        shareInFlight = false;
      }).catch(function (err) {
        shareInFlight = false;
        if (err && err.name === 'AbortError') return;
        copyText(url).then(function (ok) {
          toast(ok ? '链接已复制 · 去分享这声威风吧' : '请复制浏览器地址栏链接分享');
        });
      });
      return;
    }
    copyText(url).then(function (ok) {
      toast(ok ? '链接已复制 · 去分享这声威风吧' : '请复制浏览器地址栏链接分享', 2600);
    });
  }
  $$('[data-share]').forEach(function (btn) {
    btn.addEventListener('click', sharePage);
  });

  /* ── Dialogs ──────────────────────────────────────────── */
  var dialogs = $$('dialog.modal');
  function openDialog(dialog) {
    if (!dialog) return;
    if (typeof dialog.showModal === 'function') {
      if (dialog.open) return;
      dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
    document.body.classList.add('modal-open');
  }
  function closeDialog(dialog) {
    if (!dialog) return;
    if (typeof dialog.close === 'function') dialog.close();
    else dialog.removeAttribute('open');
    document.body.classList.remove('modal-open');
  }
  dialogs.forEach(function (dialog) {
    dialog.addEventListener('close', function () {
      if (!$$('dialog.modal[open]').length) document.body.classList.remove('modal-open');
    });
    dialog.addEventListener('click', function (e) {
      if (e.target === dialog) closeDialog(dialog);
    });
    $$('[data-close-dialog]', dialog).forEach(function (btn) {
      btn.addEventListener('click', function () { closeDialog(dialog); });
    });
  });
  var openSources = $('#open-sources');
  var openCredits = $('#open-credits');
  if (openSources) openSources.addEventListener('click', function () { openDialog($('#sources-dialog')); });
  if (openCredits) openCredits.addEventListener('click', function () { openDialog($('#credits-dialog')); });

  /* ── Make audio resume if tab becomes visible again ───── */
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && soundSupported && soundOn && sound.ctx && sound.ctx.state === 'suspended') {
      try { sound.ctx.resume(); } catch (e) {}
    }
  });

  // expose a tiny debugging surface for QA (not required by the page)
  window.__weifeng = {
    getState: function () {
      return { soundOn: soundOn, currentPreset: currentPreset, isPlayingRhythm: isPlayingRhythm, currentInst: currentInst, region: currentRegion, fortune: fortunes[fortuneIndex].phrase };
    }
  };
})();
