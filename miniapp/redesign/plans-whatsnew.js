/* «Мои планы» (планы тренировок по дням недели) и окно «Обновление — что нового». */
(() => {
'use strict';
const DAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const GROUPS = ['Грудь', 'Спина', 'Ноги', 'Руки', 'Плечи', 'Пресс'];
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const machines = () => (window.GymRedesignCatalog ? window.GymRedesignCatalog.snapshot().m : []) || [];
const word = (n) => n % 10 === 1 && n % 100 !== 11 ? 'упражнение' : (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20)) ? 'упражнения' : 'упражнений';
const DAY_NAMES = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'];
const templates = window.gymPlanTemplates;
const assetRoot = new URL('../', document.currentScript.src);
const upperGroups = ['Грудь', 'Спина', 'Руки', 'Плечи'];
const anatomyFocus = { Грудь: 'chest', Спина: 'back', Ноги: 'lower', Руки: 'arms', Плечи: 'shoulders', Пресс: 'core' };
const focusOptions = [
  { label: 'Верх', groups: upperGroups },
  { label: 'Низ', groups: ['Ноги', 'Пресс'] },
  { label: 'Всё тело', groups: GROUPS },
  ...GROUPS.map(group => ({ label: group, groups: [group] })),
];
const focusFilter = 'По плану';
let box = null, view = 'list', draft = null, query = '', templateIndex = -1;
let pickerGroup = 'Все';
let listDays = [];
let deleteReturn = 'list';
let pickerReturn = 'edit';
const inlineDrafts = new Map();
let editorScrollTop = 0;
let opener = null, screen = null, wasInert = false;

function machineImage(machine) {
  const library = window.GymMachineLibrary;
  const store = window.GymEquipment;
  const theme = document.documentElement.dataset.redesignTheme === 'white' ? 'white' : 'black';
  const { cover, img } = machine ? library.photosFor(machine, theme) : {};
  const equipment = library.equipmentFor(machine);
  const key = equipment && store?.ownKey(equipment.id, 'overview', theme);
  const picture = store.coverFor(cover || img, theme) || (key && store.resolve(key)) || (equipment?.photo && new URL(equipment.photo, assetRoot).href);
  const fallback = equipment && !equipment.photo && new URL('equipment/illustrations/' + equipment.slug + '-' + theme + '.svg?v=2', assetRoot).href;
  const src = picture || fallback;
  return '<span class="rd-plan-media" aria-hidden="true">' + UI.icon('dumbbell', 25)
    + (src ? '<img class="' + (picture ? 'rd-plan-picture' : 'rd-plan-illustration') + '" src="' + esc(src) + '"'
      + (equipment && !cover && !img ? ' data-plan-equipment="' + esc(equipment.id) + '"' : '')
      + (picture && fallback && fallback !== picture ? ' data-fallback="' + esc(fallback) + '"' : '')
      + ' alt="" loading="lazy" decoding="async">' : '') + '</span>';
}

function anatomyImage(theme, file, className = 'rd-plan-anatomy-base') {
  const src = new URL('assets/anatomy-groups/' + theme + '/' + file + '.png', assetRoot);
  return '<img class="' + className + '" src="' + src.href + '" alt="" loading="lazy" decoding="async">';
}

function frontAnatomy(theme, groups) {
  const focus = groups.length === 1 ? anatomyFocus[groups[0]] : 'upper';
  const chest = groups.includes('Грудь'), arms = groups.includes('Руки');
  return '<span class="rd-plan-anatomy rd-plan-anatomy--front" data-focus="' + focus + '">'
    + anatomyImage(theme, chest ? 'chest-upper' : 'arms-upper')
    // The aligned chest and arm figures use the same pose. Borrow only the
    // arm region so the chest highlight never changes when arms are included.
    + (chest === arms ? anatomyImage(theme, chest ? 'arms-upper' : 'chest-upper', 'rd-plan-anatomy-arm-layer') : '')
    + (groups.includes('Плечи') ? '<i class="rd-plan-anatomy-shoulders"></i>' : '')
    + (groups.includes('Пресс') ? '<i class="rd-plan-anatomy-core"></i>' : '') + '</span>';
}

function exerciseGroups(items, byId) {
  const groups = new Set(items.map(id => byId.get(id)?.g));
  if (groups.has('Бицепс') || groups.has('Трицепс')) groups.add('Руки');
  return GROUPS.filter(group => groups.has(group));
}

function planCover(muscles, preview = false) {
  const hasUpper = upperGroups.some(group => muscles.includes(group));
  const hasLegs = muscles.includes('Ноги');
  const hasBack = muscles.includes('Спина');
  const theme = document.documentElement.dataset.redesignTheme === 'white' ? 'white' : 'black';
  const front = muscles.filter(group => group !== 'Спина' && group !== 'Ноги');
  const type = hasLegs ? (hasUpper ? 'full' : 'lower') : muscles.length > 1 ? 'upper' : (anatomyFocus[muscles[0]] || 'empty');
  const parts = [];
  if (hasLegs && !hasUpper) {
    if (preview && front.length) parts.push(frontAnatomy(theme, front));
  } else {
    if (front.length && (!hasLegs || front.some(group => group !== 'Пресс'))) {
      parts.push(frontAnatomy(theme, front));
    }
    if (hasBack && (!hasLegs || !parts.length)) {
      parts.push('<span class="rd-plan-anatomy rd-plan-anatomy--back">' + anatomyImage(theme, 'back-upper') + '</span>');
    }
  }
  if (hasLegs) {
    parts.push('<span class="rd-plan-anatomy rd-plan-anatomy--legs">' + anatomyImage(theme, 'front-thighs') + '</span>');
  }
  return '<span class="rd-plan-cover" data-plan-cover="' + type + '" aria-hidden="true">'
    + (parts.join('') || UI.icon('dumbbell', 24)) + '</span>';
}

function isFocusSelected(option, selected) {
  return (option.groups.length === 1 || option.groups.length === selected.length)
    && option.groups.every(group => selected.includes(group));
}

function namePlaceholder(selected) {
  const match = focusOptions.find(option => option.groups.length === selected.length && isFocusSelected(option, selected));
  return 'Например, ' + (match?.label || selected.join(' и ') || 'Верх');
}

function renderPlanFocus(selected) {
  return '<section class="rd-plan-focus"><div class="rd-plan-section-head"><h3 id="rd-plan-focus-title">Мышцы</h3>'
    + '<span>Можно выбрать несколько</span></div>'
    + '<div class="rd-plan-focus-grid" role="group" aria-labelledby="rd-plan-focus-title">' + focusOptions.map((option, index) =>
      '<button type="button" class="rd-plan-focus-option" data-p="plan-focus" data-i="' + index
      + '" aria-pressed="' + isFocusSelected(option, selected) + '">' + planCover(option.groups, true)
      + '<span class="rd-plan-focus-label">' + esc(option.label) + '</span>'
      + '<span class="rd-plan-focus-check" aria-hidden="true">' + UI.icon('check', 12) + '</span></button>'
    ).join('') + '</div><button type="button" class="rd-plan-recommendations-link" data-p="recommendations"'
    + (selected.length ? '' : ' hidden') + '>К рекомендациям</button></section>';
}

function togglePlanFocus(index) {
  const option = focusOptions[index];
  const previous = draft.focus || [];
  const pressed = isFocusSelected(option, previous);
  const groups = option.groups;
  if (groups.length > 1) draft.focus = pressed ? [] : groups.slice();
  else draft.focus = pressed ? previous.filter(group => group !== groups[0]) : previous.concat(groups);
  box.querySelectorAll('.rd-plan-focus-option').forEach((button, i) => {
    button.setAttribute('aria-pressed', String(isFocusSelected(focusOptions[i], draft.focus)));
  });
  box.querySelector('#rd-plan-name').placeholder = namePlaceholder(draft.focus);
  box.querySelector('.rd-plan-recommendations-link').hidden = !draft.focus.length;
  box.querySelector('.rd-plan-recommendations').innerHTML = recommendedExercises(machines());
}

function onMediaError(event) {
  const img = event.target;
  if (!img.matches?.('.rd-plan-media > img')) return;
  if (img.dataset.fallback) {
    img.src = img.dataset.fallback;
    img.className = 'rd-plan-illustration';
    delete img.dataset.fallback;
  } else {
    img.hidden = true;
  }
}

window.GymEquipment?.subscribe(() => {
  if (!box) return;
  const store = window.GymEquipment;
  const theme = document.documentElement.dataset.redesignTheme === 'white' ? 'white' : 'black';
  box.querySelectorAll('img[data-plan-equipment]').forEach(img => {
    const key = store.ownKey(img.dataset.planEquipment, 'overview', theme);
    const src = key && store.resolve(key);
    if (!src || src === img.src) return;
    if (img.classList.contains('rd-plan-illustration')) img.dataset.fallback = img.src;
    img.className = 'rd-plan-picture';
    img.hidden = false;
    img.src = src;
  });
});

function close() {
  if (!box) return;
  const closing = box;
  box = null;
  closing.inert = true;
  closing.classList.remove('on');
  setTimeout(() => closing.remove(), 220);
  if (screen) screen.inert = wasInert;
  const target = opener?.isConnected ? opener : document.querySelector('.tg-plan-access, .tg-plan-mini, .proplan-btn');
  target?.focus({ preventScroll: true });
  draft = null;
}

function newPlan() {
  draft = { id: 0, name: '', days: listDays.slice(), items: [], focus: [] };
  view = 'edit';
}

function open(planId) {
  if (box) return;
  opener = document.activeElement;
  screen = document.querySelector('.screen');
  wasInert = !!screen?.inert;
  if (screen) screen.inert = true;
  box = document.createElement('div');
  box.className = 'rd-medit rd-plans';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', 'Мои планы');
  draft = planId ? window.gymPlans().find(plan => plan.id === planId) || null : null;
  view = draft ? 'edit' : 'list';
  listDays = [];
  inlineDrafts.clear();
  box.addEventListener('click', onClick);
  box.addEventListener('input', onInput);
  box.addEventListener('keydown', onKeyDown);
  box.addEventListener('error', onMediaError, true);
  document.body.append(box);
  draw(true);
  const current = box;
  requestAnimationFrame(() => { if (box === current) current.classList.add('on'); });
}
window.gymOpenPlans = open;

function daySummary(days) {
  return days.length ? days.slice().sort((a, b) => a - b).map(day => DAYS[day]).join(', ') : 'Без расписания';
}
function countExercises(items, all) {
  const count = items.filter(id => all.some(m => m.id === id)).length;
  return count + ' ' + word(count);
}
function assignedDays(plans, excludedId) {
  const assigned = new Map();
  plans.filter(p => p.id !== excludedId && !p.needsReview).forEach(p => p.days.forEach(day => assigned.set(day, p)));
  return assigned;
}

function renderWeekdays(schedule, selectedDays, label, action = 'day') {
  const cells = DAYS.map((name, day) => {
    const plan = schedule.get(day);
    const selected = selectedDays.includes(day);
    const dayLabel = DAY_NAMES[day] + (plan ? ', план «' + plan.name + '»' : '');
    return `<button type="button" class="rd-plan-day${selected ? ' selected' : ''}${plan ? ' assigned' : ''}" data-p="${action}" data-d="${day}" data-focus-key="${action}-${day}" aria-pressed="${selected}" aria-label="${esc(dayLabel)}"${action === 'day' && plan ? ' disabled' : ''}>${name}${plan ? '<span class="rd-plan-day-mark" aria-hidden="true"></span>' : ''}</button>`;
  }).join('');
  return `<div class="rd-plan-weekdays" role="group" aria-label="${label}">${cells}</div>`;
}

function header(title, canGoBack) {
  return '<div class="rd-plan-header rd-medit-head">'
    + (canGoBack ? '<button type="button" class="rd-plan-back" data-p="back" aria-label="Назад">‹</button>' : '')
    + '<h2 tabindex="-1">' + esc(title) + '</h2>'
    + '<button type="button" class="rd-medit-x" data-p="close" aria-label="Закрыть">×</button></div>';
}

function renderSchedule(plans) {
  const schedule = assignedDays(plans);
  return '<section class="rd-plan-section"><div class="rd-plan-section-head"><h3>Расписание недели</h3><span>Каждую неделю</span></div>'
    + renderWeekdays(schedule, listDays, 'Расписание недели', 'schedule-day') + '</section>';
}

function renderList(plans) {
  return renderSchedule(plans) + (listDays.length
    ? '<div class="rd-medit-actions rd-plan-choices"><button type="button" class="rd-medit-save" data-p="new">Новый план</button>'
      + '<button type="button" class="rd-medit-cancel" data-p="templates">Выбрать шаблон</button></div>'
    : '<p class="rd-plan-week-note">Выбери день в расписании.</p>');
}

function selectSchedule(plans = window.gymPlans()) {
  const plan = assignedDays(plans).get(listDays[0]);
  draft = plan ? (inlineDrafts.get(plan.id) || plan) : null;
  if (draft) inlineDrafts.set(draft.id, draft);
  view = draft ? 'inline' : 'list';
  draw();
}

function renderTemplates(plans, all) {
  const byId = new Map(all.map(machine => [machine.id, machine]));
  const saved = plans.filter(plan => plan.items.some(id => byId.has(id))).map(plan => {
    const muscles = plan.focus?.length ? plan.focus : exerciseGroups(plan.items, byId);
    return '<button type="button" class="rd-plan-row" data-p="saved-template" data-id="' + plan.id + '">'
      + planCover(muscles) + '<span class="rd-plan-row-copy"><b>' + esc(plan.name) + '</b><small>'
      + countExercises(plan.items, all) + '</small></span>' + UI.icon('next', 16) + '</button>';
  }).join('');
  const ready = templates.map((item, i) => {
    const unavailable = listDays.length < item.sessions;
    const hint = unavailable ? 'Выбери минимум ' + item.sessions + ' дня' : item.hint;
    return '<button type="button" class="rd-plan-tpl" data-p="tpl" data-i="' + i + '"' + (unavailable ? ' disabled' : '')
      + '><b>' + esc(item.name) + '</b><small>' + esc(hint) + '</small></button>';
  }).join('');
  return '<p class="rd-plan-summary rd-plan-template-days">Дни тренировок · ' + daySummary(listDays) + '</p>'
    + (saved ? '<section class="rd-plan-section"><div class="rd-plan-section-head"><h3>Сохранённые планы</h3></div><div class="rd-plan-rows">' + saved + '</div></section>' : '')
    + '<section class="rd-plan-section"><div class="rd-plan-section-head"><h3>Готовые шаблоны</h3></div><div class="rd-plan-tpls">' + ready + '</div></section>';
}

function renderTemplate() {
  const proposed = window.gymPlanTemplateDrafts(templateIndex, listDays);
  const missing = proposed.filter(p => !p.items.length);
  return {
    body: proposed.length ? '<ul class="rd-plan-preview">' + proposed.map(plan => '<li><b>' + esc(plan.name) + '</b><span>'
      + daySummary(plan.days) + ' · ' + plan.items.length + ' ' + word(plan.items.length) + '</span></li>').join('') + '</ul>'
      + (missing.length ? '<p class="rd-plan-empty">Добавь упражнения для ' + missing.map(p => '«' + esc(p.name) + '»').join(', ') + ' на экране «Тренировка».</p>' : '')
      : '<p class="rd-plan-empty">Выбери больше дней для этого шаблона.</p>',
    footer: '<div class="rd-medit-actions"><button type="button" class="rd-medit-cancel" data-p="back">Отмена</button><button type="button" class="rd-medit-save" data-p="confirm-template"'
      + (proposed.length && !missing.length ? '' : ' disabled') + '>Добавить шаблон</button></div>',
  };
}

function renderEditor(plans, all) {
  const focus = draft.focus || [];
  const assigned = assignedDays(plans, draft.id);
  const items = draft.items.map((id, index) => {
    const m = all.find(item => item.id === id);
    const name = m ? window.GymMachineLibrary.labelFor(m, all) : 'Упражнение удалено';
    return '<li><b aria-hidden="true">' + (index + 1) + '</b>' + machineImage(m) + '<span class="rd-plan-item-name">' + esc(name) + '</span>'
      + '<button type="button" data-p="up" data-i="' + index + '" aria-label="' + esc('Выше: ' + name) + '"' + (index ? '' : ' disabled') + '>↑</button>'
      + '<button type="button" data-p="down" data-i="' + index + '" aria-label="' + esc('Ниже: ' + name) + '"' + (index < draft.items.length - 1 ? '' : ' disabled') + '>↓</button>'
      + '<button type="button" data-p="rm" data-i="' + index + '" aria-label="' + esc('Убрать: ' + name) + '">×</button></li>';
  }).join('');
  const name = '<div class="rd-plan-section"><label class="rd-medit-lbl" for="rd-plan-name">Название</label>'
    + '<input id="rd-plan-name" class="rd-medit-input" maxlength="30" placeholder="'
    + esc(namePlaceholder(focus)) + '" autocomplete="off" value="' + esc(draft.name) + '"></div>';
  const days = '<section class="rd-plan-section"><div class="rd-plan-section-head"><h3>Дни недели</h3><span>Каждую неделю</span></div>'
    + renderWeekdays(assigned, draft.days, 'Дни недели') + '</section>';
  const exercises = '<section class="rd-plan-section"><div class="rd-plan-section-head"><h3 id="rd-plan-exercises-title" tabindex="-1">Упражнения по порядку</h3>'
    + '<span>' + countExercises(draft.items, all) + '</span></div>' + (items ? '<ol class="rd-plan-items">' + items + '</ol>' : '')
    + '<div class="rd-plan-recommendations">' + recommendedExercises(all) + '</div>'
    + '<button type="button" class="rd-plan-addbtn" data-p="pick" data-focus-key="picker">+ Добавить упражнения</button></section>';
  const muscles = renderPlanFocus(focus);
  const inline = view === 'inline';
  return {
    body: (inline ? renderSchedule(plans) : '') + '<div class="rd-plan-form' + (inline ? ' rd-plan-inline' : '') + '">'
      + (inline ? name + exercises + muscles + days : muscles + name + days + exercises) + '</div>',
    footer: '<p class="rd-plan-summary">' + (draft.needsReview ? 'Черновик · ' : '') + daySummary(draft.days) + '</p>'
      + '<p class="rd-medit-err" role="alert"></p><div class="rd-medit-actions">'
      + (draft.id ? '<button type="button" class="rd-medit-cancel rd-plan-del" data-p="delete-review">Удалить</button>'
        : '<button type="button" class="rd-medit-cancel" data-p="back">Отмена</button>')
      + '<button type="button" class="rd-medit-save" data-p="save">Сохранить план</button></div>',
  };
}

function machineOption(machine, all) {
  const library = window.GymMachineLibrary;
  const name = library.labelFor(machine, all);
  const detail = name === machine.n ? [machine.g, machine.location].filter(Boolean).join(' · ') : library.sourceFor(machine, all);
  return '<button type="button" class="rd-plan-option" data-p="toggle-item" data-id="' + machine.id
    + '" data-focus-key="exercise-' + machine.id + '" aria-pressed="' + draft.items.includes(machine.id) + '" aria-label="' + esc(name) + '">'
    + machineImage(machine)
    + '<span class="rd-plan-option-mark" aria-hidden="true">' + UI.icon('plus', 16) + UI.icon('check', 16) + '</span>'
    + '<span class="rd-plan-option-copy"><b>' + esc(machine.n) + '</b><small>' + esc(detail) + '</small></span></button>';
}

function recommendedExercises(all) {
  const focus = draft.focus || [];
  if (!focus.length) return '';
  const matching = all.filter(machine => focus.includes(machine.g));
  // Give each selected muscle group a place before filling the remaining cards.
  const first = focus.map(group => matching.find(machine => machine.g === group)).filter(Boolean);
  const recommended = first.concat(matching.filter(machine => !first.includes(machine))).slice(0, Math.max(4, focus.length));
  return '<h4 id="rd-plan-recommendations-title" tabindex="-1">Рекомендуемые упражнения</h4>'
    + (recommended.length ? '<div class="rd-plan-options">' + recommended.map(machine => machineOption(machine, all)).join('') + '</div>'
      : '<p class="rd-plan-week-note">В твоём списке пока нет тренажёров для выбранных мышц.</p>');
}

function pickerOptions(all) {
  const library = window.GymMachineLibrary;
  const words = library.normalize(query).split(' ').filter(Boolean);
  const groups = pickerGroup === 'Все' ? null : pickerGroup === focusFilter ? draft.focus : [pickerGroup];
  const cards = all.filter(machine => {
    if (groups && !groups.includes(machine.g)) return false;
    const equipment = library.equipmentFor(machine);
    const text = library.normalize([machine.n, machine.g, machine.location, equipment?.name, ...(equipment?.aliases || [])].join(' '));
    return words.every(word => text.includes(word));
  }).map(machine => machineOption(machine, all)).join('');
  return cards || '<div class="rd-plan-picker-empty"><b>' + (all.length ? 'Упражнения не найдены' : 'Здесь пока нет упражнений')
    + '</b><p>' + (all.length ? 'Попробуй другой поиск или создай свой тренажёр.' : 'Создай тренажёр, чтобы добавить его в план.')
    + '</p></div>';
}

function pickerFilters(all) {
  const available = new Set(all.map(machine => machine.g));
  const focus = draft.focus || [];
  const groups = ['Все'];
  if (focus.length > 1 && focus.length < GROUPS.length) groups.push(focusFilter);
  groups.push(...GROUPS.filter(group => available.has(group) || focus.includes(group)));
  return groups.map(group => '<button type="button" class="rd-medit-chip' + (pickerGroup === group ? ' on' : '')
    + '" data-p="picker-group" data-group="' + esc(group) + '" aria-pressed="' + (pickerGroup === group) + '">' + esc(group) + '</button>').join('');
}

function pickerControls(all) {
  return '<div class="rd-plan-picker-tools"><label class="rd-plan-search"><span aria-hidden="true">' + UI.icon('search', 17)
    + '</span><input class="rd-medit-input" type="search" data-p="search" aria-label="Поиск упражнений" autocomplete="off"'
    + ' placeholder="Название или тренажёр" value="' + esc(query) + '"></label>'
    + '<div class="rd-plan-filters" role="group" aria-label="Группы мышц">' + pickerFilters(all)
    + '</div><button type="button" class="rd-plan-create" data-p="create-machine">' + UI.icon('plus', 16) + '<span>Создать тренажёр</span></button></div>';
}

function createPickerMachine(trigger) {
  const owner = box;
  owner.hidden = true;
  owner.inert = true;
  const complete = id => {
    if (box !== owner) return;
    owner.hidden = false;
    owner.inert = false;
    let selected;
    if (id) {
      draft.items.push(id);
      const all = machines();
      const filters = owner.querySelector('.rd-plan-filters');
      const filterPosition = filters.scrollLeft;
      filters.innerHTML = pickerFilters(all);
      filters.scrollLeft = filterPosition;
      refreshPicker(all);
      owner.querySelector('.rd-plan-picker-count').textContent = countExercises(draft.items, all);
      selected = owner.querySelector('[data-p="toggle-item"][data-id="' + id + '"]');
    }
    (selected || trigger).focus({ preventScroll: true });
    selected?.scrollIntoView({ block: 'nearest' });
  };
  const startGroup = GROUPS.includes(pickerGroup) ? pickerGroup : undefined;
  if (!window.gymOpenCustomMachine?.({ name: query.trim(), group: startGroup, onFinish: complete })) complete(null);
}

function refreshPicker(all = machines()) {
  box.querySelector('.rd-plan-options').innerHTML = pickerOptions(all);
}

function draw(resetScroll = false) {
  if (!box) return;
  const scrollTop = resetScroll ? 0 : box.querySelector('.rd-plan-body')?.scrollTop || 0;
  const focusKey = box.contains(document.activeElement) ? document.activeElement.dataset.focusKey : null;
  const all = machines();
  const plans = window.gymPlans();
  let title = 'Мои планы', body, footer = '';
  if (view === 'templates') {
    title = 'Выбрать шаблон';
    body = renderTemplates(plans, all);
  } else if (view === 'saved-template') {
    title = draft.name;
    body = '<p class="rd-plan-summary">Назначить на ' + daySummary(listDays) + ' · ' + countExercises(draft.items, all) + '</p>';
    footer = '<div class="rd-medit-actions"><button type="button" class="rd-medit-cancel" data-p="back">Назад</button>'
      + '<button type="button" class="rd-medit-save" data-p="assign-saved">Назначить план</button></div>';
  } else if (view === 'template') {
    title = templates[templateIndex].name;
    ({ body, footer } = renderTemplate());
  } else if (view === 'edit' || view === 'inline') {
    if (view === 'edit') title = draft.id ? 'Редактировать план' : 'Новый план';
    ({ body, footer } = renderEditor(plans, all));
  } else if (view === 'picker') {
    title = 'Выбрать упражнения';
    body = pickerControls(all) + '<div class="rd-plan-options">' + pickerOptions(all) + '</div>';
    footer = '<div class="rd-medit-actions"><span class="rd-plan-summary rd-plan-picker-count" role="status">' + countExercises(draft.items, all) + '</span>'
      + '<button type="button" class="rd-medit-save" data-p="back">Готово</button></div>';
  } else if (view === 'delete') {
    title = 'Удалить план?';
    body = '<p class="rd-plan-empty">«' + esc(draft.name) + '» будет удалён со всех назначенных дней. Записи тренировок сохранятся.</p>';
    footer = '<div class="rd-medit-actions"><button type="button" class="rd-medit-cancel" data-p="back">Отмена</button><button type="button" class="rd-medit-save" data-p="del">Удалить план</button></div>';
  } else {
    body = renderList(plans);
  }
  box.innerHTML = '<div class="rd-medit-panel rd-plans-panel">' + header(title, view !== 'list' && view !== 'inline') + '<div class="rd-plan-body">' + body + '</div>'
    + (footer ? '<div class="rd-plan-footer">' + footer + '</div>' : '') + '</div>';
  box.querySelector('.rd-plan-body').scrollTop = scrollTop;
  const target = resetScroll ? box.querySelector('h2')
    : [...box.querySelectorAll('[data-focus-key]')].find(element => element.dataset.focusKey === focusKey);
  target?.focus({ preventScroll: true });
}

function back() {
  const returnFromPicker = view === 'picker';
  if (returnFromPicker) view = pickerReturn;
  else if (view === 'delete') {
    view = deleteReturn;
    if (view === 'list') draft = null;
  }
  else if (view === 'template' || view === 'saved-template') { view = 'templates'; draft = null; }
  else { view = 'list'; draft = null; }
  draw(true);
  if (returnFromPicker) {
    box.querySelector('.rd-plan-body').scrollTop = editorScrollTop;
    const heading = box.querySelector('#rd-plan-exercises-title');
    heading.focus({ preventScroll: true });
    heading.scrollIntoView({ block: 'nearest' });
  }
}
function onInput(event) {
  if (event.target.id === 'rd-plan-name' && draft) draft.name = event.target.value;
  if (event.target.dataset.p === 'search') {
    query = event.target.value;
    refreshPicker();
  }
}
function onKeyDown(event) {
  if (event.key !== 'Tab' && event.key !== 'Escape') return;
  if (event.key === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    if (view === 'list' || view === 'inline') close(); else back();
    return;
  }
  const buttons = [...box.querySelectorAll('button:not(:disabled), input:not(:disabled), summary')].filter(el => el.getClientRects().length);
  const first = buttons[0], last = buttons[buttons.length - 1];
  if ((event.shiftKey && document.activeElement === first) || (!event.shiftKey && document.activeElement === last)) {
    event.preventDefault();
    (event.shiftKey ? last : first).focus();
  }
}
function showSavedPlans(ids) {
  ids.forEach(id => inlineDrafts.delete(id));
  const today = (new Date().getDay() + 6) % 7;
  const plan = window.gymPlanFor(today);
  if (plan && ids.includes(plan.id)) {
    close();
    window.gymPlanOpenToday();
    window.gymToast?.('План на сегодня сохранён', null, plan.name);
    return;
  }
  const scheduled = window.gymPlans().filter(saved => ids.includes(saved.id)).flatMap(saved => saved.days);
  const day = listDays.find(day => scheduled.includes(day)) ?? scheduled[0];
  listDays = day === undefined ? [] : [day];
  selectSchedule();
}

function hasFreeSelection() {
  if (listDays.length && listDays.every(day => !window.gymPlanFor(day))) return true;
  listDays = listDays.slice(0, 1);
  selectSchedule();
  return false;
}

function onClick(e) {
  if (e.target === box) { close(); return; }
  const t = e.target.closest('button[data-p]');
  if (!t || t.disabled) return;
  const a = t.dataset.p, i = +t.dataset.i, id = +t.dataset.id;
  if (a === 'close') close();
  else if (a === 'new' && hasFreeSelection()) { newPlan(); draw(true); }
  else if (a === 'templates' && hasFreeSelection()) { view = 'templates'; draw(true); }
  else if (a === 'saved-template') {
    draft = window.gymPlans().find(plan => plan.id === id);
    if (draft) { view = 'saved-template'; draw(true); }
  }
  else if (a === 'assign-saved' && hasFreeSelection()) {
    const plan = window.gymPlans().find(plan => plan.id === draft.id);
    if (!plan) { back(); return; }
    const days = [...new Set((plan.needsReview ? [] : plan.days).concat(listDays))];
    const savedId = window.gymPlanSave({ ...plan, days });
    if (savedId) showSavedPlans([savedId]);
    else back();
  }
  else if (a === 'back') back();
  else if (a === 'plan-focus') togglePlanFocus(i);
  else if (a === 'recommendations') {
    const heading = box.querySelector('#rd-plan-recommendations-title');
    heading.focus({ preventScroll: true });
    heading.scrollIntoView({ block: 'start' });
  }
  else if (a === 'schedule-day') {
    const day = +t.dataset.d;
    const plans = window.gymPlans();
    const schedule = assignedDays(plans);
    if (listDays.includes(day)) listDays = listDays.filter(selected => selected !== day);
    else if (schedule.has(day)) listDays = [day];
    else listDays = listDays.filter(selected => !schedule.has(selected)).concat(day);
    selectSchedule(plans);
  }
  else if (a === 'day') {
    const day = +t.dataset.d;
    draft.days = draft.days.includes(day) ? draft.days.filter(selected => selected !== day) : draft.days.concat(day);
    draw();
  }
  else if (a === 'pick') {
    const focus = draft.focus || [];
    editorScrollTop = box.querySelector('.rd-plan-body').scrollTop;
    query = '';
    pickerGroup = focus.length === 1 ? focus[0] : focus.length > 1 && focus.length < GROUPS.length ? focusFilter : 'Все';
    pickerReturn = view;
    view = 'picker';
    draw(true);
  }
  else if (a === 'picker-group') {
    pickerGroup = t.dataset.group;
    box.querySelectorAll('[data-p="picker-group"]').forEach(button => {
      button.setAttribute('aria-pressed', String(button === t));
      button.classList.toggle('on', button === t);
    });
    refreshPicker();
  }
  else if (a === 'create-machine') createPickerMachine(t);
  else if (a === 'toggle-item') {
    const selected = draft.items.includes(id);
    draft.items = selected ? draft.items.filter(item => item !== id) : draft.items.concat(id);
    if (view !== 'picker') draw();
    else {
      t.setAttribute('aria-pressed', String(!selected));
      box.querySelector('.rd-plan-picker-count').textContent = countExercises(draft.items, machines());
    }
  }
  else if (a === 'rm') { draft.items.splice(i, 1); draw(); }
  else if (a === 'up' || a === 'down') {
    const next = i + (a === 'up' ? -1 : 1);
    if (next < 0 || next >= draft.items.length) return;
    const item = draft.items[i];
    draft.items[i] = draft.items[next];
    draft.items[next] = item;
    draw();
  }
  else if (a === 'save') {
    const err = box.querySelector('.rd-medit-err');
    if (String(draft.name || '').trim().length < 2) {
      err.textContent = 'Название — минимум 2 символа';
      box.querySelector('#rd-plan-name').focus();
      return;
    }
    if (!draft.id && !draft.days.length) { err.textContent = 'Выбери день тренировки'; return; }
    if (draft.days.some(day => {
      const plan = window.gymPlanFor(day);
      return plan && plan.id !== draft.id;
    })) { err.textContent = 'Один из дней уже занят другим планом'; return; }
    const savedId = window.gymPlanSave(draft);
    if (!savedId) { err.textContent = 'Добавь хотя бы одно упражнение'; return; }
    showSavedPlans([savedId]);
  }
  else if (a === 'delete-review') {
    deleteReturn = view;
    view = 'delete';
    draw(true);
  }
  else if (a === 'del') {
    window.gymPlanDelete(draft.id);
    inlineDrafts.delete(draft.id);
    selectSchedule();
  }
  else if (a === 'tpl' && view === 'templates' && listDays.length >= templates[i]?.sessions) {
    templateIndex = i; view = 'template'; draw(true);
  }
  else if (a === 'confirm-template' && view === 'template' && hasFreeSelection()) {
    const existing = new Set(window.gymPlans().map(plan => plan.id));
    if (!window.gymPlanAddTemplate(templateIndex, listDays)) { draw(); return; }
    const savedIds = window.gymPlans().filter(plan => !existing.has(plan.id)).map(plan => plan.id);
    showSavedPlans(savedIds);
  }
}

/* ---------- список обновлений (сборки) + окно «Что нового» (один раз на последнюю сборку) ---------- */
const CHANGELOG = [
  { version: '2026-12-13', label: '13.12', date: '13 декабря', title: 'Тренажёры с фото', items: [
    'В каталоге 13 тренажёров и 22 упражнения. Фото видно в списке и внутри тренажёра.',
    'Личные тренажёры сохранены. Если найдём похожий, на карточке можно будет выбрать фото из каталога.',
    'Дневник питания запоминает выбранную дату. Прошлые дни открываются в привычном оформлении.',
  ] },
  { version: '2026-10-31.2', label: '31.10 · 2', date: '31 октября', title: 'Карточки в профиле', items: [
    'В начале Профиля — три квадратные карточки: текущий вес, бицепс и число тренировок',
    'Нажми на вес или бицепс, чтобы записать новый замер',
  ] },
  { version: '2026-10-31', label: '31.10', date: '31 октября', title: 'Замеры в профиле', items: [
    'Вес и обхват бицепса — в начале Профиля, под аватаром и именем',
    'Текущий вес берётся из того же журнала, что и на вкладке «Вес», и обновляется сразу после записи',
  ] },
  { version: '2026-10-30', label: '30.10', date: '30 октября', title: 'Замеры тела', items: [
    'В начале Настроек — быстрый доступ к записи веса и обхвата бицепса в сантиметрах',
    'Замеры бицепса сохраняются по дням и входят в экспорт данных',
  ] },
  { version: '2026-10-25', label: '25.10', date: '25 октября', title: 'Фон приложения', items: [
    'В Настройках появился выбор фона: стандартный, «Серебро» и своё фото',
    'Выбор сохраняется после перезапуска, фон подстраивается под темы White и Black',
    'В White фон можно дополнительно осветлить, в Black — затемнить',
  ] },
  { version: '2026-10-15.3', label: '15.10 · 3', date: '15 октября', title: 'Тренировка под себя', items: [
    'Плашку «Составить план» можно скрыть крестиком — план тренировок теперь в Профиле',
    'В Настройках можно выбрать, какие группы мышц показывать на экране «Тренировка»',
    'Убран счётчик «0 из N упражнений»',
  ] },
  { version: '2026-10-15.2', label: '15.10 · 2', date: '15 октября', title: 'Анимации в питании', items: [
    'Новые карточки блюд: белки, углеводы и жиры отдельными плашками, иконки приёмов пищи',
    '☆ теперь у каждого блюда — сохраняй в избранное одно блюдо',
    'Удалить и ☆ можно отменить: пока горит красный круг, нажми стрелку',
    'Распознавание фото — новая анимация с секундомером',
  ] },
  { version: '2026-10-15', label: '15.10', date: '15 октября', title: 'Неделя питания', items: [
    'В Питании нажми на «Сегодня» — откроется вся неделя: калории и БЖУ по каждому дню',
    'Нажми на прошедший день — можно дописать то, что забыл',
  ] },
  { version: '2026-10-10.3', label: '10.10 · 3', date: '10 октября', title: 'Жесты и анимации', items: [
    'Свайп влево / вправо — между Тренировкой, Весом, Питанием и Историей, с растворением экранов',
    'Свайп от левого края — назад',
    'Шторки закрываются свайпом вниз',
    'Удерживай + или − — вес меняется быстро',
    'Плотная вибрация при смене веса',
    'Свайп подхода влево — удалить',
    'Список обновлений внизу настроек',
  ] },
  { version: '2026-10-10', label: '10.10', date: '10 октября', title: 'Подходы и планы', items: [
    'Каждый подход записывается отдельно — кнопкой «Записать», рекорд считается сам',
    'Свободные веса, свой вес и упражнения на время, группа «Пресс»',
    'Планы тренировок по дням недели',
    'Карандаш у тренажёра: название, группа, фото, подходы и шаг веса',
    'Запись за прошедший день, прошедшие дни затемнены',
  ] },
  { version: '2026-10-08', label: '08.10', date: '8 октября', title: 'Удобство', items: [
    'EpyFit на рабочем столе: кнопка в чате, /home и пункт в настройках',
    'Тумблер «Неделя / Месяц», новое окно «Записать вес»',
    'Вода и избранное в питании без прыжков экрана',
    'Один фон на весь экран, правки знакомства и истории',
  ] },
  { version: '2026-10-07', label: '07.10', date: '7 октября', title: 'Первый запуск', items: [
    'Мини-приложение в Telegram с синхронизацией между устройствами',
    'Распознавание еды по фото, тексту и штрихкоду',
    'Экран «Тренировка» в новом дизайне, кольцо калорий',
  ] },
];
window.GymChangelog = CHANGELOG;
const WHATS_NEW = CHANGELOG[0];
window.gymChangelogHtml = function () {
  return '<section class="settsec rd-chlog"><h2>Обновления</h2><div class="settcard cm rd-chlog-card">' + CHANGELOG.map((c, i) =>
    '<details class="rd-chlog-item"' + (i === 0 ? ' open' : '') + '><summary><b>' + esc(c.title) + '</b><span>' + esc(c.date) + (i === 0 ? ' · новое' : '') + '</span></summary><ul>' + c.items.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul></details>').join('') + '</div></section>';
};
const SEEN_KEY = 'gym_whatsnew_seen';
function whatsNew() {
  let seen = null; try { seen = localStorage.getItem(SEEN_KEY); } catch (_) {}
  if (seen === WHATS_NEW.version) return;
  const st = window.GymRedesignCatalog && window.GymRedesignCatalog.snapshot();
  if (!st) return;
  if (!st.onboarded) { try { localStorage.setItem(SEEN_KEY, WHATS_NEW.version); } catch (_) {} return; } // новичку показывать нечего
  const w = document.createElement('div'); w.className = 'rd-medit rd-whatsnew'; w.setAttribute('role', 'dialog'); w.setAttribute('aria-modal', 'true'); w.setAttribute('aria-label', 'Обновление');
  w.innerHTML = '<div class="rd-medit-panel rd-wn-panel"><div class="rd-wn-badge">Обновление · ' + WHATS_NEW.date + '</div><b class="rd-wn-title">' + esc(WHATS_NEW.title) + '</b><ul class="rd-wn-list">' + WHATS_NEW.items.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul><button type="button" class="rd-medit-save rd-wn-ok">Понятно</button><small class="rd-wn-more">Все обновления — внизу настроек</small></div>';
  const done = () => { try { localStorage.setItem(SEEN_KEY, WHATS_NEW.version); } catch (_) {} w.classList.remove('on'); setTimeout(() => w.remove(), 220); };
  w.addEventListener('click', (e) => { if (e.target === w || e.target.closest('.rd-wn-ok')) done(); });
  document.body.append(w); requestAnimationFrame(() => w.classList.add('on'));
}
window.gymWhatsNew = whatsNew;
// показываем, когда приложение уже на экране и знакомство пройдено
let tries = 0;
(function wait() { if (++tries > 40) return; const ready = document.querySelector('#appcontent .rd-workout, #appcontent .rd-approved-nutrition, #appcontent .top'); const ob = document.querySelector('.obscr'); if (ob) { try { localStorage.setItem(SEEN_KEY, WHATS_NEW.version); } catch (_) {} return; } // идёт знакомство — новичку «что нового» не нужно
  if (ready) setTimeout(whatsNew, 500); else setTimeout(wait, 250); })();
})();
