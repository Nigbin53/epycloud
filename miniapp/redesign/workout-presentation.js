/* Экран «Тренировка» в утверждённом виде (экран 01 Карты экранов, Black и White)
   поверх настоящих данных и действий приложения. Вся логика остаётся в движке:
   кнопки вызывают его действия (open, done, filter, day) и mfav (избранное). */
(() => {
'use strict';
const GROUPS = ['Грудь', 'Спина', 'Ноги', 'Руки', 'Плечи', 'Пресс'];
const TABS = GROUPS.concat(['Избранное']);
const DAY_NAMES = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const DAY_FULL = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'];
let pickerOpen = false;
let scheduled = false;
let groupScrollLeft = 0;
let tabMotionStart = null;
let tabMotion = null;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const fmt = (n) => String(Math.round(Number(n) * 100) / 100).replace('.', ',');
const text = (value, role, cls = '') => `<div class="ui-${role} ${cls}" data-type-role="${role}">${value}</div>`;
const svg = (size, body, fill = 'none', sw = 1.6) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="${fill}" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const star = (on, size) => svg(size, '<path d="M12 3.6l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9 6.8 19.7l1-5.8L3.5 9.8l5.9-.8z"/>', on ? 'currentColor' : 'none');
const check = (size) => svg(size, '<path d="M5 12.5l4.5 4.5L19 7.5"/>', 'none', 2);
const plus = (size) => svg(size, '<path d="M12 5v14M5 12h14"/>');
const dayKey = (t) => { const d = new Date(t); return d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate(); };

function week() {
  const d = new Date(); d.setHours(12, 0, 0, 0);
  const monday = d.getTime() - ((d.getDay() + 6) % 7) * 86400000;
  return Array.from({ length: 7 }, (_, i) => new Date(monday + i * 86400000));
}

function photo(m, theme, index) {
  const priority = index === 0 ? 'loading="eager" fetchpriority="high"' : 'loading="lazy" fetchpriority="low"';
  // своя заставка (широкая) или, если её нет, своё квадратное фото
  const {cover, img} = window.GymMachineLibrary.photosFor(m, theme);
  const mine = window.GymEquipment.coverFor(cover || img, theme);
  if (mine) return `<img ${priority} decoding="async" class="ui-photo ta-exercise-photo" data-equipment-personal="true" src="${esc(mine)}" alt="">`;
  const store = window.GymEquipment;
  const own = store && store.ownKey ? store.ownKey(m, 'overview', theme) : null;
  const src = own ? store.resolve(own) : (store && store.placeholder ? store.placeholder(theme) : '');
  return `<img ${priority} decoding="async" class="ui-photo ta-exercise-photo rd-equipment" data-equipment-ref="${esc(window.GymMachineLibrary.equipmentFor(m)?.id || '')}" data-equipment-name="${esc(m.n)}" src="${esc(src)}" alt="">`;
}

function card(m, index, theme) {
  const white = theme === 'white';
  const small = white ? 12 : 18;
  const type = ['free', 'body', 'time'].includes(m.type) ? m.type : 'machine';
  const metrics = `<div class="ta-metrics"><div>${text(m.s, 'compact-value')}${text('ПОДХОДА', 'micro', 'ui-muted')}</div><div>${text(m.r, 'compact-value')}${text(type === 'time' ? 'СЕКУНД' : 'ПОВТОРОВ', 'micro', 'ui-muted')}</div></div>`;
  // рабочий вес появляется только после первой записи; у «своего веса» — доп. вес, у «на время» веса нет
  const loadValue = type === 'body' ? (m.w > 0 ? '+' + fmt(m.w) : 'СВОЙ ВЕС') : fmt(m.w);
  const loadUnit = type === 'body' ? (m.w > 0 ? 'КГ' : '') : 'КГ';
  const noLoad = !m.used || type === 'time';
  const load = `<div class="${white ? 'wt' : 'bt'}-load-summary${noLoad ? ' tg-noload' : ''}${type === 'body' && !(m.w > 0) ? ' tg-bodyweight' : ''}">${text(noLoad ? '—' : loadValue, 'compact-value')}${text(loadUnit, 'micro', 'ui-muted')}</div>`;
  const tip = null; // подсказки «прибавить / остаться» убраны по просьбе пользователя
  const hint = tip ? `<button type="button" class="tg-hint tg-hint-${tip.kind}" data-a="open" data-v="${m.id}">${tip.kind === 'up' ? '↑ ' : tip.kind === 'down' ? '↓ ' : '• '}${esc(tip.text)}</button>` : '';
  const frame = `<button type="button" class="tg-machine-photo ${white ? 'wt-exercise-image' : 'bt-exercise-photo-frame'}" data-a="open" data-v="${m.id}" aria-label="Открыть тренажёр: ${esc(m.n)}">${photo(m, theme, index)}</button>`;
  const record = white
    ? `<button type="button" class="ui-button ui-button-outline wt-record-button" data-a="open" data-v="${m.id}" aria-label="Записать: ${esc(m.n)}"><span class="button-label">ЗАПИСАТЬ</span></button>`
    : `<button type="button" class="ui-button ui-button-outline" data-a="open" data-v="${m.id}" aria-label="Записать: ${esc(m.n)}"><span class="button-label">ЗАПИСАТЬ</span><span class="ui-button-icon">${UI.icon('arrow', 19)}</span></button>`;
  const done = `<button type="button" class="tg-done${m.d ? ' on' : ''}" data-a="done" data-v="${m.id}" aria-pressed="${!!m.d}" aria-label="${m.d ? 'Снять отметку' : 'Отметить выполненным'}">${check(small)}</button>`;
  const fav = `<button type="button" class="tg-star${m.favorite ? ' on' : ''}" data-a="mfav" data-v="${m.id}" aria-pressed="${!!m.favorite}" aria-label="${m.favorite ? 'Убрать из избранного' : 'Добавить в избранное'}">${star(!!m.favorite, small)}</button>`;
  return `<section class="ta-exercise${m.d ? ' tg-is-done' : ''}" data-${white ? 'white' : 'dark'}-ordinal="${String(index + 1).padStart(2, '0')}">`
    + `<div class="ta-exercise-heading"><div class="ta-exercise-copy">${text(esc(m.g), 'caption', 'ui-muted ta-category')}${text(esc(m.n), 'feature-title', 'ta-exercise-title')}<span class="eq-instance-label">${esc(m.origin === 'custom' ? 'Свой тренажёр' : 'Из каталога')}${m.location ? ' · ' + esc(m.location) : ''}</span></div>${metrics}</div>`
    + load + hint + frame + (window.gymPhotoOffer?.(m, theme) || '') + `<div class="ta-record tg-record-host">${record}${done}${fav}</div></section>`;
}

function addBlock(machines, favs) {
  let html = favs.length
    ? `<button type="button" class="tg-add tg-add-compact" data-tg-add aria-expanded="${pickerOpen}">${plus(16)}<span>Добавить в избранное</span></button>`
    : `<button type="button" class="tg-add tg-add-empty" data-tg-add aria-expanded="${pickerOpen}"><span class="tg-add-icon">${star(false, 26)}</span><b>Добавить в избранное</b><span class="tg-add-hint">Выбери тренажёры, с которыми работаешь чаще всего — они будут встречать тебя здесь.</span></button>`;
  if (pickerOpen) {
    const rest = machines.filter((m) => !m.favorite);
    html += `<div class="tg-picker" role="list">${rest.length
      ? rest.map((m) => `<button type="button" role="listitem" class="tg-pick" data-a="mfav" data-v="${m.id}"><span class="tg-pick-copy"><small>${esc(m.g)}</small><span>${esc(m.n)}</span></span><span class="tg-pick-star">${star(false, 16)}</span></button>`).join('')
      : '<div class="tg-pick-none">Все тренажёры уже в избранном</div>'}</div>`;
  }
  return `<div class="tg-add-block">${html}</div>`;
}

function planAccess() {
  return `<button type="button" class="tg-plan-trigger tg-plan-access" data-plan="manage" aria-haspopup="dialog"><span class="tg-plan-trigger-face">${UI.icon('calendar', 15)}<span>Планы</span></span></button>`;
}

function nextPlanCard(plan, day) {
  return `<button type="button" class="tg-plan-mini tg-plan-upcoming" data-plan="open-saved" data-plan-id="${plan.id}" aria-haspopup="dialog">
    <span class="tg-plan-upcoming-copy"><small>Ближайший план · ${DAY_FULL[day]}</small><strong>${esc(plan.name)}</strong></span>${UI.icon('next', 16)}</button>`;
}

// карточка плана дня: «Сегодня: Ноги · 5 упражнений», «2 из 5», Начать, × (пропустить только сегодня)
function planCard(plan, items, o) {
  if (!plan) {
    if (o.nextDay !== undefined) return nextPlanCard(o.schedule[o.nextDay], o.nextDay);
    if (o.miniHidden || o.anyPlans) return '';
    return `<div class="tg-plan-mini-wrap"><button type="button" class="tg-plan-mini tg-plan-mini-cta" data-plan="new"><b>Составить план тренировок</b><span>Выбрать дни и упражнения</span></button><button type="button" class="tg-plan-mini-x" data-plan="hide" aria-label="Скрыть плашку">×</button></div>`;
  }
  if (o.skipped) return `<button type="button" class="tg-plan-mini" data-plan="unskip">Сегодня по плану: ${esc(plan.name)} ›</button>`;
  const done = items.filter((m) => m.d).length;
  const word = (n) => n % 10 === 1 && n % 100 !== 11 ? 'упражнение' : (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20)) ? 'упражнения' : 'упражнений';
  const when = o.past ? DAY_FULL[o.selected] : 'Сегодня';
  const pct = items.length ? Math.round(done / items.length * 100) : 0;
  return `<section class="tg-plan${done && done === items.length ? ' is-done' : ''}" aria-label="План на день">`
    + `<div class="tg-plan-top"><div class="tg-plan-copy"><small>${when}${o.past ? '' : ' по плану'}</small><b>${esc(plan.name)} · ${items.length} ${word(items.length)}</b></div>`
    + (o.past ? '' : `<button type="button" class="tg-plan-x" data-plan="skip" aria-label="Пропустить план на сегодня">×</button>`) + `</div>`
    + `<div class="tg-plan-bar" aria-hidden="true"><i style="width:${pct}%"></i></div>`
    + `<div class="tg-plan-bottom"><span>${done} из ${items.length}${done && done === items.length ? ' · готово 💪' : ''}</span>`
    + `<button type="button" class="tg-plan-start" data-plan="start">${done ? 'Продолжить' : 'Начать'}</button></div></section>`;
}

function build(state, theme) {
  const hist = state.history || [];
  const today = (new Date().getDay() + 6) % 7;
  const selected = Number.isInteger(state.day) && state.day <= today ? state.day : today;
  // прошедший день: «выполнено» = есть запись в истории за этот день
  const past = selected < today;
  const selKey = dayKey(week()[selected]);
  const machines = (state.m || []).map((m) => Object.assign({}, m, {
    used: !!(m.used || (m.h && m.h.length) || hist.some((e) => e.mid === m.id)),
    d: past ? (hist.some((e) => e.mid === m.id && dayKey(e.t) === selKey) ? 1 : 0) : m.d,
  }));
  const activePlans = (state.plans || []).filter(p => !p.needsReview);
  const schedule = DAY_NAMES.map((_, day) => activePlans.find(p => p.days.includes(day)));
  const plan = schedule[selected];
  const nextDay = selected === today && !plan
    ? DAY_NAMES.slice(1).map((_, i) => (today + i + 1) % 7).find(day => schedule[day])
    : undefined;
  const skipped = !!plan && !past && state.planSkip === dayKey(Date.now());
  const planOn = !!plan && !skipped;
  const hiddenTabs = state.trainTabsHidden || [];
  const tabsAll = (planOn ? ['План'] : []).concat(TABS.filter((t) => t === 'Избранное' || !hiddenTabs.includes(t)));
  const filter = tabsAll.includes(state.filter) ? state.filter : 'Избранное';
  const favs = machines.filter((m) => m.favorite);
  const calendar = `<div class="ui-calendar calendar">${week().map((d, i) => {
    const scheduled = schedule[i];
    const label = `${DAY_NAMES[i]} ${d.getDate()}${scheduled ? ' · ' + scheduled.name : ''}`;
    return `<button type="button" class="ui-day day ${selected === i ? 'selected' : ''}${i < today ? ' tg-past' : ''}${i > today ? ' tg-future' : ''}" data-a="day"${i > today ? ' aria-disabled="true"' : ''} data-v="${i}" aria-pressed="${selected === i}" aria-label="${esc(label)}"${i === today ? ' aria-current="date"' : ''}><small>${DAY_NAMES[i]}</small><strong>${d.getDate()}</strong>${scheduled ? '<span class="tg-day-plan" aria-hidden="true"></span>' : ''}</button>`;
  }).join('')}</div>`;
  const tabs = `<div class="ui-tabs ta-filters tg-filters" role="tablist" aria-label="Группа упражнений">${tabsAll.map((t) => `<button type="button" role="tab" class="${t === filter ? 'selected' : ''}" aria-selected="${t === filter}" data-a="filter" data-v="${t}"><span class="tg-tab-label">${t === 'Избранное' ? star(true, 11) : ''}<span>${t}</span></span></button>`).join('')}</div>`;
  let list = '';
  const planItems = plan ? plan.items.map((id) => machines.find((m) => m.id === id)).filter(Boolean) : [];
  if (filter === 'План') {
    list = planItems.length ? planItems.map((m, i) => card(m, i, theme)).join('')
      : '<div class="tg-empty"><b>В плане пока нет упражнений</b><span>Открой «Мои планы» и добавь упражнения.</span></div>';
  } else if (filter === 'Избранное') {
    list = addBlock(machines, favs) + favs.map((m, i) => card(m, i, theme)).join('');
  } else {
    const group = machines.filter((m) => m.g === filter);
    list = group.length ? group.map((m, i) => card(m, i, theme)).join('')
      : '<div class="tg-empty"><b>Здесь пока нет тренажёров</b><span>Добавь тренажёр из каталога или свой.</span></div>';
  }
  list += `<button type="button" class="tg-add tg-add-compact tg-add-machine" data-a="open" data-v="0">${plus(16)}<span>Добавить тренажёр</span></button>`;
  const pageClass = theme === 'white' ? 'white-page white-training-overview' : 'black-training-layout black-training-cards';
  const dateLabel = past || theme === 'white' ? text(past ? DAY_FULL[selected] : 'Сегодня', 'micro', past ? 'tg-day-label' : '') : '';
  return `<div class="rd-approved-training rd-workout" data-tg-filter="${esc(filter)}"><div class="training-overview"><div class="ui-page ta-page ${pageClass}"><div class="ta-overview-content">`
    + '<div class="ta-today-line">' + dateLabel + planAccess() + '</div>'
    + calendar + planCard(plan, planItems, { past, skipped, selected, schedule, nextDay, anyPlans: !!state.plans?.length, miniHidden: !!state.planMiniHidden }) + tabs + list + '</div></div></div></div>';
}

// The native filter action rebuilds the workout, so sample the old pill before it runs.
document.addEventListener('click', (event) => {
  const button = event.target.closest('.rd-workout .tg-filters > button');
  if (!button || !document.documentElement.hasAttribute('data-silver') || reducedMotion.matches) return;
  const tabs = button.parentElement;
  const active = tabs.querySelector('.selected > .tg-tab-label');
  const moving = tabs.querySelector('.tg-tab-motion');
  if (!active || (!moving && button.classList.contains('selected'))) return;
  const outline = tabs.getBoundingClientRect();
  const rect = (moving || active).getBoundingClientRect();
  if (rect.right <= outline.left || rect.left >= outline.right) return;
  const inset = moving ? 0 : 1;
  tabMotionStart = { target: button.dataset.v, left: rect.left + inset, width: rect.width - inset * 2 };
}, true);

function moveTabIndicator(tabs, active, start) {
  if (reducedMotion.matches || !document.documentElement.hasAttribute('data-silver') || !active) return;
  const target = active.dataset.v;
  if (start ? start.target !== target : tabMotion?.target !== target) return;
  const label = active.querySelector('.tg-tab-label');
  if (!label?.animate) return;
  const end = label.getBoundingClientRect();
  const outline = tabs.getBoundingClientRect();
  const origin = outline.left + tabs.clientLeft - tabs.scrollLeft;
  const endLeft = end.left + 1;
  const endWidth = end.width - 2;
  const endX = endLeft - origin;
  const top = end.top - outline.top - tabs.clientTop;
  const shape = [endX, endWidth, top, end.height].map(Math.round).join(',');
  if (!start) {
    // A second render can remove the strip before the current transition finishes.
    if (tabMotion.shape === shape && !tabMotion.pill.isConnected && tabMotion.effect.playState !== 'finished') {
      tabs.append(tabMotion.pill);
      tabs.classList.add('tg-tab-moving');
    }
    return;
  }
  if (Math.abs(start.left - endLeft) < 0.5 && Math.abs(start.width - endWidth) < 0.5) return;
  const finish = { transform: `translateX(${endX}px)`, width: endWidth + 'px' };

  const pill = document.createElement('span');
  pill.className = 'tg-tab-motion';
  pill.setAttribute('aria-hidden', 'true');
  pill.style.top = top + 'px';
  pill.style.height = end.height + 'px';
  Object.assign(pill.style, finish);
  tabs.append(pill);
  tabs.classList.add('tg-tab-moving');
  const effect = pill.animate([
    { transform: `translateX(${start.left - origin}px)`, width: start.width + 'px' },
    finish,
  ], { duration: 260, easing: 'cubic-bezier(.22,.76,.32,1)', fill: 'backwards' });
  tabMotion = { target, shape, pill, effect };
  effect.onfinish = effect.oncancel = () => {
    pill.parentElement?.classList.remove('tg-tab-moving');
    pill.remove();
    if (tabMotion?.effect === effect) tabMotion = null;
  };
}

function apply() {
  scheduled = false;
  const content = document.getElementById('appcontent');
  const catalog = window.GymRedesignCatalog;
  if (!content || !catalog || !content.querySelector('.mlist')) return;
  const theme = document.documentElement.dataset.redesignTheme === 'white' ? 'white' : 'black';
  const state = catalog.snapshot();
  const header = content.querySelector('.top');
  const scrollTabs = content.querySelector('.tg-filters');
  const keepScroll = scrollTabs?.scrollLeft ?? groupScrollLeft;
  const motionStart = tabMotionStart;
  tabMotionStart = null;
  const holder = document.createElement('div');
  holder.innerHTML = build(state, theme);
  content.replaceChildren(...(header ? [header] : []), holder.firstElementChild);
  const tabs = content.querySelector('.tg-filters');
  if (tabs) {
    tabs.scrollLeft = keepScroll;
    const active = tabs.querySelector('.selected');
    if (active && tabs.scrollWidth > tabs.clientWidth) {
      const strip = tabs.getBoundingClientRect();
      const button = active.getBoundingClientRect();
      if (button.left < strip.left) tabs.scrollLeft -= strip.left - button.left;
      else if (button.right > strip.right) tabs.scrollLeft += button.right - strip.right;
    }
    groupScrollLeft = tabs.scrollLeft;
    moveTabIndicator(tabs, active, motionStart);
    tabs.addEventListener('scroll', () => {
      if (tabs.isConnected) groupScrollLeft = tabs.scrollLeft;
    }, { passive: true });
  }
  window.dispatchEvent(new Event('gym-equipment:change')); // подтянуть свои фото тренажёров
}
function schedule() { if (scheduled) return; scheduled = true; requestAnimationFrame(apply); }

document.addEventListener('click', (event) => {
  const pb = event.target.closest('[data-plan]');
  if (pb && pb.closest('.rd-workout')) {
    const act = pb.dataset.plan;
    if (act === 'skip') { window.gymPlanSkip(true); if (window.gymToast) window.gymToast('План пропущен', () => window.gymPlanSkip(false)); }
    else if (act === 'unskip') window.gymPlanSkip(false);
    else if (act === 'start') {
      const workout = pb.closest('.rd-workout');
      if (workout.dataset.tgFilter === 'План') workout.querySelector('.ta-exercise, .tg-empty')?.scrollIntoView({ block: 'start' });
      else window.gymPlanStart();
    }
    else if (act === 'manage' || act === 'new') window.gymOpenPlans?.();
    else if (act === 'open-saved') window.gymOpenPlans?.(Number(pb.dataset.planId));
    else if (act === 'hide' && window.gymSetPref) { window.gymSetPref('planMiniHidden', true); if (window.gymToast) window.gymToast('Плашка скрыта', () => window.gymSetPref('planMiniHidden', false)); }
    return;
  }
  const add = event.target.closest('[data-tg-add]');
  if (!add || !add.closest('.rd-workout')) return;
  pickerOpen = !pickerOpen;
  const content = document.getElementById('appcontent');
  // перерисовка без движка: добавим фиктивный список, чтобы apply() сработал
  if (content && !content.querySelector('.mlist')) { const marker = document.createElement('div'); marker.className = 'mlist'; marker.hidden = true; content.append(marker); }
  apply();
});

const target = document.getElementById('appcontent');
if (target) new MutationObserver(() => { if (target.querySelector('.mlist')) schedule(); }).observe(target, { childList: true });
window.addEventListener('gym-redesign:view', schedule);
schedule();
})();
