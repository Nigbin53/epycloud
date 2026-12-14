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
