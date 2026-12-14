/* Silver weight trend. Aggregation is display-only and never changes the journal. */
(() => {
  'use strict';
  const escape = value => String(value).replace(/[&<>"']/g, c =>
    ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
  const top = 64, bottom = 141;
  let serial = 0;

  // Horizontal tangents at turning points keep the curve inside each interval.
  function trace(points) {
    const slopes = points.slice(1).map(({x,y},i) => x === points[i].x ? 0 :
      (y - points[i].y) / (x - points[i].x));
    const tangent = i => {
      const a = slopes[i-1], b = slopes[i];
      if (!i) return b;
      if (i === slopes.length) return a;
      return a*b > 0 ? 2*a*b/(a+b) : 0;
    };
    return points.map(({x,y},i) => {
      if (!i) return 'M'+x+' '+y;
      const prev = points[i-1], dx = (x-prev.x)/3;
      return `C${prev.x+dx} ${prev.y+tangent(i-1)*dx} ${x-dx} ${y-tangent(i)*dx} ${x} ${y}`;
    }).join('');
  }

  const months = ['янв','фев','мар','апр','май','июн','июл','авг','сен','окт','ноя','дек'];
  const format = value => value.toFixed(1).replace('.',',');
  const shortDate = d => d.getDate() + ' ' + months[d.getMonth()];

  // Use local calendar boundaries, including days with a daylight-saving change.
  // Anchor the window to the latest log so an inactive journal still has a trend.
  function periods(entries, range, now = Date.now()) {
    const monthly = range === 'month', count = monthly ? 6 : 7;
    const rows = entries.filter(e => Number.isFinite(e.t) && Number.isFinite(e.w) && e.w > 0 && e.t <= now);
    if (!rows.length) return [];
    const latest = new Date(rows.reduce((t,e) => Math.max(t,e.t),-Infinity));
    const year = latest.getFullYear(), month = latest.getMonth();
    const boundary = offset => monthly ? new Date(year,month+offset,1) :
      new Date(year,month,latest.getDate()+offset);
    return Array.from({length:count},(_,i) => {
      const offset = i+1-count;
      const start = boundary(offset), next = boundary(offset+1);
      const caption = months[start.getMonth()];
      const label = monthly ? caption : String(start.getDate());
      const date = (monthly ? caption : shortDate(start))+' '+start.getFullYear();
      const records = rows.filter(e => e.t >= start && e.t < next);
      const n = records.length;
      // A daily entry can be corrected. Show the latest reading for that date.
      // Monthly points keep the journal's measurement average, rounded once.
      let weight = null;
      if (n) {
        weight = monthly
          ? Math.round(records.reduce((sum,e) => sum+Math.round(e.w*10),0)/n)/10
          : records.reduce((a,b) => b.t >= a.t ? b : a).w;
      }
      const partial = monthly && now < next.getTime() ? shortDate(latest) : '';
      return {label,date,weight,n,partial};
    });
  }

  function plotModel(entries,range) {
    const slots = periods(entries,range);
    const values = slots.filter(p => p.n).map(p => p.weight);
    if (!values.length) return {slots,points:[],description:'Нет замеров'};
    const min = Math.min(...values), max = Math.max(...values);
    const step = max-min > 3 ? 1 : .5;
    const low = Math.floor((min-.2)/step)*step;
    const high = Math.max(low+1,Math.ceil((max+.2)/step)*step);
    const origin = range === 'month' ? 77 : 74;
    slots.forEach((p,index) => {
      p.index = index;
      p.x = origin+(329-origin)*index/(slots.length-1);
      if (p.n) {
        p.y = bottom-(p.weight-low)/(high-low)*(bottom-top);
        p.value = format(p.weight);
        p.summary = p.date+', '+p.value+' кг'+(p.partial?' (по '+p.partial+')':'');
      }
    });
    const points = slots.filter(p => p.n);
    return {slots,points,low:format(low),high:format(high),
      description:(range==='month'?'Средний вес по месяцам, ':'Вес по дням, ')+points.map(p=>p.summary).join('; ')};
  }

  const title = range => `<span class="sl-mean-title">${range === 'month' ? 'СРЕДНИЙ ВЕС' : 'ВЕС'}</span>`;

  function render(entries, range = 'day', style = 'line') {
    const bars = style === 'bars', month = range === 'month';
    const model = plotModel(entries,range);
    const {points,slots} = model;
    const id = 'sl-trend-' + (++serial);
    const last = points.length - 1, current = points[last];
    const dates = slots.map(p => {
      const width = month ? 40 : 29;
      return `<g class="sl-date" data-x="${p.x}" data-date="${escape(p.date)}" data-active="${p===current}" data-empty="${!p.n}" transform="translate(${p.x} 167)">
        <rect x="${-width/2}" y="-13" width="${width}" height="26" rx="13"/>
        <text y="5" text-anchor="middle">${escape(p.label)}</text>
      </g>`;
    }).join('');
    // Missing periods have an axis label but no point and no interpolated line.
    const runs = [];
    for (const p of points) {
      if (!runs.length || runs.at(-1).at(-1).index !== p.index-1) runs.push([]);
      runs.at(-1).push(p);
    }
    let drawing = slots.filter(p => !p.n).map(p =>
      `<path stroke="#757575" stroke-width="2" d="M${p.x-4} ${bottom-6}h8"/>`).join('');
    if (last > 0 && !bars) {
      drawing += `<defs>
        <pattern id="${id}-led" width="5" height="5" patternUnits="userSpaceOnUse">
          <circle cx="2.5" cy="2.5" r="1.12" fill="#fcfcfc"/>
        </pattern>
        <linearGradient id="${id}-fade" x2="0" y2="1">
          <stop stop-color="white" stop-opacity=".66"/>
          <stop offset="1" stop-color="white" stop-opacity=".055"/>
        </linearGradient>
        <mask id="${id}-mask"><rect x="0" y="${top}" width="360" height="${bottom-top}" fill="url(#${id}-fade)"/></mask>
      </defs>`;
      for (const run of runs) {
        if (run.length < 2) continue;
        const path = trace(run);
        drawing += `<path d="${path}V${bottom}H${run[0].x}Z" mask="url(#${id}-mask)" fill="url(#${id}-led)"/>
          <path d="${path}" fill="none" stroke="#f5f5f4" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>`;
      }
    }
    const thickness = 13, radius = 3.8;
    drawing += points.map(({x,y,value,index,summary,n,partial},i) => {
      const mark = bars ?
        `<path d="M${x} ${top}V${bottom}" stroke="#292a2b" stroke-width="${thickness}" stroke-linecap="round"/>
         <path d="M${x} ${y}V${bottom}" stroke="currentColor" stroke-width="${thickness}" stroke-linecap="round"/>` :
        `<circle cx="${x}" cy="${y}" r="${radius}" fill="currentColor"/>`;
      return `<g class="sl-reading" data-x="${x}" data-y="${y}" data-weight="${escape(value)}" data-index="${index}" data-count="${n}" data-partial="${escape(partial)}" data-label="${escape(summary)}" data-active="${i===last}">${mark}</g>`;
    }).join('');
    if (!bars && last >= 0) drawing += `<g class="sl-cursor" transform="translate(${points[last].x} ${points[last].y})">
      <circle r="9.5" fill="#0c0c0c"/><circle r="7.4" fill="#ffac27"/><circle r="2.8" fill="#111"/>
    </g>`;
    const chart = last < 0 ?
      '<text class="sl-axis" x="180" y="111" text-anchor="middle">Нет замеров</text>' :
      `<g class="sl-axis">
         <path d="M60 ${top}H340 M60 ${bottom}H340" stroke="#393939" stroke-width="1"/>
         <text x="49" y="${top+5}" text-anchor="end">${model.high}</text>
         <text x="49" y="${bottom+5}" text-anchor="end">${model.low}</text>
         ${dates}
       </g>
       ${!bars ? `<line class="sl-guide" x1="${current.x}" x2="${current.x}" y1="${current.y}" y2="151" stroke="#ffae38" stroke-width="1.5" stroke-dasharray="2 3"/>` : ''}
       ${drawing}`;
    const controls = [['day','Дни'],['month','Месяцы']].map(([value,label]) =>
      `<button type="button" data-a="bwr" data-v="${value}" aria-pressed="${range===value}"><span>${label}</span></button>`
    ).join('');
    const slider = last >= 0 && points[last].value ?
      `<div class="sl-plot" data-range="${range}" role="slider" tabindex="0" aria-label="${month?'Средний вес за месяц':'Вес за день'}"
        aria-valuemin="1" aria-valuemax="${slots.length}" aria-valuenow="${slots.length}"
        aria-valuetext="${escape(current.summary)}"></div>` : '';
    return `<div class="wchart sl-weight-reference sl-matrix">
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 193" role="img" aria-label="${escape(model.description)}">
        ${chart}
      </svg>
      <div class="sl-readout">${title(range)}</div>
      <div class="sl-range" role="group" aria-label="Период графика">${controls}</div>
      ${slider}
    </div>`;
  }

  function select(plot, index) {
    plot.dataset.inspecting = '';
    const widget = plot.parentElement;
    const dates = widget.querySelectorAll('.sl-date');
    index = Math.max(0, Math.min(index,dates.length-1));
    const mark = widget.querySelector(`.sl-reading[data-index="${index}"]`);
    const readout = widget.querySelector('.sl-readout');
    dates.forEach((tick,i) => tick.dataset.active = String(i === index));
    widget.querySelectorAll('.sl-reading').forEach(el => el.dataset.active = String(el === mark));
    widget.querySelectorAll('.sl-guide,.sl-cursor').forEach(el => el.setAttribute('visibility',mark ? 'visible' : 'hidden'));
    plot.setAttribute('aria-valuenow',String(index+1));
    if (!mark) {
      readout.textContent = 'Нет замеров';
      plot.setAttribute('aria-valuetext',dates[index].dataset.date+', нет замеров');
      return;
    }
    const {label,x,y} = mark.dataset;
    widget.querySelector('.sl-cursor')?.setAttribute('transform',`translate(${x} ${y})`);
    const guide = widget.querySelector('.sl-guide');
    if (guide) {
      guide.setAttribute('x1',x);
      guide.setAttribute('x2',x);
      guide.setAttribute('y1',y);
    }
    plot.setAttribute('aria-valuetext',label);
    if (plot.dataset.range === 'day') {
      readout.innerHTML = `<strong>${escape(mark.dataset.weight)} кг</strong>`;
      return;
    }
    const n = Number(mark.dataset.count);
    const unit = n%10 === 1 && n!==11 ? 'замер' : n%10>=2 && n%10<=4 && (n<12 || n>14) ? 'замера' : 'замеров';
    const note = mark.dataset.partial ? 'по '+mark.dataset.partial : n+' '+unit;
    readout.innerHTML = `<strong>${escape(mark.dataset.weight)} кг</strong><span>${escape(note)}</span>`;
  }

  function reset(plot) {
    select(plot, Infinity);
    delete plot.dataset.inspecting;
    plot.parentElement.querySelector('.sl-readout').innerHTML = title(plot.dataset.range);
  }

  function inspect(event) {
    const plot = event.target.closest('.sl-plot');
    if (!plot || !event.isPrimary) return;
    if (event.type === 'pointerdown') {
      if (event.button !== 0) return;
      plot.setPointerCapture(event.pointerId);
    } else if (!plot.hasPointerCapture(event.pointerId)) return;
    const rect = plot.parentElement.getBoundingClientRect();
    const x = (event.clientX - rect.left)*360/rect.width;
    // Hit-test calendar slots before readings so a gap never reports a neighbour.
    const dates = plot.parentElement.querySelectorAll('.sl-date');
    let best = Infinity, slot;
    dates.forEach((tick,i) => {
      const distance = Math.abs(Number(tick.dataset.x)-x);
      if (distance < best) { best = distance; slot = i; }
    });
    if (!plot.hasAttribute('data-inspecting') || Number(plot.getAttribute('aria-valuenow')) !== slot+1) {
      select(plot,slot);
    }
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('pointerdown',event => {
      document.querySelectorAll('.sl-plot[data-inspecting]').forEach(plot => {
        if (plot !== event.target) reset(plot);
      });
      inspect(event);
    });
    document.addEventListener('pointermove',e => {
      if (e.buttons || e.pointerType === 'touch') inspect(e);
    });
    document.addEventListener('keydown',event => {
      const plot = event.target.closest('.sl-plot');
      if (!plot) return;
      if (event.key === 'Escape') {
        reset(plot);
        return;
      }
      const i = Number(plot.getAttribute('aria-valuenow'))-1;
      const target = {ArrowLeft:i-1,ArrowDown:i-1,ArrowRight:i+1,ArrowUp:i+1,Home:0,End:Infinity}[event.key];
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        select(plot,i);
        return;
      }
      if (typeof target !== 'number') return;
      event.preventDefault();
      select(plot,target);
    });
  }
  window.SilverMatrix = Object.freeze({render,periods});
})();
