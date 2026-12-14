import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import fs from 'node:fs/promises';

const scope = {window:{}};
vm.runInNewContext(await fs.readFile(new URL('../miniapp/redesign/silver-matrix.js',import.meta.url),'utf8'),scope);
const {periods,render}=scope.window.SilverMatrix;
const time=(day,hour=11)=>new Date(day+'T'+String(hour).padStart(2,'0')+':00:00').getTime();
const entry=(day,w,hour)=>({t:time(day,hour),w});

test('Daily points preserve weights and use the latest correction, not an average',()=>{
  const rows=[entry('2026-11-02',58),entry('2026-11-01',60),entry('2026-11-04',58.1),
    entry('2026-11-04',57,8),entry('2026-11-05',90)];
  const snapshot=JSON.stringify(rows);
  const days=periods(rows,'day',time('2026-11-04',21));
  assert.deepEqual(Array.from(days,p=>p.label),['29','30','31','1','2','3','4']);
  assert.deepEqual(Array.from(days,p=>p.weight),[null,null,null,60,58,null,58.1]);
  assert.equal(days[0].date,'29 окт 2026');
  assert.equal(days.at(-1).date,'4 ноя 2026');
  assert.equal(JSON.stringify(rows),snapshot);
});

test('Six monthly means across New Year ignore missing months and round once',()=>{
  const rows=[entry('2025-08-31',45),entry('2025-12-31',60),entry('2026-01-01',62),
    entry('2026-02-01',63),entry('2026-02-04',63.1)];
  const slots=periods(rows,'month',time('2026-02-11'));
  assert.deepEqual(Array.from(slots,p=>p.weight),[null,null,null,60,62,63.1]);
  assert.equal(slots[3].date,'дек 2025');
  assert.equal(slots.at(-1).partial,'4 фев');
  assert.equal(slots.at(-1).n,2);
});

test('Daily chart across a clock change leaves a gap and has no weekly selector',()=>{
  const log=[entry('2025-10-25',58.5,23),entry('2025-10-27',59,0)];
  const html=render(log,'day');
  assert.equal((html.match(/class="sl-reading"/g)||[]).length,2);
  assert.equal((html.match(/data-empty="true"/g)||[]).length,5);
  assert.doesNotMatch(html,/stroke-width="2.4"|недел|СРЕДНИЙ ВЕС|sl-weight-number|sl-full-date/i);
  assert.match(html,/>Дни</);
  assert.match(html,/>Месяцы</);
  assert.match(render(log,'month'),/СРЕДНИЙ ВЕС/);
  assert.match(render([],'day'),/Нет замеров/);
  assert.equal((render([entry('2025-10-26',56)],'day').match(/class="sl-reading"/g)||[]).length,1);
});

test('Day axis contains only day numbers, even across a month boundary',()=>{
  const labels = html => Array.from(html.matchAll(/<text\b[^>]*>([^<]*)<\/text>/g), m=>m[1]).slice(2);
  for (const style of ['line','bars']) {
    const log=[entry('2025-11-29',58.1)];
    assert.deepEqual(labels(render(log,'day',style)),['23','24','25','26','27','28','29']);
    assert.deepEqual(labels(render(log,'month',style)),['июн','июл','авг','сен','окт','ноя']);
    log.push(entry('2025-12-02',58.2));
    assert.deepEqual(labels(render(log,'day',style)),['26','27','28','29','30','1','2']);
  }
});
