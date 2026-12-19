/* Shared, filesystem-backed image library. No product state is stored here. */
(() => {
  'use strict';
  const base = new URL('../', document.currentScript.src);
  let catalog = {schema: 1, slots: []};
  let manifest = {schema: 1, revision: 0, items: {}};
  let machines = [];
  let fetching = null;
  const listeners = new Set();
  const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('gym-equipment-v1') : null;
  const absolute = path => new URL(path, base).href;
  function changed() {
    listeners.forEach(fn => { try { fn(); } catch (error) { console.error(error); } });
    window.dispatchEvent(new Event('gym-equipment:change'));
  }
  async function readOptional(path) {
    try { const response = await fetch(absolute(path), {cache: 'no-store'}); return response.ok ? response.json() : null; }
    catch (_) { return null; }
  }
  async function read(path) {
    const response = await fetch(absolute(path), {cache: 'no-store'});
    if (!response.ok) throw new Error('Библиотека фотографий недоступна. Обновите страницу.');
    return response.json();
  }
  function validState(value) { return value?.schema === 1 && value.items && typeof value.items === 'object' && !Array.isArray(value.items) && Number.isInteger(value.revision) && value.revision >= 0; }
  async function refresh() {
    if (fetching) return fetching;
    fetching = (async () => {
      const [nextCatalog, nextManifest, nextMachines] = await Promise.all([read('equipment/catalog.json'), read('equipment/overrides.json'), readOptional('equipment/machines.json')]);
      if (nextCatalog.schema !== 1 || !Array.isArray(nextCatalog.slots) || !validState(nextManifest)) throw new Error('Не удалось прочитать библиотеку фотографий.');
      const newer = nextManifest.revision >= manifest.revision;
      const listed = Array.isArray(nextMachines?.machines) ? nextMachines.machines : machines;
      const different = JSON.stringify(catalog) !== JSON.stringify(nextCatalog) || JSON.stringify(machines) !== JSON.stringify(listed) || newer && JSON.stringify(manifest) !== JSON.stringify(nextManifest);
      catalog = nextCatalog;
      machines = listed;
      if (newer) manifest = nextManifest;
      if (different) changed();
      return manifest;
    })().finally(() => { fetching = null; });
    return fetching;
  }
  function current(key) { return manifest.items[key] || null; }
  // Make bundled photos available synchronously before the optional manifest loads.
  const series = new Map((window.GymMachineLibrary?.equipment() || []).filter(item => item.photo)
    .map(item => [item.slug, item.photo]));
  // Height and vertical centre (%) for each square studio photo, measured at the feet and top.
  const framing = new Map([
    ['lat-pulldown', [124, 46.8]],
    ['hack-squat', [141, 47.3]],
    ['gravitron', [114, 46.9]],
    ['shoulder-press', [140, 52.2]],
    ['leg-press', [147, 50.6]],
    ['incline-chest-press', [140, 48.2]],
    ['cable-crossover', [138, 49.3]],
    ['smith', [131, 48.3]],
    ['leg-extension', [132, 48.3]],
    ['plate-pulldown', [136, 45.2]],
    ['hip-adduction-abduction', [147, 49]],
    ['biceps-curl', [140, 48.1]],
    ['plate-row', [146, 47]]
  ]);
  const studio = new Map();
  for (const [slug, [height, centre]] of framing) {
    const path = series.get(slug);
    if (!path) continue;
    const stem = '../equipment/silver/studio2/' + (slug === 'plate-pulldown' ? 'plate-pulldown-floor' : slug);
    studio.set('../' + path, {
      height, centre, original: slug === 'plate-row',
      detail: slug === 'plate-row' ? '../equipment/silver/plate-row-studio-cutout.webp' : stem + '.webp'
    });
  }
  function studioPhoto(src, theme) {
    return theme === 'white' ? studio.get(src) : undefined;
  }
  function bundled(key) {
    const parts = key?.split('/');
    return parts?.length === 3 && ['overview', 'detail'].includes(parts[1]) &&
      ['black', 'white'].includes(parts[2]) && series.get(parts[0]);
  }
  function resolve(key) {
    const photo = bundled(key);
    // Square studio images belong exclusively to the Silver detail screen.
    const detail = photo && key.endsWith('/detail/white') && studioPhoto('../' + photo, 'white')?.detail;
    const path = current(key)?.url || (detail && detail.slice(3)) || photo || catalog.slots.find(slot => slot.key === key)?.defaultUrl;
    return path ? absolute(path) : null;
  }
  /* Display names never resolve photos. Personal records need explicit catalog provenance. */
  function slugFor(reference) {
    const id = typeof reference === 'string' && reference.startsWith('equipment:')
      ? reference : window.GymMachineLibrary?.equipmentFor(reference)?.id;
    if (id && series.has(id.slice('equipment:'.length))) return id.slice('equipment:'.length);
    return id ? machines.find(item => item.id === id)?.slug || null : null;
  }
  function hasPhoto(key) { return !!(current(key) || bundled(key) || catalog.slots.find(slot => slot.key === key)?.defaultUrl); }
  function ownKey(reference, screen, theme) {
    const slug = slugFor(reference);
    const key = slug ? slug + '/' + screen + '/' + theme : null;
    return key && hasPhoto(key) ? key : null;
  }
  /* Заглушка, пока у тренажёра нет своего фото: графит и гантель (как в утверждённом дизайне). */
  function placeholder(theme) {
    const white = theme === 'white';
    const a = white ? '#dcdbd6' : '#1b1c1f', b = white ? '#c9c8c2' : '#36373b', ink = white ? '#ff510c' : '#fcfcfc';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 260" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="400" height="260" fill="url(#g)"/><g transform="translate(134 110)" fill="${ink}" opacity="${white ? '.85' : '.55'}"><rect x="28" y="17" width="76" height="6" rx="3"/><rect x="12" y="0" width="14" height="40" rx="4"/><rect x="106" y="0" width="14" height="40" rx="4"/><rect x="0" y="8" width="10" height="24" rx="3"/><rect x="122" y="8" width="10" height="24" rx="3"/></g></svg>`;
    return 'data:image/svg+xml,' + encodeURIComponent(svg);
  }
  function photoKey(reference, fallback, screen, theme) { return ownKey(reference, screen, theme); }
  async function write(action, body) {
    let response;
    try { response = await fetch(absolute('equipment/api/' + action), {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)}); }
    catch (_) { throw new Error('Не удалось сохранить фото. Проверьте, что локальный сайт запущен.'); }
    let value;
    try { value = await response.json(); }
    catch (_) { throw new Error('Замена фото доступна при запуске сайта через serve.py.'); }
    if (!response.ok) throw new Error(value.error || 'Не удалось сохранить фото.');
    if (!validState(value)) throw new Error('Сервер не подтвердил сохранение фото.');
    if (value.revision >= manifest.revision) { manifest = value; changed(); }
    channel?.postMessage({revision: value.revision});
    return manifest;
  }
  async function save(key, file) {
    if (!catalog.slots.some(slot => slot.key === key)) throw new Error('Такого фото нет в библиотеке.');
    if (!file || !file.size || file.size > 25 * 1024 * 1024) throw new Error('Выберите изображение размером до 25 МБ.');
    const data = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(',')[1]);
      reader.onerror = () => reject(new Error('Не удалось прочитать выбранный файл.'));
      reader.readAsDataURL(file);
    });
    return write('save', {key, filename: file.name, mime: file.type, data});
  }
  const ready = refresh();
  // Frames may start before the preview server is ready. Defaults still render.
  ready.catch(() => {});
  window.GymEquipment = {
    ready, refresh, resolve, current, studioPhoto,
    getCatalog: () => catalog,
    getManifest: () => manifest,
    getMachines: () => machines.filter(item => !item.retired),
    slugFor, hasPhoto, photoKey, ownKey, placeholder,
    save, reset: key => write('reset', {key}),
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); }
  };
  // Only the local photo editor has a writable, live manifest.
  if (document.documentElement?.hasAttribute('data-static-equipment')) return;
  channel?.addEventListener('message', () => refresh().catch(() => {}));
  window.addEventListener('focus', () => refresh().catch(() => {}));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh().catch(() => {}); });
  // Cross-browser changes reach visible comparison frames without reloading them.
  setInterval(() => { if (!document.hidden) refresh().catch(() => {}); }, 5000);
})();

;
// Materials and assets over native UI. Product event hooks and editing state stay native.
(() => {
'use strict';
let scheduled=false;
const PLATE_ICON='<svg width="132" height="84" viewBox="0 0 132 84" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="66" cy="42" r="32"/><circle cx="66" cy="42" r="21" stroke-dasharray="1.5 5" opacity=".75"/><path d="M12 12v14a6 6 0 0 0 12 0V12M18 12v14M18 32v40"/><path d="M114 72V12c5 4 7 12 7 22h-7"/></svg>';
function image(src,className,alt=''){const el=document.createElement('img');el.src=src;el.className=className;el.alt=alt;return el;}
function present(){
 scheduled=false;
 const white=document.documentElement.dataset.redesignTheme==='white';
 const shell=document.querySelector('.screen');if(!shell)return;
 const store=window.GymEquipment,theme=white?'white':'black';
 const placeholder=()=>store?.placeholder?.(theme)||'';
 // The temporary native list is replaced by workout-presentation in the same frame.
 // Don't clone state or request every original before lazy cards are mounted.
 let state;
 shell.querySelectorAll('.phg').forEach(el=>{
  if(window.GymRedesignCatalog && el.closest('#appcontent .mlist'))return;
  if(el.querySelector('img'))return;
  const tile=el.closest('.mtile');
  state ??= window.GymRedesignCatalog?.snapshot();
  const record=state?.m.find(m=>m.id===Number(tile?.querySelector('[data-a="open"]')?.dataset.v));
  const reference=window.GymMachineLibrary.equipmentFor(record)?.id||'';
  const key=store?.ownKey(reference,'overview',theme);
  const photo=image(key?store.resolve(key):placeholder(),'rd-equipment');photo.dataset.equipmentRef=reference;
  el.replaceChildren(photo);el.classList.add('rd-equipment-frame');
 });
 const hero=shell.querySelector('.mhero-ph');
 if(hero&&!hero.querySelector('img')){
  const record=window.GymRedesignCatalog?.machineData()?.machine;
  const reference=window.GymMachineLibrary.equipmentFor(record)?.id||'';
  const key=store?.ownKey(reference,'detail',theme);
  const photo=image(key?store.resolve(key):placeholder(),'rd-equipment');photo.dataset.equipmentRef=reference;
  hero.replaceChildren(photo);hero.classList.add('rd-equipment-frame');
 }
 // Explicit catalog references only. Personal uploads never enter this binding.
 shell.querySelectorAll('img.rd-equipment').forEach(el=>{
  const key=store?.ownKey(el.dataset.equipmentRef,'overview',theme);
  const resolved=key?store.resolve(key):placeholder();
  if(el.src!==resolved)el.src=resolved;
 });
 // Видоискатель камеры: аккуратная рамка с уголками и значком тарелки вместо демонстрационного фото.
 const finder=shell.querySelector('.kc-frame.f');
 if(finder&&!finder.querySelector('.rd-finder-ui')){
  finder.innerHTML='<i class="c tl"></i><i class="c tr"></i><i class="c bl"></i><i class="c br"></i><div class="rd-finder-ui">'+PLATE_ICON+'</div>';
  finder.classList.add('rd-photo-finder');
 }
 const foodFigure=shell.querySelector('.km-fig.food');
 if(foodFigure&&!foodFigure.querySelector('img,.rd-finder-ui')){foodFigure.innerHTML='<div class="rd-finder-ui">'+PLATE_ICON+'</div>';foodFigure.classList.add('rd-photo-finder');}
 shell.querySelectorAll('.kn-arc>svg').forEach(svg=>{
  const paths=[...svg.querySelectorAll('path')];
  if(!svg.querySelector('defs')){
   const defs=document.createElementNS('http://www.w3.org/2000/svg','defs');
   defs.innerHTML='<linearGradient id="rd-steel-scale" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#8b949b"/><stop offset=".28" stop-color="#f4f7f8"/><stop offset=".5" stop-color="#a4adb3"/><stop offset=".72" stop-color="#eef1f2"/><stop offset="1" stop-color="#8b969d"/></linearGradient>';
   svg.prepend(defs);
   const inner=document.createElementNS('http://www.w3.org/2000/svg','path');
   inner.setAttribute('d','M 42 158 A 108 108 0 0 1 258 158');inner.setAttribute('fill','none');inner.setAttribute('stroke','var(--rd-rim)');inner.setAttribute('stroke-width','1');inner.classList.add('rd-inner-scale');svg.append(inner);
  }
  const track=paths[0];if(track){track.style.stroke=white?'url(#rd-steel-scale)':'var(--rd-rim)';track.setAttribute('stroke-width',white?'7':'1.5');track.setAttribute('stroke-linecap','butt');if(white)track.setAttribute('stroke-dasharray','3 3');else track.removeAttribute('stroke-dasharray');}
  if(paths[1]&&!paths[1].classList.contains('rd-inner-scale'))paths[1].setAttribute('stroke-width',white?'5':'3');
 });
 // Native recipe/favorite card illustrations remain descriptive; use a consistent line icon weight.
 shell.querySelectorAll('svg[stroke="currentColor"]').forEach(el=>{if(el.getAttribute('stroke-width')==='3')el.setAttribute('stroke-width','1.8');});
}
function schedule(){if(scheduled)return;scheduled=true;requestAnimationFrame(present);}
window.addEventListener('gym-redesign:view',schedule);
window.addEventListener('gym-equipment:change',schedule);
const shell=document.querySelector('.screen');
if(shell)new MutationObserver(schedule).observe(shell,{subtree:true,childList:true});
schedule();
})();

;
// User-provided anatomy photographs inside the native muscle-group buttons.
// The native group values, selection, labels, and save behavior are untouched.
(() => {
  'use strict';
  const assets = {
    'Грудь': ['chest', 'torso'],
    'Спина': ['back', 'torso'],
    'Ноги': ['front-thighs', 'legs'],
    'Руки': ['arms', 'torso'],
    'Бицепс': ['arms', 'torso'],
    'Трицепс': ['arms', 'torso'],
    // The supplied set has a shared arms illustration. This crop shows only
    // the neutral shoulders above the highlighted arms; it adds no new anatomy.
    'Плечи': ['arms', 'shoulders']
  };
  let scheduled = false;

  function present() {
    scheduled = false;
    const theme = document.documentElement.dataset.redesignTheme;
    if (theme !== 'black' && theme !== 'white') return;
    document.querySelectorAll('.addsheet .addgrp .grpbtn[data-a="grp"]').forEach(button => {
      const anatomy = assets[button.dataset.v];
      if (!anatomy) return;
      let frame = button.querySelector('.rd-anatomy');
      if (!frame) {
        frame = document.createElement('span');
        frame.className = 'rd-anatomy rd-anatomy--' + anatomy[1];
        frame.setAttribute('aria-hidden', 'true');
        const img = document.createElement('img');
        img.alt = '';
        img.decoding = 'async';
        img.draggable = false;
        frame.append(img);
        button.querySelector(':scope > svg')?.remove();
        button.prepend(frame);
        button.classList.add('rd-anatomy-button');
      }
      const src = '../assets/anatomy-groups/' + theme + '/' + anatomy[0] + '.png';
      const img = frame.querySelector('img');
      if (img.getAttribute('src') !== src) img.setAttribute('src', src);
    });
  }

  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(present);
  }
  const shell = document.querySelector('.screen');
  if (shell) new MutationObserver(schedule).observe(shell, { subtree: true, childList: true });
  new MutationObserver(schedule).observe(document.documentElement, {
    attributes: true, attributeFilter: ['data-redesign-theme']
  });
  window.addEventListener('gym-redesign:view', schedule);
  schedule();
})();

;
// Both materials present the same native kcal bars, weight line and daily-goal line.
// Native kiChart owns all coordinates, scales, dates and period changes.
(() => {
 'use strict';
 let pending=false;
 function present(){
  pending=false;
  document.querySelectorAll('.ki-chart').forEach(chart=>{
   if(!chart.querySelector(':scope > .ki-svg > svg'))return;
   if(chart.dataset.rdChartKind!=='combined-native')chart.dataset.rdChartKind='combined-native';
   if(chart.dataset.rdChartSeries!=='kcal,weight,goal')chart.dataset.rdChartSeries='kcal,weight,goal';
  });
 }
 function schedule(){if(pending)return;pending=true;requestAnimationFrame(present);}
 const shell=document.querySelector('.screen');
 if(shell)new MutationObserver(schedule).observe(shell,{subtree:true,childList:true,attributes:true,attributeFilter:['data-rd-chart-kind','data-rd-chart-series']});
 window.addEventListener('gym-redesign:view',schedule);
 schedule();
})();

;
/* Shared original03 markup and White visual adapter. No product handlers are duplicated. */
window.GYM={screens:[],register(def){this.screens.push({...def,width:393,height:852})}};
const legacyPaths={back:'<path d="m15 5-7 7 7 7"/>',next:'<path d="m9 5 7 7-7 7"/>',arrow:'<path d="M4 12h15m-6-6 6 6-6 6"/>',plus:'<path d="M12 4v16M4 12h16"/>',minus:'<path d="M4 12h16"/>',close:'<path d="m6 6 12 12M6 18 18 6"/>',search:'<circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/>',star:'<path d="m12 2 3.1 6.2 6.9 1-5 4.8 1.2 6.8L12 18l-6.2 3.2L7 14 2 9.2l7-1Z"/>',pencil:'<path d="m4 16-1 5 5-1L21 7l-4-4Z M14 6l4 4"/>',camera:'<path d="M3 7h4l2-3h6l2 3h4v14H3Z"/><circle cx="12" cy="14" r="5"/>',fork:'<path d="M5 2v6c0 3 5 3 5 0V2M7.5 2v20M18 2c-4 3-4 10 0 10V2 22"/>',weight:'<rect x="3" y="3" width="18" height="18" rx="5"/><path d="M7 8a6 6 0 0 1 10 0M12 6v5"/>',history:'<path d="M4 7A9 9 0 1 1 3 14M3 3v5h5M12 6v6l4 2"/>',dumbbell:'<path d="M3 9v6M6 6v12M18 6v12M21 9v6M6 12h12"/>',gear:'<path d="m9 2-1 3-3 1-3 5 2 2 1 4 4 4 3-1 3 1 4-4 1-4 2-2-3-5-3-1-1-3Z"/><circle cx="12" cy="12" r="4"/>',bars:'<path d="M4 20V14M10 20V8M16 20V3M22 20V10"/>',home:'<path d="m3 11 9-8 9 8v10h-7v-7h-4v7H3Z"/>',water:'<path d="M12 2c-3 5-8 10-8 14a8 8 0 0 0 16 0c0-4-5-9-8-14Z"/>',trophy:'<path d="M7 3h10v7a5 5 0 0 1-10 0ZM7 5H3v4c0 3 3 5 5 5M17 5h4v4c0 3-3 5-5 5M12 15v5M7 22h10"/>',badge:'<circle cx="12" cy="8" r="6"/><path d="m8 13-2 9 6-3 6 3-2-9"/>',target:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 2v6M17 2v6M3 10h18"/>',help:'<circle cx="12" cy="12" r="10"/><path d="M9 8c0-4 7-4 7 0 0 3-4 3-4 6M12 17v1"/>',check:'<path d="m4 12 5 5L20 6"/>',menu:'<circle cx="12" cy="4" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="20" r="1"/>'};

const escapeAttr=s=>String(s).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');
const spriteNames={arrow:'arrow',next:'chevron',back:'chevron',plus:'plus',minus:'minus',check:'check',close:'close',search:'search',star:'star',dumbbell:'dumbbell',calendar:'calendar',bars:'chart',history:'timer',user:'user',signal:'signal',battery:'battery',wifi:'wifi',pause:'pause',play:'play'};
const iconLabels={back:'Назад',next:'Далее',arrow:'Далее',plus:'Добавить',minus:'Уменьшить',close:'Закрыть',search:'Поиск',star:'Избранное',pencil:'Изменить',camera:'Камера',fork:'Питание',weight:'Вес',history:'История',dumbbell:'Тренировки',gear:'Настройки',bars:'Статистика',home:'Главная',water:'Вода',trophy:'Достижения',badge:'Награды',target:'Цель',calendar:'Календарь',help:'Помощь',check:'Готово',menu:'Меню'};
let navIconSerial=0;
window.UI={
 icon(name,size=20){const sprite=spriteNames[name];return `<svg class="ui-icon${name==='back'?' ui-icon-back':''}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${sprite?`<use href="../fitness-ui-kit/assets/icons.svg#f-${sprite}"/>`:legacyPaths[name]||legacyPaths.plus}</svg>`},
 text(text,role='body',extraClass=''){return `<div class="ui-${role} ${extraClass}" data-type-role="${role}">${text}</div>`},
 iconButton(name,action='',cls=''){return `<button type="button" class="ui-icon-button icon-btn ${cls}" aria-label="${iconLabels[name]||name}" data-action="${action}">${this.icon(name)}</button>`},
 button(label,action='demo',variant='primary',iconName=''){return `<button type="button" class="ui-button ui-button-${variant} ${variant==='primary'?'pill':''}" data-action="${action}"><span class="button-label">${label}</span>${iconName?`<span class="ui-button-icon">${this.icon(iconName,19)}</span>`:''}</button>`},
 input(value,label,key='',cls=''){return `<input class="ui-input ${cls}" aria-label="${escapeAttr(label)}" ${key?`data-value="${key}"`:''} value="${escapeAttr(value)}" ${/number|numeric|stepper/.test(cls)?'inputmode="decimal"':''}>`},
 photo(asset,cls='',style=''){return `<img class="ui-photo ${cls}" src="assets/${asset}" alt="" style="${style}">`},
 panel(html,cls=''){return `<div class="ui-panel ${cls}">${html}</div>`},
 header(title='',left='back',right=''){return `<header class="ui-header">${left?this.iconButton(left,left==='back'?'back':left==='gear'?'settings':left):'<span class="ui-header-spacer"></span>'}${title?this.text(title,'caption','ui-header-label'):''}${right?this.iconButton(right,right==='gear'?'settings':right==='menu'?'menu':right):'<span class="ui-header-spacer"></span>'}</header>`},
 status(){return '<div class="ui-safe-top" aria-hidden="true"></div>'},
 home(){return '<div class="ui-home-safe" aria-hidden="true"><div class="ui-home-indicator"></div></div>'},
 greeting(action=''){return `<div class="ui-greeting">${this.photo('avatar-outline-10.png','ui-greeting-avatar')}<div class="ui-greeting-copy">${this.text('ДОБРЫЙ ДЕНЬ!','greeting-eyebrow','ui-muted')}${this.text('Epy','greeting-name')}</div>${action?this.iconButton('gear',action):''}</div>`},
 navIcon(name){const paths={dumbbell:'<rect x="2.5" y="7.5" width="3" height="9" rx="1"/><rect x="5.5" y="5.5" width="3" height="13" rx="1"/><path d="M8.5 12h7"/><rect x="15.5" y="5.5" width="3" height="13" rx="1"/><rect x="18.5" y="7.5" width="3" height="9" rx="1"/>',weight:'<path d="M5.5 3h13c1.5 0 2.7 1.2 2.5 2.7l-2 14a2 2 0 0 1-2 1.3H7a2 2 0 0 1-2-1.3l-2-14C2.8 4.2 4 3 5.5 3Z"/><path d="m7.2 7 1.5 2.4 3.3-.8 3.3.8 1.5-2.4M12 5.5v3"/>',fork:'<path d="M3.5 2v5.5c0 3.5 7 3.5 7 0V2M7 2v20M3.5 6.5h7M20.5 2c-4 .5-5.5 5-5.5 11h5.5M20.5 2v20"/>',history:'<path d="M3.5 7A10 10 0 1 1 2 13M1.5 4.5l2 3 3-2M12 6v6h4.5"/>'};const silver=`nav-silver-${++navIconSerial}`;return `<svg class="ui-icon ui-nav-icon" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="url(#${silver})" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><defs><linearGradient id="${silver}" gradientUnits="userSpaceOnUse" x1="12" y1="0" x2="12" y2="24"><stop offset="0" stop-color="#a5aaa8"/><stop offset=".24" stop-color="#d2d5d2"/><stop offset=".47" stop-color="#919795"/><stop offset=".65" stop-color="#bec3bf"/><stop offset=".85" stop-color="#727977"/><stop offset="1" stop-color="#afb5b1"/></linearGradient></defs>${paths[name]}</svg>`},
 nav(active){const list=[['dumbbell','Тренировки'],['weight','Вес'],['fork','Питание'],['history','История']];return `<nav class="ui-bottom-nav bottom-nav" aria-label="Нижняя навигация">${list.map(([key,label])=>`<button type="button" class="ui-nav-item nav-item ${active===key?'selected':''}" data-action="nav:${key}" aria-label="${label}" aria-pressed="${active===key}">${this.navIcon(key)}<span>${label}</span></button>`).join('')}</nav>`},
 calendar(days,active){return `<div class="ui-calendar calendar">${days.map((day,i)=>`<button type="button" class="ui-day day ${i===active?'selected':''}" data-action="calendar" aria-pressed="${i===active}"><small>${['Пн','Вт','Ср','Чт','Пт','Сб','Вс'][i]}</small><strong>${day}</strong></button>`).join('')}</div>`},
 page(html,options={}){const {header='',className='',system=true}=options;const nav=options.nav||this.nav(className.startsWith('food-')||className==='na-page'?'fork':className==='ta-page'||className==='ta-detail-page'?'dumbbell':'');return `<div class="ui-page ${className}">${system?this.status():''}${header}<div class="ui-scroll" tabindex="-1"><div class="ui-content">${html}</div></div>${nav}${this.home()}</div>`}
};
// Existing local-only interaction handlers share the same icon factory.
const icon=(name,size=20)=>UI.icon(name,size);
const bl=text=>`<span class="button-label">${text}</span>`;

// Action glyphs are the original reference contours, scaled to the 393 px viewport.
const nutritionActionIcons={"star":"<svg class=\"ui-icon na-action-icon na-action-icon-star\" viewBox=\"0 0 43 41\" fill=\"none\" aria-hidden=\"true\"><path d=\"M19,0L23,0L23,1L24,1L24,3L25,3L25,6L26,6L26,8L27,8L27,11L28,11L28,12L33,12L33,13L42,13L42,15L43,15L43,17L42,17L42,18L41,18L41,19L40,19L40,20L39,20L39,21L37,21L37,22L36,22L36,23L35,23L35,24L34,24L34,25L33,25L33,26L32,26L32,27L33,27L33,31L34,31L34,35L35,35L35,40L34,40L34,41L31,41L31,40L29,40L29,39L27,39L27,38L26,38L26,37L24,37L24,36L23,36L23,35L19,35L19,36L18,36L18,37L16,37L16,38L14,38L14,39L13,39L13,40L11,40L11,41L8,41L8,40L7,40L7,35L8,35L8,30L9,30L9,27L10,27L10,26L9,26L9,25L8,25L8,24L7,24L7,23L6,23L6,22L5,22L5,21L4,21L4,20L3,20L3,19L2,19L2,18L1,18L1,17L0,17L0,14L1,14L1,13L9,13L9,12L14,12L14,11L15,11L15,8L16,8L16,6L17,6L17,4L18,4L18,1L19,1ZM20,5L20,8L19,8L19,10L18,10L18,13L17,13L17,15L16,15L16,16L5,16L5,18L7,18L7,19L8,19L8,20L9,20L9,21L10,21L10,22L11,22L11,23L12,23L12,24L13,24L13,28L12,28L12,32L11,32L11,36L13,36L13,35L14,35L14,34L16,34L16,33L17,33L17,32L19,32L19,31L23,31L23,32L24,32L24,33L26,33L26,34L27,34L27,35L29,35L29,36L31,36L31,33L30,33L30,30L29,30L29,26L28,26L28,25L29,25L29,23L31,23L31,22L32,22L32,21L33,21L33,20L34,20L34,19L35,19L35,18L37,18L37,16L27,16L27,15L25,15L25,13L24,13L24,10L23,10L23,8L22,8L22,5Z\" fill=\"#727875\" fill-rule=\"evenodd\"/><path d=\"M19,0L23,0L23,2L24,2L24,4L25,4L25,7L26,7L26,9L27,9L27,11L28,11L28,12L29,12L29,13L41,13L41,14L42,14L42,17L41,17L41,18L40,18L40,19L39,19L39,20L38,20L38,21L37,21L37,22L36,22L36,23L35,23L35,24L34,24L34,25L32,25L32,28L33,28L33,32L34,32L34,36L35,36L35,40L33,40L33,41L31,41L31,40L30,40L30,39L28,39L28,38L26,38L26,37L25,37L25,36L23,36L23,35L22,35L22,34L20,34L20,35L19,35L19,36L17,36L17,37L16,37L16,38L14,38L14,39L12,39L12,40L11,40L11,41L9,41L9,40L7,40L7,36L8,36L8,31L9,31L9,27L10,27L10,25L9,25L9,24L8,24L8,23L6,23L6,22L5,22L5,21L4,21L4,20L3,20L3,19L2,19L2,18L1,18L1,17L0,17L0,15L1,15L1,14L2,14L2,13L11,13L11,12L14,12L14,11L15,11L15,9L16,9L16,6L17,6L17,4L18,4L18,2L19,2ZM21,4L20,4L20,7L19,7L19,10L18,10L18,12L17,12L17,14L16,14L16,15L12,15L12,16L4,16L4,17L5,17L5,18L6,18L6,19L8,19L8,20L9,20L9,21L10,21L10,22L11,22L11,23L12,23L12,24L13,24L13,27L12,27L12,31L11,31L11,36L13,36L13,35L14,35L14,34L16,34L16,33L18,33L18,32L19,32L19,31L22,31L22,32L24,32L24,33L25,33L25,34L27,34L27,35L29,35L29,36L30,36L30,37L32,37L32,36L31,36L31,32L30,32L30,29L29,29L29,24L30,24L30,23L31,23L31,22L32,22L32,21L33,21L33,20L35,20L35,19L36,19L36,18L37,18L37,17L38,17L38,16L31,16L31,15L26,15L26,14L25,14L25,12L24,12L24,10L23,10L23,7L22,7L22,5L21,5ZM11,36L10,36L10,37L11,37Z\" fill=\"#9ea39f\" fill-rule=\"evenodd\"/><path d=\"M20,0L22,0L22,1L23,1L23,2L24,2L24,5L25,5L25,7L26,7L26,10L27,10L27,12L28,12L28,13L40,13L40,14L42,14L42,17L41,17L41,18L40,18L40,19L39,19L39,20L38,20L38,21L37,21L37,22L36,22L36,23L35,23L35,24L33,24L33,25L32,25L32,29L33,29L33,33L34,33L34,38L35,38L35,39L34,39L34,40L33,40L33,41L32,41L32,40L30,40L30,39L28,39L28,38L27,38L27,37L25,37L25,36L23,36L23,35L22,35L22,34L20,34L20,35L18,35L18,36L17,36L17,37L15,37L15,38L14,38L14,39L12,39L12,40L10,40L10,41L9,41L9,40L8,40L8,39L7,39L7,37L8,37L8,32L9,32L9,28L10,28L10,25L9,25L9,24L8,24L8,23L7,23L7,22L6,22L6,21L5,21L5,20L3,20L3,19L2,19L2,18L1,18L1,17L0,17L0,15L1,15L1,14L3,14L3,13L14,13L14,12L15,12L15,9L16,9L16,7L17,7L17,5L18,5L18,2L19,2L19,1L20,1ZM20,4L20,7L19,7L19,9L18,9L18,11L17,11L17,14L16,14L16,15L8,15L8,16L4,16L4,17L5,17L5,18L6,18L6,19L7,19L7,20L8,20L8,21L9,21L9,22L11,22L11,23L12,23L12,24L13,24L13,26L12,26L12,30L11,30L11,35L10,35L10,37L12,37L12,36L13,36L13,35L15,35L15,34L17,34L17,33L18,33L18,32L20,32L20,31L22,31L22,32L23,32L23,33L25,33L25,34L27,34L27,35L28,35L28,36L30,36L30,37L32,37L32,35L31,35L31,31L30,31L30,28L29,28L29,24L30,24L30,23L31,23L31,22L33,22L33,21L34,21L34,20L35,20L35,19L36,19L36,18L37,18L37,17L38,17L38,16L34,16L34,15L26,15L26,14L25,14L25,11L24,11L24,9L23,9L23,7L22,7L22,4Z\" fill=\"#c3c6c3\" fill-rule=\"evenodd\"/><path d=\"M20,0L22,0L22,1L23,1L23,3L24,3L24,5L25,5L25,8L26,8L26,10L27,10L27,12L28,12L28,13L36,13L36,14L41,14L41,15L42,15L42,17L41,17L41,18L40,18L40,19L39,19L39,20L38,20L38,21L36,21L36,22L35,22L35,23L34,23L34,24L33,24L33,25L32,25L32,30L33,30L33,35L34,35L34,40L30,40L30,39L29,39L29,38L27,38L27,37L25,37L25,36L24,36L24,35L22,35L22,34L19,34L19,35L18,35L18,36L16,36L16,37L15,37L15,38L13,38L13,39L11,39L11,40L8,40L8,33L9,33L9,29L10,29L10,25L9,25L9,24L8,24L8,23L7,23L7,22L6,22L6,21L5,21L5,20L4,20L4,19L2,19L2,18L1,18L1,14L7,14L7,13L14,13L14,12L15,12L15,10L16,10L16,8L17,8L17,5L18,5L18,3L19,3L19,1L20,1ZM20,4L20,6L19,6L19,8L18,8L18,11L17,11L17,13L16,13L16,15L6,15L6,16L4,16L4,18L6,18L6,19L7,19L7,20L8,20L8,21L9,21L9,22L10,22L10,23L11,23L11,24L12,24L12,29L11,29L11,34L10,34L10,38L11,38L11,37L12,37L12,36L14,36L14,35L15,35L15,34L17,34L17,33L19,33L19,32L20,32L20,31L21,31L21,32L23,32L23,33L25,33L25,34L26,34L26,35L28,35L28,36L29,36L29,37L31,37L31,38L32,38L32,33L31,33L31,30L30,30L30,27L29,27L29,25L30,25L30,24L31,24L31,23L32,23L32,22L33,22L33,21L34,21L34,20L35,20L35,19L36,19L36,18L38,18L38,17L39,17L39,16L36,16L36,15L26,15L26,13L25,13L25,10L24,10L24,8L23,8L23,6L22,6L22,4Z\" fill=\"#e3e4e0\" fill-rule=\"evenodd\"/></svg>","camera":"<svg class=\"ui-icon na-action-icon na-action-icon-camera\" viewBox=\"0 0 55 48\" fill=\"none\" aria-hidden=\"true\"><path d=\"M20,0L34,0L34,1L37,1L37,2L38,2L38,4L39,4L39,6L40,6L40,7L50,7L50,8L53,8L53,9L54,9L54,11L55,11L55,44L54,44L54,45L53,45L53,46L52,46L52,47L50,47L50,48L5,48L5,47L3,47L3,46L2,46L2,45L1,45L1,43L0,43L0,11L1,11L1,9L3,9L3,8L5,8L5,7L15,7L15,5L16,5L16,3L17,3L17,2L18,2L18,1L20,1ZM20,5L20,7L19,7L19,9L18,9L18,11L17,11L17,12L5,12L5,43L50,43L50,12L38,12L38,11L37,11L37,9L36,9L36,8L35,8L35,6L34,6L34,5ZM24,16L31,16L31,17L33,17L33,18L35,18L35,19L36,19L36,21L37,21L37,22L38,22L38,25L39,25L39,28L38,28L38,32L37,32L37,33L36,33L36,34L35,34L35,35L34,35L34,36L33,36L33,37L31,37L31,38L24,38L24,37L22,37L22,36L21,36L21,35L20,35L20,34L19,34L19,33L18,33L18,32L17,32L17,29L16,29L16,24L17,24L17,22L18,22L18,20L19,20L19,19L20,19L20,18L22,18L22,17L24,17ZM25,20L25,21L23,21L23,22L22,22L22,24L21,24L21,30L22,30L22,32L23,32L23,33L25,33L25,34L30,34L30,33L32,33L32,32L33,32L33,30L34,30L34,24L33,24L33,22L32,22L32,21L30,21L30,20Z\" fill=\"#727875\" fill-rule=\"evenodd\"/><path d=\"M18,1L36,1L36,2L37,2L37,3L38,3L38,4L39,4L39,6L40,6L40,8L52,8L52,9L53,9L53,10L54,10L54,11L55,11L55,44L54,44L54,45L53,45L53,46L52,46L52,47L4,47L4,46L2,46L2,45L1,45L1,43L0,43L0,11L1,11L1,10L2,10L2,9L3,9L3,8L14,8L14,7L15,7L15,5L16,5L16,4L17,4L17,2L18,2ZM20,5L20,7L19,7L19,9L18,9L18,11L17,11L17,12L5,12L5,13L4,13L4,42L5,42L5,43L50,43L50,42L51,42L51,13L50,13L50,12L38,12L38,10L37,10L37,9L36,9L36,7L35,7L35,5ZM24,16L30,16L30,17L33,17L33,18L34,18L34,19L35,19L35,20L36,20L36,21L37,21L37,23L38,23L38,31L37,31L37,33L36,33L36,34L35,34L35,35L34,35L34,36L33,36L33,37L30,37L30,38L25,38L25,37L23,37L23,36L21,36L21,35L20,35L20,34L19,34L19,33L18,33L18,31L17,31L17,28L16,28L16,26L17,26L17,22L18,22L18,21L19,21L19,19L21,19L21,18L22,18L22,17L24,17ZM24,20L24,21L23,21L23,22L22,22L22,23L21,23L21,26L20,26L20,28L21,28L21,31L22,31L22,32L23,32L23,33L25,33L25,34L30,34L30,33L32,33L32,32L33,32L33,31L34,31L34,23L33,23L33,22L32,22L32,21L31,21L31,20Z\" fill=\"#9ea39f\" fill-rule=\"evenodd\"/><path d=\"M19,1L36,1L36,2L37,2L37,3L38,3L38,5L39,5L39,7L40,7L40,8L52,8L52,9L53,9L53,10L54,10L54,12L55,12L55,43L54,43L54,45L53,45L53,46L51,46L51,47L4,47L4,46L3,46L3,45L2,45L2,44L1,44L1,42L0,42L0,12L1,12L1,10L2,10L2,9L4,9L4,8L15,8L15,6L16,6L16,4L17,4L17,3L18,3L18,2L19,2ZM20,5L20,6L19,6L19,8L18,8L18,10L17,10L17,11L16,11L16,12L4,12L4,42L5,42L5,43L6,43L6,44L10,44L10,43L11,43L11,44L49,44L49,43L50,43L50,42L51,42L51,12L39,12L39,11L38,11L38,10L37,10L37,8L36,8L36,6L35,6L35,5ZM25,16L29,16L29,17L32,17L32,18L34,18L34,19L35,19L35,20L36,20L36,21L37,21L37,24L38,24L38,30L37,30L37,32L36,32L36,34L35,34L35,35L34,35L34,36L32,36L32,37L29,37L29,38L27,38L27,37L23,37L23,36L21,36L21,35L20,35L20,34L19,34L19,33L18,33L18,31L17,31L17,23L18,23L18,21L19,21L19,20L20,20L20,19L21,19L21,18L22,18L22,17L25,17ZM27,19L27,20L24,20L24,21L22,21L22,23L21,23L21,25L20,25L20,30L21,30L21,31L22,31L22,32L23,32L23,33L24,33L24,34L31,34L31,33L32,33L32,32L33,32L33,31L34,31L34,29L35,29L35,25L34,25L34,23L33,23L33,22L32,22L32,21L31,21L31,20L29,20L29,19Z\" fill=\"#c3c6c3\" fill-rule=\"evenodd\"/><path d=\"M19,1L36,1L36,2L37,2L37,4L38,4L38,6L39,6L39,7L40,7L40,8L51,8L51,9L53,9L53,11L54,11L54,13L55,13L55,42L54,42L54,44L53,44L53,45L52,45L52,46L50,46L50,47L5,47L5,46L3,46L3,45L2,45L2,44L1,44L1,11L2,11L2,10L3,10L3,9L4,9L4,8L15,8L15,7L16,7L16,5L17,5L17,3L18,3L18,2L19,2ZM20,4L20,5L19,5L19,7L18,7L18,9L17,9L17,11L5,11L5,12L4,12L4,43L5,43L5,44L50,44L50,43L51,43L51,12L50,12L50,11L38,11L38,9L37,9L37,8L36,8L36,6L35,6L35,4ZM23,17L32,17L32,18L33,18L33,19L35,19L35,21L36,21L36,22L37,22L37,26L38,26L38,28L37,28L37,32L36,32L36,33L35,33L35,35L33,35L33,36L31,36L31,37L24,37L24,36L22,36L22,35L21,35L21,34L20,34L20,33L19,33L19,32L18,32L18,29L17,29L17,24L18,24L18,22L19,22L19,20L20,20L20,19L21,19L21,18L23,18ZM26,19L26,20L23,20L23,21L22,21L22,22L21,22L21,24L20,24L20,30L21,30L21,32L22,32L22,33L24,33L24,34L26,34L26,35L29,35L29,34L32,34L32,33L33,33L33,32L34,32L34,30L35,30L35,24L34,24L34,22L33,22L33,21L32,21L32,20L30,20L30,19Z\" fill=\"#e3e4e0\" fill-rule=\"evenodd\"/></svg>","pencil":"<svg class=\"ui-icon na-action-icon na-action-icon-pencil\" viewBox=\"0 0 39 40\" fill=\"none\" aria-hidden=\"true\"><path d=\"M28,0L31,0L31,1L34,1L34,2L35,2L35,3L36,3L36,4L37,4L37,6L38,6L38,8L39,8L39,10L38,10L38,12L37,12L37,14L36,14L36,15L35,15L35,16L34,16L34,17L33,17L33,18L32,18L32,19L31,19L31,20L30,20L30,21L29,21L29,22L28,22L28,23L27,23L27,24L26,24L26,25L25,25L25,26L24,26L24,27L23,27L23,28L22,28L22,29L21,29L21,30L20,30L20,32L19,32L19,33L18,33L18,34L17,34L17,35L16,35L16,36L15,36L15,37L14,37L14,38L12,38L12,39L7,39L7,40L1,40L1,39L0,39L0,27L1,27L1,26L2,26L2,25L3,25L3,24L4,24L4,23L5,23L5,22L6,22L6,21L7,21L7,20L8,20L8,19L9,19L9,18L10,18L10,17L11,17L11,16L12,16L12,15L13,15L13,14L14,14L14,13L15,13L15,12L16,12L16,11L17,11L17,10L18,10L18,9L19,9L19,8L20,8L20,7L21,7L21,6L22,6L22,4L23,4L23,3L24,3L24,2L26,2L26,1L28,1ZM27,4L27,5L26,5L26,6L27,6L27,7L28,7L28,9L29,9L29,10L30,10L30,11L31,11L31,12L32,12L32,13L33,13L33,12L34,12L34,11L35,11L35,7L34,7L34,6L33,6L33,5L32,5L32,4ZM24,8L23,8L23,9L22,9L22,10L21,10L21,11L20,11L20,12L19,12L19,13L18,13L18,15L17,15L17,16L16,16L16,17L15,17L15,18L14,18L14,19L13,19L13,20L12,20L12,21L11,21L11,22L10,22L10,23L9,23L9,24L8,24L8,25L7,25L7,26L6,26L6,27L5,27L5,28L4,28L4,35L3,35L3,36L7,36L7,35L12,35L12,34L13,34L13,33L14,33L14,32L15,32L15,31L16,31L16,30L17,30L17,29L18,29L18,28L19,28L19,27L20,27L20,26L21,26L21,24L22,24L22,23L23,23L23,22L24,22L24,21L25,21L25,20L26,20L26,19L27,19L27,18L28,18L28,17L29,17L29,16L30,16L30,14L29,14L29,13L28,13L28,12L27,12L27,11L26,11L26,10L25,10L25,9L24,9Z\" fill=\"#727875\" fill-rule=\"evenodd\"/><path d=\"M29,0L30,0L30,1L33,1L33,2L35,2L35,3L36,3L36,4L37,4L37,6L38,6L38,12L37,12L37,13L36,13L36,14L35,14L35,16L34,16L34,17L33,17L33,18L32,18L32,19L31,19L31,20L30,20L30,21L29,21L29,22L28,22L28,23L27,23L27,24L26,24L26,25L25,25L25,26L24,26L24,27L23,27L23,28L22,28L22,29L21,29L21,30L20,30L20,31L19,31L19,32L18,32L18,33L17,33L17,34L16,34L16,35L15,35L15,36L14,36L14,37L13,37L13,38L10,38L10,39L5,39L5,40L2,40L2,39L1,39L1,38L0,38L0,28L1,28L1,27L2,27L2,25L3,25L3,24L4,24L4,23L5,23L5,22L6,22L6,21L7,21L7,20L8,20L8,19L9,19L9,18L10,18L10,17L11,17L11,16L12,16L12,15L13,15L13,14L14,14L14,13L15,13L15,12L16,12L16,11L17,11L17,10L18,10L18,9L19,9L19,8L20,8L20,7L21,7L21,6L22,6L22,5L23,5L23,4L24,4L24,3L25,3L25,2L26,2L26,1L29,1ZM30,3L29,3L29,4L27,4L27,5L26,5L26,7L27,7L27,8L28,8L28,9L29,9L29,10L30,10L30,11L31,11L31,12L32,12L32,13L34,13L34,11L35,11L35,7L34,7L34,5L32,5L32,4L30,4ZM24,8L23,8L23,9L22,9L22,10L21,10L21,11L20,11L20,12L19,12L19,13L18,13L18,14L17,14L17,15L16,15L16,16L15,16L15,18L14,18L14,19L13,19L13,20L12,20L12,21L11,21L11,22L10,22L10,23L9,23L9,24L8,24L8,25L7,25L7,26L6,26L6,27L5,27L5,28L4,28L4,30L3,30L3,36L9,36L9,35L12,35L12,34L13,34L13,33L14,33L14,32L15,32L15,31L16,31L16,30L17,30L17,29L18,29L18,28L19,28L19,27L20,27L20,26L21,26L21,25L22,25L22,24L23,24L23,23L24,23L24,22L25,22L25,21L26,21L26,20L27,20L27,19L28,19L28,17L29,17L29,16L30,16L30,14L29,14L29,13L28,13L28,12L27,12L27,11L26,11L26,10L25,10L25,9L24,9Z\" fill=\"#9ea39f\" fill-rule=\"evenodd\"/><path d=\"M27,1L33,1L33,2L34,2L34,3L35,3L35,4L36,4L36,5L37,5L37,6L38,6L38,12L37,12L37,13L36,13L36,14L35,14L35,15L34,15L34,16L33,16L33,17L32,17L32,18L31,18L31,20L30,20L30,21L29,21L29,22L28,22L28,23L27,23L27,24L26,24L26,25L25,25L25,26L24,26L24,27L23,27L23,28L22,28L22,29L21,29L21,30L20,30L20,31L19,31L19,32L18,32L18,33L17,33L17,34L16,34L16,35L15,35L15,36L14,36L14,37L13,37L13,38L9,38L9,39L3,39L3,40L2,40L2,39L1,39L1,38L0,38L0,29L1,29L1,27L2,27L2,26L3,26L3,25L4,25L4,24L5,24L5,23L6,23L6,22L7,22L7,21L8,21L8,20L9,20L9,19L10,19L10,18L11,18L11,17L12,17L12,16L13,16L13,14L14,14L14,13L15,13L15,12L16,12L16,11L17,11L17,10L18,10L18,9L19,9L19,8L20,8L20,7L21,7L21,6L22,6L22,5L23,5L23,4L24,4L24,3L25,3L25,2L27,2ZM28,3L28,4L27,4L27,5L26,5L26,7L27,7L27,8L28,8L28,9L29,9L29,10L30,10L30,11L31,11L31,12L32,12L32,13L34,13L34,12L35,12L35,10L36,10L36,8L35,8L35,6L34,6L34,5L33,5L33,4L31,4L31,3ZM24,8L23,8L23,9L22,9L22,10L21,10L21,11L20,11L20,12L19,12L19,13L18,13L18,14L17,14L17,15L16,15L16,16L15,16L15,17L14,17L14,18L13,18L13,20L12,20L12,21L11,21L11,22L10,22L10,23L9,23L9,24L8,24L8,25L7,25L7,26L6,26L6,27L5,27L5,28L4,28L4,29L3,29L3,37L5,37L5,36L10,36L10,35L13,35L13,33L14,33L14,32L15,32L15,31L16,31L16,30L17,30L17,29L18,29L18,28L19,28L19,27L20,27L20,26L21,26L21,25L22,25L22,24L23,24L23,23L24,23L24,22L25,22L25,21L26,21L26,20L27,20L27,19L28,19L28,18L29,18L29,17L30,17L30,16L31,16L31,15L30,15L30,13L29,13L29,12L27,12L27,11L26,11L26,9L24,9Z\" fill=\"#c3c6c3\" fill-rule=\"evenodd\"/><path d=\"M27,1L32,1L32,2L34,2L34,3L35,3L35,4L36,4L36,5L37,5L37,7L38,7L38,11L37,11L37,13L36,13L36,14L35,14L35,15L34,15L34,16L33,16L33,17L32,17L32,18L31,18L31,19L30,19L30,20L29,20L29,21L28,21L28,22L27,22L27,23L26,23L26,24L25,24L25,25L24,25L24,26L23,26L23,27L22,27L22,29L21,29L21,30L20,30L20,31L19,31L19,32L18,32L18,33L17,33L17,34L16,34L16,35L15,35L15,36L14,36L14,37L12,37L12,38L8,38L8,39L1,39L1,27L2,27L2,26L3,26L3,25L4,25L4,24L5,24L5,23L6,23L6,22L7,22L7,21L8,21L8,20L9,20L9,19L10,19L10,18L11,18L11,17L12,17L12,16L13,16L13,15L14,15L14,14L15,14L15,13L16,13L16,12L17,12L17,11L18,11L18,10L19,10L19,8L20,8L20,7L21,7L21,6L22,6L22,5L23,5L23,4L24,4L24,3L25,3L25,2L27,2ZM28,3L28,4L26,4L26,7L27,7L27,8L28,8L28,9L29,9L29,11L30,11L30,12L31,12L31,13L32,13L32,14L33,14L33,13L34,13L34,12L35,12L35,11L36,11L36,7L35,7L35,6L34,6L34,5L33,5L33,4L31,4L31,3ZM22,8L22,10L21,10L21,11L20,11L20,12L19,12L19,13L18,13L18,14L17,14L17,15L16,15L16,16L15,16L15,17L14,17L14,18L13,18L13,19L12,19L12,20L11,20L11,21L10,21L10,22L9,22L9,23L8,23L8,24L7,24L7,25L6,25L6,26L5,26L5,27L4,27L4,28L3,28L3,37L6,37L6,36L12,36L12,35L13,35L13,34L14,34L14,33L15,33L15,32L16,32L16,30L17,30L17,29L18,29L18,28L19,28L19,27L20,27L20,26L21,26L21,25L22,25L22,24L23,24L23,23L24,23L24,22L25,22L25,21L26,21L26,20L27,20L27,19L28,19L28,18L29,18L29,17L30,17L30,16L31,16L31,14L30,14L30,13L29,13L29,12L28,12L28,11L27,11L27,10L26,10L26,9L25,9L25,8Z\" fill=\"#e3e4e0\" fill-rule=\"evenodd\"/></svg>"};
function nutritionActionButton(name,action,cls=""){return `<button type="button" class="ui-icon-button icon-btn na-action-button ${cls}" aria-label="${{star:"Избранное",camera:"Камера",pencil:"Вручную"}[name]}" data-action="${action}">${nutritionActionIcons[name]}</button>`}
function auditedNutritionRow(name,meta,asset){return `<div class="na-food-row" data-meal-name="${name}">${UI.photo(asset,'na-food-photo')}${UI.iconButton('star','star')}<div class="na-food-copy">${UI.text(name,'list-title')}${UI.text(meta,'small','ui-muted')}</div>${UI.iconButton('pencil','edit')}${UI.iconButton('plus','add','ui-adjust-button')}</div>`}
function nutrition(){
 const header=`<header class="ui-header na-header"><div>${UI.text('Сегодня','title')}${UI.text('Понедельник, 29 сен','caption','ui-muted')}</div></header>`;
 const ring=`<section class="na-calorie-scene">${UI.photo('nutrition-top-scene.png','na-scene-backfill')}${UI.photo('nutrition-top-scene.png','na-top-scene')}${UI.photo('nutrition-macro-left.png','na-scene-left')}${UI.photo('nutrition-macro-right.png','na-scene-right')}<svg class="na-rings" viewBox="0 0 819 507" aria-hidden="true"><defs><linearGradient id="na-ring-silver" gradientUnits="userSpaceOnUse" x1="240" y1="205" x2="590" y2="507"><stop offset="0" stop-color="#d4dee5" stop-opacity=".72"/><stop offset=".25" stop-color="#78858e" stop-opacity=".38"/><stop offset=".56" stop-color="#b7c3cd" stop-opacity=".62"/><stop offset=".8" stop-color="#52606a" stop-opacity=".3"/><stop offset="1" stop-color="#a6b5c1" stop-opacity=".53"/></linearGradient></defs><circle class="na-ring-outer" cx="407.84" cy="393.27" r="211.32" stroke="url(#na-ring-silver)" stroke-width="2" pathLength="360" stroke-dasharray="323 37" transform="rotate(184 407.84 393.27)" fill="none"/><circle class="na-ring-inner" cx="407.84" cy="393.27" r="172.51" stroke="url(#na-ring-silver)" stroke-width="1" fill="none"/><circle class="na-ring-progress" cx="407.84" cy="393.27" r="211.32" pathLength="360" stroke="#e8edf0" stroke-width="6" stroke-dasharray="29 331" transform="rotate(155 407.84 393.27)" fill="none" stroke-linecap="round"/><circle class="na-ring-knob" cx="197.034765" cy="378.529062" r="7.5" fill="#e8edf0"/></svg><div class="na-calorie-reading">${UI.text('ОСТАЛОСЬ','micro')}${UI.text('2 200','value')}${UI.text('ККАЛ','micro')}</div></section>`;
 const macros=`<section class="na-macros">${[['Белки','0 / 140 г'],['Углеводы','0 / 250 г'],['Жиры','0 / 70 г']].map(([label,value])=>`<div>${UI.text(label,'small')}<div class="na-macro-track"><span></span></div>${UI.text(value,'caption')}</div>`).join('')}</section>`;
 const actions=`<div class="na-actions"><div class="na-side-action na-favorite-action">${nutritionActionButton('star','demo')}${UI.text('Избранное','caption')}</div><div class="na-camera-action">${nutritionActionButton('camera','camera','na-camera-button')}</div><div class="na-side-action na-manual-action">${nutritionActionButton('pencil','custom')}${UI.text('Вручную','caption')}</div></div>`;
 const favorites=`<section class="na-favorites">${UI.text('Избранное','feature-title','na-section-title')}${auditedNutritionRow('Говядина с гречкой','350 г · 520 ккал · Б 40 · У 55 · Ж 14','meal-beef-photo.png')}${auditedNutritionRow('Салат с тунцом','250 г · 260 ккал · Б 22 · У 8 · Ж 14','meal-salad-photo.png')}${auditedNutritionRow('Курица с рисом','300 г · 420 ккал · Б 35 · У 52 · Ж 8','meal-chicken-photo.png')}${UI.button('Показать всё избранное · ещё 8','demo','plain','next')}</section>`;
 const water=`<section class="na-water">${UI.photo('nutrition-water-scene-full.png','na-water-photo')}<div class="na-water-reading">${UI.text('Вода','feature-title')}<div class="na-water-amount">${UI.text('<span data-water>0</span>','value')}${UI.text('/ 2 л','secondary')}</div></div><div class="na-water-track"><span class="water-fill"></span></div><div class="na-water-limits">${UI.text('<span data-water-ml>0 мл</span>','small','ui-muted')}${UI.text('2 000 мл','small','ui-muted')}</div><div class="na-water-controls">${UI.iconButton('minus','water:minus','ui-adjust-button')}<div class="na-portion"><span class="na-portion-label">Порция</span><span class="na-portion-value">250&nbsp;мл</span></div>${UI.iconButton('plus','water:add','ui-adjust-button')}</div></section>`;
 const budget=`<section class="na-budget"><div class="na-budget-heading">${UI.text('Бюджет недели','feature-title')}${UI.button('Расчёт','demo','plain','next').replace('ui-button-plain','ui-button-plain ui-button-compact')}</div><div class="na-budget-metrics">${[['Осталось','15 400'],['Съедено','0'],['Воскресенье','6 600']].map(([label,value])=>`<div>${UI.text(label,'caption')}${UI.text(value,'metric')}${UI.text('ккал','caption','ui-muted')}</div>`).join('')}</div></section>`;
 return UI.page(`<div class="na-content">${ring}${macros}${actions}${favorites}${water}${budget}</div>`,{header,nav:UI.nav('fork'),className:'na-page',system:true,home:true}).replace(`${header}<div class="ui-scroll" tabindex="-1">`,`<div class="ui-scroll" tabindex="-1">${header}`);
}
GYM.register({id:3,name:'Питание · Сегодня',width:393,height:852,className:'nutrition-screen',render:nutrition});

window.WhitePresentation={adapters:{}};
/* White presentation only. Product nodes and their local actions are retained. */
let whiteCalorieGaugeId = 0;
function whiteCalorieGauge() {
  const id = `white-calorie-steel-${++whiteCalorieGaugeId}`;
  const cx = 407.84, cy = 393.27, radius = 211.32;
  const segments = Array.from({ length: 40 }, (_, index) => {
    const angle = 150 + index * 240 / 39;
    const radians = angle * Math.PI / 180;
    const x = cx + Math.cos(radians) * radius;
    const y = cy + Math.sin(radians) * radius;
    const lit = index < 23;
    return `<rect class="white-led-segment${lit ? ' is-lit' : ''}" data-segment="${index}" x="-9" y="-5" width="18" height="10" rx=".45" transform="translate(${x.toFixed(4)} ${y.toFixed(4)}) rotate(${(angle + 90).toFixed(4)})" filter="url(#${id}-${lit ? 'glow' : 'contact'})"/>`;
  }).join('');
  const brushing = Array.from({ length: 171 }, (_, index) => `<circle cx="${cx}" cy="${cy}" r="${(1.2 + index * 1.2).toFixed(1)}"/>`).join('');
  return `<defs>
    <linearGradient id="${id}-face" x1="0" y1="0" x2="1" y2="1"><stop class="white-steel-stop-light"/><stop offset=".42" class="white-steel-stop-face"/><stop offset=".7" class="white-steel-stop-soft"/><stop offset="1" class="white-steel-stop-face"/></linearGradient>
    <linearGradient id="${id}-rim" x1="0" y1="0" x2="1" y2="1"><stop class="white-steel-stop-light"/><stop offset=".18" class="white-steel-stop-mid"/><stop offset=".42" class="white-steel-stop-light"/><stop offset=".64" class="white-steel-stop-dark"/><stop offset=".83" class="white-steel-stop-soft"/><stop offset="1" class="white-steel-stop-mid"/></linearGradient>
    <linearGradient id="${id}-fade" gradientUnits="userSpaceOnUse" x1="0" y1="479" x2="0" y2="507"><stop stop-color="white"/><stop offset="1" stop-color="black"/></linearGradient>
    <mask id="${id}-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="819" height="507"><rect width="819" height="507" fill="url(#${id}-fade)"/></mask>
    <filter id="${id}-glow" x="-60%" y="-100%" width="220%" height="300%" color-interpolation-filters="sRGB"><feGaussianBlur in="SourceAlpha" stdDeviation="3" result="light-mask"/><feFlood class="white-led-glow-colour" flood-opacity=".6" result="light-colour"/><feComposite in="light-colour" in2="light-mask" operator="in" result="light"/><feDropShadow in="SourceGraphic" dx="0" dy="1" stdDeviation=".9" flood-color="#68747b" flood-opacity=".24" result="contact"/><feMerge><feMergeNode in="light"/><feMergeNode in="contact"/></feMerge></filter>
    <filter id="${id}-contact" x="-30%" y="-60%" width="160%" height="220%"><feDropShadow dx="0" dy="1" stdDeviation=".9" flood-color="#68747b" flood-opacity=".24"/></filter>
  </defs>
  <g mask="url(#${id}-mask)"><circle class="white-steel-face" cx="${cx}" cy="${cy}" r="205" fill="url(#${id}-face)"/><g class="white-steel-brushing" fill="none">${brushing}</g></g>
  <circle class="white-steel-lip" cx="${cx}" cy="${cy}" r="204.5" fill="none" stroke="url(#${id}-rim)" stroke-width="2"/>
  <circle class="white-steel-rim" cx="${cx}" cy="${cy}" r="172.51" fill="none" stroke="url(#${id}-rim)" stroke-width="3.8"/>
  <circle class="white-steel-rim-highlight" cx="${cx}" cy="${cy}" r="170.8" fill="none" stroke-width=".7"/>
  <g class="white-led-segments">${segments}</g>`;
}
WhitePresentation.adapters[3] = function whiteNutritionPresentation(page) {
  if (page.classList.contains('white-nutrition-page')) return page;
  const content = page.querySelector('.na-content');
  const scene = page.querySelector('.na-calorie-scene');
  const macros = page.querySelector('.na-macros');
  const actions = page.querySelector('.na-actions');
  if (!content || !scene || !macros || !actions) return page;
  page.classList.add('white-nutrition-page');
  const waterPhoto = page.querySelector('.na-water-photo');
  if (waterPhoto) waterPhoto.src = 'white/assets/water-glass.png';

  // Photography belongs to the dark visual shell; the same calorie data remains.
  scene.querySelectorAll('img').forEach(photo => { photo.hidden = true; });
  const gauge = scene.querySelector('.na-rings');
  if (gauge) {
    gauge.classList.add('white-nutrition-gauge');
    // The shared reading stays live; this SVG is only the approved visual shell.
    gauge.innerHTML = whiteCalorieGauge();
  }

  const macroItems = Array.from(macros.children).filter(node => node.tagName === 'DIV');
  macroItems.forEach(item => {
    const label = item.querySelector('.ui-small');
    const track = item.querySelector('.na-macro-track');
    const value = item.querySelector('.ui-caption');
    if (!label || !track || !value) return;
    const original = value.textContent;
    const match = original.match(/^(\S+)(\s*\/.*)$/);
    if (match) {
      const current = document.createElement('span');
      current.className = 'white-macro-current';
      current.textContent = match[1];
      const goal = document.createElement('span');
      goal.className = 'white-macro-goal';
      goal.textContent = match[2];
      value.replaceChildren(current, goal);
    }
    item.append(label, track, value);
  });

  const favoriteWrap = actions.querySelector('.na-favorite-action');
  const cameraWrap = actions.querySelector('.na-camera-action');
  const manualWrap = actions.querySelector('.na-manual-action');
  const cameraButton = cameraWrap?.querySelector('button');
  if (cameraButton) {
    cameraButton.innerHTML = '<svg class="ui-icon white-camera-icon" viewBox="0 0 32 30" fill="none" aria-hidden="true"><path d="M5 8h7l2-4h7l2 4h4a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2Z"/><circle cx="16" cy="18" r="6"/></svg>';
  }
  // Keep the original buttons, action attributes, and captions beneath each circle.
  actions.querySelectorAll('.na-side-action').forEach(wrap => {
    const button = wrap.querySelector('button');
    if (button) {
      const isFavorite = wrap.classList.contains('na-favorite-action');
      button.innerHTML = UI.icon(isFavorite ? 'star' : 'pencil', 22);
      button.classList.add('white-nutrition-shortcut');
    }
  });
  const cameraHelp = document.createElement('div');
  cameraHelp.className = 'white-nutrition-camera-help';
  // Текст «Сфотографируй блюдо» убран по просьбе владельца; блок оставлен пустым, чтобы не сдвигать вёрстку.
  cameraHelp.setAttribute('aria-hidden', 'true');
  actions.replaceChildren(...[favoriteWrap, cameraWrap, manualWrap, cameraHelp].filter(Boolean));

  const extras = document.createElement('div');
  extras.className = 'white-nutrition-extras';
  ['.na-favorites', '.na-water', '.na-budget'].forEach(selector => {
    const block = content.querySelector(selector);
    if (block) extras.append(block);
  });
  content.replaceChildren(scene, macros, actions, extras);
  return page;
};

;
/* Actual approved02 renderer, with both existing skin adapters. UI comes from nutrition-kit. */
function auditedTrainingMetrics(reps,kg){return `<div class="ta-metrics">${[['3','ПОДХОДА'],[reps,'ПОВТОРОВ'],[kg,'КГ']].map(([value,label])=>`<div>${UI.text(value,'compact-value')}${UI.text(label,'micro','ui-muted')}</div>`).join('')}</div>`}
function auditedTrainingExercise(asset,category,title,reps,kg,cls=''){return `<section class="ta-exercise ${cls}">${UI.photo(asset,'ta-exercise-photo')}<div class="ta-exercise-heading"><div class="ta-exercise-copy">${UI.text(category,'caption','ui-muted ta-category')}${UI.text(title,'feature-title','ta-exercise-title')}</div><div class="ta-record">${UI.button('ЗАПИСАТЬ','record','outline','arrow')}</div></div>${auditedTrainingMetrics(reps,kg)}</section>`}
function trainingOverview(){
 const header=`<header class="ui-header ta-greeting">${UI.greeting('settings')}</header>`;
 const body=`<div class="ta-overview-content"><div class="ta-today-line">${UI.text('СЕГОДНЯ','micro')}${UI.text('0 из 9 упражнений','caption','ui-muted')}</div><div class="ta-today-progress" role="progressbar" aria-label="Упражнения за сегодня" aria-valuemin="0" aria-valuemax="9" aria-valuenow="0"><span></span></div>${UI.calendar([21,22,23,24,25,26,27],0)}<div class="ui-tabs ta-filters" role="tablist" aria-label="Группа упражнений">${['Все','Верх','Низ','Всё тело'].map((label,i)=>`<button type="button" role="tab" aria-selected="${i===0}" aria-pressed="${i===0}" class="${i===0?'selected':''}" data-action="tab:${label}">${label}</button>`).join('')}</div>${auditedTrainingExercise('lat-pulldown-equipment.png','Спина','Тяга верхнего блока<br>широким хватом','10','45','ta-first-exercise')}${auditedTrainingExercise('training-leg-photo.png','Ноги','Жим ногами','12','120','ta-second-exercise')}</div>`;
 return UI.page(body,{header,nav:UI.nav('dumbbell'),className:'ta-page',system:true,home:true});
}
GYM.register({id:1,name:'Тренировка · Сегодня',width:393,height:852,className:'training-overview',render:trainingOverview});
function auditedLegChart(){
 const months=['Янв','Фев','Мар','Апр','Май','Июн','Июл'];
 const values=[54.5,57,59,60,62,60.2,59],xs=[46,109,173,239,308,364,428];
 // 62 kg is the data peak at the third grid level; the fourth cell is headroom.
 const y=kg=>1219-(kg-50)/16*116;
 const points=values.map((kg,i)=>[xs[i],y(kg)]);
 // Monotone tangents preserve the data peak without overshoot.
 const slopes=points.slice(1).map((p,i)=>(p[1]-points[i][1])/(p[0]-points[i][0]));
 const tangents=points.map((p,i)=>i===0?slopes[0]:i===points.length-1?slopes.at(-1):slopes[i-1]*slopes[i]<=0?0:2/(1/slopes[i-1]+1/slopes[i]));
 const d=points.slice(1).reduce((path,p,i)=>{const a=points[i],dx=(p[0]-a[0])/3;return path+`C${a[0]+dx} ${a[1]+dx*tangents[i]} ${p[0]-dx} ${p[1]-dx*tangents[i+1]} ${p[0]} ${p[1]}`},`M${points[0][0]} ${points[0][1]}`);
 return `<svg class="ta-leg-chart" viewBox="30 1102 470 154" aria-label="Вес по месяцам с января по июль; максимальный вес 62 кг" data-chart-min="50" data-chart-max="66" data-series-max="62" role="img"><defs><linearGradient id="audited-leg-area" x1="0" y1="0" x2="0" y2="1"><stop stop-color="var(--fit-muted)" stop-opacity=".3"/><stop offset="1" stop-color="var(--fit-bg)" stop-opacity="0"/></linearGradient></defs><g stroke="var(--fit-line)" stroke-width="1">${xs.map(x=>`<path d="M${x} 1103v116"/>`).join('')}${[66,62,58,54,50].map(kg=>`<path data-grid-weight="${kg}" d="M40 ${y(kg)}h394"/>`).join('')}</g><path d="${d}L428 1219H46Z" fill="url(#audited-leg-area)"/><path data-chart-line d="${d}" fill="none" stroke="var(--fit-text)" stroke-width="2.2"/>${points.map(([x,py],i)=>`<circle cx="${x}" cy="${py}" r="4.3" fill="var(--fit-text)" data-month="${months[i]}" data-kg="${values[i]}"><title>${months[i]}: ${String(values[i]).replace('.',',')} кг</title></circle>`).join('')}<g fill="var(--fit-muted)" font-family="Manrope,sans-serif" font-size="12">${[62,58,54,50].map(kg=>`<text data-axis-weight x="457" y="${y(kg)+4}">${kg}</text>`).join('')}${[40,102,166,231,300,354,420].map((x,i)=>`<text data-axis-month x="${x}" y="1245">${months[i]}</text>`).join('')}</g></svg>`;
}
function auditedLegSmallMetric(label,value,key){return `<section class="ta-small-metric ta-small-metric--${key}">${UI.text(label,'caption','ui-muted ta-small-label')}<div class="ta-small-adjustment">${UI.iconButton('minus',`step:${key}:-1`)}${UI.input(value,label,key,'ui-stepper-value ta-small-number')}${UI.iconButton('plus',`step:${key}:1`)}</div></section>`}
function legDetail(){
 const muscles=`<section class="ta-muscles">${UI.photo('anatomy-groups/black/front-thighs.png','ta-muscles-photo')}<div class="ta-muscle-labels">${['Квадрицепсы','Ягодичные','Задняя группа бедра'].map(label=>`<div><span class="ta-muscle-dot" aria-hidden="true"></span>${UI.text(label,'list-title')}</div>`).join('')}</div></section>`;
 const summary=`<div class="ta-leg-summary">${[['Подходы','3','','8%','sets'],['Вес','55','кг','14%','load'],['Тренировки','1','','100%','']].map(([label,value,unit,rise,key])=>UI.panel(`${UI.text(label,'caption','ui-muted')}<div class="ta-summary-reading"><div class="ui-triplet" data-type-role="triplet" ${key?`data-training-summary="${key}"`:''}>${value}</div>${unit?UI.text(unit,'unit'):''}</div>${UI.text('↑ '+rise,'trend')}`,'ta-summary-card')).join('')}</div>`;
 const body=`<div class="ta-detail-content">${UI.header('','back','star').replace('data-action="star"','data-action="star" aria-pressed="false"')}<div class="ta-detail-photo-layers">${UI.photo('detail-leg-photo.png','ta-detail-hero-back')}${UI.photo('detail-leg-photo-full.png','ta-detail-hero')}</div>${UI.text('Ноги','caption','ui-muted ta-detail-category')}${UI.text('Жим ногами','single-title','ta-detail-title')}<section class="ta-load"><div class="ta-load-adjustment">${UI.iconButton('minus','step:load:-2.5','ui-adjust-button')}<div class="ta-load-reading">${UI.input('55','Вес','load','ui-number')}${UI.text('кг','unit')}</div>${UI.iconButton('plus','step:load:2.5','ui-adjust-button')}</div></section><div class="ta-sets-reps">${auditedLegSmallMetric('Подходы','3','sets')}${auditedLegSmallMetric('Повторы','12','reps')}</div>${UI.button('Сохранить','save')}${muscles}<section class="ta-chart-section"><div class="ta-chart-reading">${UI.text('62','value')}${UI.text('кг','unit')}</div>${auditedLegChart()}</section>${summary}</div>`;
 return UI.page(body,{nav:UI.nav('dumbbell'),className:'ta-detail-page',system:true,home:true});
}
GYM.register({id:2,name:'Жим ногами',width:393,height:852,className:'leg-detail',render:legDetail});

// Dark presentation uses the existing controls, data and shared handlers.
(function () {
  const element = (page, name, className) => {
    const node = page.ownerDocument.createElement(name);
    node.className = className;
    return node;
  };
  const adapt = {
    1(page) {
      page.classList.add('black-training-layout', 'black-training-cards');
      page.querySelectorAll('.ta-exercise').forEach((card, index) => {
        const heading = card.querySelector('.ta-exercise-heading');
        const metrics = card.querySelector('.ta-metrics');
        const load = metrics.lastElementChild;
        const photo = card.querySelector('.ta-exercise-photo');
        const record = card.querySelector('.ta-record');
        load.classList.add('bt-load-summary');
        heading.append(metrics);
        const photoFrame = element(page, 'div', 'bt-exercise-photo-frame');
        if (index === 0) photo.src = 'assets/training-lat-graphite.png';
        photoFrame.append(photo);
        card.dataset.darkOrdinal = String(index + 1).padStart(2, '0');
        card.append(heading, load, photoFrame, record);
      });
    },
    2(page) {
      page.classList.add('black-leg-layout');
      const content = page.querySelector('.ta-detail-content');
      const header = content.querySelector('.ui-header');
      const heading = element(page, 'div', 'bt-detail-heading');
      heading.append(content.querySelector('.ta-detail-category'), content.querySelector('.ta-detail-title'));
      const parameters = element(page, 'div', 'ui-caption ui-muted bt-detail-parameters');
      parameters.setAttribute('data-dark-detail-parameters', '');
      const value = key => content.querySelector(`[data-value="${key}"]`).value;
      parameters.textContent = `${value('load')} кг · ${value('sets')}×${value('reps')}`;
      heading.append(parameters);
      header.insertBefore(heading, header.lastElementChild);

      const current = element(page, 'div', 'bt-detail-current');
      const load = element(page, 'div', 'bt-current-load');
      const summary = content.querySelector('.ta-leg-summary');
      const reading = key => {
        const copy = summary.querySelector(`[data-training-summary="${key}"]`).closest('.ta-summary-reading').cloneNode(true);
        const number = copy.querySelector('[data-training-summary]');
        number.removeAttribute('data-training-summary');
        number.setAttribute('data-dark-current', key);
        return copy;
      };
      load.append(reading('load'));
      load.insertAdjacentHTML('beforeend', UI.text('Текущий вес', 'caption', 'ui-muted'));
      const counts = element(page, 'div', 'bt-current-values');
      const sets = element(page, 'div', 'bt-current-column');
      sets.append(reading('sets'));
      sets.insertAdjacentHTML('beforeend', UI.text('Подх.', 'caption', 'ui-muted'));
      const times = element(page, 'span', 'ui-caption ui-muted bt-current-times');
      times.textContent = '×';
      times.setAttribute('aria-hidden', 'true');
      const reps = element(page, 'div', 'bt-current-column');
      const repNumber = element(page, 'span', 'ui-triplet');
      repNumber.setAttribute('data-dark-current', 'reps');
      repNumber.textContent = value('reps');
      reps.append(repNumber);
      reps.insertAdjacentHTML('beforeend', UI.text('Повт.', 'caption', 'ui-muted'));
      counts.append(sets, times, reps);
      current.append(load, counts);
      content.insertBefore(current, content.querySelector('.ta-detail-photo-layers'));
    }
  };
  for (const id of [2]) {
    const def = GYM.screens.find(screen => screen.id === id);
    const render = def.render;
    def.render = () => {
      const template = document.createElement('template');
      template.innerHTML = render();
      const page = template.content.querySelector('.ui-page');
      adapt[id](page);
      return page.outerHTML;
    };
  }
  document.addEventListener('input', event => {
    const field = event.target;
    if (!field.matches?.('[data-value="load"], [data-value="sets"], [data-value="reps"]')) return;
    const page = field.closest('.black-leg-layout');
    if (!page) return;
    const value = field.value.trim();
    const current = page.querySelector(`[data-dark-current="${field.dataset.value}"]`);
    if (current && value !== '' && Number.isFinite(Number(value.replace(',', '.')))) current.textContent = value;
    const parameters = page.querySelector('[data-dark-detail-parameters]');
    const read = key => page.querySelector(`[data-value="${key}"]`).value;
    parameters.textContent = `${read('load')} кг · ${read('sets')}×${read('reps')}`;
  });
}());

window.ApprovedTrainingBlack=GYM.screens.find(screen=>screen.id===2).render;
(function () {
  const adapters = WhitePresentation.adapters;
  const element = (page, name, className) => {
    const node = page.ownerDocument.createElement(name);
    node.className = className;
    return node;
  };

  adapters[1] = function (page) {
    if (page.classList.contains('white-training-overview')) return page;
    page.classList.add('white-training-overview');
    const today = page.querySelector('.ta-today-line > .ui-micro');
    if (today) today.textContent = 'Сегодня';
    page.querySelectorAll('.ta-exercise').forEach((card, index) => {
      const heading = card.querySelector('.ta-exercise-heading');
      const metrics = card.querySelector('.ta-metrics');
      const load = metrics.lastElementChild;
      const photo = card.querySelector('.ta-exercise-photo');
      const record = card.querySelector('.ta-record');
      const photoFrame = element(page, 'div', 'wt-exercise-image');

      card.dataset.whiteOrdinal = String(index + 1).padStart(2, '0');
      load.classList.add('wt-load-summary');
      heading.append(metrics);
      photo.src = index === 0 ? 'white/assets/light-pulldown.png' : 'white/assets/light-legpress.png';
      photoFrame.append(photo);
      card.append(heading, load, photoFrame, record);

      const button = record.querySelector('button');
      button.classList.add('wt-record-button');
      const icon = button.querySelector('.ui-button-icon');
      if (icon) icon.innerHTML = UI.icon('check', 17);
    });
    return page;
  };

  adapters[2] = function (page) {
    if (page.classList.contains('white-leg-detail')) return page;
    page.classList.add('white-leg-detail');
    const content = page.querySelector('.ta-detail-content');
    const header = content.querySelector('.ui-header');
    const heading = element(page, 'div', 'wt-detail-heading');
    heading.append(content.querySelector('.ta-detail-category'), content.querySelector('.ta-detail-title'));
    const detailParameters = element(page, 'div', 'wt-detail-parameters');
    detailParameters.setAttribute('data-white-detail-parameters', '');
    const detailValue = key => content.querySelector(`[data-value="${key}"]`).value;
    detailParameters.textContent = `${detailValue('load')} кг · ${detailValue('sets')}×${detailValue('reps')}`;
    heading.append(detailParameters);
    header.insertBefore(heading, header.lastElementChild);

    const photoLayers = content.querySelector('.ta-detail-photo-layers');
    const summary = content.querySelector('.ta-leg-summary');
    const currentCard = key => {
      const card = summary.querySelector(`[data-training-summary="${key}"]`).closest('.ta-summary-card').cloneNode(true);
      const reading = card.querySelector('[data-training-summary]');
      reading.removeAttribute('data-training-summary');
      reading.setAttribute('data-white-current', key);
      return card;
    };
    const loadCard = currentCard('load');
    const setsCard = currentCard('sets');
    const current = element(page, 'div', 'wt-detail-current');
    const loadCaption = loadCard.querySelector('.ui-caption');
    loadCaption.textContent = 'Текущий вес';
    loadCard.classList.add('wt-current-load');
    loadCard.append(loadCaption);

    const setsRow = element(page, 'div', 'wt-current-values');
    const setsColumn = element(page, 'div', 'wt-current-column');
    setsColumn.append(setsCard.querySelector('.ta-summary-reading'), setsCard.querySelector('.ui-caption'));
    setsColumn.querySelector('.ui-caption').textContent = 'Подх.';
    const separator = element(page, 'span', 'wt-current-times');
    separator.textContent = '×';
    separator.setAttribute('aria-hidden', 'true');
    const repsInput = content.querySelector('[data-value="reps"]');
    const repsColumn = element(page, 'div', 'wt-current-column');
    const repsValue = element(page, 'span', 'wt-current-reps-value');
    repsValue.setAttribute('data-white-reps', '');
    repsValue.textContent = repsInput.value;
    const repsCaption = element(page, 'span', 'ui-caption');
    repsCaption.textContent = 'Повт.';
    repsColumn.append(repsValue, repsCaption);
    setsRow.append(setsColumn, separator, repsColumn);
    setsCard.classList.add('wt-current-sets');
    setsCard.append(setsRow);
    current.append(loadCard, setsCard);
    content.insertBefore(current, photoLayers);

    const photo = photoLayers.querySelector('.ta-detail-hero');
    photo.src = 'white/assets/light-legpress.png';
    photoLayers.querySelector('.ta-detail-hero-back').hidden = true;
    content.querySelector('.ta-sets-reps').classList.add('wt-sets-panel');
    content.querySelector('button[data-action="save"]').classList.add('wt-save-button');
    const musclePhoto = content.querySelector('.ta-muscles-photo');
    musclePhoto.src = 'white/assets/anatomy-front-thighs.png';
    musclePhoto.alt = 'Квадрицепсы — передняя поверхность бедра';
    return page;
  };

  document.addEventListener('input', function (event) {
    const field = event.target;
    if (!field.matches?.('[data-value="load"], [data-value="sets"], [data-value="reps"]')) return;
    const page = field.closest('.white-leg-detail');
    if (!page?.closest('.theme-white')) return;
    const current = page.querySelector(`[data-white-current="${field.dataset.value}"]`);
    const numericValue = field.value.trim();
    if (current && numericValue !== '' && Number.isFinite(Number(numericValue.replace(',', '.')))) current.textContent = numericValue;
    if (field.dataset.value === 'reps') {
      const value = page.querySelector('[data-white-reps]');
      if (value) value.textContent = field.value;
    }
    const parameters = page.querySelector('[data-white-detail-parameters]');
    if (parameters) {
      const value = key => page.querySelector(`[data-value="${key}"]`).value;
      parameters.textContent = `${value('load')} кг · ${value('sets')}×${value('reps')}`;
    }
  });
}());

window.ApprovedTrainingMarkup=function(theme){if(theme==="black")return ApprovedTrainingBlack();const template=document.createElement("template");template.innerHTML=legDetail();WhitePresentation.adapters[2](template.content.firstElementChild);return template.content.firstElementChild.outerHTML;};

;
/* One approved03 shell over the native nutrition model and delegated actions. */
(() => {
'use strict';
let scheduled=false;
const number=value=>Math.round(value).toLocaleString('ru-RU').replace(/\u00a0/g,' ');
function nativeButton(button,action,value,label){button.removeAttribute('data-action');button.dataset.a=action;if(value!==undefined)button.dataset.v=String(value);if(label)button.setAttribute('aria-label',label);}
/* Кольцо калорий: заполнение = съедено / дневная цель. Раньше это была неподвижная картинка из макета. */
function ring(page,ratio,over){
 const f=Math.max(0,Math.min(1,ratio||0));
 // Black: дуга прогресса от левого края через верх до правого (230°), бегунок на её конце
 const prog=page.querySelector('.na-ring-progress'),knob=page.querySelector('.na-ring-knob');
 if(prog){
  const L=f*230,start=155,cx=407.84,cy=393.27,r=211.32;
  prog.setAttribute('stroke-dasharray',L.toFixed(2)+' '+(360-L).toFixed(2));
  prog.style.opacity=L<0.5?'0':'1';
  if(knob){knob.style.opacity=L<0.5?'0':'1';const a=(start+L)*Math.PI/180;knob.setAttribute('cx',(cx+Math.cos(a)*r).toFixed(3));knob.setAttribute('cy',(cy+Math.sin(a)*r).toFixed(3));}
 }
 // White: 40 светящихся сегментов, горит доля съеденного
 const segs=page.querySelectorAll('.white-led-segment');
 if(segs.length){
  let n=Math.round(f*segs.length);if(f>0&&n===0)n=1;
  segs.forEach((seg,i)=>{
   const lit=i<n;seg.classList.toggle('is-lit',lit);seg.classList.toggle('is-over',lit&&!!over);
   const fl=seg.getAttribute('filter')||'';const want=fl.replace(/-(glow|contact)\)$/,lit?'-glow)':'-contact)');if(want!==fl)seg.setAttribute('filter',want);
  });
 }
}
function update(page,data,white){
 const signature=JSON.stringify(data);if(page.dataset.nutritionState===signature)return;
 page.dataset.nutritionState=signature;
 const balance=Math.round(data.goal.k-data.totals.k);
 const reading=page.querySelector('.na-calorie-reading');
 reading.querySelector('.ui-micro').textContent=data.past?'СЪЕДЕНО':balance<0?'ПЕРЕБОР':'ОСТАЛОСЬ';
 reading.querySelector('.ui-value').textContent=number(data.past?data.totals.k:Math.abs(balance));
 if(data.past)reading.lastElementChild.textContent='из '+number(data.goal.k)+' ккал';
 ring(page,data.goal.k>0?data.totals.k/data.goal.k:0,balance<0);
 const fields=['p','c','f'];
 page.querySelectorAll('.na-macros>div').forEach((item,i)=>{
  const current=Math.round(data.totals[fields[i]]),target=data.goal[fields[i]],value=item.querySelector('.ui-caption');
  if(white){value.querySelector('.white-macro-current').textContent=current;value.querySelector('.white-macro-goal').textContent=' / '+target+' г';}
  else value.textContent=current+' / '+target+' г';
  item.querySelector('.na-macro-track>span').style.width=Math.min(100,target?current/target*100:0)+'%';
 });
 const water=page.querySelector('.na-water');
 water.querySelector('[data-water]').textContent=data.liters;
 water.querySelector('[data-water-ml]').textContent=number(data.water*250)+' мл';
 water.querySelector('.water-fill').style.width=Math.min(100,data.water/8*100)+'%';
 const waterMinus=water.querySelector('[data-a="kbw"][data-v="-1"]');if(waterMinus)waterMinus.disabled=data.water===0;
 // Не подставляем бюджет текущей недели в старую запись из истории.
 if(!data.week){page.querySelector('.na-budget')?.remove();return;}
 const weekly=[Math.max(0,data.week.budget-data.week.used),data.week.used,Math.max(0,data.week.sunday)];
 page.querySelectorAll('.na-budget-metrics .ui-metric').forEach((el,i)=>{
  const label=number(weekly[i]);
  el.textContent=label;
  if(!white)return;
  // Matrix glyphs advance 0.6 em per digit and 0.235 em per separator.
  const digits=label.replace(/\s/g,'').length;
  el.style.setProperty('--sl-width',String(digits*.6+(label.length-digits)*.235+.02));
 });
}
function present(){
 scheduled=false;
 const kn=document.querySelector('#appcontent>.kn');
 if(!kn)return;
 const existing=kn.querySelector('.rd-approved-nutrition');
 if(existing){update(existing,window.GymRedesignCatalog.nutritionData(),document.documentElement.dataset.redesignTheme==='white');return;}
 if(!kn.querySelector('.kn-today'))return;
 const data=window.GymRedesignCatalog.nutritionData();
 const white=document.documentElement.dataset.redesignTheme==='white';
 const host=document.createElement('div');host.innerHTML=nutrition();
 const page=host.firstElementChild;
 if(white)WhitePresentation.adapters[3](page);
 const scroll=page.querySelector('.ui-scroll');page.replaceChildren(...scroll.children);
 page.classList.add('rd-approved-nutrition','nutrition-screen');
 page.querySelectorAll('img[src],use[href]').forEach(el=>{
  const key=el.tagName.toLowerCase()==='use'?'href':'src';
  const src=el.getAttribute(key);if(src&&!src.startsWith('../'))el.setAttribute(key,'../'+src);
 });
 const header=page.querySelector('.na-header');
 header.querySelector('.ui-caption').textContent=data.date;
 // По дате можно снова открыть календарь, в том числе с прошедшего дня.
 const head=header.firstElementChild;if(head){head.classList.add('rd-nutrition-week');head.dataset.a='kweek';head.setAttribute('role','button');head.tabIndex=0;head.setAttribute('aria-label','Неделя питания — '+data.date);}
 const action=document.createElement('button');action.type='button';
 if(data.past){
  header.querySelector('.ui-title').textContent='Итог дня';
  action.className='rd-nutrition-today';
  action.innerHTML='Сегодня'+UI.icon('next',16);
  nativeButton(action,'kday',data.today,'Вернуться к сегодняшнему дню');
 }else{
  action.className='rd-nutrition-goal';action.innerHTML=UI.icon('pencil',20);
  nativeButton(action,'kbopen','kbGoals','Изменить дневную цель');
 }
 header.append(action);
 nativeButton(page.querySelector('.na-favorite-action button'),'kbopen','kbFav','Избранное');
 nativeButton(page.querySelector('.na-camera-action button'),'kbopen','kbCamera','Сфотографировать еду или штрихкод');
 nativeButton(page.querySelector('.na-manual-action button'),'kbopen','kbManual','Вручную');
 // Use native real meal/favorite rows. Empty favorites remain empty, and all edit hooks are retained.
 const favorites=kn.querySelector('.kn-favs');
 const originalFavorites=page.querySelector('.na-favorites');
 if(favorites){favorites.classList.add('rd-native-favorites','na-favorites');originalFavorites.replaceWith(favorites);}
 const meals=kn.querySelector('.kn-meals');
 if(meals&&!meals.querySelector('.kn-empty')){meals.classList.add('rd-native-meals');page.querySelector('.na-actions').after(meals);}
 const water=page.querySelector('.na-water');
 const minus=water.querySelector('[data-action="water:minus"]');
 const plus=water.querySelector('[data-action="water:add"]');
 nativeButton(minus,'kbw',-1,'Убрать стакан');
 nativeButton(plus,'kbw',1,'Добавить стакан 250 мл');
 nativeButton(page.querySelector('.na-budget-heading button'),'kbopen','kbInsights','Расчёт бюджета недели');
 update(page,data,white);
 kn.replaceChildren(page);
}
function schedule(){if(scheduled)return;scheduled=true;requestAnimationFrame(present);}
const shell=document.querySelector('.screen');if(shell)new MutationObserver(schedule).observe(shell,{subtree:true,childList:true});
window.addEventListener('gym-redesign:view',schedule);present();
})();

;
/* Optional photo preview, shared by the workout card and machine page. */
(() => {
  'use strict';
  const library = window.GymMachineLibrary;
  const esc = value => String(value).replace(/[&<>"]/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[ch]));
  window.gymPhotoOffer = (machine, theme) => {
    const match = library.photoSuggestion(machine, theme);
    if (!match) return '';
    const scope = machine.photosShared !== false ? 'в Silver и Black' : theme === 'white' ? 'только в Silver' : 'только в Black';
    return `<details class="eq-photo-offer" data-mid="${machine.id}" data-photo-id="${esc(match.id)}" data-theme-name="${theme}">
      <summary><span aria-hidden="true">${UI.icon('camera', 17)}</span>Есть фото из каталога${UI.icon('next', 15)}</summary>
      <div class="eq-offer-content">
        <img src="${esc(match.src)}" alt="${esc(match.name)}" loading="lazy" decoding="async">
        <b>${esc(match.name)}</b>
        <p>Использовать это фото для заставки и страницы тренажёра ${scope}? Вернуть прежние фото можно в редакторе.</p>
        <div><button type="button" data-photo-decision="accept">Использовать фото</button>
        <button type="button" data-photo-decision="dismiss">Нет, спасибо</button></div>
      </div></details>`;
  };
  // The summary often sits just above the tab bar. Reveal both actions on expand.
  document.addEventListener('toggle', event => {
    const offer = event.target;
    if (!offer.open || !offer.matches('.eq-photo-offer')) return;
    const rect = offer.getBoundingClientRect();
    if (rect.bottom > window.innerHeight - 100 || rect.top < 0) {
      offer.scrollIntoView({block:'center', behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});
    }
  }, true);
  document.addEventListener('click', event => {
    const button = event.target.closest('[data-photo-decision]');
    const offer = button?.closest('.eq-photo-offer');
    if (!offer) return;
    const {mid, themeName, photoId} = offer.dataset;
    window.gymChooseMachinePhoto(Number(mid), themeName, photoId, button.dataset.photoDecision === 'accept');
  });
})();

;
/* Approved02 presentation over the original native machine model and actions. */
(() => {
'use strict';let scheduled=false,pressedSaveId=null;
const fmt=n=>Number(n).toLocaleString('ru-RU').replace(/\u00a0/g,' ');
function hook(button,action,value,label){button.removeAttribute('data-action');button.dataset.a=action;if(value!==undefined)button.dataset.v=String(value);if(label)button.setAttribute('aria-label',label);}
function detailStudio(machine,theme,img,choice){
 const store=window.GymEquipment;
 if(img)return choice?.img && store.studioPhoto(img,theme);
 const equipment=window.GymMachineLibrary.equipmentFor(machine);
 const bundled=equipment?.slug==='seated-row'?'equipment/silver/plate-row.webp':equipment?.photo;
 return bundled && !store.current(store.ownKey(machine,'detail',theme)) && store.studioPhoto('../'+bundled,theme);
}
function present(){
 scheduled=false;
 const sheet=document.querySelector('#ov.on>.msheet');if(!sheet||sheet.querySelector('.rd-approved-training'))return;
 const data=window.GymRedesignCatalog.machineData();if(!data)return;
 const theme=document.documentElement.dataset.redesignTheme;
 const nativePhoto=sheet.querySelector('.mhero-top label'),nativeStep=sheet.querySelector('.steprow'),nativeDone=sheet.querySelector('.donerow'),nativeChart=sheet.querySelector('.chart'),nativeDelete=sheet.querySelector('.delbtn');
 const host=document.createElement('template');host.innerHTML=ApprovedTrainingMarkup(theme);const page=host.content.firstElementChild;page.classList.add('rd-approved-training','leg-detail');
 page.querySelectorAll('img[src],use[href]').forEach(el=>{const key=el.tagName.toLowerCase()==='use'?'href':'src';const src=el.getAttribute(key);if(src&&!src.startsWith('../'))el.setAttribute(key,'../'+src);});
 const title=page.querySelector('.ta-detail-title');
 title.textContent=data.machine.n;
 title.classList.toggle('eq-long-name',data.machine.n.length>18||/\S{10}/.test(data.machine.n));
 page.querySelector('.ta-detail-category').textContent=data.machine.g;
 const values={load:data.working.w,sets:data.working.s,reps:data.working.r};
 const used=!!(data.machine.used||(data.machine.h&&data.machine.h.length)||data.logs>0);
 page.classList.toggle('rd-noload',!used); // без записей шапка без блока веса
 for(const key of ['load','sets','reps']){
  const input=page.querySelector('[data-value="'+key+'"]');
  const editable=key==='load'&&data.machine.type!=='time';
  const value=document.createElement(editable?'button':'span');
  value.className=input.className+' rd-training-value';
  value.dataset.value=key;
  value.textContent=fmt(values[key]);
  input.replaceWith(value);
  if(editable)bindLoadInput(page,value,input,data.machine.id);
  // до первой записи у тренажёра нет рабочего веса — в шапке «—», значение на регуляторе лишь подсказка
  page.querySelectorAll('[data-white-current="'+key+'"],[data-dark-current="'+key+'"],[data-training-summary="'+key+'"]').forEach(el=>el.textContent=(key==='load'&&!used)?'—':fmt(values[key]));
 }
 const reps=page.querySelector('[data-white-reps]');if(reps)reps.textContent=values.reps;
 const parameters=page.querySelector('[data-white-detail-parameters],[data-dark-detail-parameters]');if(parameters)parameters.textContent=data.lastText;
 hook(page.querySelector('[data-action="back"]'),'close',undefined,'Назад');
 const star=page.querySelector('[data-action="star"]');hook(star,'rdmachinefav',undefined,'Избранное');star.setAttribute('aria-pressed',String(!!data.machine.favorite));star.classList.toggle('filled',!!data.machine.favorite);
 page.querySelectorAll('[data-action^="step:"]').forEach(button=>{const [_,key,delta]=button.dataset.action.split(':');hook(button,{load:'dw',sets:'ds',reps:'dr'}[key],Number(delta)<0?-1:1,({load:'веса',sets:'подходов',reps:'повторов'}[key]+' '+(Number(delta)<0?'меньше':'больше')));});
 const saveButton=page.querySelector('[data-action="save"]');
 hook(saveButton,'save',undefined,'Записать подход');
 const nav={dumbbell:'workout',weight:'weight',fork:'kbju',history:'history'};page.querySelectorAll('[data-action^="nav:"]').forEach(button=>hook(button,'rdmachinenav',nav[button.dataset.action.split(':')[1]]));
 const content=page.querySelector('.ta-detail-content');
 if(data.working.ok){nativeDone.className='rd-training-success';nativeDone.setAttribute('role','status');nativeDone.innerHTML=UI.icon('check',18)+'<span>Все подходы выполнены</span>';content.querySelector('[data-a="save"]').before(nativeDone);}
 const extra=document.createElement('details');extra.className='rd-training-controls';extra.innerHTML='<summary>Параметры тренажёра</summary><div class="rd-training-extra"></div>';const box=extra.lastElementChild;
 if(!data.working.ok){nativeDone.className='rd-training-complete';box.append(nativeDone);}
 // шаг веса теперь в «Редактировать» (карандаш)
 // смена фото теперь в «Редактировать» (кнопка на фото)
 if(nativeDelete)box.append(nativeDelete);
 content.querySelector('.ta-muscles').after(extra);
 const muscles=page.querySelector('.ta-muscles');
 if(data.machine.g!=='Ноги'){
  const groups={Грудь:'chest',Спина:'back',Бицепс:'arms',Трицепс:'arms',Руки:'arms',Плечи:'chest',Пресс:'chest'};
  muscles.querySelector('img').src='../assets/anatomy-groups/'+theme+'/'+(groups[data.machine.g]?groups[data.machine.g]+'-upper':'front-thighs')+'.png'; // обрезано по зоне мышц, как у ног
  muscles.querySelector('.ta-muscle-labels').replaceChildren();const row=document.createElement('div');row.innerHTML='<span class="ta-muscle-dot" aria-hidden="true"></span>';const label=document.createElement('span');label.className='ui-list-title';label.textContent=data.machine.g;row.append(label);muscles.querySelector('.ta-muscle-labels').append(row);
 }
 const template=window.GymMachineLibrary.equipmentFor(data.machine)?window.GymMachineLibrary.getExercise(data.machine.catalogId):null;
 const muscleNames=template?template.muscles:[data.machine.g];
 const labels=muscles.querySelector('.ta-muscle-labels');labels.replaceChildren();
 muscleNames.forEach(name=>{const row=document.createElement('div');row.innerHTML='<span class="ta-muscle-dot" aria-hidden="true"></span>';const label=document.createElement('span');label.className='ui-list-title';label.textContent=name;row.append(label);labels.append(row);});
 const approvedChart=page.querySelector('.ta-chart-section');approvedChart.classList.add('rd-training-chart');approvedChart.replaceChildren(nativeChart);
 const summary=page.querySelector('.ta-leg-summary');summary.children[2].querySelector('.ui-triplet').textContent=data.logs;
 summary.querySelectorAll('.ui-trend').forEach(el=>el.remove());
 const equipment=window.GymMachineLibrary.equipmentFor(data.machine);
 page.dataset.equipmentMachine=equipment?.slug||'';
 page.dataset.equipmentRef=equipment?.id||'';
 page.dataset.equipmentOrigin=data.machine.origin||'custom';
 page.dataset.equipmentName=data.machine.n;
 const hero=page.querySelector('.ta-detail-hero');
 const layers=page.querySelector('.ta-detail-photo-layers');
 const key=window.GymEquipment?.ownKey(data.machine,'detail',theme);
 const selectedPhoto=data.working.img;
 const choice=window.GymMachineLibrary.photoPair(data.machine,theme).photoChoice;
 const studio=detailStudio(data.machine,theme,selectedPhoto,choice);
 if(selectedPhoto)hero.dataset.equipmentPersonal='true';
 if(studio){
  hero.style.setProperty('--studio-height', studio.height+'%');
  hero.style.setProperty('--studio-offset', -studio.centre+'%');
  hero.dataset.equipmentCutout='true';
  if(studio.original) {
  // Match the silver sheet by lifting cool pixels to neutral. Keep warm accents intact.
  layers.insertAdjacentHTML('beforeend', `<svg width="0" height="0" aria-hidden="true" style="position:absolute">
   <defs><filter id="row-satin-silver" color-interpolation-filters="sRGB" x="0" y="0" width="100%" height="100%">
    <feColorMatrix values="0 .4 .62 0 -0.005  0 .4 .62 0 0  0 0 1 0 0  0 0 0 1 0"/>
    <feBlend in2="SourceGraphic" mode="lighten"/>
   </filter></defs>
  </svg>`);
  }else hero.dataset.studio='2';
 }
 hero.src=studio?studio.detail:
   selectedPhoto||(key&&window.GymEquipment.resolve(key))||window.GymEquipment.placeholder(theme);
 page.querySelector('.ta-detail-hero-back')?.remove();
 layers.classList.add('equipment-single-image');
 if(window.gymPhotoOffer)layers.insertAdjacentHTML('afterend',window.gymPhotoOffer(data.machine,theme));
 // карандаш «Редактировать» в шапке, рядом с избранным: название, группа мышц, фото, заставка
 if(star&&typeof window.gymMachineEdit==='function'){
  const edit=star.cloneNode(false);
  edit.removeAttribute('aria-pressed');edit.classList.remove('filled');delete edit.dataset.a;delete edit.dataset.v;
  edit.classList.add('rd-medit-open');edit.setAttribute('aria-label','Редактировать тренажёр');
  edit.innerHTML='<svg class="ui-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/></svg>';
  edit.addEventListener('click',()=>openEditor(data.machine,theme));
  star.before(edit);
 }
 const modeNote=document.createElement('p');modeNote.className='eq-load-note eq-detail-load-note';modeNote.textContent=window.GymMachineLibrary.modeFor(data.machine).hint;
 const loadControls=page.querySelector('.ta-load');if(loadControls)loadControls.append(modeNote);
 trialMachine(page,data,theme); // подходы, подсказка, типы упражнений
 if(theme==='white'){
  const face=document.createElement('span');
  face.className='wt-save-face';
  const indicator=document.createElement('span');
  indicator.className='wt-save-indicator';
  indicator.setAttribute('aria-hidden','true');
  face.append(indicator,...saveButton.childNodes);
  saveButton.append(face);
  saveButton.addEventListener('click',()=>{pressedSaveId=data.machine.id;});
  if(pressedSaveId===data.machine.id)face.classList.add('wt-save-release');
 }
 pressedSaveId=null;
 // при +/− страница пересобирается: фото и анатомию берём прежними узлами — без перезагрузки картинки и мелькания
 const layersNew=page.querySelector('.ta-detail-photo-layers');
 if(layersNew){
  const wi=data.working.img||'',pkey=[theme,data.machine.id,data.machine.n,data.machine.g].join('|');
  if(keptPhoto&&keptPhoto.key===pkey&&keptPhoto.url===wi)layersNew.replaceWith(keptPhoto.node);else keptPhoto={key:pkey,url:wi,node:layersNew};
 }
 const mimg=page.querySelector('.ta-muscles img');
 if(mimg){
  const mkey=theme+'|'+mimg.getAttribute('src');
  if(keptMuscle&&keptMuscle.key===mkey)mimg.replaceWith(keptMuscle.node);else keptMuscle={key:mkey,node:mimg};
 }
 // цифра веса/повторов «прокручивается» вверх или вниз при +/−
 const vals={id:data.machine.id,load:+data.working.w,reps:+data.working.r};
 if(lastVals&&lastVals.id===vals.id){
  ['load','reps'].forEach(k=>{if(vals[k]!==lastVals[k]){const el=page.querySelector('.rd-training-value[data-value="'+k+'"]');if(el)el.classList.add(vals[k]>lastVals[k]?'rd-roll-up':'rd-roll-down');}});
 }
 lastVals=vals;
 sheet.replaceChildren(page);
}
let keptPhoto=null,keptMuscle=null,lastVals=null;
function putTrainingValue(page,selector,text,direction=0){
 page.querySelectorAll(selector).forEach(el=>{
  if(el.textContent===text)return;
  el.textContent=text;
  if(el.classList.contains('rd-load-trigger'))el.setAttribute('aria-label','Изменить вес, '+text+' кг');
  if(direction&&el.classList.contains('rd-training-value')){
   el.classList.remove('rd-roll-up','rd-roll-down');
   void el.offsetWidth;
   el.classList.add(direction>0?'rd-roll-up':'rd-roll-down');
  }
 });
}
function updateLoad(page,weight,direction=0){
 const text=fmt(weight);
 putTrainingValue(page,'.rd-training-value[data-value="load"]',text,direction);
 if(!page.classList.contains('rd-noload')){
  putTrainingValue(page,'[data-white-current="load"],[data-dark-current="load"],[data-training-summary="load"]',text);
 }
 if(lastVals)lastVals.load=weight;
}
function bindLoadInput(page,button,input,id){
 button.type='button';
 button.classList.add('rd-load-trigger');
 button.setAttribute('aria-label','Изменить вес, '+button.textContent+' кг');
 // The original field's demo handler must not change the live readout before commit.
 input.removeAttribute('data-value');
 input.classList.add('rd-training-value','rd-load-input');
 input.setAttribute('aria-label','Вес в килограммах');
 input.autocomplete='off';
 input.enterKeyHint='done';
 let editing=false;
 const finish=(cancel=false)=>{
  if(!editing)return;
  editing=false;
  input.replaceWith(button);
  if(cancel)return;
  const text=input.value.trim().replace(/[ \u00a0\u202f]/g,'');
  if(!text)return;
  const parsed=/^(?:\d+(?:[.,]\d{0,2})?|[.,]\d{1,2})$/.test(text)?Number(text.replace(',','.')):NaN;
  const weight=window.gymCurSetWeight(id,parsed);
  if(weight===null){
   window.gymToast('Некорректный вес',null,'Введите вес с точностью до сотых, например 47,5');
   return;
  }
  updateLoad(page,weight);
 };
 button.addEventListener('click',()=>{
  input.value=button.textContent;
  editing=true;
  button.replaceWith(input);
  input.focus();
  input.select();
 });
 input.addEventListener('blur',()=>finish());
 input.addEventListener('keydown',e=>{
  if(e.isComposing||(e.key!=='Enter'&&e.key!=='Escape'))return;
  e.preventDefault();
  e.stopPropagation();
  finish(e.key==='Escape');
  button.focus({preventScroll:true});
 });
}
/* Обновляем показания на месте, без пересборки страницы. */
function handleTrainingClick(e){
 const input=document.activeElement;
 if(input?.classList.contains('rd-load-input')&&e.target!==input)input.blur();
 const b=e.target.closest&&e.target.closest('#sheet .rd-approved-training [data-a="dw"], #sheet .rd-approved-training [data-a="dr"]');
 if(!b||typeof window.gymCurStep!=='function')return;
 e.stopImmediatePropagation();e.preventDefault();
 if(e.isTrusted&&window.gymHoldSwallowUntil>performance.now()){window.gymHoldSwallowUntil=0;return;} // отпускание после удержания — без лишнего шага
 const res=window.gymCurStep(b.dataset.a,+b.dataset.v);if(!res)return;
 const page=b.closest('.rd-approved-training');
 if(b.dataset.a==='dw'){
  updateLoad(page,res.w,res.w-(lastVals?lastVals.load:res.w));
 }else{
  putTrainingValue(page,'.rd-training-value[data-value="reps"]',fmt(res.r),res.r-(lastVals?lastVals.reps:res.r));
  putTrainingValue(page,'[data-white-reps]',String(res.r));
  putTrainingValue(page,'[data-white-current="reps"],[data-dark-current="reps"],[data-training-summary="reps"]',fmt(res.r));
  if(lastVals)lastVals.reps=res.r;
 }
}
document.addEventListener('click',handleTrainingClick,true);
/* ---------- r10: подходы, подсказка «пора прибавить», типы упражнений ---------- */
const exTypeOf=m=>['free','body','time'].includes(m&&m.type)?m.type:'machine';
function setText(type,x){
 if(type==='time')return x.r+' сек';
 if(type==='body')return (x.w>0?'+'+fmt(x.w)+' кг':'свой вес')+' × '+x.r;
 return fmt(x.w)+' кг × '+x.r;
}
const shortDay=t=>new Date(t).toLocaleDateString('ru-RU',{weekday:'short',day:'numeric',month:'short'});
function trialMachine(page,data,theme){
 if(typeof window.gymSets!=='function')return;
 const m=data.machine,w=data.working,id=m.id,type=exTypeOf(m);
 page.classList.add('rd-type-'+type);
 if(type==='time')page.classList.add('rd-noload');
 // подписи по типу
 const unit=page.querySelector('.ta-load-reading .ui-unit');
 if(unit&&type==='body')unit.textContent='доп. кг';
 if(type==='time'){
  page.querySelectorAll('.ta-small-metric').forEach(el=>{const lb=el.querySelector('.ta-small-label');if(lb&&/Повтор/i.test(lb.textContent))lb.textContent='Секунды';});
  page.querySelectorAll('.wt-current-column .ui-caption,.bt-current-column .ui-caption').forEach(c=>{if(/Повт/i.test(c.textContent))c.textContent='Сек.';});
 }
 // «Последний раз» по типу: секунды и свой вес вместо «0 кг»
 if(type==='time'||type==='body'){
  const par=page.querySelector('[data-white-detail-parameters],[data-dark-detail-parameters]');
  const last=window.gymLastSets(id)||null,todaySets=window.gymSets(id);
  const ss=todaySets.length?todaySets:(last?last.sets:[]);
  if(par&&ss.length)par.textContent='Последний раз: '+ss.map(x=>type==='time'?x.r+' сек':(x.w>0?'+'+fmt(x.w)+'×':'')+x.r).join(' · ');
 }
 // подходов на странице нет (цель подходов — в «Редактировать»), остаются только повторы по центру
 const sr=page.querySelector('.ta-sets-reps');
 if(sr){sr.querySelectorAll('.ta-small-metric').forEach(el=>{const lb=el.querySelector('.ta-small-label');if(lb&&/Подход/i.test(lb.textContent))el.remove();});sr.classList.add('rd-reps-only');}
 // подходы за выбранный день: список с удалением; записывает их кнопка «Записать» (бывшая «Сохранить»)
 const sets=window.gymSets(id);
 const past=typeof window.gymSelPastT==='function'&&window.gymSelPastT();
 const sec=document.createElement('section');sec.className='rd-sets';
 const head=(past?'Подходы · '+shortDay(past):'Подходы сегодня');
 const dumb=m.loadMode==='per-dumbbell';
 let html='<div class="rd-sets-head"><span>'+head+(dumb?' <small>вес одной гантели</small>':'')+'</span><em>'+sets.length+' из '+w.s+'</em></div>';
 if(sets.length){
  html+='<ol class="rd-sets-list">'+sets.map((x,i)=>'<li class="rd-set"><b>'+(i+1)+'</b><span>'+setText(type,x)+'</span><button type="button" class="rd-set-x" data-setdel="'+i+'" aria-label="Удалить подход '+(i+1)+'">×</button></li>').join('')+'</ol>';
 }else html+='<p class="rd-sets-empty">Сделал подход — нажми «Записать»: вес и повторы берутся с регуляторов выше.</p>';
 const prev=window.gymLastSets(id);
 if(prev&&prev.sets.length)html+='<div class="rd-sets-prev">В прошлый раз ('+shortDay(prev.t)+'): '+prev.sets.map(x=>type==='time'?x.r+' с':type==='body'?(x.w>0?'+'+fmt(x.w)+'×':'')+x.r:fmt(x.w)+'×'+x.r).join(' · ')+'</div>';
 sec.innerHTML=html;
 sec.addEventListener('click',e=>{
  const del=e.target.closest('[data-setdel]');if(!del)return;
  const i=+del.dataset.setdel,x=sets[i];
  window.gymSetDel(id,i);
  if(window.gymToast)window.gymToast('Подход '+(i+1)+' удалён',()=>window.gymSetPut(id,i,x),setText(type,x));
 });
 const saveBtn=page.querySelector('.ta-detail-content [data-a="save"]');
 if(saveBtn){ // «Сохранить» → «Записать»: пишет подход
  const lb=saveBtn.querySelector('.button-label,.ui-button-label');
  if(lb)lb.textContent='Записать';else{const tn=[...saveBtn.childNodes].find(n=>n.nodeType===3&&/Сохранить/.test(n.textContent));if(tn)tn.textContent=tn.textContent.replace('Сохранить','Записать');}
  saveBtn.setAttribute('aria-label','Записать подход');
 }
 const save=page.querySelector('.ta-detail-content [data-a="save"]');
 if(save)save.after(sec); // сразу после подходов/повторов идёт «Записать», под ней — список подходов
}

/* ---------- редактор тренажёра ---------- */
const MEDIT_GROUPS=['Грудь','Спина','Ноги','Руки','Плечи','Пресс'];
const MEDIT_TYPES=[['machine','Тренажёр'],['free','Свободный вес'],['body','Свой вес'],['time','На время']];
const meditEsc=v=>String(v==null?'':v).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function hasAlpha(im){
 const c=document.createElement('canvas');c.width=64;c.height=64;
 const x=c.getContext('2d');x.drawImage(im,0,0,64,64);
 const pixels=x.getImageData(0,0,64,64).data;
 for(let i=3;i<pixels.length;i+=4)if(pixels[i]<255)return true;
 return false;
}
// Кадрирование под рамку общее. Прозрачный кадр сохраняем в более компактном PNG.
function meditCrop(file,w,h,q){
 return new Promise((ok,no)=>{
  const r=new FileReader();r.onerror=no;
  r.onload=()=>{
   const im=new Image();im.onerror=no;
   im.onload=()=>{
    try{
     const width=im.naturalWidth,height=im.naturalHeight;
     const scale=Math.max(w/width,h/height),sw=w/scale,sh=h/scale;
     const transparent=!/^image\/jpe?g$/i.test(file.type)&&hasAlpha(im);
     const outputScale=transparent ? .8 : 1;
     const c=document.createElement('canvas');
     c.width=Math.round(w*outputScale);c.height=Math.round(h*outputScale);
     c.getContext('2d').drawImage(im,(width-sw)/2,(height-sh)/2,sw,sh,0,0,c.width,c.height);
     if(transparent&&window.GymImg)window.GymImg.png(c).then(ok,no);
     else ok(transparent?c.toDataURL('image/png'):c.toDataURL('image/jpeg',q));
    }catch(error){no(error);}
   };
   im.src=r.result;
  };
  r.readAsDataURL(file);
 });
}
function openEditor(machine,theme){
 const old=document.querySelector('.rd-medit');if(old)old.remove();
 const library=window.GymMachineLibrary;
 const photos={photoChoice:machine.photoChoice,img:machine.img,cover:machine.cover,photosShared:machine.photosShared,photoTheme:machine.photoTheme,otherPhotos:machine.otherPhotos?{...machine.otherPhotos}:undefined};
 const st={n:machine.n,g:machine.g,type:exTypeOf(machine),s:machine.s||3,step:machine.st??library.defaultWeightStep,loadMode:machine.loadMode||(exTypeOf(machine)==='body'?'additional':'total'),location:machine.location||''};
 const initial={...st};
 const photoJobs=new Map();
 let showInGroup=!machine.hiddenFromGroup;
 let photosChanged=false,closed=false,photoError='';
 const box=document.createElement('div');box.className='rd-medit rd-machine-editor';box.setAttribute('role','dialog');box.setAttribute('aria-modal','true');box.setAttribute('aria-label','Редактировать тренажёр');
 const silver=document.documentElement.hasAttribute('data-silver');
 const stepClass=silver?' class="sl-step-simple"':'';
 const minus=silver&&window.UI?UI.icon('minus',18):'−';
 const plus=silver&&window.UI?UI.icon('plus',18):'+';
 const close=()=>{closed=true;box.classList.remove('on');setTimeout(()=>box.remove(),220);};
 function draw(){
  const scrollTop=box.firstElementChild?.scrollTop||0;
  const {img,cover}=library.photosFor(photos,theme);
  const bundled=library.equipmentFor(machine)?.photo;
  const choice=library.photoPair(photos,theme).photoChoice;
  const studio=detailStudio(machine,theme,img,choice);
  const original=img||(bundled?'../'+bundled:'');
  const preview=studio?.detail||original;
  const coverPreview=cover||original;
  const hasSeries=choice?.img||choice?.cover;
  const suggested=library.photoSuggestion({...machine,...photos},theme,true);
  const shared=photos.photosShared!==false;
  const busy=photoJobs.size>0;
  const disabled=busy?' disabled':'';
  box.innerHTML='<div class="rd-medit-panel">'
   +'<div class="rd-medit-head"><b>Редактировать</b><button type="button" class="rd-medit-x" data-m="close" aria-label="Закрыть">×</button></div>'
   +'<label class="rd-medit-lbl" for="rd-medit-name">Название</label>'
   +'<input id="rd-medit-name" class="rd-medit-input" maxlength="40" autocomplete="off" value="'+meditEsc(st.n)+'">'
   +'<div class="rd-medit-lbl">Группа мышц</div><div class="rd-medit-groups" role="group" aria-label="Группа мышц">'
   +MEDIT_GROUPS.map(g=>'<button type="button" class="rd-medit-chip'+(g===st.g?' on':'')+'" data-m="group" data-g="'+g+'" aria-pressed="'+(g===st.g)+'">'+g+'</button>').join('')+'</div>'
   +'<button type="button" class="rd-medit-sharing" data-m="groupVisibility" role="switch" aria-checked="'+showInGroup+'" aria-labelledby="rd-group-label" aria-describedby="rd-group-note">'
   +'<span><span id="rd-group-label">Показывать в группе «'+meditEsc(st.g)+'»</span><small id="rd-group-note">История и планы сохранятся. Вернуть можно во вкладке «Мои».</small></span>'
   +'<span class="swtc'+(showInGroup?' on':'')+'" aria-hidden="true"><i></i></span></button>'
   +'<div class="rd-medit-lbl">Тип</div><div class="rd-medit-groups" role="group" aria-label="Тип упражнения">'
   +MEDIT_TYPES.map(t=>'<button type="button" class="rd-medit-chip'+(t[0]===st.type?' on':'')+'" data-m="type" data-t="'+t[0]+'" aria-pressed="'+(t[0]===st.type)+'">'+t[1]+'</button>').join('')+'</div>'
   +'<div class="rd-medit-row2"><div><div class="rd-medit-lbl">Подходов</div><div class="rd-medit-step" role="group" aria-label="Подходов"><button type="button"'+stepClass+' data-m="sets" data-d="-1" aria-label="Меньше подходов">'+minus+'</button><b>'+st.s+'</b><button type="button"'+stepClass+' data-m="sets" data-d="1" aria-label="Больше подходов">'+plus+'</button></div></div>'
   +(st.type==='time'?'':'<div><div class="rd-medit-lbl">Шаг веса, кг</div><div class="rd-medit-groups rd-medit-steps" role="group" aria-label="Шаг веса">'+library.weightSteps.map(v=>'<button type="button" class="rd-medit-chip'+(v===st.step?' on':'')+'" data-m="wstep" data-v="'+v+'" aria-pressed="'+(v===st.step)+'">'+String(v).replace('.',',')+'</button>').join('')+'</div></div>')+'</div>'
   +'<label class="rd-medit-lbl" for="rd-medit-location">Где стоит / пометка</label><input id="rd-medit-location" class="rd-medit-input" maxlength="40" placeholder="Например, зал на первом этаже" value="'+meditEsc(st.location)+'">'
   +(st.type==='time'?'':'<div class="rd-medit-lbl">Как учитывать вес</div><div class="rd-medit-groups" role="group" aria-label="Учёт веса">'+Object.entries(window.GymMachineLibrary.modes).filter(([k])=>k!=='none').map(([k,m])=>'<button type="button" class="rd-medit-chip'+(k===st.loadMode?' on':'')+'" data-m="loadmode" data-v="'+k+'" aria-pressed="'+(k===st.loadMode)+'">'+m.name+'</button>').join('')+'</div><p class="eq-load-note">'+window.GymMachineLibrary.modeFor({type:st.type,loadMode:st.loadMode}).hint+'</p>')
   +'<button type="button" class="rd-medit-sharing" data-m="photosShared" role="switch" aria-label="Общие фото для Silver и Black" aria-checked="'+shared+'" aria-describedby="rd-medit-sharing-note"'+disabled+'>'
   +'<span>Общие фото для Silver и Black<small id="rd-medit-sharing-note">'+(shared?'Фото и заставка общие. При отключении текущий набор закрепляется за своей темой.':'Сейчас редактируется '+(theme==='white'?'Silver':'Black')+'. При включении этот набор станет общим.')+'</small></span>'
   +'<span class="swtc'+(shared?' on':'')+'" aria-hidden="true"><i></i></span></button>'
   +(hasSeries?'<button type="button" class="eq-offer-reset" data-m="restorePhoto"'+disabled+'>Вернуть прежние фото</button>'
      :suggested&&choice?.id===suggested.id?'<button type="button" class="eq-offer-reset" data-m="retryPhoto"'+disabled+'>Снова предложить фото из каталога</button>':'')
   +'<div class="rd-medit-photos">'
   +'<div class="rd-medit-ph"><div class="rd-medit-lbl">Фото тренажёра<small>на странице тренажёра</small></div>'
   +'<label class="rd-medit-pick ph'+(studio?' studio-square':'')+'">'+(preview?'<img alt="" src="'+meditEsc(preview)+'">':'<span>+ Выбрать</span>')+'<input type="file" accept="image/*" data-m="img" hidden></label>'
   +(img?'<button type="button" class="rd-medit-rm" data-m="rmimg">Убрать</button>':'')+'</div>'
   +'<div class="rd-medit-ph wide"><div class="rd-medit-lbl">Заставка<small>широкая, в списке тренировок</small></div>'
   +'<label class="rd-medit-pick wd">'+(coverPreview?'<img alt="" src="'+meditEsc(coverPreview)+'">':'<span>+ Выбрать</span>')+'<input type="file" accept="image/*" data-m="cover" hidden></label>'
   +(cover?'<button type="button" class="rd-medit-rm" data-m="rmcover">Убрать</button>':'')+'</div>'
   +'</div>'
   +'<div class="rd-medit-err" role="alert">'+(busy?'Обрабатываем фото…':photoError)+'</div>'
   +'<div class="rd-medit-actions"><button type="button" class="rd-medit-cancel" data-m="close">Отмена</button><button type="button" class="rd-medit-save" data-m="save"'+disabled+'>Сохранить</button></div>'
   +'</div>';
  box.firstElementChild.scrollTop=scrollTop;
 }
 draw();
 box.addEventListener('input',e=>{if(e.target.id==='rd-medit-name')st.n=e.target.value;if(e.target.id==='rd-medit-location')st.location=e.target.value;});
 box.addEventListener('click',e=>{
  if(closed)return;
  if(e.target===box){close();return;}
  const t=e.target.closest('[data-m]');if(!t||t.tagName==='INPUT')return;
  const m=t.dataset.m;
  if(m==='close')close();
  else if(m==='group'){st.g=t.dataset.g;draw();}
  else if(m==='groupVisibility'){
   showInGroup=!showInGroup;
   t.setAttribute('aria-checked',String(showInGroup));
   t.querySelector('.swtc').classList.toggle('on',showInGroup);
  }
  else if(m==='type'){st.type=t.dataset.t;st.loadMode=st.type==='body'?'additional':st.type==='time'?'none':st.type==='free'?'total':'stack';draw();}
  else if(m==='loadmode'){st.loadMode=t.dataset.v;draw();}
  else if(m==='sets'){st.s=Math.min(12,Math.max(1,st.s+(+t.dataset.d)));t.parentElement.querySelector('b').textContent=st.s;}
  else if(m==='wstep'){st.step=+t.dataset.v;draw();}
  else if(m==='photosShared'){
   library.setPhotosShared(photos,theme,photos.photosShared===false);photosChanged=true;draw();
   box.querySelector('[data-m="photosShared"]').focus({preventScroll:true});
  }
  else if(m==='restorePhoto'||m==='retryPhoto'){
   const pair=library.photoPair(photos,theme,true);
   if(m==='retryPhoto')delete pair.photoChoice;
   else pair.photoChoice={id:pair.photoChoice.id,img:false,cover:false};
   photosChanged=true;draw();
  }
  else if(m==='rmimg'||m==='rmcover'){
   const kind=m.slice(2);
   photoJobs.delete(kind);photoError='';
   library.setPhoto(photos,theme,kind,'');photosChanged=true;draw();
  }
  else if(m==='save'){
   const n=String(st.n||'').trim();
   if(n.length<2){box.querySelector('.rd-medit-err').textContent='Название — минимум 2 символа';box.querySelector('#rd-medit-name').focus();return;}
   // A visibility-only edit must not write form defaults into older machines.
   const changes={hiddenFromGroup:!showInGroup};
   for(const key of Object.keys(st)){
    if(st[key]!==initial[key])changes[key==='step'?'st':key]=st[key];
   }
   if(photosChanged)changes.photos=photos;
   const ok=window.gymMachineEdit(machine.id,changes);
   if(ok)close();else box.querySelector('.rd-medit-err').textContent='Не получилось сохранить';
  }
 });
 box.addEventListener('change',e=>{
  const t=e.target;if(closed||!t.files?.[0])return;
  const kind=t.dataset.m;
  const job=kind==='img'?meditCrop(t.files[0],900,600,.8):meditCrop(t.files[0],900,405,.76);
  photoJobs.set(kind,job);photoError='';draw();
  function finish(url){
   if(closed||!box.isConnected||photoJobs.get(kind)!==job)return;
   photoJobs.delete(kind);
   if(url){library.setPhoto(photos,theme,kind,url);photosChanged=true;}
   else photoError='Не удалось открыть фото';
   draw();
  }
  job.then(finish,()=>finish(null));
 });
 document.body.append(box);
 requestAnimationFrame(()=>box.classList.add('on'));
}
function schedule(){if(scheduled)return;scheduled=true;requestAnimationFrame(present);}
const shell=document.querySelector('.screen');if(shell)new MutationObserver(schedule).observe(shell,{subtree:true,childList:true});
window.addEventListener('gym-redesign:view',schedule);schedule();
})();

;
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
  const mine = cover || img;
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
    const group = machines.filter((m) => m.g === filter && !m.hiddenFromGroup);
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

;
/* LatticeLoader — из React Bits (reactbits.dev/micro/lattice-loader), вариант JS-CSS.
   Copyright (c) 2026 David Haz — MIT + Commons Clause (https://github.com/DavidHDev/react-bits).
   Перенос React-компонента на обычный JS: LatticeLoader.html(opts) отдаёт ту же разметку,
   секундомер тикает сам у всех лоадеров в состоянии working (data-ll-start = Date.now() старта). */
(() => {
'use strict';
const PATTERNS = {
  arrow: { 3: { cells: [1, 2, 3, 0, 1, 2, 1, 2, 3], loop: 7.2, scale: 1 } },
  dots: { 3: { cells: [0, 1, 2, 0, 1, 2, 0, 1, 2], loop: 3, scale: 2.4 } },
  ripple: { 3: { cells: [2, 1, 2, 1, 0, 1, 2, 1, 2], loop: 4.8, scale: 1.5 } },
  spiral: { 3: { cells: [0, 1, 2, 7, 8, 3, 6, 5, 4], loop: 9, scale: 1.2, lit: 0.35 } },
  orbit: {
    3: { cells: [0, 1, 2, 7, null, 3, 6, 5, 4], loop: 8, scale: 1.2 },
    4: { cells: [0, 1, 2, 3, 11, null, null, 4, 10, null, null, 5, 9, 8, 7, 6], loop: 6, scale: 1.2, lit: 0.45 }
  },
  snake: {
    3: { cells: [0, 1, 2, 5, 4, 3, 6, 7, 8], loop: 9, scale: 1, lit: 0.35 },
    4: { cells: [0, 1, 2, 3, 7, 6, 5, 4, 8, 9, 10, 11, 15, 14, 13, 12], loop: 16, scale: 1, lit: 0.25 }
  },
  sweep: { 4: { cells: [0, 1, 2, 3, 1, 2, 3, 4, 2, 3, 4, 5, 3, 4, 5, 6], loop: 5, scale: 1, lit: 0.45 } },
  spin: { 4: { cells: [0, 0, 1, 1, 0, 0, 1, 1, 3, 3, 2, 2, 3, 3, 2, 2], loop: 4, scale: 1.6, lit: 0.35 } },
  rain: { 4: { cells: [0, 2, 1, 3, 1, 3, 2, 4, 2, 4, 3, 5, 3, 5, 4, 6], loop: 4, scale: 1.2, lit: 0.35 } },
  pulse: { 4: { cells: [2, 1, 1, 2, 1, 0, 0, 1, 1, 0, 0, 1, 2, 1, 1, 2], loop: 2.4, scale: 2.5, lit: 0.45 } }
};
const DEFAULT_PATTERN = { 3: 'orbit', 4: 'sweep' };
const MARKS = {
  3: { done: [2, 3, 5, 7], error: [0, 2, 4, 6, 8] },
  4: { done: [7, 8, 10, 13], error: [0, 3, 5, 6, 9, 10, 12, 15] }
};
const resolvePattern = (pattern, grid) => {
  if (typeof pattern === 'string') {
    const named = PATTERNS[pattern];
    return (named && named[grid]) || PATTERNS[DEFAULT_PATTERN[grid]][grid];
  }
  const cells = Array.from({ length: grid * grid }, (_, i) => pattern.cells[i] ?? null);
  const max = Math.max(0, ...cells.filter(v => v != null));
  return { cells, loop: pattern.loop ?? max + 4.2, scale: pattern.scale ?? 1, lit: pattern.lit ?? 0.62 };
};
// секунды по-русски: «2,3 с», «1 мин 4,0 с»
const fmt = ds => (ds < 600 ? `${(ds / 10).toFixed(1).replace('.', ',')} с` : `${Math.floor(ds / 600)} мин ${((ds % 600) / 10).toFixed(1).replace('.', ',')} с`);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function html(o) {
  o = Object.assign({
    label: 'Thinking', doneLabel: 'Done in', errorLabel: 'Failed after', status: 'working',
    pattern: 'orbit', grid: 3, shape: 'round', color: 'currentColor', doneColor: '#22c55e', errorColor: '#ef4444',
    cellSize: 6, gap: 2, fontSize: 14, step: 90, idleOpacity: 0.15, glow: false, glowColor: '', showTimer: true,
    start: Date.now(), end: null, className: ''
  }, o || {});
  const n = o.grid === 4 ? 4 : 3, pat = resolvePattern(o.pattern, n), marks = MARKS[n];
  const d = o.step * pat.scale, cycle = Math.round(pat.loop * d), status = o.status;
  const mark = status === 'error' ? 'error' : 'done';
  const ds = Math.max(0, Math.floor(((o.end != null ? o.end : Date.now()) - o.start) / 100));
  const style = `--ll-n:${n};--ll-cell:${o.cellSize}px;--ll-gap:${o.gap}px;--ll-font:${o.fontSize}px;--ll-color:${o.color};`
    + `--ll-mark:${status === 'error' ? o.errorColor : o.doneColor};--ll-idle:${o.idleOpacity};--ll-glow:${o.glowColor || o.color};`
    + `--ll-mark-glow:${o.glowColor || (status === 'error' ? o.errorColor : o.doneColor)};--ll-cycle:${cycle}ms`;
  const run = pat.cells.map(u => `<span class="lattice-loader__cell"${u == null ? ' data-hole=""' : ''}${pat.lit && pat.lit !== 0.62 ? ` data-lit="${Math.round(pat.lit * 100)}"` : ''}${u == null ? '' : ` style="animation-delay:${Math.round(u * d)}ms"`}></span>`).join('');
  const mk = pat.cells.map((_, i) => `<span class="lattice-loader__cell"${marks[mark].includes(i) ? ' data-on=""' : ''}></span>`).join('');
  const sr = status === 'working' ? `${o.label}, идёт` : `${status === 'done' ? o.doneLabel : o.errorLabel}${o.showTimer ? ' ' + fmt(ds) : ''}`;
  return `<span class="lattice-loader${o.className ? ' ' + o.className : ''}" data-status="${status}" data-shape="${o.shape}"${o.glow ? ' data-glow=""' : ''} data-ll-start="${o.start}" style="${style}">`
    + `<span class="lattice-loader__grid" aria-hidden="true"><span class="lattice-loader__layer lattice-loader__run">${run}</span><span class="lattice-loader__layer lattice-loader__mark">${mk}</span></span>`
    + `<span class="lattice-loader__label" aria-hidden="true"><span class="lattice-loader__text"${status === 'working' ? ' data-active=""' : ''}>${esc(o.label)}</span><span class="lattice-loader__text"${status === 'done' ? ' data-active=""' : ''}>${esc(o.doneLabel)}</span><span class="lattice-loader__text"${status === 'error' ? ' data-active=""' : ''}>${esc(o.errorLabel)}</span></span>`
    + (o.showTimer ? `<span class="lattice-loader__timer" aria-hidden="true">${fmt(ds)}</span>` : '')
    + `<span class="lattice-loader__sr">${esc(sr)}</span></span>`;
}
// один общий тикер: обновляет секундомер у всех работающих лоадеров
setInterval(() => {
  document.querySelectorAll('.lattice-loader[data-status="working"][data-ll-start]').forEach(el => {
    const t = el.querySelector('.lattice-loader__timer');if (!t) return;
    const v = fmt(Math.max(0, Math.floor((Date.now() - +el.dataset.llStart) / 100)));
    if (t.textContent !== v) t.textContent = v;
  });
}, 100);
window.LatticeLoader = { html, fmt };
})();

;
/* Фото в памяти приложения. Всё состояние (вместе с фото) лежит в localStorage — это ~5 МБ на всё,
   и столько же уходит в синхронизацию. PNG без фона в полном цвете весит в 4–6 раз больше нужного,
   поэтому такие фото сохраняем как PNG на 256 цветов (UPNG.js + pako, MIT; грузятся только когда нужны).
   GymImg.png(canvas) → Promise<dataURL>; GymImg.compact(S) → Promise<сколько фото ужали>. */
(() => {
'use strict';
let libs=null;
function script(src){return new Promise((ok,no)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=no;document.head.append(s);});}
function load(){
  if(window.UPNG&&window.pako)return Promise.resolve();
  if(!libs)libs=script('vendor/pako_deflate.min.js?v=1').then(()=>script('vendor/upng.js?v=1')).catch(e=>{libs=null;throw e;});
  return libs;
}
function b64(buf){const u=new Uint8Array(buf);let s='';for(let i=0;i<u.length;i+=0x8000)s+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000));return btoa(s);}
// PNG с прозрачностью → 256 цветов; если что-то пошло не так — обычный PNG
function png(c){
  const full=()=>c.toDataURL('image/png');
  return load().then(()=>{
    const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    const out='data:image/png;base64,'+b64(window.UPNG.encode([d.buffer],c.width,c.height,256));
    const f=full();return out.length<f.length?out:f;
  }).catch(full);
}
function decode(url){return new Promise((ok,no)=>{const im=new Image();im.onload=()=>ok(im);im.onerror=no;im.src=url;});}
function canvasOf(im,max){const k=Math.min(1,max/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);c.getContext('2d').drawImage(im,0,0,c.width,c.height);return c;}
// пережать тяжёлое фото: PNG → 256 цветов, JPEG → качество .7 и не больше 900 px
function shrink(url){
  if(typeof url!=='string')return Promise.resolve(null);
  const isPng=/^data:image\/png/.test(url),isJpg=/^data:image\/jpe?g/.test(url);
  if(!(isPng&&url.length>60000)&&!(isJpg&&url.length>150000))return Promise.resolve(null);
  return decode(url).then(im=>{const c=canvasOf(im,900);return isPng?png(c):c.toDataURL('image/jpeg',.7);})
    .then(u=>u&&u.length<url.length*.9?u:null).catch(()=>null);
}
// ужать фото тренажёров, своего фона и аватара прямо в состоянии
function compact(S){
  const jobs=[];
  (S.m||[]).forEach(m=>[m,m.otherPhotos].filter(Boolean).forEach(photos=>{
    ['img','cover'].forEach(k=>{
      const original=photos[k];
      jobs.push(shrink(original).then(u=>{if(u&&photos[k]===original){photos[k]=u;return 1}return 0}));
    });
  }));
  ['bgCustom','photo'].forEach(k=>jobs.push(shrink(S[k]).then(u=>{if(u){S[k]=u;return 1}return 0})));
  return Promise.all(jobs).then(r=>r.reduce((a,b)=>a+b,0));
}
// Старый редактор вписывал PNG в холст меньшего размера с прозрачными полями.
const frames=new Map();
const displayedFrames=new WeakMap();
function emptyBands(pixels,width,height,rows){
  const lines=rows?height:width,span=rows?width:height;
  const stride=rows?width*4:4,step=rows?4:width*4;
  function filled(line){
    let count=0;
    for(let i=3+line*stride,end=i+span*step;i<end;i+=step){
      if(pixels[i]!==0)count++;
    }
    return count;
  }
  let start=0,end=lines-1;
  while(start<end&&!filled(start))start++;
  while(end>start&&!filled(end))end--;
  const opposite=lines-1-end;
  // Только симметричные поля вокруг прямоугольного фото. Вырезанные силуэты сохраняют поля.
  if(start<2||opposite<2||Math.abs(start-opposite)>1||start===end)return null;
  if(filled(start)<span*.95||filled(end)<span*.95)return null;
  return {start,length:end-start+1};
}
function correctedFrame(image){
  const width=image.naturalWidth,height=image.naturalHeight;
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
  const context=canvas.getContext('2d',{willReadFrequently:true});
  context.drawImage(image,0,0);
  const {data}=context.getImageData(0,0,width,height);
  const rows=emptyBands(data,width,height,true);
  const columns=rows?null:emptyBands(data,width,height,false);
  if(!rows&&!columns)return null;
  const frameWidth=columns?.length??width,frameHeight=rows?.length??height;
  const factor=Math.max(width/frameWidth,height/frameHeight);
  const sw=width/factor,sh=height/factor;
  const sx=(columns?.start??0)+(frameWidth-sw)/2;
  const sy=(rows?.start??0)+(frameHeight-sh)/2;
  context.clearRect(0,0,width,height);
  context.drawImage(image,sx,sy,sw,sh,0,0,width,height);
  return canvas.toDataURL('image/png');
}
document.addEventListener('load',event=>{
  const image=event.target;
  if(!image.matches?.('.rd-medit-pick img, img[data-equipment-personal="true"]'))return;
  const original=image.src;
  if(!original.startsWith('data:image/png;')||displayedFrames.get(image)===original)return;
  if(image.naturalWidth!==720||![324,480].includes(image.naturalHeight))return;
  if(!frames.has(original)){
    let corrected=null;
    try{corrected=correctedFrame(image);}catch(_){}
    if(frames.size>=12)frames.delete(frames.keys().next().value);
    frames.set(original,corrected);
  }
  const framed=frames.get(original);
  if(framed){displayedFrames.set(image,framed);image.src=framed;}
},true);
window.GymImg={png,compact,load};
})();

;
/* «Плывущие линии» в шапке Профиля — перенос компонента Background Paths (FloatingPaths, framer-motion)
   на обычный JS: два слоя по 36 кривых (position 1 и −1), у каждой бегущий штрих (pathLength 0.3→1, pathOffset 0→1→0)
   и мягкое мерцание прозрачности; длительность 20–30 с, линейно, бесконечно. Анимация — Web Animations API.
   GymPaths.mount(box,{color}) → {destroy,setTime} */
(() => {
'use strict';
const NS='http://www.w3.org/2000/svg';
function layer(position){
  const out=[];
  for(let i=0;i<36;i++){
    const a=380-i*5*position,b=189+i*6,c=312-i*5*position,d=216-i*6,e=152-i*5*position,f=343-i*6,g=616-i*5*position,h=470-i*6,k=684-i*5*position,l=875-i*6;
    out.push({d:`M-${a} -${b}C-${a} -${b} -${c} ${d} ${e} ${f}C${g} ${h} ${k} ${l} ${k} ${l}`,w:.5+i*.03,o:.1+i*.03});
  }
  return out;
}
function mount(box,o){
  o=Object.assign({color:null,seed:Math.random},o||{});
  const svg=document.createElementNS(NS,'svg');svg.setAttribute('class','gym-paths');svg.setAttribute('viewBox','0 0 696 316');svg.setAttribute('fill','none');
  svg.setAttribute('preserveAspectRatio',o.fit||'xMidYMid slice');svg.setAttribute('aria-hidden','true');if(o.color)svg.style.color=o.color;
  const anims=[],els=[];
  [1,-1].forEach(pos=>layer(pos).forEach(p=>{
    const el=document.createElementNS(NS,'path');el.setAttribute('d',p.d);el.setAttribute('stroke','currentColor');el.setAttribute('stroke-width',p.w);
    el.setAttribute('stroke-opacity',Math.min(1,p.o));el.setAttribute('stroke-linecap','round');svg.appendChild(el);els.push(el);
  }));
  box.prepend(svg);
  // длины в абсолютных единицах — pathLength в анимации штрихов браузеры понимают по-разному
  if(svg.animate)els.forEach(el=>{let L=1000;try{L=el.getTotalLength()||L}catch(_){}const dur=(20+o.seed()*10)*1000;
    anims.push(el.animate([{strokeDasharray:(.3*L)+' '+L,strokeDashoffset:'0',opacity:.3},{strokeDasharray:(.65*L)+' '+L,strokeDashoffset:String(-L),opacity:.6},{strokeDasharray:L+' '+L,strokeDashoffset:'0',opacity:.3}],{duration:dur,iterations:Infinity,easing:'linear'}));
    if(o.phase)anims[anims.length-1].currentTime=o.seed()*dur;});
  const still=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;if(still)anims.forEach(a=>a.pause());
  const vis=()=>anims.forEach(a=>document.hidden?a.pause():(!still&&a.play()));document.addEventListener('visibilitychange',vis);
  return {destroy(){document.removeEventListener('visibilitychange',vis);anims.forEach(a=>a.cancel());svg.remove()},
          setTime(t){anims.forEach(a=>{a.pause();a.currentTime=t*1000})}};
}
window.GymPaths={mount};
/* Профиль: «плывущие линии» в верхней области (шапка, аватар, имя). Запускаются заново при каждом открытии Профиля;
   при перерисовке экрана (переключатели внутри Профиля) тот же слой возвращается на место — анимация не сбрасывается. */
let cur=null;
const mark=(el,v)=>{if(el.classList.contains('gym-has-paths')!==v)el.classList.toggle('gym-has-paths',v);};
function sync(){
  if(document.documentElement.hasAttribute("data-silver")){if(cur){cur.inst.destroy();mark(cur.page,false);cur=null;}return;}
  const page=document.getElementById('scrpage');
  const ov=document.getElementById('scrov');
  const on=!!(page&&page.querySelector(':scope>.prohead')&&(!ov||ov.classList.contains('on')));
  if(!on){if(cur){cur.inst.destroy();mark(cur.page,false);cur=null;}return;}
  if(cur&&cur.page===page){if(cur.svg.parentNode!==page)page.prepend(cur.svg);mark(page,true);return;}
  if(cur){cur.inst.destroy();mark(cur.page,false);}
  mark(page,true);
  const inst=mount(page,{phase:true,fit:'none'}); /* разные фазы — линии видны всё время; fit none — вся картина по ширине экрана, как в оригинале */
  cur={page,inst,svg:page.querySelector(':scope>.gym-paths')};
}
let queued=false;
function boot(){const root=document.getElementById('scrov')||document.body;
  new MutationObserver(()=>{if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;sync();});}).observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['class','style']});sync();}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();

;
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
  const picture = cover || img || (equipment?.photo && new URL(equipment.photo, assetRoot).href) || (key && store.resolve(key));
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
  const target = opener?.isConnected ? opener : document.querySelector('.tg-plan-access, .tg-plan-mini, .proplan-btn[data-a="plansopen"]');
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

;
/* Жесты как в iOS: свайп от левого края — назад, шторки вниз — закрыть, удержание +/− — быстрый повтор,
   свайп подхода влево — удалить. Логика приложения не меняется: жест в конце нажимает те же действия. */
(() => {
'use strict';
const EASE = 'cubic-bezier(.32,.72,0,1)';
const haptic = (k) => { try { const tg = window.Telegram && Telegram.WebApp; if (tg && tg.initData && tg.HapticFeedback) tg.HapticFeedback.impactOccurred(k || 'light'); } catch (_) {} };
const now = () => performance.now();
const reset = (el, props) => { props.forEach((p) => { el.style[p] = ''; }); };

/* ---------- 1. свайп от левого края — назад ---------- */
let back = null;
function backTarget(t) {
  if (document.querySelector('.rd-medit.on')) return null;
  const sheet = document.querySelector('#ov.on > .sheet.msheet');
  if (sheet) return sheet.contains(t) ? { el: sheet, kind: 'sheet' } : null;
  const scr = document.getElementById('scrov');
  if (scr && scr.classList.contains('on') && scr.contains(t)) {
    const depth = window.gymScrDepth ? window.gymScrDepth() : 1;
    return depth > 1 ? { el: document.getElementById('scrpage'), kind: 'pop' } : { el: scr, kind: 'screen' };
  }
  return null;
}
function backFinish(el, kind) {
  if (kind === 'sheet') {
    el.style.visibility = 'hidden';
    if (window.gymClose) window.gymClose();
    requestAnimationFrame(() => reset(el, ['transition', 'transform', 'visibility', 'willChange']));
  } else if (kind === 'pop') {
    reset(el, ['transition', 'transform', 'willChange']);
    if (window.gymScreenBack) window.gymScreenBack();
  } else {
    el.style.opacity = '0';
    if (window.gymScreenBack) window.gymScreenBack();
    setTimeout(() => reset(el, ['transition', 'transform', 'opacity', 'willChange']), 460);
  }
}

/* ---------- 2. шторки: потянуть вниз — закрыть ---------- */
let pull = null;
function pullTarget(t) {
  const medit = t.closest && t.closest('.rd-medit.on > .rd-medit-panel');
  if (medit) return { el: medit, kind: 'medit' };
  const sh = document.querySelector('#ov.on > .sheet:not(.msheet)');
  if (sh && sh.contains(t)) return { el: sh, kind: 'sheet' };
  return null;
}
function pullFinish(el, kind) {
  if (kind === 'medit') {
    const box = el.parentElement;
    if (box) box.dispatchEvent(new MouseEvent('click', { bubbles: true })); // закрывает как тап по фону
    setTimeout(() => reset(el, ['transition', 'transform', 'willChange']), 260);
  } else {
    el.style.visibility = 'hidden';
    if (window.gymClose) window.gymClose();
    requestAnimationFrame(() => reset(el, ['transition', 'transform', 'visibility', 'willChange']));
  }
}

/* ---------- 3. свайп подхода влево — удалить ---------- */
let row = null;

/* ---------- 5. свайп между главными экранами: Тренировка · Вес · Питание · История ---------- */
let tab = null;
const overlayOpen = () => !!document.querySelector('#ov.on, #scrov.on, .rd-medit.on, #prov.on, .obscr');
function hBlocked(el) {
  for (let n = el; n && n.id !== 'app'; n = n.parentElement) {
    if (n.matches && n.matches('input,textarea,select,[data-noswipe],.ui-calendar,.tg-filters,.seg,.rd-r7-switch,.rd-set')) return true;
    const cs = getComputedStyle(n);
    if (n.scrollWidth > n.clientWidth + 2 && /(auto|scroll)/.test(cs.overflowX)) return true; // свои горизонтальные ленты
  }
  return false;
}
function tabNeighbor(dir) {
  const nb = [...document.querySelectorAll('#nav .nb[data-a="tab"]')], i = nb.findIndex((b) => b.classList.contains('on'));
  return i < 0 ? null : nb[i + dir] || null;
}
/* Переход «растворение» (в духе iPhone Duo): граница прозрачности идёт за пальцем.
   Свайп вправо — текущий экран тает к правой стороне, слева проступает следующий; после отпускания
   настоящий экран проявляется с левой стороны. Свайп влево — зеркально. */
const FEATHER = 28; // ширина мягкой границы, % экрана
const setMask = (el, css) => { el.style.webkitMaskImage = css; el.style.maskImage = css; };
const clearMask = (el) => { el.style.webkitMaskImage = ''; el.style.maskImage = ''; };
// side: 'to right' — граница идёт слева направо (свайп вправо), 'to left' — справа налево
const gone = (side, e) => 'linear-gradient(' + side + ',rgba(0,0,0,0) ' + (e - FEATHER / 2) + '%,#000 ' + (e + FEATHER / 2) + '%)';
const shown = (side, e) => 'linear-gradient(' + side + ',#000 ' + (e - FEATHER / 2) + '%,rgba(0,0,0,0) ' + (e + FEATHER / 2) + '%)';
const edgeOf = (f) => -FEATHER / 2 + f * (100 + FEATHER);
function tween(ms, step, done) {
  const t0 = now(), ease = (x) => 1 - Math.pow(1 - x, 3);
  (function tick() { const x = Math.min(1, (now() - t0) / ms); step(ease(x)); if (x < 1) requestAnimationFrame(tick); else if (done) done(); })();
}
function peekMake(btn) {
  const screen = document.querySelector('.screen'), app = document.getElementById('app');
  const pk = document.createElement('div'); pk.className = 'rd-peek'; pk.setAttribute('aria-hidden', 'true');
  const cs = getComputedStyle(screen);
  pk.style.backgroundImage = cs.backgroundImage; pk.style.backgroundColor = cs.backgroundColor !== 'rgba(0, 0, 0, 0)' ? cs.backgroundColor : getComputedStyle(document.body).backgroundColor;
  pk.style.backgroundSize = cs.backgroundSize; pk.style.backgroundPosition = cs.backgroundPosition;
  const label = (btn.querySelector('.nblabel') || btn).textContent.trim(), ic = btn.querySelector('svg');
  pk.innerHTML = '<div class="rd-peek-in"><div class="rd-peek-h">' + (ic ? ic.outerHTML : '') + '<b>' + label + '</b></div><i></i><i></i><i class="s"></i><i></i></div>';
  const seam = document.createElement('div'); seam.className = 'rd-seam'; seam.setAttribute('aria-hidden', 'true');
  screen.insertBefore(pk, app.nextSibling); screen.insertBefore(seam, pk.nextSibling);
  pk._seam = seam;
  return pk;
}
function tabPaint(tb, f) {
  const side = tb.dir < 0 ? 'to right' : 'to left', e = edgeOf(f);
  setMask(tb.el, gone(side, e));
  if (tb.peek) {
    setMask(tb.peek, shown(side, e));
    const px = tb.w * Math.max(0, Math.min(1, e / 100));
    tb.peek._seam.style.transform = 'translateX(' + (tb.dir < 0 ? px : tb.w - px) + 'px)';
    tb.peek._seam.style.opacity = String(Math.min(1, f * 4) * (1 - Math.max(0, f - .8) * 5));
  }
  tb.f = f;
}
function tabCleanup(tb) {
  clearMask(tb.el); reset(tb.el, ['willChange', 'transform', 'transition']);
  if (tb.peek) { tb.peek._seam.remove(); tb.peek.remove(); }
}
function tabFinish(tb) {
  const f0 = tb.f || 0, side = tb.dir < 0 ? 'to right' : 'to left';
  tween(Math.max(90, 200 * (1 - f0)), (x) => tabPaint(tb, f0 + (1 - f0) * x), () => {
    clearMask(tb.el); reset(tb.el, ['willChange']);
    tb.peek._seam.remove();
    tb.next.click(); // та же кнопка нижнего меню: вибрация, перерисовка, прокрутка наверх
    // настоящий экран проявляется с той же стороны, откуда пришёл следующий
    setMask(tb.peek, gone(side, edgeOf(0)));
    requestAnimationFrame(() => tween(300, (x) => setMask(tb.peek, gone(side, edgeOf(x))), () => tb.peek.remove()));
  });
}
function tabCancel(tb) {
  const f0 = tb.f || 0;
  tween(200, (x) => tabPaint(tb, f0 * (1 - x)), () => tabCleanup(tb));
}

document.addEventListener('touchstart', (e) => {
  if (e.touches.length !== 1) { back = pull = row = tab = null; return; }
  const t = e.touches[0], target = e.target;
  back = pull = row = tab = null;
  if (t.clientX <= 24) {
    const b = backTarget(target);
    if (b) { back = Object.assign(b, { x0: t.clientX, y0: t.clientY, t0: now(), d: 0, lock: null, w: b.el.getBoundingClientRect().width || innerWidth }); return; }
  }
  const r = target.closest && target.closest('.rd-set');
  if (r && !target.closest('.rd-set-x')) { row = { el: r, x0: t.clientX, y0: t.clientY, d: 0, lock: null }; return; }
  if (target.closest && target.closest('input,textarea,select,.tg-filters,.ui-calendar,.rd-plan-days')) return;
  const p = pullTarget(target);
  if (p && p.el.scrollTop <= 0) { pull = Object.assign(p, { x0: t.clientX, y0: t.clientY, t0: now(), d: 0, lock: null, h: p.el.getBoundingClientRect().height || innerHeight }); return; }
  const app = document.getElementById('app');
  if (app && app.contains(target) && !overlayOpen() && !hBlocked(target)) tab = { el: app, x0: t.clientX, y0: t.clientY, t0: now(), d: 0, lock: null, w: app.getBoundingClientRect().width || innerWidth };
}, { passive: true });

document.addEventListener('touchmove', (e) => {
  const t = e.touches[0];
  if (back) {
    const dx = t.clientX - back.x0, dy = t.clientY - back.y0;
    if (back.lock === null) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      back.lock = dx > 0 && Math.abs(dx) > Math.abs(dy) * 1.2 ? 'x' : 'no';
      if (back.lock === 'x') { back.el.style.transition = 'none'; back.el.style.willChange = 'transform'; }
    }
    if (back.lock !== 'x') { back = null; return; }
    e.preventDefault();
    back.d = Math.max(0, dx);
    back.el.style.transform = 'translateX(' + back.d + 'px)';
  } else if (row) {
    const dx = t.clientX - row.x0, dy = t.clientY - row.y0;
    if (row.lock === null) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      row.lock = dx < 0 && Math.abs(dx) > Math.abs(dy) * 1.2 ? 'x' : 'no';
      if (row.lock === 'x') row.el.classList.add('is-swiping');
    }
    if (row.lock !== 'x') { row = null; return; }
    e.preventDefault();
    row.d = Math.min(0, dx);
    row.el.style.setProperty('--sx', row.d + 'px');
    row.el.classList.toggle('is-armed', row.d < -90);
  } else if (tab) {
    const dx = t.clientX - tab.x0, dy = t.clientY - tab.y0;
    if (tab.lock === null) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      tab.lock = Math.abs(dx) > Math.abs(dy) * 1.3 ? 'x' : 'no';
      if (tab.lock === 'x') { tab.el.style.transition = 'none'; tab.el.style.willChange = 'transform'; }
    }
    if (tab.lock !== 'x') { tab = null; return; }
    e.preventDefault();
    const dir = dx < 0 ? 1 : -1;
    if (tab.dir !== dir) { if (tab.peek) { tab.peek._seam.remove(); tab.peek.remove(); } clearMask(tab.el); tab.peek = null; tab.dir = dir; tab.next = tabNeighbor(dir); if (tab.next) tab.peek = peekMake(tab.next); }
    tab.d = tab.next ? dx : dx * 0.25; // у крайних экранов — пружинит
    if (tab.next) { tab.el.style.transform = ''; tabPaint(tab, Math.min(1, Math.abs(dx) / (tab.w * 0.9))); }
    else tab.el.style.transform = 'translateX(' + tab.d + 'px)';
  } else if (pull) {
    const dx = t.clientX - pull.x0, dy = t.clientY - pull.y0;
    if (pull.lock === null) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      pull.lock = dy > 0 && Math.abs(dy) > Math.abs(dx) * 1.2 && pull.el.scrollTop <= 0 ? 'y' : 'no';
      if (pull.lock === 'y') { pull.el.style.transition = 'none'; pull.el.style.willChange = 'transform'; }
    }
    if (pull.lock !== 'y') { pull = null; return; }
    e.preventDefault();
    pull.d = Math.max(0, dy);
    pull.el.style.transform = 'translateY(' + pull.d + 'px)';
  }
}, { passive: false });

function end(cancel) {
  if (back && back.lock === 'x') {
    const b = back, v = b.d / Math.max(1, now() - b.t0), go = !cancel && (b.d > b.w * 0.33 || v > 0.6);
    b.el.style.transition = 'transform .24s ' + EASE;
    if (go) { b.el.style.transform = 'translateX(100%)'; haptic('light'); setTimeout(() => backFinish(b.el, b.kind), 230); }
    else { b.el.style.transform = ''; setTimeout(() => reset(b.el, ['transition', 'willChange']), 260); }
  }
  if (row && row.lock === 'x') {
    const r = row;
    if (!cancel && r.d < -90) { haptic('medium'); const x = r.el.querySelector('.rd-set-x'); if (x) x.click(); }
    else { r.el.classList.add('is-back'); r.el.style.setProperty('--sx', '0px'); setTimeout(() => r.el.classList.remove('is-swiping', 'is-armed', 'is-back'), 220); }
  }
  if (pull && pull.lock === 'y') {
    const p = pull, v = p.d / Math.max(1, now() - p.t0), go = !cancel && (p.d > Math.min(140, p.h * 0.25) || v > 0.6);
    p.el.style.transition = 'transform .24s ' + EASE;
    if (go) { p.el.style.transform = 'translateY(110%)'; setTimeout(() => pullFinish(p.el, p.kind), 220); }
    else { p.el.style.transform = ''; setTimeout(() => reset(p.el, ['transition', 'willChange']), 260); }
  }
  if (tab && tab.lock === 'x') {
    const tb = tab, v = Math.abs(tb.d) / Math.max(1, now() - tb.t0), go = !cancel && tb.next && (Math.abs(tb.d) > tb.w * 0.22 || v > 0.45);
    if (!tb.next) { tb.el.style.transition = 'transform .22s ' + EASE; tb.el.style.transform = ''; setTimeout(() => reset(tb.el, ['transition', 'willChange']), 240); }
    else if (go) tabFinish(tb); else tabCancel(tb);
  }
  back = pull = row = tab = null;
}
document.addEventListener('touchend', () => end(false), { passive: true });
document.addEventListener('touchcancel', () => end(true), { passive: true });

/* ---------- выезжающий список «Из каталога» в окне добавления ---------- */
document.addEventListener('click', (e) => {
  const t = e.target.closest && e.target.closest('[data-cat-toggle]');
  if (!t) return;
  const wrap = t.nextElementSibling, open = !t.classList.contains('open');
  window.gymCatOpen = open;
  t.classList.toggle('open', open); t.setAttribute('aria-expanded', String(open));
  if (wrap) wrap.classList.toggle('open', open);
  haptic('light');
});

/* ---------- 4. удержание +/− на странице тренажёра — быстрый повтор ---------- */
const HOLD_SEL = '#sheet .rd-approved-training [data-a="dw"], #sheet .rd-approved-training [data-a="dr"]';
let hold = null;
function holdStop() { if (!hold) return; clearTimeout(hold.timer); if (hold.fired) window.gymHoldSwallowUntil = now() + 450; hold = null; }
document.addEventListener('pointerdown', (e) => {
  const b = e.target.closest && e.target.closest(HOLD_SEL);
  if (!b) return;
  const a = b.dataset.a, v = b.dataset.v;
  hold = { a, v, x: e.clientX, y: e.clientY, n: 0, fired: false };
  const step = () => {
    if (!hold) return;
    const cur = document.querySelector('#sheet .rd-approved-training [data-a="' + a + '"][data-v="' + v + '"]');
    if (!cur) { holdStop(); return; }
    hold.fired = true; hold.n++;
    cur.click();
    hold.timer = setTimeout(step, Math.max(70, 160 - hold.n * 10)); // разгоняется
  };
  hold.timer = setTimeout(step, 420);
}, { passive: true });
document.addEventListener('pointermove', (e) => { if (hold && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > 12) holdStop(); }, { passive: true });
['pointerup', 'pointercancel'].forEach((ev) => document.addEventListener(ev, holdStop, { passive: true }));
window.addEventListener('blur', holdStop);
// после удержания отпускание пальца не должно добавить лишний шаг — проверяет training-presentation.js (stepInPlace)
})();

;
/* A physical control skin over the source controls; no product state or actions. */
(() => {
  'use strict';
  const groups = [
    ['.kg-tabs', 'kgmode', 'Способ расчёта дневной цели', false],
    ['.hfilt', 'hf', 'Фильтр истории', false],
    ['.pescr .pegrid', 'peg', 'Пол', false],
    ['.pescr .pegoals', 'pegoal', 'Цель', false],
    ['.achscr .achfilters', 'achfilter', 'Фильтр достижений', true]
  ];
  let pending = false;
  function decorate() {
    pending = false;
    if (document.documentElement.dataset.redesignTheme !== 'white') return;
    for (const [selector, action, label, matrix] of groups) {
      document.querySelectorAll(selector).forEach(group => {
        const buttons = Array.from(group.children).filter(node => node.matches(`button[data-a="${action}"]`));
        if (buttons.length < 2) return;
        const index = Math.max(0, buttons.findIndex(button => button.classList.contains('on')));
        group.classList.add('rd-r7-switch');
        group.classList.toggle('rd-r7-switch-matrix', matrix);
        if (!group.hasAttribute('role')) group.setAttribute('role', 'group');
        if (!group.hasAttribute('aria-label')) group.setAttribute('aria-label', label);
        if (group.dataset.r7Control !== 'segmented-slider') group.dataset.r7Control = 'segmented-slider';
        const values = {'--r7-count': String(matrix ? 2 : buttons.length), '--r7-index': String(matrix ? index % 2 : index), '--r7-row': String(matrix ? Math.floor(index / 2) : 0)};
        for (const [key, value] of Object.entries(values)) {
          if (group.style.getPropertyValue(key) !== value) group.style.setProperty(key, value);
        }
      });
    }
  }
  function schedule() {
    if (!pending) { pending = true; requestAnimationFrame(decorate); }
  }
  new MutationObserver(schedule).observe(document.body, {subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'data-redesign-theme']});
  window.addEventListener('gym-redesign:view', schedule);
  decorate();
})();

;
// The graph remains the native axisChart: no resampling, alternate scale or copied data.
(() => {
 'use strict';
 let pending=false;
 function present(){
  pending=false;
  document.querySelectorAll('.wsscr .wchart:not(.sl-weight-reference)').forEach(chart=>{
   const svg=chart.querySelector(':scope > svg');
   if(!svg)return;
   chart.dataset.rdChartKind='weight-native';
   const trend=svg.querySelector(':scope > path');
   // Native single-measure charts are dotted; multi-measure curves stay continuous.
   chart.dataset.rdChartState=trend?.hasAttribute('stroke-dasharray')?'single':'series';
  });
 }
 function schedule(){if(pending)return;pending=true;requestAnimationFrame(present);}
 const shell=document.querySelector('.screen');
 if(shell)new MutationObserver(schedule).observe(shell,{subtree:true,childList:true});
 window.addEventListener('gym-redesign:view',schedule);
 schedule();
})();

;
/* Only the missing-photo initial is replaced. Native photos and actions stay. */
(() => {
  'use strict';
  let pending = false;
  const selector = '.top > button.ava[data-a="profileopen"], #scrpage .proring > .inner';
  function present() {
    pending = false;
    document.querySelectorAll(selector).forEach(slot => {
      // Native gender portraits and uploaded images both already render as img.
      if (slot.querySelector('img')) return;
      const portrait = document.createElement('img');
      portrait.className = 'rd-avatar-fallback';
      portrait.src = '../assets/avatar-outline-10.png';
      portrait.alt = '';
      portrait.decoding = 'async';
      slot.dataset.rdAvatar = 'kit-portrait';
      slot.replaceChildren(portrait);
    });
  }
  function schedule() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(present);
  }
  const shell = document.querySelector('.screen');
  if (shell) new MutationObserver(schedule).observe(shell, {subtree: true, childList: true});
  window.addEventListener('gym-redesign:view', schedule);
  schedule();
})();

;
/* Attach presentation slots to approved and native screens without changing actions. */
(() => {
  'use strict';
  const store = window.GymEquipment;
  if (!store) return;
  let scheduled = false;
  const white = () => document.body.classList.contains('theme-white') || document.documentElement.dataset.redesignTheme === 'white';
  function bind(img, key) {
    if (!img || img.dataset.equipmentPersonal === 'true') return;
    if (!img.dataset.equipmentOriginal) img.dataset.equipmentOriginal = img.src;
    if (img.dataset.equipmentSlot !== key) img.dataset.equipmentSlot = key;
    const src = store.resolve(key) || img.dataset.equipmentOriginal;
    if (img.src !== src) img.src = src;
    delete img.dataset.equipmentPlaceholder;
    const replaced = !!store.current(key) || src.includes('/equipment/silver/');
    if (img.classList.contains('equipment-replaced') !== replaced) img.classList.toggle('equipment-replaced', replaced);
  }
  function placeholder(img, theme) {
    if (!img || img.dataset.equipmentPersonal === 'true' || !store.placeholder) return;
    const src = store.placeholder(theme);
    if (img.src !== src) img.src = src;
    img.classList.remove('equipment-replaced');
    img.dataset.equipmentPlaceholder = 'true';
  }
  const keyFor = (reference, fallback, screen, theme) => store.ownKey(reference, screen, theme);
  function present() {
    scheduled = false;
    const theme = white() ? 'white' : 'black';
    document.querySelectorAll('.ta-exercise').forEach((card, index) => {
      if (card.closest('.rd-workout')) return;
      const machine = card.classList.contains('ta-second-exercise') ? 'leg-press' : 'lat-pulldown';
      bind(card.querySelector('.ta-exercise-photo'), machine + '/overview/' + theme);
    });
    document.querySelectorAll('img.rd-equipment[data-equipment-ref]').forEach(img => {
      if (!store.ownKey) { bind(img, keyFor(img.dataset.equipmentRef, img.dataset.equipmentMachine, 'overview', theme)); return; }
      const own = store.ownKey(img.dataset.equipmentRef, 'overview', theme);
      if (own) bind(img, own);
      else placeholder(img, theme);
    });
    document.querySelectorAll('.ta-detail-photo-layers').forEach(layers => {
      const page = layers.closest('.rd-approved-training');
      const hero = layers.querySelector('.ta-detail-hero');
      const rear = layers.querySelector('.ta-detail-hero-back');
      const machine = page?.dataset.equipmentMachine || 'leg-press';
      if (!hero || hero.dataset.equipmentPersonal === 'true' || hero.dataset.equipmentCutout === 'true') return;
      if (page && store.ownKey && !store.ownKey(page.dataset.equipmentRef, 'detail', theme)) {
        // у тренажёра пока нет своего фото — заглушка одним слоем
        placeholder(hero, theme);
        layers.classList.add('equipment-single-image');
        if (rear) rear.hidden = true;
        return;
      }
      const key = keyFor(page?.dataset.equipmentRef, machine, 'detail', theme);
      bind(hero, key);
      layers.classList.add('equipment-single-image');
      if (rear) rear.hidden = true;
    });
  }
  function schedule() { if (scheduled) return; scheduled = true; requestAnimationFrame(present); }
  new MutationObserver(schedule).observe(document.body, {subtree: true, childList: true});
  store.subscribe(schedule);
  window.addEventListener('gym-redesign:view', schedule);
  schedule();
})();

;
/* Распознавание еды для приложения.
   — Штрихкод: камера → код (BarcodeDetector или ZXing) → Open Food Facts (бесплатно, без ключа).
   — Фото еды, этикетка и текст «Вручную»: функция food-ai на Supabase (Gemini). Работает,
     только если в config.js задан адрес сервера и приложение открыто в Telegram.
   Данные Open Food Facts распространяются по лицензии ODbL: https://world.openfoodfacts.org */
(function () {
  'use strict';
  const OFF = 'https://world.openfoodfacts.org/api/v2/product/';
  const OFF_FIELDS = 'code,product_name,product_name_ru,generic_name_ru,brands,quantity,serving_quantity,product_quantity,nutriments';
  let zxing = null;

  function cfg() { return window.GYM_CONFIG || {}; }
  function tg() { return window.Telegram && window.Telegram.WebApp; }
  function aiReady() { const t = tg(); return !!(cfg().API_BASE && t && t.initData); }

  /* ---------- штрихкод ---------- */
  const scriptBase = document.currentScript ? document.currentScript.src : location.href;
  function loadZxing() {
    if (window.ZXing) return Promise.resolve(window.ZXing);
    if (zxing) return zxing;
    zxing = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = new URL('vendor/zxing.min.js', scriptBase).href;
      s.onload = () => resolve(window.ZXing);
      s.onerror = () => { zxing = null; reject(new Error('zxing')); };
      document.head.appendChild(s);
    });
    return zxing;
  }

  async function bitmapFrom(source) {
    // source: File/Blob или dataURL. Большие фото уменьшаем до 1600 px — штрихкод так читается надёжнее и быстрее.
    const blob = typeof source === 'string' ? await (await fetch(source)).blob() : source;
    const bmp = await createImageBitmap(blob);
    const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    return c;
  }

  async function decodeBarcode(source) {
    const canvas = await bitmapFrom(source);
    if ('BarcodeDetector' in window) {
      try {
        const det = new window.BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'] });
        const found = await det.detect(canvas);
        if (found && found[0] && found[0].rawValue) return found[0].rawValue;
      } catch (e) { /* нет поддержки форматов — ZXing ниже */ }
    }
    const Z = await loadZxing();
    const hints = new Map();
    hints.set(Z.DecodeHintType.POSSIBLE_FORMATS, [Z.BarcodeFormat.EAN_13, Z.BarcodeFormat.EAN_8, Z.BarcodeFormat.UPC_A, Z.BarcodeFormat.UPC_E, Z.BarcodeFormat.CODE_128]);
    hints.set(Z.DecodeHintType.TRY_HARDER, true);
    const reader = new Z.MultiFormatReader();
    reader.setHints(hints);
    const tryCanvas = (cv) => {
      const lum = new Z.HTMLCanvasElementLuminanceSource(cv);
      for (const Binarizer of [Z.HybridBinarizer, Z.GlobalHistogramBinarizer]) {
        try { return reader.decode(new Z.BinaryBitmap(new Binarizer(lum))).getText(); } catch (e) { /* дальше */ }
      }
      return null;
    };
    let text = tryCanvas(canvas);
    if (!text) { // штрихкод может быть повёрнут — пробуем на 90°
      const r = document.createElement('canvas'); r.width = canvas.height; r.height = canvas.width;
      const x = r.getContext('2d'); x.translate(r.width / 2, r.height / 2); x.rotate(Math.PI / 2); x.drawImage(canvas, -canvas.width / 2, -canvas.height / 2);
      text = tryCanvas(r);
    }
    return text;
  }

  function num(v) { const n = Number(v); return Number.isFinite(n) && n >= 0 ? n : null; }

  async function lookupBarcode(code) {
    const clean = String(code || '').replace(/\D/g, '');
    if (clean.length < 8) return null;
    const r = await fetch(OFF + clean + '.json?fields=' + OFF_FIELDS, { headers: { Accept: 'application/json' } });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error('off_' + r.status);
    const data = await r.json();
    const p = data && data.status === 1 ? data.product : null;
    if (!p) return null;
    const n = p.nutriments || {};
    let kcal = num(n['energy-kcal_100g']);
    if (kcal == null && num(n['energy_100g']) != null) kcal = Math.round(num(n['energy_100g']) / 4.184); // кДж → ккал
    if (kcal == null) return null; // без калорийности такой продукт бесполезен в дневнике
    const title = String(p.product_name_ru || p.product_name || p.generic_name_ru || '').trim();
    const brand = p.brands ? String(p.brands).split(',')[0].trim() : '';
    const withBrand = brand && !title.toLowerCase().includes(brand.toLowerCase()) ? [title, brand].filter(Boolean).join(', ') : title || brand;
    const name = withBrand || 'Продукт ' + clean;
    const serving = num(p.serving_quantity) || 100;
    const per = { k: kcal, p: num(n.proteins_100g) || 0, c: num(n.carbohydrates_100g) || 0, f: num(n.fat_100g) || 0 };
    const extra = { fib: num(n.fiber_100g), sug: num(n.sugars_100g), salt: num(n.salt_100g) };
    const g = Math.max(1, Math.min(1000, Math.round(serving)));
    const m = g / 100;
    const item = { n: name.slice(0, 80), g, k: Math.round(per.k * m), p: Math.round(per.p * m), c: Math.round(per.c * m), f: Math.round(per.f * m) };
    Object.keys(extra).forEach((key) => { if (extra[key] != null) item[key] = Math.round(extra[key] * m * 10) / 10; });
    return { code: clean, item, source: 'Open Food Facts' };
  }

  /* ---------- ИИ (Gemini через Supabase) ---------- */
  async function ai(body) {
    if (!aiReady()) throw new Error('no_ai');
    const r = await fetch(cfg().API_BASE.replace(/\/$/, '') + '/food-ai', {
      method: 'POST',
      signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(45000) : undefined,
      headers: { 'Content-Type': 'application/json', 'X-Telegram-Init-Data': tg().initData },
      body: JSON.stringify(body)
    });
    const res = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(res.error || 'ai_' + r.status); e.code = res.error; throw e; }
    return { dish: res.dish || null, items: (res.items || []).map(clampItem).filter(Boolean) };
  }
  function clampItem(it) {
    if (!it || !it.name) return null;
    const g = Math.max(1, Math.min(2000, Math.round(Number(it.grams) || 100)));
    const v = (x, max) => Math.max(0, Math.min(max, Math.round(Number(x) || 0)));
    return { n: String(it.name).slice(0, 80), g, k: v(it.kcal, 5000), p: v(it.protein, 500), c: v(it.carbs, 800), f: v(it.fat, 500) };
  }
  function recognizePhoto(mode, dataUrl) { return ai({ mode: mode === 'label' ? 'label' : 'food', image: dataUrl }); }
  function parseText(text) { return ai({ mode: 'text', text: String(text || '').slice(0, 600) }); }

  window.GymFood = Object.freeze({ aiReady, decodeBarcode, lookupBarcode, recognizePhoto, parseText });
})();

;
/* Visual-only materials and kit press/release feedback. Native app handlers
   retain all actions and data; feedback never dispatches or repeats an action. */
(() => {
 'use strict';
 const root=document.documentElement;
 const primary='.save:not(.wlog),.addbtn,.expbtn,.obnext,.rd-medit-save,.rd-plan-new,.rd-plan-start,.proplan-btn,.pgo,.logbtn,.mstart,.factbtn,.kn-main,.km-parse,.km-rec,.km-retry,.km-cfa,.kv-rec,.kv-own,.ks-save,.ks-addb,.kr-save,.kr-rec,.kr-done,.kg-save,.kg-cta,.kg-done,.ki-apply,.ki-wsave,.ki-wbtn,.kc-set,.kf-main,.rd-approved-training [data-a="save"]';
 const round='.proedit,.rd-medit-open,.kv-rec,.round,.mini,.obwbtn,.obtarget>button,.rd-medit-step button,.ui-adjust-button,.ui-adjustment-button,.ui-adjust-button,.rd-approved-training [data-a="dw"],.rd-approved-training [data-a="ds"],.rd-approved-training [data-a="dr"],.pecam';
 const excluded='.na-water-controls>.ui-adjust-button,.sl-tactile-button,.sl-step-simple,.delown,.wlog,.wsicon,.logsheet .round,.na-camera-button,.kc-shoot,.white-nutrition-shortcut,.rd-nutrition-goal,.kb-ic,.kv-pin,.kv-edit,.kv-del,.kn-rowedit,.wt-record-button,.tg-star,.tg-done';
 // The full-screen machine page keeps the original White presentation.
 // Suspending the Silver cascade restores its original tokens as well as controls.
 const silverStyles=[...document.querySelectorAll('link[rel="stylesheet"][href^="silver-"]')];
 function syncMachineStyles(){
  const legacy=root.hasAttribute('data-silver')&&!!document.querySelector('#ov.on>.msheet');
  silverStyles.forEach(link=>{if(link.disabled!==legacy)link.disabled=legacy;});
 }
 let queued=false;
 function decorate(){
  queued=false;
  if(!root.hasAttribute('data-silver')){
   document.querySelectorAll('.sl-face').forEach(face=>face.remove());
   document.querySelectorAll('.sl-metal,.sl-round,.sl-amber,.sl-lathe').forEach(button=>button.classList.remove('sl-metal','sl-round','sl-amber','sl-lathe'));
   return;
  }
  document.querySelectorAll(primary+','+round).forEach(button=>{
   if(button.tagName!=='BUTTON'||button.matches(excluded)||button.closest('#sheet.msheet'))return;
   const isRound=button.matches(round),isAmber=button.matches('.save:not(.wlog),.kv-own,.proedit,.rd-medit-open,.kv-rec,.rd-medit-save,.rd-medit-step button,.obnext,.addbtn,.rd-plan-new,.rd-approved-training [data-a="dw"][data-v="1"],.rd-approved-training [data-a="ds"][data-v="1"],.rd-approved-training [data-a="dr"][data-v="1"],.km-parse,.ks-save,.kr-save,.kg-save,.ki-apply,.ki-wsave,.kc-set');
   if(!button.classList.contains(isRound?'sl-round':'sl-metal'))button.classList.add(isRound?'sl-round':'sl-metal');
   if(isAmber&&!button.classList.contains('sl-amber'))button.classList.add('sl-amber');
   if(button.matches('.pecam')&&!button.classList.contains('sl-lathe'))button.classList.add('sl-lathe');
   if(!button.querySelector(':scope>.sl-face')){const face=document.createElement('span');face.className='sl-face';face.setAttribute('aria-hidden','true');button.prepend(face);}
  });
 }
 function schedule(){if(!queued){queued=true;requestAnimationFrame(decorate);}}
 new MutationObserver(()=>{syncMachineStyles();schedule();}).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['class']});
 window.addEventListener('gym-redesign:view',schedule);window.addEventListener('gym-silver:ready',schedule);
 const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)'),coarsePointer=matchMedia('(pointer:coarse)'),tapEffects=new WeakMap();
 const tapCurve='cubic-bezier(.2,.7,.3,1)';
 const tapFrames=[
  {transform:'translateY(1.5px) scale(.975)',offset:0},
  {transform:'translateY(-.35px) scale(1.004)',offset:.72},
  {transform:'translateY(0px) scale(1)',offset:1}
 ];
 function playTap(surface,frames,options){
  tapEffects.get(surface)?.cancel();
  const effect=surface.animate(frames,options);
  tapEffects.set(surface,effect);
  effect.onfinish=effect.oncancel=()=>{if(tapEffects.get(surface)===effect)tapEffects.delete(surface);};
  return effect;
 }
 // Match the kit's CSS easing between keyframes, including its touch duration.
 const tactileFrames=tapFrames.map(frame=>({...frame,easing:tapCurve}));
 window.gymSilverTactileFeedback=button=>{
  if(!root.hasAttribute('data-silver')||reducedMotion.matches)return;
  const face=button.querySelector('.sl-tactile-face');
  if(face?.animate)return playTap(face,tactileFrames,{duration:coarsePointer.matches?180:230});
 };
 // Resolve favorites after the native keyed render, which recreates face nodes.
 document.addEventListener('click',event=>{
  if(!root.hasAttribute('data-silver')||reducedMotion.matches)return;
  const button=event.target.closest?.('#scrpage.kv button,#appcontent .kn-fav button');
  if(!button||button.disabled||button.getAttribute('aria-disabled')==='true')return;
  const action=button.dataset.a,value=button.dataset.v,expanded=!!button.closest('#scrpage.kv');
  requestAnimationFrame(()=>{
   const page=document.querySelector(expanded?'#scrpage.kv':'#appcontent .kn-favs');
   if(!page||!root.hasAttribute('data-silver'))return;
   const current=page.contains(button)?button:[...page.querySelectorAll('button')].find(b=>b.dataset.a===action&&b.dataset.v===value);
   if(!current||current.disabled)return;
   if(current.matches('.sl-tactile-button')){
    window.gymSilverTactileFeedback(current);
    return;
   }
   decorate();
   // Metal faces travel within their seated rim. Quiet actions move their icon.
   let target=current.querySelector(':scope>.sl-face')||current.querySelector('svg');
   if(!target){
    target=current.querySelector(':scope>.sl-favorite-label');
    if(!target){
     target=document.createElement('span');target.className='sl-favorite-label';
     while(current.firstChild)target.append(current.firstChild);
     current.append(target);
    }
   }
   const glyph=current.querySelector(':scope>svg');
   const surfaces=target.classList.contains('sl-face')&&glyph?[target,glyph]:[target];
   surfaces.forEach(surface=>playTap(surface,tapFrames,{duration:230,easing:tapCurve}));
  });
 },true);
 syncMachineStyles();decorate();
})();

;
/* SVG paths from the approved kit's fitness-screens-core.js. The native
   controls, hit areas, accessible labels and delegated actions are retained. */
(() => {
 'use strict';
 const paths={
  gear:'<path d="m10 3-.6 2.2-2 .9-2.1-.7L3.5 8.5l1.6 1.6v2.3l-1.6 1.5 1.8 3.2 2.1-.6 2 .9.6 2.2h3.6l.6-2.2 2-.9 2.1.6 1.8-3.2-1.6-1.5v-2.3l1.6-1.6-1.8-3.1-2.1.7-2-.9-.6-2.2H10Z"/><circle cx="11.8" cy="11.3" r="3"/>',
  back:'<path d="m15 5-7 7 7 7"/>',
  edit:'<path d="m5 15-1 5 5-1L20 8l-4-4L5 15Zm9.5-9.5 4 4"/>',
  star:'<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z"/>',
  food:'<path d="M4 2v6a3 3 0 0 0 6 0V2M7 2v20m13-20c-4 2-5 6-4 11l4 1V2Zm0 12v8"/>',
  weight:'<rect x="2" y="2" width="20" height="20" rx="6"/><path d="M7 10a5 5 0 0 1 10 0m-5 0 2-3"/>',
  training:'<path d="M2 9v6m3-10v14m3-11v8m0-4h8m0-4v8m3-11v14m3-10v6"/>',
  history:'<path d="M3 3v6h6M3.5 8A10 10 0 1 1 2 14m10-9v7l4 3"/>',
  check:'<path d="m5 12 4 4L19 6"/>'
 };
 const selectors={
  gear:'.hgear svg,.scrgear svg',back:'.scrback svg,.obback svg',
  edit:'.proedit svg,.rd-medit-open svg,.rd-nutrition-goal svg',
  star:'.tg-star svg,.na-favorite-action .white-nutrition-shortcut svg',check:'.tg-done svg',
  training:'.nav [data-v="workout"] svg,.ui-bottom-nav [data-v="workout"] svg,.hrow .hic:not(.b):not(.f) svg',
  weight:'.nav [data-v="weight"] svg,.ui-bottom-nav [data-v="weight"] svg,.hrow .hic.b svg',
  food:'.nav [data-v="kbju"] svg,.ui-bottom-nav [data-v="kbju"] svg,.hrow .hic.f svg',
  history:'.nav [data-v="history"] svg,.ui-bottom-nav [data-v="history"] svg'
 };
 let pending=false;
 function present(){
  pending=false;
  if(!document.documentElement.hasAttribute('data-silver'))return;
  Object.entries(selectors).forEach(([name,selector])=>document.querySelectorAll(selector).forEach(svg=>{
   if(svg.closest('#sheet.msheet')||svg.dataset.silverIcon===name)return;
   svg.innerHTML=paths[name];svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('fill','none');
   svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.65');svg.style.setProperty('stroke-width','1.65','important');
   svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');
   svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');svg.dataset.silverIcon=name;
  }));
  document.querySelectorAll('#appcontent .hwt').forEach(readout=>Array.from(readout.childNodes).forEach(node=>{
   if(node.nodeType!==Node.TEXT_NODE||!node.textContent.trim())return;
   const value=document.createElement('span');value.className='sl-history-number';node.replaceWith(value);value.append(node);
  }));
 }
 function schedule(){if(!pending){pending=true;requestAnimationFrame(present);}}
 new MutationObserver(schedule).observe(document.body,{subtree:true,childList:true});
 window.addEventListener('gym-redesign:view',schedule);present();
})();

;
/* Silver weight controls. The exact display is rendered from app data by silver-weight-display.js. */
(() => {
 'use strict';
 let pending=false;
 function face(button){
  if(![...button.children].some(child=>child.classList.contains('sl-face'))){
   const surface=document.createElement('span');surface.className='sl-face';surface.setAttribute('aria-hidden','true');
   button.prepend(surface);
  }
  if(button.matches('.wlog')&&!button.querySelector(':scope>.sl-weight-label')){
   const label=document.createElement('span');label.className='sl-weight-label';
   [...button.childNodes].filter(node=>node.nodeType!==Node.ELEMENT_NODE||!node.classList.contains('sl-face')).forEach(node=>label.append(node));
   button.append(label);
  }
 }
 // The form covers this control. Complete the kit's visible press first,
 // then invoke the native action once; a second quick tap cannot reopen it.
 const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
 let opening=false;
 function afterPress(button,open){
  if(!document.documentElement.hasAttribute('data-silver')||!button.matches('#appcontent .wlog'))return false;
  if(button.disabled||button.getAttribute('aria-disabled')==='true'||opening)return true;
  if(reducedMotion.matches)return false;
  opening=true;face(button);
  const frames=[
   {transform:'translateY(1.5px) scale(.975)',offset:0},
   {transform:'translateY(-.35px) scale(1.004)',offset:.72},
   {transform:'translateY(0) scale(1)',offset:1}
  ];
  const duration=matchMedia('(pointer:coarse)').matches?180:230;
  const effects=[...button.querySelectorAll(':scope>.sl-face,:scope>.sl-weight-label')].map(surface=>surface.animate(frames,{duration,easing:'cubic-bezier(.2,.7,.3,1)'}));
  Promise.all(effects.map(effect=>effect.finished)).then(()=>{
   opening=false;
   if(!button.isConnected||!document.documentElement.hasAttribute('data-silver')||document.visibilityState!=='visible')return;
   if(document.querySelector('#ov.on,#scrov.on,#prov.on,#obov.on'))return;
   open();
  },()=>{opening=false;});
  return true;
 }
 window.GymSilverWeight=Object.freeze({afterPress});
 function readout(element){
  [...element.childNodes].forEach(node=>{
   if(node.nodeType!==Node.TEXT_NODE||!node.textContent.trim())return;
   const value=document.createElement('span');value.className='sl-weight-value';
   node.replaceWith(value);value.append(node);
  });
 }
 function present(){
  pending=false;if(!document.documentElement.hasAttribute('data-silver'))return;
  const content=document.getElementById('appcontent');
  if(content){
   const home=!!content.querySelector(':scope>.wcard');
   content.classList.toggle('sl-weight-home',home);
   content.classList.toggle('sl-weight-empty',home&&!content.querySelector('.wval'));
  }
  document.querySelectorAll('#appcontent .wval,#scrpage.wsscr .wval,#sheet.logsheet .num').forEach(readout);
  document.querySelectorAll('#appcontent .wlog,#sheet.logsheet .round').forEach(face);
 }
 function schedule(){if(!pending){pending=true;requestAnimationFrame(present);}}
 const shell=document.querySelector('.screen');
 if(shell)new MutationObserver(schedule).observe(shell,{subtree:true,childList:true});
 window.addEventListener('gym-redesign:view',schedule);
 schedule();
})();

;
/* TACTILE / Silver F—03 skin. Native nutrition values, nodes, order and actions stay owned by the app. */
(() => {
  'use strict';
  let queued = false;
  let serial = 0;
  const point = (radius, angle) => [120 + radius * Math.cos(angle * Math.PI / 180), 120 + radius * Math.sin(angle * Math.PI / 180)];
  const arc = (radius, start, end) => {
    const a = point(radius, start), b = point(radius, end);
    return `M${a[0].toFixed(3)} ${a[1].toFixed(3)} A${radius} ${radius} 0 ${end-start>180?1:0} 1 ${b[0].toFixed(3)} ${b[1].toFixed(3)}`;
  };
  function mountRing(gauge) {
    const id = `sl-food-ring-${++serial}`;
    const cells = Array.from({length:50}, (_, index) => {
      const start = 150 + index * 4.8, end = start + 3.8;
      return `<g class="sl-food-cell" data-active="false" data-current="false"><path class="sl-food-recess" d="${arc(108,start,end)}"/><path class="sl-food-segment" stroke="url(#${id}-off)" d="${arc(108,start,end)}"/><path class="sl-food-cut" d="${arc(105.75,start,end)}"/></g>`;
    }).join('');
    const mask = Array.from({length:50},(_,index)=>`<path d="${arc(108,150+index*4.8,153.8+index*4.8)}"/>`).join('');
    // Map the exact F—03 dial geometry onto the existing product dial's centre/radius.
    // No blocks, readings or controls are moved by this SVG-only transformation.
    const scale = 211.32 / 108, tx = 407.84 - 120 * scale, ty = 393.27 - 120 * scale;
    gauge.innerHTML = `<g class="sl-food-metal" transform="translate(${tx} ${ty}) scale(${scale})"><defs>
      <linearGradient id="${id}-off" gradientUnits="userSpaceOnUse" x1="10" y1="190" x2="200" y2="0"><stop stop-color="#9aa3a5"/><stop offset=".32" stop-color="#b8c0bf"/><stop offset=".5" stop-color="#7d8b90"/><stop offset=".7" stop-color="#a9b5b8"/><stop offset="1" stop-color="#939fa3"/></linearGradient>
      <radialGradient id="${id}-on" gradientUnits="userSpaceOnUse" cx="43" cy="151" r="190"><stop stop-color="#f7f8f4"/><stop offset=".32" stop-color="#dcddd9"/><stop offset=".67" stop-color="#bfc1bd"/><stop offset="1" stop-color="#f1f2ee"/></radialGradient>
      <linearGradient id="${id}-inner" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#737e82" stop-opacity=".6"/><stop offset=".33" stop-color="#e8ece9"/><stop offset=".56" stop-color="#a2adaf"/><stop offset="1" stop-color="#f7f8f4"/></linearGradient>
      <linearGradient id="${id}-glint"><stop stop-color="#fff" stop-opacity="0"/><stop offset=".46" stop-color="#fff" stop-opacity=".75"/><stop offset=".54" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
      <mask id="${id}-mask" maskUnits="userSpaceOnUse" x="0" y="0" width="240" height="194"><g fill="none" stroke="white" stroke-width="5.4">${mask}</g></mask>
      </defs><g class="sl-food-cells" fill="none" stroke-width="5.4" stroke-linecap="butt">${cells}</g>
      <path class="sl-food-inner" stroke="url(#${id}-inner)" d="${arc(88.5,150,390)}" fill="none" stroke-width="1.35"/>
      <path class="sl-food-inner-bevel" d="${arc(89.25,150,390)}" fill="none" stroke-width=".45"/>
      <g mask="url(#${id}-mask)" aria-hidden="true"><g class="sl-food-sheen"><rect x="-25" y="-10" width="38" height="230" transform="skewX(-18)" fill="url(#${id}-glint)"/></g></g></g>`;
    gauge.dataset.silverRing = id;
    gauge.setAttribute('role','progressbar');
    gauge.setAttribute('aria-label','Потреблено калорий за день');
    gauge.setAttribute('aria-valuemin','0');
    gauge.removeAttribute('aria-hidden');
    return id;
  }
  const setAttribute = (node, name, value) => { if(node.getAttribute(name)!==String(value))node.setAttribute(name,String(value)); };
  function present() {
    queued = false;
    if (!document.documentElement.hasAttribute('data-silver')) return;
    const page = document.querySelector('#appcontent .rd-approved-nutrition');
    const gauge = page?.querySelector('.na-rings');
    if (!gauge || !window.GymRedesignCatalog?.nutritionData) return;
    let data;
    try { data=window.GymRedesignCatalog.nutritionData(); } catch (_) { return; }
    if (!data || !data.goal || !data.totals) return;
    const id = gauge.querySelector('.sl-food-metal') ? gauge.dataset.silverRing : mountRing(gauge);
    const consumed = Math.max(0,Number(data.totals.k)||0), goal = Math.max(0,Number(data.goal.k)||0);
    const lit = Math.round(Math.min(1,goal>0?consumed/goal:0)*50);
    gauge.querySelectorAll('.sl-food-cell').forEach((cell,index)=>{
      setAttribute(cell,'data-active',index<lit);
      setAttribute(cell,'data-current',lit>0&&index===lit-1);
      setAttribute(cell.querySelector('.sl-food-segment'),'stroke',`url(#${id}-${index<lit?'on':'off'})`);
    });
    setAttribute(gauge,'aria-valuemax',goal);
    setAttribute(gauge,'aria-valuenow',Math.min(consumed,goal));
    setAttribute(gauge,'aria-valuetext',`${Math.round(consumed).toLocaleString('ru-RU')} из ${Math.round(goal).toLocaleString('ru-RU')} ккал`);
  }
  function schedule(){if(!queued){queued=true;requestAnimationFrame(present);}}
  const host=document.querySelector('.screen');
  if(host)new MutationObserver(records=>{
    // Own SVG-only updates cannot wake this observer into a render loop.
    if(records.some(record=>!record.target.closest?.('.sl-food-metal')))schedule();
  }).observe(host,{subtree:true,childList:true,characterData:true});
  window.addEventListener('gym-redesign:view',schedule);
  window.addEventListener('gym-silver:ready',schedule);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule();});
  schedule();
})();

;
/* Shared catalog → independent personal instances. No matching by display name. */
(() => {
  'use strict';
  const library = window.GymMachineLibrary;
  const base = new URL('../', document.currentScript.src);
  const totalEquipment = library.equipment().length, totalExercises = library.exercises().length;
  const groups = ['Все', 'Грудь', 'Спина', 'Ноги', 'Плечи', 'Руки', 'Пресс', 'Универсальное'];
  const esc = value => String(value == null ? '' : value).replace(/[&<>"]/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[char]));
  const snapshot = () => window.GymRedesignCatalog.snapshot();
  const theme = () => document.documentElement.dataset.redesignTheme === 'white' ? 'white' : 'black';
  let box = null, panel = null, tab = 'catalog', query = '', group = 'Все', chosen = null, draft = null, trigger = null;
  let screen = null, wasInert = false;
  function picture(equipment) {
    if (equipment.photo) return new URL(equipment.photo, base).href;
    const key = window.GymEquipment?.ownKey(equipment.id, 'overview', theme());
    return key ? window.GymEquipment.resolve(key) : new URL('equipment/illustrations/' + equipment.slug + '-' + theme() + '.svg?v=2', base).href;
  }
  function exerciseWord(n) {
    return n % 10 === 1 && n % 100 !== 11 ? 'упражнение'
      : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 > 20) ? 'упражнения' : 'упражнений';
  }
  function source(machine, all) { return library.sourceFor(machine, all); }
  function close() {
    if (!box) return;
    const old = box; box = null; panel = null;
    old.remove();
    if (screen) screen.inert = wasInert;
    document.removeEventListener('keydown', keyboard, true);
    if (trigger?.isConnected) trigger.focus();
    else document.querySelector('.tg-add-machine')?.focus();
  }
  function keyboard(event) {
    if (!box) return;
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); if (draft || chosen) back(); else close(); return; }
    if (event.key !== 'Tab') return;
    const focusable = [...box.querySelectorAll('button:not(:disabled),input,select,[tabindex="0"]')].filter(el => el.getClientRects().length);
    if (!focusable.length) return;
    const first = focusable[0], last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }
  function open(startTab = 'catalog', startGroup = 'Все') {
    if (box) return;
    trigger = document.activeElement;
    window.gymClose();
    tab = startTab; query = ''; group = groups.includes(startGroup) ? startGroup : 'Все'; chosen = null; draft = null;
    box = document.createElement('div'); box.className = 'rd-medit eq-browser on';
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Каталог и мои тренажёры');
    panel = document.createElement('div'); panel.className = 'rd-medit-panel eq-panel'; box.append(panel);
    box.addEventListener('click', onClick);
    box.addEventListener('input', event => {
      if (event.target.id === 'eq-search') { query = event.target.value; list(); }
      if (draft && event.target.dataset.eqField) draft[event.target.dataset.eqField] = event.target.value;
    });
    box.addEventListener('change', event => { if (draft && event.target.dataset.eqField) draft[event.target.dataset.eqField] = event.target.value; });
    screen = document.querySelector('.screen'); wasInert = !!screen?.inert; if (screen) screen.inert = true;
    document.body.append(box); document.addEventListener('keydown', keyboard, true);
    draw(); panel.querySelector('[data-e="close"]')?.focus();
  }
  function header(title, subtitle) {
    return '<div class="rd-medit-head eq-head">' + (chosen || draft ? '<button type="button" class="rd-plan-back" data-e="back" aria-label="Назад">‹</button>' : '')
      + '<div><h1>' + esc(title) + '</h1><p>' + esc(subtitle) + '</p></div><button type="button" class="rd-medit-x" data-e="close" aria-label="Закрыть каталог">×</button></div>';
  }
  function draw() {
    if (!panel) return;
    if (draft) { drawDraft(); return; }
    if (chosen) { drawEquipment(); return; }
    const state = snapshot();
    panel.innerHTML = header('Тренажёры', 'Выбери оборудование своего зала')
      + '<div class="eq-tabs" role="tablist" aria-label="Список тренажёров">'
      + '<button type="button" role="tab" data-e="tab" data-tab="catalog" aria-selected="' + (tab === 'catalog') + '">Каталог <span>' + totalEquipment + '</span></button>'
      + '<button type="button" role="tab" data-e="tab" data-tab="mine" aria-selected="' + (tab === 'mine') + '">Мои <span>' + state.m.length + '</span></button></div>'
      + '<label class="eq-search"><span class="eq-sr">Поиск тренажёров и упражнений</span><input id="eq-search" class="rd-medit-input" type="search" autocomplete="off" placeholder="Название или упражнение" value="' + esc(query) + '"></label>'
      + '<div class="eq-filters" role="group" aria-label="Группа мышц">' + groups.map(g => '<button type="button" class="rd-medit-chip' + (g === group ? ' on' : '') + '" data-e="filter" data-group="' + g + '" aria-pressed="' + (g === group) + '">' + g + '</button>').join('') + '</div>'
      + '<button type="button" class="eq-custom-short" data-e="custom">+ Создать свой тренажёр</button>'
      + '<div class="eq-results" aria-live="polite"></div>'
      + '<div class="eq-bottom"><button type="button" class="rd-medit-save" data-e="custom">+ Создать свой тренажёр</button></div>';
    const filters = panel.querySelector('.eq-filters');
    const activeFilter = filters.querySelector('[aria-pressed="true"]');
    const overflow = activeFilter.getBoundingClientRect().right - filters.getBoundingClientRect().right;
    if (overflow > 0) filters.scrollLeft = overflow + 8;
    list();
  }
  function list() {
    const host = panel?.querySelector('.eq-results'); if (!host) return;
    const state = snapshot();
    if (tab === 'catalog') {
      const matches = library.search(query, group);
      host.innerHTML = '<p class="eq-count">' + matches.length + ' из ' + totalEquipment + ' типов оборудования · ' + totalExercises + ' ' + exerciseWord(totalExercises) + '</p>'
        + matches.map(equipment => {
          const count = state.m.filter(machine => library.equipmentFor(machine)?.id === equipment.id).length;
          return '<button type="button" class="eq-catalog-row" data-e="equipment" data-id="' + equipment.id + '">'
            + '<img src="' + esc(picture(equipment)) + '" alt="" loading="lazy" decoding="async"><span class="eq-row-copy"><small>' + esc(equipment.group) + '</small><b>' + esc(equipment.name) + '</b><span>' + equipment.exerciseIds.length + ' ' + exerciseWord(equipment.exerciseIds.length) + (count ? ' · в моих: ' + count : '') + '</span></span><span class="eq-chevron" aria-hidden="true">›</span></button>';
        }).join('')
        + (!matches.length ? '<div class="eq-empty"><b>Ничего не найдено</b><p>Попробуй другое название или создай свой тренажёр.</p></div>' : '');
    } else {
      const words = library.normalize(query).split(' ').filter(Boolean);
      const matches = state.m.filter(machine => {
        const equipment = library.equipmentFor(machine);
        if (group !== 'Все' && machine.g !== group && !(group === 'Универсальное' && equipment?.group === group)) return false;
        const text = library.normalize([machine.n, machine.g, machine.location, equipment?.name, ...(equipment?.aliases || [])].join(' '));
        return words.every(word => text.includes(word));
      });
      host.innerHTML = '<p class="eq-count">В моём списке: ' + matches.length + '</p>' + matches.map(machine => {
        const equipment = library.equipmentFor(machine);
        const {cover, img} = library.photosFor(machine, theme());
        const src = cover || img || (equipment ? picture(equipment) : window.GymEquipment?.placeholder(theme()));
        const status = (machine.hiddenFromGroup ? 'Скрыт · ' : '') + source(machine, state.m);
        const row = '<button type="button" class="eq-catalog-row" data-e="personal" data-id="' + machine.id + '"><img src="' + esc(src || '') + '" alt="" loading="lazy" decoding="async"><span class="eq-row-copy"><small>' + esc(machine.g) + '</small><b>' + esc(machine.n) + '</b><span>' + esc(status) + '</span></span><span class="eq-chevron" aria-hidden="true">›</span></button>';
        if (!machine.hiddenFromGroup) return row;
        return '<div class="eq-hidden-machine">' + row + '<button type="button" data-e="restoreGroup" data-id="' + machine.id + '" aria-label="Вернуть ' + esc(machine.n) + ' в группу «' + esc(machine.g) + '»">Вернуть</button></div>';
      }).join('') + (!matches.length ? '<div class="eq-empty"><b>Здесь пока пусто</b><p>Добавь оборудование из каталога или создай свою запись.</p></div>' : '');
    }
  }
  function drawEquipment() {
    const equipment = library.getEquipment(chosen), state = snapshot();
    panel.innerHTML = header(equipment.name, equipment.group)
      + '<div class="eq-detail-image"><img src="' + esc(picture(equipment)) + '" alt="' + esc(equipment.name) + '"></div>'
      + '<p class="eq-load-note">Изображение показывает тип оборудования. Своё фото можно добавить в карточке.</p>'
      + '<div class="eq-muscles">' + equipment.muscles.map(m => '<span>' + esc(m) + '</span>').join('') + '</div>'
      + '<h2 class="eq-subhead">Выбери упражнение</h2><p class="eq-load-note">У каждого упражнения свои вес, настройки и история.</p>'
      + '<div class="eq-exercises">' + library.exercisesFor(chosen).map(exercise => {
        const instances = library.instances(state, exercise.id);
        return '<section class="eq-exercise"><h3>' + esc(exercise.name) + '</h3><p>' + esc(exercise.muscles.join(' · ')) + '</p>'
          + (instances.length ? instances.map(machine => '<button type="button" class="eq-existing" data-e="personal" data-id="' + machine.id + '"><span>Открыть: ' + esc(machine.n) + (machine.location ? ' · ' + esc(machine.location) : '') + '</span><span aria-hidden="true">›</span></button>').join('') : '')
          + '<button type="button" class="' + (instances.length ? 'eq-another' : 'rd-medit-save') + '" data-e="prepare" data-id="' + exercise.id + '" data-another="' + !!instances.length + '">' + (instances.length ? '+ Добавить ещё один' : 'Добавить в мои') + '</button></section>';
      }).join('') + '</div>';
  }
  function drawDraft() {
    const exercise = library.getExercise(draft.id), state = snapshot();
    const sameName = state.m.filter(machine => library.normalize(machine.n) === library.normalize(exercise.name));
    panel.innerHTML = header('Добавить в мои', exercise.name)
      + '<label class="rd-medit-lbl" for="eq-name">Название у меня в зале</label><input id="eq-name" class="rd-medit-input" data-eq-field="name" maxlength="40" value="' + esc(draft.name) + '">'
      + '<label class="rd-medit-lbl" for="eq-location">Где стоит / пометка</label><input id="eq-location" class="rd-medit-input" data-eq-field="location" maxlength="40" placeholder="Например, зал на первом этаже" value="' + esc(draft.location) + '">'
      + (sameName.length ? '<p class="eq-duplicate-note">В твоём списке уже есть такое название. Будет создана отдельная запись; прежние настройки и история сохранятся.</p>' : '')
      + (exercise.type !== 'time' ? '<label class="rd-medit-lbl" for="eq-mode">Как учитывать вес</label><select id="eq-mode" class="rd-medit-input" data-eq-field="loadMode">' + Object.entries(library.modes).filter(([key]) => exercise.type === 'body' ? key === 'additional' : key !== 'none').map(([key, mode]) => '<option value="' + key + '"' + (draft.loadMode === key ? ' selected' : '') + '>' + mode.name + '</option>').join('') + '</select>'
        + '<p class="eq-load-note eq-mode-hint">' + esc(library.modes[draft.loadMode].hint) + '</p>'
        + '<div class="eq-fields"><label><span class="rd-medit-lbl">Начальное значение, кг</span><input class="rd-medit-input" data-eq-field="weight" type="text" inputmode="decimal" placeholder="Укажи свой вес" value="' + esc(draft.weight) + '"></label><label><span class="rd-medit-lbl">Шаг веса, кг</span><select class="rd-medit-input" data-eq-field="step">' + library.weightSteps.map(step => '<option value="' + step + '"' + (Number(draft.step) === step ? ' selected' : '') + '>' + String(step).replace('.', ',') + '</option>').join('') + '</select></label></div>' : '<p class="eq-load-note">Результат этого упражнения записывается в секундах.</p>')
      + '<p class="eq-error" role="alert"></p><div class="eq-draft-actions"><button type="button" class="rd-medit-save" data-e="confirm">Добавить отдельную запись</button><button type="button" class="rd-medit-cancel" data-e="back">Назад</button></div>';
  }
  function back() { if (draft) draft = null; else chosen = null; draw(); panel.scrollTop = 0; }
  function onClick(event) {
    if (event.target === box) { close(); return; }
    const button = event.target.closest('[data-e]'); if (!button || button.disabled) return;
    const action = button.dataset.e;
    if (action === 'close') close();
    else if (action === 'back') back();
    else if (action === 'tab') { tab = button.dataset.tab; chosen = null; draft = null; draw(); }
    else if (action === 'filter') {
      group = button.dataset.group;
      panel.querySelectorAll('[data-e="filter"]').forEach(el => { el.classList.toggle('on', el.dataset.group === group); el.setAttribute('aria-pressed', String(el.dataset.group === group)); });
      list();
    }
    else if (action === 'equipment') { chosen = button.dataset.id; draw(); panel.scrollTop = 0; }
    else if (action === 'custom') { close(); window.gymOpenCustomMachine(); }
    else if (action === 'personal') { const id = Number(button.dataset.id); close(); window.gymOpenPersonalMachine(id); }
    else if (action === 'restoreGroup') {
      if (window.gymMachineEdit(Number(button.dataset.id), {hiddenFromGroup:false})) close();
    }
    else if (action === 'prepare') {
      const exercise = library.getExercise(button.dataset.id);
      draft = {id:exercise.id, another:button.dataset.another === 'true', name:exercise.name, location:'', weight:'', step:library.defaultWeightStep, loadMode:exercise.loadMode};
      draw(); panel.scrollTop = 0;
    }
    else if (action === 'confirm') {
      const weight = String(draft.weight).trim().replace(',', '.');
      const error = panel.querySelector('.eq-error');
      if (String(draft.name).trim().length < 2) { error.textContent = 'Название — минимум 2 символа.'; return; }
      if (weight && (!/^\d+(?:\.\d{1,2})?$/.test(weight) || Number(weight) > 1000)) { error.textContent = 'Введи вес от 0 до 1 000 кг.'; return; }
      const result = window.gymLibraryAdd(draft.id, {...draft, weight:Number(weight) || 0});
      if (!result) { error.textContent = 'Не удалось добавить тренажёр.'; return; }
      close();
      window.gymToast(result.added ? 'Добавлено в мои тренажёры' : 'Уже в моих тренажёрах', '', '«' + result.machine.n + '»');
    }
  }
  document.addEventListener('change', event => {
    if (box && draft && event.target.id === 'eq-mode') panel.querySelector('.eq-mode-hint').textContent = library.modes[draft.loadMode].hint;
  });
  document.addEventListener('click', event => {
    const add = event.target.closest('[data-a="open"][data-v="0"],[data-library-open]');
    if (!add) return;
    const workoutGroup = add.closest('[data-tg-filter]')?.dataset.tgFilter;
    event.preventDefault(); event.stopPropagation(); open('catalog', workoutGroup);
  }, true);
  window.gymOpenEquipmentLibrary = open;
})();
