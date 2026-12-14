// Run with Playwright and Chrome installed: node --test tests/nutrition-day.check.cjs
// Only the built mini app and test fixtures are served. No user data or live API calls.
const {test, before, after} = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require('playwright');

const origin = 'http://localhost:8739';
const key = 'gym_redesign_app_v1';
// The diary uses local Date.getMonth() (zero-based).
const today = '2026-11-13', thursday = '2026-11-10', friday = '2026-11-11';
const time = day => Date.parse('2026-12-' + day + 'T12:00:00+02:00');
const state = {
  name:'Тест', onboarded:true, m:[], tab:'kbju', redesignLastView:'nutrition', kcalGoal:2600,
  food:[{id:1, t:time(13), meal:'Обед', name:'Обед сегодня', g:100, kcal:450, p:35, c:50, f:12},
        {id:2, t:time(10), meal:'Обед', name:'Обед в четверг', g:200, kcal:320, p:20, c:40, f:9}],
  kbWater:{[today]:4, [thursday]:1},
  kbFav:[{id:'fruit', n:'Яблоко', kind:'dish', when:['Обед'], g:100, k:50, p:0, c:12, f:0}],
  kbGoalLog:[{t:time(10), kcal:2100, p:110, c:250, f:60}, {t:time(13), kcal:2600, p:140, c:300, f:70}]
};
let browser;
before(async () => { browser = await chromium.launch({channel:'chrome', headless:true}); });
after(async () => { await browser?.close(); });

async function open(t, initial, width=393, remote=false) {
  const page = await browser.newPage({viewport:{width,height:780}, isMobile:true, timezoneId:'Europe/Chisinau'});
  page.setDefaultTimeout(5500);
  const errors=[];
  page.on('pageerror', error => errors.push(error.message));
  t.after(async () => { await page.close(); assert.deepEqual(errors,[]); });
  await page.clock.setFixedTime(new Date('2026-12-13T13:37:00+02:00'));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if(url.origin===origin) return route.fulfill({path:path.join(__dirname,'../miniapp',url.pathname==='/'?'index.html':url.pathname)});
    if(url.hostname==='telegram.org') return route.fulfill({contentType:'application/javascript',
      body:remote?'window.Telegram={WebApp:{initData:"fixture",initDataUnsafe:{user:{id:1234}},ready(){},expand(){},onEvent(){}}}':''});
    if(remote && url.pathname.endsWith('/state')) return route.fulfill({
      headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,PUT,OPTIONS'},
      json:{state:initial, updated_at:'2026-12-13T09:00:00Z'}
    });
    return route.abort();
  });
  await page.addInitScript(({key,initial,remote}) => {
    if(!remote && !localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify(initial));
    localStorage.setItem('gym_whatsnew_seen','2026-12-13');
  },{key,initial,remote});
  await page.goto(origin+'/');
  await page.waitForSelector('.rd-approved-nutrition');
  return page;
}
const read = page => page.evaluate(k => JSON.parse(localStorage.getItem(k)),key);
async function checkDay(page, day, kcal, water, goal) {
  await page.waitForFunction(day => {
    const el = document.querySelector('.rd-approved-nutrition');
    return el && JSON.parse(el.dataset.nutritionState).day===day;
  }, day);
  assert.equal(await page.locator('.kn-pasth,.kn-sum').count(),0);
  const data = await page.evaluate(() => window.GymRedesignCatalog.nutritionData());
  assert.deepEqual([data.day,data.totals.k,data.water,data.goal.k],[day,kcal,water,goal]);
  const title = await page.locator('.rd-nutrition-week .ui-caption').textContent();
  assert.ok(title.includes(' '+day.split('-')[2]+' декабря'),title);
  const reading = await page.locator('.na-calorie-reading .ui-value').textContent();
  assert.equal(Number(reading.replace(/\s/g,'')),day===today?goal-kcal:kcal);
  assert.equal(await page.locator('.rd-nutrition-today').count(),day===today?0:1);
}
async function select(page, day) {
  await page.locator('.rd-nutrition-week').click();
  await page.locator('[data-a="kweekgo"][data-v="'+day+'"]').click();
}
for(const [theme,width] of [['white',422],['black',320]]) {
  test(theme+' — календарь, разные дни, запись и возврат к сегодня', async t => {
    const page = await open(t,{...state,redesignTheme:theme},width);
    await checkDay(page,today,450,4,2600);
    await select(page,thursday);
    await checkDay(page,thursday,320,1,2100);
    assert.equal(await page.locator('.kn-tip,#kn-row-1').count(),0);
    assert.equal(await page.locator('#kn-row-2').count(),1);
    await page.evaluate(() => document.fonts.ready);
    const layout = await page.evaluate(() => {
      const rect = selector => document.querySelector(selector).getBoundingClientRect();
      const center = selector => (rect(selector).left + rect(selector).right)/2;
      return {
        centered:Math.abs(center('.na-rings') - center('.na-calorie-reading')) < 1,
        separate:rect('.kn-mc-f').right <= rect('.kn-kc').left && rect('.kn-kc').right <= rect('.kn-rowacts').left
      };
    });
    assert.deepEqual(layout,{centered:true,separate:true});
    await select(page,friday);
    await checkDay(page,friday,0,0,2100);
    assert.equal((await read(page)).redesignNutritionDay,friday);
    await page.reload();
    await checkDay(page,friday,0,0,2100);
    await page.locator('[data-a="kbw"][data-v="1"]').click();
    await page.waitForFunction(() => document.querySelector('[data-water-ml]').textContent==='250 мл');
    await page.locator('[data-a="kbfavadd"][data-v="fruit"]').click();
    await checkDay(page,friday,50,1,2100);
    const saved = await read(page);
    assert.deepEqual(saved.kbWater,{...state.kbWater,[friday]:1});
    assert.equal(saved.food.length,3);
    await page.locator('.rd-nutrition-today').click();
    await checkDay(page,today,450,4,2600);
    await page.reload();
    await checkDay(page,today,450,4,2600);
    const restored = await open(t,saved,width,true);
    await checkDay(restored,friday,50,1,2100);
  });
}
test('Старое сохранение без даты, неверная и будущая даты открывают сегодня', async t => {
  for(const day of [undefined,'2026-10-31','2026-11-14','bad']) {
    const page = await open(t,{...state,redesignLastView:'nutrition-past', redesignNutritionDay:day});
    await checkDay(page,today,450,4,2600);
    assert.equal((await read(page)).redesignLastView,'nutrition');
  }
});
test('Редактирование порции и ручной ввод после перезапуска относятся к выбранной дате', async t => {
  const page = await open(t,{...state,redesignTheme:'white',redesignLastView:'nutrition-past',redesignNutritionDay:thursday});
  await checkDay(page,thursday,320,1,2100);
  await page.locator('#kn-row-2 .kn-rowedit').click();
  await page.locator('[data-k="kbgin"]').fill('100');
  await page.waitForFunction(() => document.querySelector('.na-calorie-reading .ui-value')?.textContent==='160');
  await page.locator('.kn-edok').click();
  await checkDay(page,thursday,160,1,2100);
  await page.locator('.na-manual-action button').click();
  await page.waitForFunction(key => JSON.parse(localStorage.getItem(key)).redesignLastView==='food-manual',key);
  await page.reload();
  await page.locator('.km-ta').fill('банан');
  await page.locator('[data-a="kmparse"]').click();
  await page.locator('[data-a="kmrec"]').click();
  await page.waitForFunction(() => document.querySelectorAll('.rd-native-meals .kn-row').length===2);
  const saved = await read(page);
  const entry = saved.food.find(item => item.src==='manual');
  assert.ok(entry.kcal>0);
  await checkDay(page,thursday,160+entry.kcal,1,2100);
  await page.locator('.rd-nutrition-today').click();
  await checkDay(page,today,450,4,2600);
});
test('Пустой дневник и запись из другой недели', async t => {
  const page = await open(t,{...state,food:[],kbWater:{},redesignLastView:'nutrition-empty'});
  await select(page,friday);
  await checkDay(page,friday,0,0,2100);
  await page.locator('.rd-nutrition-today').click();
  await checkDay(page,today,0,0,2600);
  const old = await open(t,{...state,redesignLastView:'nutrition-past',redesignNutritionDay:'2026-11-5'});
  await checkDay(old,'2026-11-5',0,0,2600);
  assert.equal(await old.locator('.na-budget').count(),0);
});

test('Silver uses the same amber plus in both favorites lists and the protein tip', async t => {
  const fruit = state.kbFav[0];
  const set = {...fruit,id:'pair',kind:'set',n:'Фрукты',items:[fruit,{...fruit,n:'Груша'}],k:100};
  const page = await open(t,{...state,redesignTheme:'white',kbFav:[fruit,set]});
  const quick = page.locator('.kn-favadd[data-v="pair"]');
  await quick.waitFor();
  async function checkPlus(button) {
    const face = button.locator('.sl-tactile-face');
    assert.ok(await face.isVisible());
    assert.deepEqual(await face.locator('stop').evaluateAll(stops=>stops.map(el=>el.getAttribute('stop-color'))),
      ['#9c4900','#e08b08','#ffd36a','#ffb321','#9c4900']);
    assert.equal(await button.locator('.sl-face').count(),0);
  }
  await checkPlus(quick);
  await checkPlus(page.locator('[data-a="kbtip"]').first());
  await quick.click();
  await page.waitForFunction(()=>GymRedesignCatalog.snapshot().food.length===4);
  await page.locator('.na-favorite-action button').click();
  const full = page.locator('.kv-add[data-v="fruit"]');
  await full.waitFor();
  await checkPlus(full);
  await full.click();
  await page.waitForFunction(()=>GymRedesignCatalog.snapshot().food.length===5);
});
