import { fundApi } from '../src/handler.mjs'

async function redis(...command) {
  const { UPSTASH_REDIS_REST_URL: url, UPSTASH_REDIS_REST_TOKEN: token } = process.env
  if (!url || !token) throw new Error('Redis configuration missing')

  const response = await fetch(url, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify(command),
    signal: AbortSignal.timeout(3500),
  })
  const data = await response.json()
  if (!response.ok || data.error || !Object.hasOwn(data, 'result')) {
    throw new Error('Redis command failed')
  }
  return data.result
}

export default {
  fetch(request) {
    return fundApi(redis, {
      enabled: process.env.MUFAP_COLLECTION_ENABLED === 'true',
      secret: process.env.FUNDS_REFRESH_SECRET,
    })(request)
  },
}
