import { dailyTable, reportDiagnostic } from './mufap.mjs'

export const fundFields = ['returns', 'prices', 'expenses']
const snapshotKey = 'Pak-Mutualfunds-NAV-data:v1'
const tabs = [1, 3, 5]
export function fundApi(store, options = {}) {
  const {
    enabled = false, secret, clock = Date.now, readTable = dailyTable,
  } = options
  return async function handle(request) {
    const reply = (status, body) => Response.json(body, {
      status,
      headers: { 'Cache-Control': request.method === 'GET' && status === 200 ? 'public, max-age=300' : 'no-store' },
    })
    if (request.method === 'GET') {
      if (!enabled) return reply(503, { error: 'Live fund feed is not enabled on this deployment' })
      try {
        const saved = JSON.parse(await store('GET', snapshotKey))
        return saved ? reply(200, saved) : reply(503, { error: 'No successful collection yet' })
      } catch {
        return reply(503, { error: 'Publication storage unavailable' })
      }
    }
    if (request.method !== 'POST') return reply(405, { error: 'Method not allowed' })
    if (!secret || request.headers.get('authorization') !== 'Bearer ' + secret) {
      return reply(401, { error: 'Unauthorized' })
    }
    if (!enabled) return reply(409, { error: 'Live collection disabled' })
    try {
      const checkedAt = new Date(clock()).toISOString()
      const diagnosticOnly = new URL(request.url).searchParams.get('mode') === 'diagnostic'
      const pakistanTime = new Date(Date.parse(checkedAt) + 5 * 3600000)
      const hour = pakistanTime.getUTCHours()
      if (!diagnosticOnly && (hour < 1 || hour >= 5)) {
        return reply(409, { error: 'Collection is permitted only from 1 a.m. to 5 a.m. Pakistan time' })
      }
      const day = pakistanTime.toISOString().slice(0, 10)
      let previous
      if (!diagnosticOnly) {
        previous = JSON.parse(await store('GET', snapshotKey))
        const claimed = await store('SET', snapshotKey + ':run:' + day, '1', 'NX', 'EX', 172800)
        if (claimed !== 'OK') return reply(200, { status: 'Already attempted today', day })
      }
      const results = await Promise.allSettled(fundFields.map((field, i) =>
        readTable(tabs[i], previous?.publications?.[field], undefined, { allowMirror: false })))
      const publications = { ...previous?.publications }
      const failed = []
      const diagnostics = {}
      results.forEach((result, i) => {
        const field = fundFields[i]
        if (result.status === 'fulfilled') publications[field] = result.value
        else {
          failed.push(field)
          diagnostics[field] = { tab: tabs[i], ...reportDiagnostic(result.reason) }
        }
      })
      if (diagnosticOnly) {
        const reports = Object.fromEntries(fundFields.map((field, i) => {
          const publication = results[i].value
          return [field, diagnostics[field] ?? {
            tab: tabs[i], code: 'ok', date: publication.d, rows: Object.keys(publication.rows).length,
          }]
        }))
        return reply(failed.length ? 503 : 200, { checkedAt, mode: 'diagnostic', failed, reports })
      }
      if (Object.keys(publications).length) {
        await store('SET', snapshotKey, JSON.stringify({
          schemaVersion: 1, mode: 'live', checkedAt, publications, failed,
        }))
      }
      return reply(failed.length ? 503 : 200, {
        checkedAt, failed, ...(failed.length ? { diagnostics } : {}),
      })
    } catch {
      return reply(503, { error: 'Collection or storage unavailable' })
    }
  }
}

