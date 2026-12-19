import { pathToFileURL } from 'node:url'
import { createServer } from 'node:http'
import { readFileSync } from 'node:fs'
import { clean } from './usage.js'

const data = clean(JSON.parse(readFileSync(new URL('./service-usage.json',import.meta.url))))
const assets = new Map([['/','index.html'],['/style.css','style.css'],['/app.js','app.js'],['/usage.js','usage.js']])
const types = {html:'text/html',css:'text/css',js:'text/javascript'}
export function handler(req,res) {
  const {pathname,searchParams:q} = new URL(req.url,'http://localhost')
  function send(status,type,body) {
    res.writeHead(status,{'Content-Type':type+'; charset=utf-8','X-Content-Type-Options':'nosniff'})
    res.end(body)
  }
  if (pathname === '/api/usage') {
    const service = q.get('service')?.trim().toLowerCase()
    const start = q.get('from') ?? data.dates[0], end = q.get('to') ?? data.dates.at(-1)
    if (!data.dates.includes(start) || !data.dates.includes(end) || start>end ||
        (service && !data.services.includes(service)))
      return send(400,'application/json',JSON.stringify({error:'Unknown service or invalid date range'}))
    const match = r=>r.date>=start && r.date<=end && (!service || r.service.toLowerCase()===service)
    return send(200,'application/json',JSON.stringify({...data,rows:data.rows.filter(match),
      notes:data.notes.filter(match),dates:data.dates.filter(d=>d>=start && d<=end)}))
  }
  const file = assets.get(pathname)
  if (!file) return send(404,'text/plain','Not found')
  send(200,types[file.split('.').pop()],readFileSync(new URL(file,import.meta.url)))
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) start()
function start(){
  const port = Number(process.env.PORT || 3000)
  createServer(handler).listen(port,'127.0.0.1',()=>console.log('Relay http://127.0.0.1:'+port))
}
