import {clean,summarize,detect} from './usage.js'
const $ = selector => document.querySelector(selector)
const paths = {
  db:'M3 5a9 3 0 1 0 18 0a9 3 0 1 0-18 0v14a9 3 0 0 0 18 0V5M3 12a9 3 0 0 0 18 0',
  download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  layers:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  calendar:'M4 5h16v16H4zM4 10h16M8 3v4m8-4v4',
  down:'M6 9l6 6 6-6',search:'M18 10a8 8 0 1 1-16 0a8 8 0 1 1 16 0M16 16l6 6',
  requests:'M2 12h5l3-9 4 18 3-9h5',rate:'M12 3a9 9 0 1 0 .01 0M12 8v5m0 3v.2',
  cost:'M12 2v20m5-15H10a3 3 0 0 0 0 6h4a3 3 0 0 1 0 6H7',
  trend:'M2 18l7-7 4 4 9-10m-7 0h7v7',arrow:'M4 12h16m-6-6 6 6-6 6',check:'M4 12l5 5L20 6'
}
const icon = k => `<svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[k]}"/></svg>`
document.querySelectorAll('i').forEach(i=>i.innerHTML=icon(i.dataset.icon))
const number = n=>n.toLocaleString('en-US')
const day = d=>new Date(d).toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'})
const fmt = (key,n)=>n==null?'—':key==='rate'?n.toFixed(2)+'%':key==='cost'?'$'+number(n):key==='peak'?number(n)+' ms':number(n)
const colors = {requests:'#7052ed',rate:'#e45d46',cost:'#0d9e86'}
const service = $('#service'), metric = $('#metric'), query = $('#query')
const picker = $('#picker'), from = $('#from'), to = $('#to')
let data, start,end, rows,dates,daily,groups,alert,sort='rate',direction=-1

function render(){
  dates = data.dates.filter(d=>d>=start && d<=end)
  const match = r=>dates.includes(r.date) && (!service.value || service.value===r.service.toLowerCase())
  rows = data.rows.filter(match)
  const notes = data.notes.filter(match)
  const names = service.value?[service.value]:data.services
  daily = dates.map(date=>summarize(rows.filter(r=>r.date===date)))
  groups = names.map(name=>{
    const subset = rows.filter(r=>r.service===name)
    return {service:name,region:data.rows.find(r=>r.service===name).region,...summarize(subset)}
  })
  alert = detect(rows,dates)
  $('#dateLabel').textContent = day(start)+' – '+day(end)+', '+end.slice(0,4)
  $('#summary').textContent = names.length+' service'+(names.length===1?'':'s')+' · '+dates.length+' day'+(dates.length===1?'':'s')+' · '+rows.length+' of '+(names.length*dates.length)+' daily records'
  $('#count').textContent=notes.length
  $('#issues').innerHTML=notes.map(n=>`<div><b>${day(n.date)} · ${n.service}</b><br>${n.message}</div>`).join('') || 'No issues in this selection.'
  const totals=summarize(rows)
  const cards = [
    ['requests','Total requests',rows.length?number(Math.round(totals.requests/new Set(rows.map(r=>r.date)).size))+' / reported day':'No readings'],
    ['rate','Error rate',fmt('errors',totals.errors)+' failed requests'],
    ['cost','Total spend',rows.some(r=>r.cost_usd==null)?'USD · Partial cost data':'USD · Reported charges']
  ]
  $('#metrics').innerHTML=cards.map(([key,title,detail])=>`<article>
    <div class="metricTitle"><i style="--ink:${colors[key]};--tint:${colors[key]}15">${icon(key)}</i>${title}</div>
    <strong>${fmt(key,totals[key])}</strong><div class="sub">${detail}</div>
    <div aria-hidden="true" class="spark" id="${key}"></div></article>`).join('')
  for(const [key] of cards) draw($('#'+key),key,true)
  insight()
  table()
  draw($('#chart'),metric.value)
}

function insight(){
  const panel=$('#insight')
  if(!alert){
    const short=dates.length<6
    panel.innerHTML=`<div class="tag ok"><i>${icon(short?'calendar':'check')}</i>Trend check</div>
    <h2>${short?'Select at least six days':'No flagged increase'}</h2>
    <p>We compare the last two complete, equal periods of up to seven days. A service is flagged if its error rate rises by at least 50% and 0.5 percentage points. Services with missing days are skipped.</p>`
    return
  }
  const {service:name,days,before,after}=alert
  const bar=(label,n,color)=>`<div class="bar">${label}<div><span style="width:${100*n/after.rate}%;background:${color}"></span></div><b>${fmt('rate',n)}</b></div>`
  panel.innerHTML=`<div class="tag"><i>${icon('trend')}</i>Needs attention</div>
    <h2>Errors rising on ${name}</h2>
    <p>${before.rate?(after.rate/before.rate).toFixed(1)+'× the previous error rate':'New failures detected'} over the last ${days} days. ${number(after.errors)} requests failed${after.peak!=null?', with daily p95 reaching '+fmt('peak',after.peak):''}.</p>
    ${bar('Previous '+days+' days',before.rate,'#c5c9db')}${bar('Last '+days+' days',after.rate,'#f49a42')}
    <button id="inspect">${service.value?'View all services':'Inspect '+name} ${icon('arrow')}</button>`
  $('#inspect').onclick=()=>{service.value=service.value?'':name;metric.value='rate';query.value='';render()}
}

// Break both the line and fill at missing readings.
function draw(el,key,small=false){
  const w=el.clientWidth,h=el.clientHeight
  if(!w || !daily) return
  const values=daily.map(r=>r[key]), valid=values.filter(n=>n!=null)
  if(!valid.length){el.textContent=small?'':'No readings for this selection.';return}
  const color=small?colors[key]:'#6949e9'
  const left=small?3:54, right=w-(small?3:22), top=small?4:12, bottom=h-(small?3:30)
  const min=small?Math.min(...valid):0, max=Math.max(...valid)
  const unit=10**Math.floor(Math.log10((max||1)/4))
  const ceiling=small?max:Math.ceil((max||1)/4/unit)*unit*4
  const x=i=>values.length===1?(left+right)/2:left+i*(right-left)/(values.length-1)
  const y=v=>ceiling===min?h/2:bottom-(v-min)/(ceiling-min)*(bottom-top)
  const id='fill'+el.id
  let svg=`<svg width="100%" height="100%" role="img" aria-label="Daily ${key}"><defs><linearGradient id="${id}" x2="0" y2="1"><stop stop-color="${color}" stop-opacity=".23"/><stop offset="1" stop-color="${color}" stop-opacity=".015"/></linearGradient></defs>`
  if(!small){
    const label=(a,b,t,anchor)=>`<text x="${a}" y="${b}" text-anchor="${anchor}" font-size="11" fill="#697189">${t}</text>`
    for(let i=0;i<=4;i++){
      const n=ceiling*i/4
      const tick=key==='rate'?Number(n.toFixed(3))+'%':(key==='cost'?'$':'')+n.toLocaleString('en-US',{notation:'compact',maximumFractionDigits:2})
      svg+=label(left-10,y(n)+4,tick,'end')+`<path stroke="#e5e6ef" stroke-dasharray="4 4" d="M${left} ${y(n)}H${right}"/>`
    }
    const ticks=Math.min(dates.length,Math.max(2,Math.floor((right-left)/75)+1))
    for(let i=0;i<ticks;i++){
      const index=Math.round(i*(dates.length-1)/(ticks-1||1))
      svg+=label(x(index),h-5,day(dates[index]),'middle')
    }
  }
  let points=[]
  values.forEach((v,i)=>{
    if(v==null)return
    points.push([x(i),y(v)])
    if(values[i+1]!=null)return
    const path='M'+points.join(' L')
    svg+=`<path d="${path} V${bottom} H${points[0][0]} Z" fill="url(#${id})"/><path d="${path}" stroke="${color}" stroke-width="${small?1.8:2.6}" stroke-linejoin="round" stroke-linecap="round" fill="none"/>`
    if(points.length===1||!small)svg+=`<circle cx="${x(i)}" cy="${y(v)}" r="4" fill="${color}" stroke="white"/>`
    points=[]
  })
  el.innerHTML=svg+'</svg>'
  if(small)return
  const tip=document.createElement('div')
  tip.className='tip'
  tip.hidden=true
  el.append(tip)
  function show(i){
    tip.textContent=day(dates[i])+' · '+fmt(key,values[i])
    tip.hidden=false
    tip.style.left=Math.max(0,Math.min(w-tip.offsetWidth,x(i)-tip.offsetWidth/2))+'px'
    tip.style.top=Math.max(0,y(values[i]??0)-40)+'px'
  }
  el.onpointermove=e=>show(Math.max(0,Math.min(values.length-1,Math.round((e.clientX-el.getBoundingClientRect().left-left)/(right-left)*(values.length-1)))))
  el.onpointerleave=()=>tip.hidden=true
}

const columns={service:'Service',region:'Region',requests:'Requests',errors:'Errors',rate:'Error rate',peak:'Peak p95',cost:'Spend'}
function table(){
  $('thead tr').innerHTML=Object.entries(columns).map(([k,v])=>`<th aria-sort="${sort===k?(direction===1?'ascending':'descending'):'none'}"><button data-key="${k}">${v} ${k===sort?(direction===1?'↑':'↓'):'↕'}</button></th>`).join('')
  const q=query.value.toLowerCase().trim()
  const filtered=groups.filter(g=>g.service.includes(q)||g.region.includes(q))
  filtered.sort((a,b)=>{
    const u=a[sort],v=b[sort]
    if(u==null||v==null)return Number(u==null)-Number(v==null)
    return direction*(typeof u==='string'?u.localeCompare(v):u-v)
  })
  const dots=['#6954ed','#249c80','#5581db','#9670de','#d86079','#269eb1','#ef9438','#78829f']
  $('tbody').innerHTML=filtered.map(g=>`<tr><td><button style="--dot:${dots[data.services.indexOf(g.service)]}" data-name="${g.service}">${g.service}</button></td><td>${g.region}</td>
  <td>${fmt('requests',g.requests)}</td><td>${fmt('errors',g.errors)}</td><td>${alert?.service===g.service?'<mark>'+fmt('rate',g.rate)+'</mark>':fmt('rate',g.rate)}</td>
  <td>${fmt('peak',g.peak)}</td><td>${fmt('cost',g.cost)}</td></tr>`).join('')||'<tr><td colspan="7">No matches. Try another service or region.</td></tr>'
}
$('thead').onclick=e=>{
  const key=e.target.dataset.key
  if(!key)return
  direction=key===sort?-direction:['service','region'].includes(key)?1:-1
  sort=key
  table()
}
$('tbody').onclick=e=>{
  if(!e.target.dataset.name)return
  service.value=e.target.dataset.name
  service.onchange()
  window.scrollTo({top:0,behavior:'smooth'})
}
function toggle(open){
  picker.hidden=!open
  $('#dates').setAttribute('aria-expanded',open)
  from.value=start
  to.value=end
  to.setCustomValidity('')
}
$('#dates').onclick=()=>toggle(picker.hidden)
document.addEventListener('click',e=>{if(!picker.hidden&&!e.target.closest('.range'))toggle(false)})
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!picker.hidden)toggle(false)})
picker.oninput=()=>to.setCustomValidity('')
picker.onsubmit=e=>{
  e.preventDefault()
  if(from.value>to.value){to.setCustomValidity('Choose an end date on or after the start.');to.reportValidity();return}
  start=from.value
  end=to.value
  toggle(false)
  render()
}
$('#reset').onclick=()=>{start=from.min;end=to.max;toggle(false);render()}
$('#notes').onclick=()=>$('dialog').showModal()
$('#close').onclick=()=>$('dialog').close()
$('#export').onclick=()=>{
  const keys=['date','service','region','requests','errors','p95_ms','cost_usd']
  const csv=[keys,...rows.map(r=>keys.map(k=>r[k]))].map(row=>row.join(',')).join('\r\n')
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}))
  link.download=(service.value||'all')+'-'+start+'-'+end+'.csv'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),1000)
}
service.onchange=()=>{query.value='';render()}
query.oninput=table
metric.onchange=()=>draw($('#chart'),metric.value)
try {
  // GitHub Pages serves static files only. Share the API's normalization logic.
  const staticSite=location.hostname.endsWith('.github.io')
  const response=await fetch(staticSite ? './service-usage.json' : './api/usage')
  if(!response.ok)throw Error('Usage unavailable')
  const payload=await response.json()
  data=staticSite ? clean(payload) : payload
  start=from.min=to.min=data.dates[0]
  end=from.max=to.max=data.dates.at(-1)
  data.services.forEach(name=>service.add(new Option(name,name)))
  render()
  new ResizeObserver(()=>{draw($('#chart'),metric.value);for(const k in colors)draw($('#'+k),k,true)}).observe($('#chart'))
} catch(error) {
  console.error(error)
  $('#summary').textContent='Could not load service usage. Refresh to retry.'
  document.querySelectorAll('button,input,select').forEach(el=>el.disabled=true)
}
