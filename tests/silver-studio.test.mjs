import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile, stat} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

test('Silver studio uses matching full photos and lightweight covers only for catalog assets', async () => {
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
  for (const {slug,photo} of items) {
    const art = store.studioPhoto('../'+photo,'white');
    assert.ok(art, slug);
    assert.equal(art.cover, '../equipment/silver/studio2/'+slug+'-wide.webp');
    assert.equal(store.resolve(slug+'/overview/white'),new URL(art.cover,'https://example.org/app/redesign/').href);
    assert.equal(store.resolve(slug+'/overview/black'),'https://example.org/app/'+photo);
    assert.equal(store.studioPhoto('../'+photo,'black'),undefined);
    assert.ok((await stat(new URL(art.cover.slice(3),root))).size<=150*1024);
    assert.ok((await stat(new URL(art.detail.slice(3),root))).size>0);
  }
  assert.equal(store.coverFor('uploads/leg-press.webp','white'),'uploads/leg-press.webp');
  assert.equal(store.studioPhoto('uploads/leg-press.webp','white'),undefined);
});
