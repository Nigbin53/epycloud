import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile, stat} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

test('Silver uses studio photos only inside machines and keeps the original wide covers', async () => {
  const root = new URL('../miniapp/', import.meta.url);
  const read = path => readFile(new URL(path, root), 'utf8');
  const {equipment} = JSON.parse(await read('equipment/library.json'));
  const items = equipment.filter(item => !item.retired && item.photo);
  const window = {GymMachineLibrary:{equipment:()=>items}, dispatchEvent(){}};
  const document = {currentScript:{src:'https://example.org/app/equipment/store.js'},documentElement:{hasAttribute:()=>true}};
  runInNewContext(await read('equipment/store.js'), {window,document,URL,Event,fetch:async url=>({
    ok:true,json:async()=>JSON.parse(await read(new URL(url).pathname.slice('/app/'.length)))
  })});
  const store = window.GymEquipment;
  await store.ready;
  assert.ok(items.length);
  for (const {slug,photo} of items) {
    const art = store.studioPhoto('../'+photo,'white');
    assert.ok(art, slug);
    const original = 'https://example.org/app/'+photo;
    const detail = new URL(art.detail,'https://example.org/app/redesign/').href;
    assert.notEqual(detail, original);
    assert.equal(store.resolve(slug+'/detail/white'),detail);
    assert.equal(store.resolve(slug+'/overview/white'),original);
    assert.equal(store.resolve(slug+'/overview/black'),original);
    assert.equal(store.resolve(slug+'/detail/black'),original);
    assert.equal(store.studioPhoto('../'+photo,'black'),undefined);
    assert.ok((await stat(new URL(photo,root))).size<=150*1024);
    assert.ok((await stat(new URL(art.detail.slice(3),root))).size>0);
  }
  assert.equal(store.studioPhoto('uploads/leg-press.webp','white'),undefined);
});
