// One daily reading per service and region. Preserve the source for audit.
export function clean(input) {
  const rows = [], notes = [], seen = new Map()
  const ordered = [...input].sort((a,b) =>
    Number(a.service !== a.service.toLowerCase()) - Number(b.service !== b.service.toLowerCase()))
  for (const raw of ordered) {
    const row = {...raw, service: raw.service.trim().toLowerCase()}
    const key = [row.date,row.service,row.region].join('/')
    const note = message => notes.push({date: row.date, service: raw.service, message})
    const previous = seen.get(key)
    if (previous) {
      const same = ['requests','errors','cost_usd','p95_ms'].every(k => row[k] === previous[k])
      note(same ? 'Exact duplicate removed.' : 'Conflicting reading excluded. Kept the standard lowercase record.')
      continue
    }
    seen.set(key,row)
    if (row.cost_usd < 0) {
      note('Negative charge ($' + row.cost_usd + ') excluded from spend pending verification.')
      row.cost_usd = null
    }
    if (row.p95_ms == null) note('Missing p95. Other metrics retained.')
    rows.push(row)
  }
  const dates = [...new Set(rows.map(r => r.date))].sort()
  const services = [...new Set(rows.map(r => r.service))].sort()
  for (const service of services) {
    const available = new Set(rows.filter(r => r.service === service).map(r => r.date))
    for (const date of dates) if (!available.has(date))
      notes.push({date,service,message:'No reading. Totals are partial for this date.'})
  }
  return {rows,services,dates,notes:notes.sort((a,b)=>a.date.localeCompare(b.date))}
}

export function summarize(rows) {
  const sum = key => rows.reduce((total,row)=>total+row[key],0)
  const requests = sum('requests'), errors = sum('errors')
  const costs = rows.filter(r=>r.cost_usd != null)
  const latency = rows.filter(r=>r.p95_ms != null)
  return {
    requests: rows.length ? requests : null,
    errors: rows.length ? errors : null,
    rate: requests ? 100*errors/requests : null,
    cost: costs.length ? costs.reduce((n,r)=>n+Math.round(r.cost_usd*100),0)/100 : null,
    peak: latency.length ? Math.max(...latency.map(r=>r.p95_ms)) : null
  }
}

// Compare equal calendar windows. Require complete coverage to avoid a biased alert.
export function detect(rows,dates) {
  const days = Math.min(7,Math.floor(dates.length/2))
  if (days < 3) return null
  const alerts = []
  for (const service of new Set(rows.map(r=>r.service))) {
    const window = range => {
      const subset = rows.filter(r=>r.service === service && range.includes(r.date))
      if (new Set(subset.map(r=>r.date)).size !== days) return null
      return summarize(subset)
    }
    const before = window(dates.slice(-2*days,-days)), after = window(dates.slice(-days))
    if (!before || !after || before.rate == null || after.rate == null) continue
    const delta = after.rate-before.rate
    if (delta >= 0.5 && after.rate >= 1.5*before.rate)
      alerts.push({service,days,before,after,delta})
  }
  return alerts.sort((a,b)=>b.delta-a.delta)[0] ?? null
}
