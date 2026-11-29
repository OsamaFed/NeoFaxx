const CSP_DIRECTIVES = [
  "default-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
  "sandbox"
].join("; ")

export const securityMiddleware = (app) => {
  const configuredOrigins = (process.env.FRONTEND_URL || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean)
  const defaultOrigins = new Set([
    "https://neofaxx.vercel.app",
  ])

  const isAllowedOrigin = (origin) => {
    if (!origin) return false
    return configuredOrigins.includes(origin) || defaultOrigins.has(origin)
  }

  app.use((req, res, next) => {
    const origin = req.headers.origin
    if (isAllowedOrigin(origin)) {
      res.header("Access-Control-Allow-Origin", origin)
      res.header("Access-Control-Allow-Credentials", "true")
      res.header("Vary", "Origin")
    }
    res.header("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
    res.header("Access-Control-Allow-Headers", "Content-Type, Authorization")

    if (req.method === "OPTIONS") {
      res.sendStatus(200)
      return
    }
    next()
  })

  app.use((req, res, next) => {
    res.setHeader("Content-Security-Policy", CSP_DIRECTIVES)
    res.setHeader("X-Content-Type-Options", "nosniff")
    res.setHeader("X-Frame-Options", "DENY")
    res.setHeader("Referrer-Policy", "no-referrer")
    res.setHeader("Cross-Origin-Resource-Policy", "same-site")
    res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
    next()
  })

  const requestCounts = new Map()
  const windowMs = 60000
  app.use((req, res, next) => {
    if (!req.path.startsWith("/api")) {
      next()
      return
    }

    const ip = req.ip
    let entry = requestCounts.get(ip)
    const now = Date.now()
    if (!entry || entry.resetAt <= now) {
      if (entry) clearTimeout(entry.timer)
      entry = { count: 0, resetAt: now + windowMs, timer: null }
      entry.timer = setTimeout(() => {
        if (requestCounts.get(ip) === entry) requestCounts.delete(ip)
      }, windowMs)
      entry.timer.unref?.()
      requestCounts.set(ip, entry)
    }
    // Saturate blocked clients at the first rejected count so arbitrary traffic
    // cannot grow per-client state during the remainder of the window.
    entry.count = Math.min(entry.count + 1, 101)

    if (entry.count > 100) {
      return res.status(429).json({
        status: "error",
        message: "Too many requests. Please wait a minute."
      })
    }
    next()
  })
}
