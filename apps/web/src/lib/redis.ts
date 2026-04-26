// 환경에 따라 Upstash(운영) 또는 로컬 Redis 자동 전환
// 800명 전환 시 REDIS_URL을 ElastiCache URL로만 교체하면 됨

let redisClient: RedisClient

interface RedisClient {
  get(key: string): Promise<string | null>
  set(key: string, value: string, options?: { ex?: number }): Promise<void>
  del(key: string): Promise<void>
  incr(key: string): Promise<number>
  expire(key: string, seconds: number): Promise<void>
}

function createClient(): RedisClient {
  const url = process.env.REDIS_URL

  // Upstash REST API (운영 — Vercel 환경)
  if (process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN) {
    const { Redis } = require('@upstash/redis')
    return new Redis({
      url: process.env.UPSTASH_REDIS_REST_URL,
      token: process.env.UPSTASH_REDIS_REST_TOKEN,
    })
  }

  // ioredis (로컬 Docker Redis)
  if (url) {
    const { default: Redis } = require('ioredis')
    const client = new Redis(url)
    return {
      get: (key) => client.get(key),
      set: async (key, value, opts) => {
        if (opts?.ex) await client.setex(key, opts.ex, value)
        else await client.set(key, value)
      },
      del: (key) => client.del(key).then(() => undefined),
      incr: (key) => client.incr(key),
      expire: (key, sec) => client.expire(key, sec).then(() => undefined),
    }
  }

  // Redis 없을 때 — 인메모리 폴백 (개발 초기)
  const store = new Map<string, { value: string; expires?: number }>()
  return {
    get: async (key) => {
      const item = store.get(key)
      if (!item) return null
      if (item.expires && item.expires < Date.now()) {
        store.delete(key)
        return null
      }
      return item.value
    },
    set: async (key, value, opts) => {
      store.set(key, {
        value,
        expires: opts?.ex ? Date.now() + opts.ex * 1000 : undefined,
      })
    },
    del: async (key) => { store.delete(key) },
    incr: async (key) => {
      const item = store.get(key)
      const next = Number(item?.value ?? 0) + 1
      store.set(key, { value: String(next) })
      return next
    },
    expire: async (key, sec) => {
      const item = store.get(key)
      if (item) store.set(key, { ...item, expires: Date.now() + sec * 1000 })
    },
  }
}

export function getRedis(): RedisClient {
  if (!redisClient) redisClient = createClient()
  return redisClient
}

// 캐시 헬퍼
export async function cacheGet<T>(key: string): Promise<T | null> {
  const raw = await getRedis().get(key)
  if (!raw) return null
  try { return JSON.parse(raw) } catch { return null }
}

export async function cacheSet<T>(key: string, value: T, ttlSeconds = 300) {
  await getRedis().set(key, JSON.stringify(value), { ex: ttlSeconds })
}

export async function cacheDel(key: string) {
  await getRedis().del(key)
}
