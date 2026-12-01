import { getOrSet } from "../utils/cache.js"
import { AppError } from "../utils/errors.js"

// Barcode data is shared across users and changes rarely; use a synthetic bucket and long TTL.
// Throw on failures so getOrSet never caches missing products or outages.

const BARCODE_TTL_MS = 24 * 60 * 60 * 1000
const BARCODE_BUCKET = "__barcode__"
const BARCODE_TIMEOUT_MS = 10 * 1000

function upstreamUnavailable() {
  return new AppError("The food database is temporarily unavailable, please try again shortly", 503)
}

export async function findFoodByBarcode(barcode) {
  return getOrSet(BARCODE_BUCKET, barcode, BARCODE_TTL_MS, async () => {
    let res
    try {
      res = await fetch(`https://world.openfoodfacts.org/api/v3/product/${barcode}.json`, {
        method: 'GET',
        headers: {
          'User-Agent': 'NeoFax/1.0 (osama.mohammed.work1@gmail.com)'
        },

        signal: AbortSignal.timeout(BARCODE_TIMEOUT_MS)
      })
    } catch {
      throw upstreamUnavailable()
    }

    if (!res.ok) {
      throw upstreamUnavailable()
    }

    let data
    try {
      data = await res.json()
    } catch {
      throw upstreamUnavailable()
    }

    if (!data.product) {
      throw new AppError("Food not found", 404)
    }
    return data
  })
}
