// Run with Node and Playwright from 08_release. Each browser context has only fixture data.
const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require('playwright');

async function verify(browser, theme) {
  const remote = process.argv[2];
  const app = new URL(remote || 'http://localhost:8800/');
  const page = await browser.newPage({viewport:{width:theme==='white'?393:320,height:720},isMobile:true,hasTouch:true});
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/*',route=>{
    const u = new URL(route.request().url());
    if (u.origin !== app.origin) return route.abort();
    if (remote) return route.continue();
    return route.fulfill({path:path.join(__dirname,'../miniapp',u.pathname==='/'?'index.html':u.pathname)});
  });
  await page.addInitScript(theme=>{
    const key='gym_redesign_app_v1';
    if (localStorage.getItem(key)) return;
    localStorage.setItem('gym_whatsnew_seen','2026-12-13');
    localStorage.setItem(key,JSON.stringify({name:'Test',onboarded:true,redesignTheme:theme,m:[],history:[]}));
  },theme);
  const loc=s=>page.locator(s);
  await page.clock.setFixedTime(new Date(2024,1,20,10));
  async function open(){
    await page.goto(app.href);
    await loc(".gympass, [data-a=profileopen]").first().waitFor();
    if(!await loc(".gympass").isVisible()) await loc('[data-a="profileopen"]').first().click();
    await loc('.gympass').waitFor();
  }
  const summary=loc('.gympass summary'),input=loc('#passDate');
  await open();
  await summary.click();
  const display=loc('#passDisplay');
  assert.equal(await display.textContent(),'Февраль');
  const day=d=>loc('.passweek [data-v="'+d+'"]');
  assert.equal(await loc('.passweek button').count(),7);
  assert.ok(await day('2024-02-21').isDisabled());
  await day('2024-02-19').click();
  assert.equal(await input.inputValue(),'2024-02-19');
  assert.match(await loc('#passHint').innerText(),/19 марта/);
  await input.fill('2024-01-31');
  await day('2024-02-01').click();
  assert.equal(await display.textContent(),'Февраль');
  assert.match(await loc('#passHint').innerText(),/1 марта/);
  for(const [date,end] of [['2023-01-31','28 февраля 2023'],['2023-12-31','31 января'],['2024-01-31','29 февраля']]){
    await input.fill(date);
    assert.equal(await display.textContent(),date.includes('-12-')?'Декабрь':'Январь');
    assert.match(await loc('#passHint').innerText(),new RegExp(end));
  }
  const metrics=await page.evaluate(()=>['[data-a="passsave"]','.proplan .proplan-btn'].map(selector=>{
    const el=document.querySelector(selector),css=getComputedStyle(el);
    return [el.offsetHeight,css.fontSize,css.borderRadius,el.classList.contains('sl-amber'),el.classList.contains('sl-metal')];
  }));
  assert.deepEqual(metrics[0],metrics[1]);
  assert.ok(metrics[0][0]<=48);
  assert.equal(metrics[0][3],false);
  assert.ok(await loc('.gympass').evaluate(el=>el.scrollWidth<=el.clientWidth));
  if(process.env.SCREEN_DIR)await page.screenshot({path:path.join(process.env.SCREEN_DIR,theme+'-pass.png')});
  await loc('[data-a="passsave"]').click();
  await summary.getByText('Осталось 9 дней').waitFor();
  await open();
  assert.match(await summary.innerText(),/29 февраля/);
  await page.clock.setFixedTime(new Date(2024,1,29,10));
  await open();
  assert.match(await summary.innerText(),/сегодня/);
  await page.clock.setFixedTime(new Date(2024,2,1,10));
  await open();
  assert.match(await summary.innerText(),/Истёк/);
  await summary.click();
  assert.equal(await display.textContent(),'Январь');
  assert.equal(await input.inputValue(),'2024-01-31');
  await input.fill('2024-03-02');
  await loc('[data-a="passsave"]').click();
  await loc('[data-a="passclear"]').click();
  await open();
  assert.match(await summary.innerText(),/Указать дату оплаты/);
  assert.deepEqual(errors,[]);
  console.log(theme,'OK');
  await page.close();
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try { await Promise.all(["white","black"].map(theme=>verify(browser,theme))); }
  finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
