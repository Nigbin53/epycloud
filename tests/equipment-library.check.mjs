import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';

// In-memory user fixtures only. Run with the built miniapp, never a live store.
export async function verifyEquipmentLibrary(root = new URL('../miniapp/', import.meta.url)) {
  const read = path => fs.readFile(new URL(path, root), 'utf8');
  const context = vm.createContext({window:{}, crypto:webcrypto, Uint32Array, Map, Set, Date, Math, JSON, Number, String, Object, Error});
  vm.runInContext(await read('equipment/library-data.js'), context);
  vm.runInContext(await read('equipment/library.js'), context);
  const lib = context.window.GymMachineLibrary;
  const plain = value => JSON.parse(JSON.stringify(value));
  const passed = [];
  function check(name, fn) { fn(); passed.push(name); }
  const catalog = plain(lib.equipment()), exercises = plain(lib.exercises());
  check('13 equipment types, 22 distinct exercise templates, all references valid', () => {
    assert.equal(catalog.length, 13); assert.equal(exercises.length, 22);
    assert.equal(new Set(catalog.map(x=>x.id)).size, 13);
    assert.equal(new Set(exercises.map(x=>x.id)).size, 22);
    exercises.forEach(x => { assert(catalog.some(eq=>eq.id===x.equipmentId)); assert(lib.modes[x.loadMode]); });
  });
  const personal = {id:1700000000000,n:'Жим ногами под углом',g:'Ноги',w:147.5,st:2.5,s:4,r:9,img:'data:image/png;base64,personal',cover:'private-cover',h:[{w:140,t:100}],favorite:true,d:1};
  const original = plain(personal);
  const history = [{mid:personal.id,n:personal.n,g:'Ноги',w:147.5,r:9,s:4,t:200,sets:[{w:147.5,r:9}]}];
  const plans = [{id:500,name:'Ноги',days:[0],items:[personal.id]}];
  const state = {m:[personal],history:plain(history),plans:plain(plans)};
  check('migration does not claim a same-name custom machine or alter its data/history/plans', () => {
    lib.migrate(state); assert.equal(personal.origin,'custom'); assert.equal(personal.catalogId,undefined);
    const {origin,...retained}=personal; assert.deepEqual(retained, original);
    assert.deepEqual(state.history,history); assert.deepEqual(state.plans,plans);
    const migrated=JSON.stringify(state); assert.equal(lib.migrate(state),false); assert.equal(JSON.stringify(state),migrated);
  });
  let added;
  check('adding a catalog namesake creates an independent record and keeps custom photos/weights', () => {
    added=lib.create(state,'exercise:leg-press',{weight:80}); assert(added.added);
    assert.notEqual(added.machine.id,personal.id); assert.equal(added.machine.n,personal.n);
    assert.equal(added.machine.origin,'catalog'); assert.equal(added.machine.w,80); assert.equal(personal.w,147.5);
    assert.equal(personal.img,original.img); assert.equal(personal.cover,original.cover);
    assert.deepEqual(state.history,history); assert.deepEqual(state.plans,plans);
    assert.equal(lib.equipmentFor(personal),null); assert.equal(lib.equipmentFor(added.machine).id,'equipment:leg-press');
  });
  check('double tap is idempotent; another instance requires an explicit request', () => {
    const count=state.m.length; const again=lib.create(state,'exercise:leg-press');
    assert.equal(again.added,false); assert.equal(again.machine.id,added.machine.id); assert.equal(state.m.length,count);
    const another=lib.create(state,'exercise:leg-press',{another:true,location:'Другой зал'});
    assert(another.added); assert.notEqual(another.machine.id,added.machine.id); assert.equal(state.m.length,count+1);
  });
  check('renaming a catalog instance preserves its identity; equal names do not merge exercises', () => {
    added.machine.n='Мой тренажёр у окна';
    assert.equal(lib.equipmentFor(added.machine).id,'equipment:leg-press');
    const a=lib.create(state,'exercise:smith-bench'), b=lib.create(state,'exercise:smith-squat');
    b.machine.n=a.machine.n;
    assert.notEqual(a.machine.id,b.machine.id); assert.notEqual(a.machine.catalogId,b.machine.catalogId);
    assert.equal(a.machine.equipmentId,b.machine.equipmentId);
    assert.equal(lib.create(state,'Жим ногами'),null);
  });
  check('legacy seed IDs retain links after edits without touching IDs or logs', () => {
    const old={m:[{id:5,n:'Мой переименованный жим',w:123,img:'my-photo',h:[]}],history:[{mid:5,w:120}],plans:[{items:[5]}]};
    lib.migrate(old); assert.equal(old.m[0].catalogId,'exercise:leg-press'); assert.equal(old.m[0].id,5);
    assert.equal(old.m[0].n,'Мой переименованный жим'); assert.equal(old.m[0].img,'my-photo');
    assert.equal(old.history[0].mid,5); assert.equal(old.plans[0].items[0],5);
  });
  check('rapid additions have safe unique IDs and do not reuse removed history IDs', () => {
    const ids=new Set(state.m.map(x=>x.id));
    for(let i=0;i<1000;i++) {
      const row=lib.create(state,'exercise:leg-press',{another:true}).machine;
      assert(Number.isSafeInteger(row.id)); assert(!ids.has(row.id)); ids.add(row.id);
      state.history.push({mid:row.id}); state.m.pop();
    }
  });
  check('search handles Russian aliases, English aliases, yo/e, and muscle filters', () => {
    assert(lib.search('хаммер','Спина').some(x=>x.id==='equipment:plate-row'));
    assert(lib.search('lat pulldown').some(x=>x.id==='equipment:lat-pulldown'));
    assert(lib.search('лежа').some(x=>x.id==='equipment:smith'));
    assert(lib.search('смит','Ноги').some(x=>x.id==='equipment:smith'));
    assert.equal(lib.search('несуществующий qwerty').length,0);
  });
  check('catalog references cannot attach a catalog picture to a custom record', () => {
    assert.equal(lib.equipmentFor({...personal,catalogId:'exercise:leg-press',equipmentId:'equipment:leg-press'}),null);
    assert.equal(lib.equipmentFor({...added.machine,equipmentId:'equipment:smith'}),null);
  });
  check('new entries start without invented working weights or progress', () => {
    const model={m:[],history:[]}; const a=lib.create(model,'exercise:leg-press').machine;
    assert.equal(a.w,0); assert.equal(a.used,false); assert.equal(a.h.length,0);
    assert.equal(a.loadMode,'plates');
    assert.equal(lib.create(model,'exercise:plank'),null);
    assert.equal(lib.getExercise('exercise:dumbbell-bench').loadMode,'per-dumbbell');
    assert.equal(lib.getExercise('exercise:plank').loadMode,'none');
  });
  check('all catalog exercises start at 1 kg unless the user selects another step', () => {
    const model = {m:[]};
    for (const exercise of exercises) assert.equal(lib.create(model, exercise.id).machine.st, 1);
    assert.equal(lib.create(model, 'exercise:leg-press', {another:true, step:'2.5'}).machine.st, 2.5);
    assert.equal(lib.create(model, 'exercise:leg-press', {another:true, step:3}).machine.st, 1);
  });
  check('previous weight-step defaults update once and different manual values and history are retained', () => {
    const model = {
      m:[
        {id:2, w:8, st:5, h:[{w:8,t:100}]},
        {id:3, w:10, st:2},
        {id:5, w:20, st:10},
        {id:101, origin:'catalog', catalogId:'exercise:chest-press', st:2.5},
        {id:102, origin:'catalog', catalogId:'exercise:chest-press', st:5},
        {id:103, origin:'custom', st:2.5},
        {id:104, origin:'custom', st:5},
        {id:105, origin:'custom'}
      ],
      history:[{mid:2, w:8}],
      plans:[{items:[2,103]}]
    };
    lib.migrate(model);
    const before = plain(model);
    lib.migrateWeightSteps(model);
    assert.equal(model.machineWeightStepVersion, 1);
    assert.deepEqual(model.m.map(m=>m.st), [1,2,1,1,5,1,5,1]);
    assert.deepEqual(plain(model.m[0].h), before.m[0].h);
    assert.equal(model.m[0].w, before.m[0].w);
    assert.deepEqual(plain(model.history), before.history);
    assert.deepEqual(plain(model.plans), before.plans);
    const restored = plain(model);
    restored.m[0].st = 5;
    restored.m[5].st = 2.5;
    lib.migrateWeightSteps(restored);
    assert.deepEqual(restored.m.map(m=>m.st), [5,2,1,1,5,2.5,5,1]);
  });
  check('plans and history can display equal names unambiguously', () => {
    const a={id:101,n:'Гакк-присед',origin:'custom'}, b={id:102,n:'Гакк-присед',origin:'catalog',location:'Второй зал'};
    assert.notEqual(lib.labelFor(a,[a,b]),lib.labelFor(b,[a,b]));
    assert(lib.labelFor(a,[a,b]).includes('Свой тренажёр'));
    assert(lib.labelFor(b,[a,b]).includes('Второй зал'));
  });
  const canonical=JSON.parse(await read('equipment/library.json'));
  assert.deepEqual(plain(context.window.GymMachineLibraryData),canonical);
  passed.push('browser data matches the canonical catalog');
  const appHtml=await read('redesign/app.html');
  const factory = vm.runInNewContext(appHtml.slice(appHtml.indexOf('function legacyStarters()'),appHtml.indexOf('function seedBW()'))+';legacyStarters()', {window:context.window});
  check('only untouched factory templates retire, and only once', () => {
    const blank={m:plain(factory)};
    lib.migrate(blank); lib.migrateWeightSteps(blank); lib.upgradeStarters(blank,factory);
    assert.equal(blank.m.length,catalog.length);
    assert.deepEqual(blank.m.map(m=>m.equipmentId).sort(),catalog.map(m=>m.id).sort());
    assert(!blank.m.some(m=>lib.equipmentFor(m).retired));
    blank.m.pop();
    const before=plain(blank);lib.upgradeStarters(blank,factory);assert.deepEqual(plain(blank),before);
    assert.equal(lib.create(blank,'exercise:butterfly'),null);
    assert.equal(lib.search('Бабочка').length,0);
  });
  check('keep used or edited retired items, namesakes, photos, plans and logs', () => {
    const custom={...personal,n:'Бабочка'};
    const old={m:[...plain(factory),custom],history:[{mid:1,w:40}],plans:[{items:[2,custom.id]}]};
    old.m[3].cover='my-cover';old.m[7].favorite=true;
    lib.migrate(old);
    const before=plain(old);
    lib.upgradeStarters(old,factory);
    for(const i of [0,1,3,7,9])assert.deepEqual(old.m[i],before.m[i]);
    assert.deepEqual(old.history,before.history);assert.deepEqual(old.plans,before.plans);
    const partial={m:[...plain(factory),custom]};
    lib.migrate(partial);lib.upgradeStarters(partial,factory);
    assert.equal(partial.m.length,6);
    assert.equal(partial.m.find(m=>m.n==='Бабочка'),custom);
  });
  check('conservative photo suggestions accept aliases, spacing, typos and ignore unrelated equipment', () => {
    const match=(n,g='Ноги')=>lib.photoSuggestion({...personal,n,g},'white')?.id;
    for(const item of catalog)assert.equal(match(item.name,item.group),item.id);
    assert.equal(match('  ЖИМ   Ногами № 2 '),'equipment:leg-press');
    assert.equal(match('ТЯГА ВЕРХНЕГО БЛОКА','Спина'),'equipment:lat-pulldown');
    assert.equal(match('Тяга верхнего блока широким хватом','Спина'),'equipment:lat-pulldown');
    assert.equal(match('Жим в тренажере','Грудь'),'equipment:incline-chest-press');
    assert.equal(match('Разгибанние ног'),'equipment:leg-extension');
    assert.equal(lib.photoSuggestion({...personal,n:'Гравитрон',type:'body'},'black').id,'equipment:gravitron');
    assert.equal(match('Тяга'),undefined);assert.equal(match('Сгибание ног'),undefined);
    assert.equal(match('Приседания со штангой'),undefined);
  });
  check('accepting, declining and changing theme cannot modify user media or another namesake', () => {
    const m=plain(personal), peer={...personal,id:80000000001};
    const photo='../equipment/silver/leg-press.webp', id='equipment:leg-press';
    const before=plain(m);
    assert.equal(lib.choosePhoto(m,'white','equipment:smith',true),false);
    assert.deepEqual(m,before);
    assert.equal(lib.choosePhoto(m,'white',id,false),true);
    assert.equal(lib.photoSuggestion(plain(m),'white'),null);
    assert.equal(lib.photosFor(m,'white').img,before.img);
    assert.equal(lib.photoSuggestion(peer,'white').id,id);
    assert.equal(lib.choosePhoto(m,'white',id,true),true);
    assert.deepEqual(plain(lib.photosFor(plain(m),'black')),{img:photo,cover:photo});
    assert.equal(lib.photoSuggestion(m,'white'),null);
    assert.equal(lib.equipmentFor(m),null);
    const {photoChoice,...rest}=m;
    assert.deepEqual(rest,before);
    assert.equal(lib.photosFor(peer,'black').cover,before.cover);
    lib.setPhotosShared(m,'white',false);
    lib.setPhoto(m,'black','cover','my-black-cover');
    assert.equal(lib.photosFor(m,'white').cover,photo);
    assert.equal(lib.photosFor(m,'black').cover,'my-black-cover');
    lib.setPhotosShared(m,'black',true);
    assert.equal(lib.photosFor(m,'white').cover,'my-black-cover');
    lib.setPhotosShared(m,'black',false);
    assert.equal(lib.photosFor(m,'white').cover,photo);
    lib.setPhoto(m,'white','img','other-upload');
    assert.deepEqual(plain(lib.photosFor(m,'white')),{img:'other-upload',cover:photo});
    assert.equal(m.otherPhotos.cover,before.cover);
    assert.equal(lib.photosFor(m,'black').cover,'my-black-cover');
  });
  const deletionCode=appHtml.slice(appHtml.indexOf('function isOwnMachine(m)'),appHtml.indexOf('function screenSettings()'));
  const deletionState={m:[{id:5,origin:'catalog',n:'Жим ногами'},{id:8000000000000000,origin:'catalog',n:'Жим ногами'},{id:1700000000000,origin:'custom',n:'Жим ногами',img:'my-photo'}],history:[{mid:1700000000000,w:100}],plans:[{items:[1700000000000,5]}]};
  const deletionBefore=plain(deletionState);
  let undoDeletion;
  const deletionContext=vm.createContext({S:deletionState,save(){},render(){},renderScreenView(){},plural(){return 'тренажёр';},toast(message,undo){if(typeof undo==='function')undoDeletion=undo;}});
  vm.runInContext(deletionCode,deletionContext);
  vm.runInContext('deleteOwnMachines()',deletionContext);
  check('mass deletion and undo distinguish custom records from newly added catalog instances', () => {
    assert.deepEqual(deletionState.m.map(x=>x.id),[5,8000000000000000]);
    assert.deepEqual(deletionState.history,deletionBefore.history); assert.deepEqual(deletionState.plans,deletionBefore.plans);
    assert.equal(typeof undoDeletion,'function'); undoDeletion(); assert.deepEqual(deletionState,deletionBefore);
  });
  const slots=JSON.parse(await read('equipment/catalog.json')).slots;
  for(const item of catalog) for(const screen of ['overview','detail']) for(const theme of ['black','white']) {
    const slot=slots.find(x=>x.key===`${item.slug}/${screen}/${theme}`);
    assert.equal(slot?.defaultUrl,'equipment/silver/'+item.slug+'.webp');
    assert.equal(slot.mime,'image/webp');
    assert(slot?.defaultUrl,`Missing picture: ${item.slug}/${screen}/${theme}`);
    const bytes=await fs.readFile(new URL(slot.defaultUrl,root)); assert(bytes.length>100);
  }
  passed.push('all equipment has existing overview/detail assets in both themes');
  // Check the actual photo store API too: names and fallback pictures are rejected.
  const files = new Map([
    ['equipment/catalog.json',JSON.parse(await read('equipment/catalog.json'))],
    ['equipment/overrides.json',JSON.parse(await read('equipment/overrides.json'))],
    ['equipment/machines.json',JSON.parse(await read('equipment/machines.json'))]
  ]);
  const photoWindow={GymMachineLibrary:lib,dispatchEvent(){},addEventListener(){}};
  const photoContext=vm.createContext({window:photoWindow,document:{currentScript:{src:'https://example.test/equipment/store.js'},addEventListener(){}},URL,Event:class Event{constructor(type){this.type=type}},Set,Map,JSON,Number,String,Array,Object,console, setInterval(){},fetch:async url=>({ok:true,json:async()=>files.get(new URL(url).pathname.slice(1))})});
  vm.runInContext(await read('equipment/store.js'),photoContext); await photoWindow.GymEquipment.ready;
  check('photo lookup uses IDs and never a same-name personal machine', () => {
    const store=photoWindow.GymEquipment;
    assert.equal(store.ownKey(personal,'overview','black'),null);
    assert.equal(store.ownKey('Жим ногами','overview','black'),null);
    assert.equal(store.photoKey(personal,'leg-press','detail','white'),null);
    assert.equal(store.ownKey(added.machine,'overview','black'),'leg-press/overview/black');
  });
  return {passed:passed.length,checks:passed};
}
