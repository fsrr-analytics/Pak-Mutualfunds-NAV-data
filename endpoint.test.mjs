import assert from 'node:assert/strict'
import test from 'node:test'
import endpoint from './api/Pak-Mutualfunds-NAV-data.js'

test('deployment entry point collects MUFAP HTML and serves the saved Upstash snapshot', async (t) => {
  const settings = {
    MUFAP_COLLECTION_ENABLED: 'true',
    FUNDS_REFRESH_SECRET: 'fixture-secret',
    UPSTASH_REDIS_REST_URL: 'https://redis.example.test',
    UPSTASH_REDIS_REST_TOKEN: 'fixture-token',
  }
  for (const [name, value] of Object.entries(settings)) {
    const previous = process.env[name]
    process.env[name] = value
    t.after(() => {
      if (previous === undefined) delete process.env[name]
      else process.env[name] = previous
    })
  }

  let now = Date.parse('2026-12-30T20:10:00Z')
  let failReports = false
  t.mock.method(Date, 'now', () => now)
  const data = new Map()
  const tabs = []
  let redisCalls = 0
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url === settings.UPSTASH_REDIS_REST_URL) {
      redisCalls++
      assert.equal(options.method, 'POST')
      assert.equal(options.headers.Authorization, 'Bearer fixture-token')
      const [command, key, value, ...flags] = JSON.parse(options.body)
      if (command === 'GET') return Response.json({ result: data.get(key) ?? null })
      assert.equal(command, 'SET')
      if (flags.length) {
        assert.deepEqual(flags, ['NX', 'EX', 172800])
        if (data.has(key)) return Response.json({ result: null })
      }
      data.set(key, value)
      return Response.json({ result: 'OK' })
    }

    const source = new URL(url)
    assert.equal(source.hostname, 'www.mufap.com.pk')
    const tab = Number(source.searchParams.get('tab'))
    tabs.push(tab)
    if (failReports) {
      if (tab === 1) return new Response('blocked', { status: 403, headers: { 'cf-mitigated': 'challenge' } })
      if (tab === 3) throw new DOMException('Timeout', 'TimeoutError')
      return new Response('<html><title>No report</title></html>')
    }
    const fields = Array(13).fill('10.00')
    fields[0] = 'Example Fund'
    fields[{ 1: 2, 3: 6, 5: 8 }[tab]] = '2026-12-29'
    return new Response('<table><tr>' + fields.map((field) => '<td>' + field + '</td>').join('') + '</tr></table>')
  })

  const url = 'https://api.example.test/api/Pak-Mutualfunds-NAV-data'
  assert.equal((await endpoint.fetch(new Request(url))).status, 503)
  const post = () => new Request(url, { method: 'POST', headers: { Authorization: 'Bearer fixture-secret' } })
  assert.equal((await endpoint.fetch(post())).status, 200)
  const response = await endpoint.fetch(new Request(url))
  assert.equal(response.status, 200)
  const { publications } = await response.json()
  assert.equal(publications.returns.rows[0][0], 'Example Fund')
  assert.equal(publications.prices.rows['example fund'][2], '2026-12-29')
  assert.deepEqual(publications.expenses.rows['example fund'], ['10.00', '2026-12-29'])
  assert.equal((await endpoint.fetch(post())).status, 200)
  assert.deepEqual(tabs, [1, 3, 5])

  now += 86_400_000
  failReports = true
  const failed = await endpoint.fetch(post())
  assert.equal(failed.status, 503)
  assert.deepEqual((await failed.json()).diagnostics, {
    returns: { tab: 1, code: 'upstream_challenge', status: 403 },
    prices: { tab: 3, code: 'upstream_timeout' },
    expenses: { tab: 5, code: 'no_readable_rows' },
  })
  const snapshot = await (await endpoint.fetch(new Request(url))).json()
  assert.deepEqual(snapshot.publications, publications)
  assert.equal(snapshot.diagnostics, undefined)

  now = Date.parse('2027-01-01T07:00:00Z')
  const beforeProbe = redisCalls
  const probe = (headers) => new Request(url + '?mode=diagnostic', { method: 'POST', headers })
  assert.equal((await endpoint.fetch(probe())).status, 401)
  assert.equal((await endpoint.fetch(post())).status, 409)
  const diagnosis = await endpoint.fetch(probe({ Authorization: 'Bearer fixture-secret' }))
  assert.equal(diagnosis.status, 503)
  const report = await diagnosis.json()
  assert.equal(report.mode, 'diagnostic')
  assert.equal(report.reports.returns.code, 'upstream_challenge')
  assert.equal(report.reports.prices.code, 'upstream_timeout')
  assert.equal(report.reports.expenses.code, 'no_readable_rows')
  assert.equal(redisCalls, beforeProbe)
})
