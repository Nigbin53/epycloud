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
