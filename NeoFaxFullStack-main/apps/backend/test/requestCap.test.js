import assert from "node:assert/strict"
import test from "node:test"
import { securityMiddleware } from "../src/middleware/security.js"

function captureSecurityMiddleware() {
  const middlewares = []
  securityMiddleware({ use: (middleware) => middlewares.push(middleware) })
  return middlewares
}

function request(cap, ip, path) {
  const res = {
    statusCode: 200,
    body: null,
    status(code) { this.statusCode = code; return this },
    json(body) { this.body = body; return this }
  }
  let allowed = false
  cap({ path, ip }, res, () => { allowed = true })
  return { allowed, res }
}

test("the global /api request cap covers recipe writes per client address", () => {
  // Stub timers so this test does not keep the worker alive for a minute.
  const realSetTimeout = globalThis.setTimeout
  globalThis.setTimeout = () => 0
  try {
    const cap = captureSecurityMiddleware().at(-1)
    assert.equal(typeof cap, "function")

    for (let index = 1; index <= 100; index += 1) {
      assert.equal(request(cap, "10.0.0.1", "/api/recipes/log").allowed, true, `request ${index} is within the cap`)
    }
    const blocked = request(cap, "10.0.0.1", "/api/recipes/log")
    assert.equal(blocked.allowed, false)
    assert.equal(blocked.res.statusCode, 429)
    assert.equal(blocked.res.body.status, "error")

    assert.equal(request(cap, "10.0.0.1", "/recipes/log").allowed, true, "frontend paths are not capped twice")
    assert.equal(request(cap, "10.0.0.2", "/api/recipes/log").allowed, true, "another client keeps its own budget")
  } finally {
    globalThis.setTimeout = realSetTimeout
  }
})

test("a request after the fixed window starts a fresh window despite old traffic", () => {
  const realSetTimeout = globalThis.setTimeout
  const realNow = Date.now
  let now = 0
  const timers = []
  Date.now = () => now
  globalThis.setTimeout = (fn, delay) => {
    const timer = { fn, delay, unref() {} }
    timers.push(timer)
    return timer
  }
  try {
    const cap = captureSecurityMiddleware().at(-1)
    for (let i = 0; i < 100; i += 1) request(cap, "10.0.0.1", "/api/x")
    now = 59000
    request(cap, "10.0.0.1", "/api/x") // blocked, but must not extend window
    now = 60001
    assert.equal(request(cap, "10.0.0.1", "/api/x").allowed, true)
    const newerWindow = timers.at(-1)
    timers[0].fn() // expiration from the previous window cannot delete new state
    for (let i = 0; i < 99; i += 1) assert.equal(request(cap, "10.0.0.1", "/api/x").allowed, true)
    assert.equal(request(cap, "10.0.0.1", "/api/x").allowed, false)
    assert.equal(newerWindow.delay, 60000)
  } finally {
    globalThis.setTimeout = realSetTimeout
    Date.now = realNow
  }
})
