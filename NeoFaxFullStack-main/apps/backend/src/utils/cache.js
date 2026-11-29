
// Writes invalidate the whole user bucket because read shapes share dependencies.
// Invalidations are process-local; other API instances can serve stale data until TTL expiry.

const DEFAULT_TTL_MS = 5 * 60 * 1000
const MAX_BUCKETS = 10_000

const MAX_ENTRIES_PER_BUCKET = 500

// userId -> Map<key, { value, expiresAt }>

const buckets = new Map()
// A generation counter avoids retaining per-user tombstones: an in-flight
// read may repopulate only if no invalidation (or full clear) happened since
// its loader began. Invalidating another user's read is conservative but safe.
let generation = 0

function sweep(now) {
  for (const [userId, bucket] of buckets) {
    for (const [key, entry] of bucket) {
      if (entry.expiresAt <= now) {
        bucket.delete(key)
      }
    }
    if (bucket.size === 0) {
      buckets.delete(userId)
    }
  }
}

export function getCached(userId, key) {
  const bucket = buckets.get(userId)
  if (!bucket) return undefined

  const entry = bucket.get(key)
  if (!entry) return undefined

  if (entry.expiresAt <= Date.now()) {
    bucket.delete(key)
    return undefined
  }

  return entry.value
}

export function setCached(userId, key, value, ttlMs = DEFAULT_TTL_MS) {
  if (buckets.size >= MAX_BUCKETS && !buckets.has(userId)) {
    sweep(Date.now())
  }
  if (buckets.size >= MAX_BUCKETS) {
    return value
  }

  let bucket = buckets.get(userId)
  if (!bucket) {
    bucket = new Map()
    buckets.set(userId, bucket)
  }

  if (bucket.size >= MAX_ENTRIES_PER_BUCKET && !bucket.has(key)) {
    let oldestKey = null
    let oldestExpiry = Infinity
    for (const [existingKey, entry] of bucket) {
      if (entry.expiresAt < oldestExpiry) {
        oldestExpiry = entry.expiresAt
        oldestKey = existingKey
      }
    }
    if (oldestKey !== null) bucket.delete(oldestKey)
  }

  bucket.set(key, { value, expiresAt: Date.now() + ttlMs })
  return value
}

export function clearUserCache(userId) {
  generation++
  buckets.delete(userId)
}

export function clearCache() {
  generation++
  buckets.clear()
}

// Loader failures are never cached, including "not found" errors.

export async function getOrSet(userId, key, ttlMs, loader) {
  const cached = getCached(userId, key)
  if (cached !== undefined) {
    return cached
  }

  const startedAtGeneration = generation
  const value = await loader()
  if (startedAtGeneration !== generation) return value
  return setCached(userId, key, value, ttlMs)
}
