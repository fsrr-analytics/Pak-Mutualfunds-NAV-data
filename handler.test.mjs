import test from 'node:test'
import assert from 'node:assert/strict'
import { fundApi } from './src/handler.mjs'

const request = (method = 'GET', authorized = false) => new Request('https://example.com/api/Pak-Mutualfunds-NAV-data', {
  method,
  headers: authorized ? { Authorization: 'Bearer test-secret' } : {},
})

test('disabled production API returns no data and makes no upstream request', async () => {
  const unavailable = () => assert.fail('Unexpected storage or upstream call')
  const api = fundApi(unavailable, { secret: 'test-secret', readTable: unavailable })
  assert.equal((await api(request())).status, 503)
  assert.equal((await api(request('POST', true))).status, 409)
})

test('authenticated nightly publication reads each report once and retains failed reports', async () => {
  const data = new Map()
  const store = async (command, key, value, condition) => {
    if (command === 'GET') return data.get(key) ?? null
    if (condition === 'NX' && data.has(key)) return null
    data.set(key, value)
    return 'OK'
  }
  const calls = []
  let now = Date.parse('2026-12-30T16:10:00Z')
  const api = fundApi(store, {
    enabled: true,
    secret: 'test-secret',
    clock: () => now,
    readTable: (tab, prior, reader, options) => {
      assert.equal(options.allowMirror, false)
      calls.push(tab)
      if (tab === 5 && prior) return Promise.reject(new Error('Unavailable'))
      return Promise.resolve({ d: new Date(now).toISOString().slice(0, 10), rows: [] })
    },
  })
  assert.equal((await api(request())).status, 503)
  assert.equal((await api(request('POST'))).status, 401)
  now -= 3600000
  assert.equal((await api(request('POST', true))).status, 409)
  assert.deepEqual(calls, [])
  now += 3600000
  assert.equal((await api(request('POST', true))).status, 200)
  assert.equal((await api(request('POST', true))).status, 200)
  assert.deepEqual(calls, [1, 3, 5])
  now += 86400000
  assert.equal((await api(request('POST', true))).status, 503)
  const saved = await (await api(request())).json()
  assert.equal(saved.publications.returns.d, '2026-12-31')
  assert.equal(saved.publications.expenses.d, '2026-12-30')
  assert.deepEqual(saved.failed, ['expenses'])
  assert.deepEqual(calls, [1, 3, 5, 1, 3, 5])
})

