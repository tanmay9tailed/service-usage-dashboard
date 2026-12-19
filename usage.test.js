import {test} from 'node:test'
import assert from 'node:assert/strict'


import {readFileSync} from 'node:fs'
import {handler} from './server.js'
import {clean,detect,summarize} from './usage.js'

const raw=JSON.parse(readFileSync(new URL('./service-usage.json',import.meta.url)))
const {rows,dates,services,notes}=clean(raw)

test('canonical readings take precedence even when the input is reversed',()=>{
  const reversed=clean([...raw].reverse())
  assert.equal(services.length,8)
  assert.equal(rows.length,239)
  assert.equal(notes.length,6)
  const payments=reversed.rows.filter(r=>r.service==='payments-api')
  assert.equal(payments.length,30)
  assert.equal(payments.find(r=>r.date==='2026-10-19').requests,95398)
  assert.equal(rows.filter(r=>r.service==='web-gateway').length,29)
})
test('invalid charges and missing latency only affect their own metric',()=>{
  assert.equal(rows.filter(r=>r.p95_ms==null).length,2)
  const invalid=rows.filter(r=>r.cost_usd==null)
  assert.equal(invalid.length,1)
  assert.equal(summarize(invalid).cost,null)
  assert.equal(summarize(invalid).requests,273809)
  assert.equal(summarize(rows).cost,16713.25)
  assert.equal(raw.find(r=>r.cost_usd<0).cost_usd,-130.28)
})
test('rate uses total traffic and missing data stays unknown',()=>{
  assert.equal(summarize([{requests:1,errors:1},{requests:99,errors:0}]).rate,1)
  assert.equal(summarize([]).requests,null)
  assert.equal(summarize([{requests:0,errors:0}]).rate,null)
  assert.equal(summarize(rows).requests,44229319)
})
test('only complete windows can trigger an alert',()=>{
  const alert=detect(rows,dates)
  assert.equal(alert.service,'search')
  assert.equal(alert.after.errors,42156)
  assert.equal(detect(rows,dates.slice(-5)),null)
  assert.equal(detect(rows.filter(r=>r.service!=='search'||r.date!==dates.at(-1)),dates),null)
})
test('API filters inclusively and rejects invalid ranges and unknown services',()=>{
  function get(query) {
    const result={}
    handler({url:'/api/usage?'+query},{
      writeHead(status){result.status=status},
      end(body){result.body=JSON.parse(body)}
    })
    return result
  }
  const result=get('service=Search&from=2026-10-29&to=2026-10-30').body
  assert.equal(result.rows.length,2)
  assert.equal(result.rows[1].errors,9911)
  assert.equal(get('from=2026-10-20&to=2026-10-01').status,400)
  assert.equal(get('service=missing').status,400)
})

test('deployed assets resolve inside the GitHub Pages project',()=>{
  const base=new URL('https://tanmay9tailed.github.io/service-usage-dashboard/')
  const html=readFileSync(new URL('./index.html',import.meta.url),'utf8')
  const assets=[...html.matchAll(/(?:href|src)="([^"]+)"/g)].map(m=>new URL(m[1],base).href)
  for(const name of ['style.css','app.js']){
    assert.ok(assets.includes(base.href+name))
    assert.ok(readFileSync(new URL(name,import.meta.url)).length)
  }
})
