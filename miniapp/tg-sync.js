/* Связь мини-приложения с Telegram и сервером. Подключается только в сборке мини-приложения.
   — синхронизация состояния с Supabase (без потери данных при плохой сети и на двух устройствах);
   — системная кнопка «Назад» Telegram закрывает шторки и экраны;
   — экспорт CSV/JSON приходит файлом в чат с ботом (обычное скачивание в Telegram не работает);
   — цвет шапки Telegram под тему Black / White.
   Вне Telegram ничего не делает. */
(function () {
  'use strict';
  var KEY = 'gym_redesign_app_v1';
  var META = 'gym_sync_meta_v1';
  var READY = 'gym_sync_ready_v1';
  var tg = window.Telegram && window.Telegram.WebApp;
  var cfg = window.GYM_CONFIG || {};
  if (!tg || !tg.initData) return;

  var nativeSet = Storage.prototype.setItem;
  function readMeta() { try { return JSON.parse(localStorage.getItem(META)) || {}; } catch (e) { return {}; } }
  function writeMeta(meta) { try { nativeSet.call(localStorage, META, JSON.stringify(meta)); } catch (e) {} }
  var userId = tg.initDataUnsafe && tg.initDataUnsafe.user ? tg.initDataUnsafe.user.id : null;

  /* ---------- окно Telegram ---------- */
  try { tg.ready(); tg.expand(); } catch (e) {}
  try { if (tg.disableVerticalSwipes) tg.disableVerticalSwipes(); } catch (e) {}
  function paint() {
    try {
      var color = document.documentElement.dataset.redesignTheme === 'white' ? '#e8e7e2' : '#0b0b0c';
      if (tg.setHeaderColor) tg.setHeaderColor(color);
      if (tg.setBackgroundColor) tg.setBackgroundColor(color);
    } catch (e) {}
  }
  /* Верхний отступ: дизайн рассчитан на статус-бар iPhone (43 px), а в Telegram его закрывает шапка Telegram.
     Оставляем небольшой воздух; в полноэкранном режиме учитываем вырез и кнопки Telegram. */
  function fitTop() {
    try {
      var a = (tg.safeAreaInset && tg.safeAreaInset.top) || 0;
      var b = (tg.contentSafeAreaInset && tg.contentSafeAreaInset.top) || 0;
      var top = Math.max(14, a + b + 8);
      document.documentElement.style.setProperty('--rd-safe-top', top + 'px');
      // низ: зона полоски «домой» iPhone (Telegram сообщает её высоту; иначе — системная или 16 px)
      var bottom = (tg.safeAreaInset && tg.safeAreaInset.bottom) || 0;
      document.documentElement.style.setProperty('--rd-safe-bottom', bottom > 0 ? bottom + 'px' : 'max(16px, env(safe-area-inset-bottom))');
      document.documentElement.classList.add('in-telegram');
    } catch (e) {}
  }
  fitTop();
  try { tg.onEvent('safeAreaChanged', fitTop); tg.onEvent('contentSafeAreaChanged', fitTop); tg.onEvent('fullscreenChanged', fitTop); } catch (e) {}
  paint();
  new MutationObserver(paint).observe(document.documentElement, { attributes: true, attributeFilter: ['data-redesign-theme'] });

  /* ---------- иконка на рабочем столе (Bot API 8.0: addToHomeScreen) ---------- */
  var homeStatus = 'unknown';
  function homeSupported() {
    try { return typeof tg.addToHomeScreen === 'function' && (!tg.isVersionAtLeast || tg.isVersionAtLeast('8.0')); } catch (e) { return false; }
  }
  // Проверка статуса с запасным выходом: если Telegram не ответит за 800 мс, считаем «неизвестно» и не зависаем
  function homeCheck(cb) {
    var done = false;
    function finish(st) { if (done) return; done = true; homeStatus = st || 'unknown'; if (cb) cb(homeStatus); }
    if (!homeSupported() || typeof tg.checkHomeScreenStatus !== 'function') { finish(homeSupported() ? 'unknown' : 'unsupported'); return; }
    setTimeout(function () { finish('unknown'); }, 800);
    try { tg.checkHomeScreenStatus(function (st) { finish(st); }); } catch (e) { finish('unknown'); }
  }
  function homeUnsupported() {
    try { tg.showAlert('Эта версия Telegram не умеет добавлять приложение на рабочий стол. Обновите Telegram на телефоне и попробуйте снова.'); } catch (e) {}
  }
  // Нажатие пользователя (пункт в Настройках) — сразу системное окно Telegram
  function homeAdd() {
    if (!homeSupported()) { homeUnsupported(); return; }
    if (homeStatus === 'added') { try { tg.showAlert('EpyFit уже на рабочем столе.'); } catch (e) {} return; }
    try { tg.addToHomeScreen(); } catch (e) {}
  }
  // Пришли по кнопке «На рабочий стол» из чата: вызова без касания Telegram может не показать,
  // поэтому сначала своё окно Telegram с кнопкой «Добавить» — её нажатие и открывает системное окно
  function homeOffer() {
    if (!homeSupported()) { homeUnsupported(); return; }
    homeCheck(function (st) {
      if (st === 'added') { try { tg.showAlert('EpyFit уже на рабочем столе.'); } catch (e) {} return; }
      if (st === 'unsupported') { homeUnsupported(); return; }
      if (typeof tg.showPopup === 'function') {
        try {
          tg.showPopup({
            title: 'Иконка на рабочем столе',
            message: 'Добавить EpyFit на главный экран телефона? Приложение будет открываться в одно касание.',
            buttons: [{ id: 'add', type: 'default', text: 'Добавить' }, { type: 'cancel' }]
          }, function (id) { if (id === 'add') { try { tg.addToHomeScreen(); } catch (e) {} } });
          return;
        } catch (e) {}
      }
      try { tg.addToHomeScreen(); } catch (e) {}
    });
  }
  window.GymHomeScreen = { supported: homeSupported, status: function () { return homeStatus; }, add: homeAdd };
  try { tg.onEvent('homeScreenAdded', function () { homeStatus = 'added'; }); } catch (e) {}
  homeCheck();
  // пришли из чата по кнопке «На рабочий стол» (?a2hs=1 или startapp=a2hs)
  try {
    var sp = tg.initDataUnsafe && tg.initDataUnsafe.start_param;
    if (sessionStorage.getItem('gym_a2hs') === '1' || sp === 'a2hs') {
      sessionStorage.removeItem('gym_a2hs');
      if (sp !== 'a2hs' || sessionStorage.getItem('gym_a2hs_shown') !== '1') { sessionStorage.setItem('gym_a2hs_shown', '1'); setTimeout(homeOffer, 600); }
    }
  } catch (e) {}

  /* ---------- кнопка «Назад» ---------- */
  function visible(el) { return !!el && el.getClientRects().length > 0; }
  function backTarget() {
    var pr = document.getElementById('prov');
    if (pr && pr.classList.contains('on')) return pr.querySelector('[data-a="prclose"]');
    var ov = document.getElementById('ov');
    if (ov && ov.classList.contains('on')) {
      var inSheet = [].slice.call(ov.querySelectorAll('[aria-label="Назад"],[aria-label="Закрыть"],[data-a="close"]')).filter(visible)[0];
      return inSheet || ov;
    }
    var scr = document.getElementById('scrov');
    if (scr && scr.classList.contains('on')) {
      return [].slice.call(scr.querySelectorAll('[aria-label="Назад"],[aria-label="Закрыть"],[data-a="screenback"],[data-a="pecancel"]')).filter(visible)[0] || null;
    }
    var ob = document.getElementById('obov');
    if (ob && ob.classList.contains('on')) return [].slice.call(ob.querySelectorAll('[data-a="obback"]')).filter(visible)[0] || null;
    return null;
  }
  function pressBack() {
    var target = backTarget();
    if (!target) return;
    if (target.id === 'ov') target.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    else target.click();
  }
  if (tg.BackButton) {
    try { tg.BackButton.onClick(pressBack); } catch (e) {}
    var backQueued = false;
    var updateBack = function () {
      backQueued = false;
      try { if (backTarget()) tg.BackButton.show(); else tg.BackButton.hide(); } catch (e) {}
    };
    new MutationObserver(function () { if (!backQueued) { backQueued = true; requestAnimationFrame(updateBack); } })
      .observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
  }

  if (!cfg.API_BASE) return;
  var base = cfg.API_BASE.replace(/\/$/, '');
  var url = base + '/state';
  function headers(json) {
    var h = { 'X-Telegram-Init-Data': tg.initData };
    if (json) h['Content-Type'] = 'application/json';
    return h;
  }

  /* ---------- экспорт файлом в чат ---------- */
  var nativeClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    var a = this;
    if (!a.hasAttribute('download') || !/^blob:/.test(a.href)) return nativeClick.apply(a, arguments);
    var filename = a.getAttribute('download') || 'gym-export.txt';
    fetch(a.href).then(function (r) { return r.text(); }).then(function (content) {
      return fetch(base + '/state', { method: 'POST', headers: headers(true), body: JSON.stringify({ export: { filename: filename, content: content } }) });
    }).then(function (r) {
      var message = r.ok ? 'Файл «' + filename + '» отправлен в чат с ботом.' : 'Не удалось отправить файл. Откройте чат с ботом и нажмите /start, затем попробуйте снова.';
      try { tg.showAlert(message); } catch (e) {}
    }).catch(function () { try { tg.showAlert('Нет связи — файл не отправлен.'); } catch (e) {} });
  };

  /* ---------- синхронизация ---------- */
  var ready = false;
  try { ready = sessionStorage.getItem(READY) === 'ok'; } catch (e) {}
  var timer = null, inFlight = false, failed = 0, stopped = false, seq = 0;
  var pulling = false, pullAfterPush = false, authExpired = false;
  var editorObserver = null, retry = null, checks = 0;

  function push() {
    if (!ready || stopped || pulling || editorObserver) return;
    var meta = readMeta();
    if (!meta.dirty) return;
    if (inFlight) { schedule(); return; }
    var body = localStorage.getItem(KEY);
    if (body == null) return;
    var mySeq = seq;
    inFlight = true;
    fetch(url, {
      method: 'PUT',
      keepalive: body.length < 60000,
      headers: headers(true),
      body: '{"state":' + body + '}'
    }).then(function (r) {
      if (r.status === 401) authExpired = true;
      if (authExpired || r.status === 413) { stopped = true; return Promise.reject(r.status); }
      return r.ok ? r.json() : Promise.reject(r.status);
    }).then(function (res) {
      failed = 0;
      var next = readMeta();
      next.updated_at = res.updated_at;
      next.user = userId;
      next.dirty = seq !== mySeq; // пока отправляли, могли появиться новые правки
      writeMeta(next);
      if (next.dirty) schedule();
    }).catch(function () {
      failed++;
      if (!stopped && failed < 8) schedule(Math.min(60000, 2000 * failed * failed));
    }).finally(function () {
      inFlight = false;
      if (pullAfterPush) {
        pullAfterPush = false;
        reconcile();
      }
    });
  }
  function schedule(delay) {
    clearTimeout(timer);
    timer = setTimeout(push, delay == null ? 1500 : delay);
  }

  Storage.prototype.setItem = function (key, value) {
    var track = this === window.localStorage && key === KEY;
    var before = track ? localStorage.getItem(KEY) : null;
    nativeSet.apply(this, arguments);
    if (!track || before === String(value)) return; // ничего не изменилось — отправлять нечего
    seq++;
    var meta = readMeta();
    meta.dirty = true;
    // Пока не сверились с сервером, время правки не продвигаем: иначе устаревшие данные устройства,
    // пересохранённые при запуске, «обогнали» бы более свежие данные с другого устройства.
    if (ready) meta.local_at = new Date().toISOString();
    if (meta.user == null) meta.user = userId;
    writeMeta(meta);
    schedule();
  };

  function editorOpen() {
    return document.querySelector('#ov.on, #scrov.on, #obov.on, .rd-medit[aria-modal="true"]:not([inert]):not([hidden])');
  }
  function waitForEditor() {
    editorObserver = new MutationObserver(function () {
      if (editorOpen()) return;
      editorObserver.disconnect();
      editorObserver = null;
      reconcile();
    });
    editorObserver.observe(document.documentElement, {
      subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'inert', 'hidden']
    });
  }
  // Recheck on iOS/desktop resume as well as when the loader timed out.
  function reconcile() {
    if (pulling || editorObserver || authExpired || document.visibilityState === 'hidden') return;
    if (inFlight) { pullAfterPush = true; return; }
    clearTimeout(retry);
    var reloading = false;
    pulling = true;
    fetch(url, { method: 'GET', cache: 'no-store', headers: headers(false) }).then(function (r) {
      return r.ok ? r.json() : Promise.reject(r.status);
    }).then(function (res) {
      var decision = window.GymSyncDecide(res, localStorage.getItem(KEY) != null, readMeta(), userId);
      if (decision === 'remote' && editorOpen()) { waitForEditor(); return; }
      if (decision === 'remote') {
        nativeSet.call(localStorage, KEY, JSON.stringify(res.state));
        writeMeta({ updated_at: res.updated_at, user: userId, dirty: false });
      }
      try { sessionStorage.setItem(READY, 'ok'); } catch (e) {}
      checks = 0;
      ready = true;
      if (decision === 'remote') { reloading = true; location.reload(); return; }
      if (decision === 'push') { var m = readMeta(); m.dirty = true; writeMeta(m); }
    }).catch(function (status) {
      if (status === 401) { authExpired = true; stopped = true; return; }
      if (!ready) retry = setTimeout(reconcile, Math.min(30000, 3000 * ++checks));
    }).finally(function () {
      pulling = false;
      if (!reloading) push();
    });
  }

  function flush() { clearTimeout(timer); push(); }
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') flush();
    else reconcile();
  });
  window.addEventListener('pagehide', flush);
  window.addEventListener('pageshow', function (event) { if (event.persisted) reconcile(); });
  try { tg.onEvent('activated', reconcile); tg.onEvent('deactivated', flush); } catch (e) {}

  if (ready) { if (readMeta().dirty) schedule(300); } // досылаем то, что не успело уйти в прошлый раз
  else reconcile();
})();
