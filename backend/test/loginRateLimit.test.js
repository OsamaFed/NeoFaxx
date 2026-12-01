import assert from "node:assert/strict"
import { once } from "node:events"
import test from "node:test"
import express from "express"
import { loginRateLimiter, googleAuthRateLimiter } from "../src/middleware/rateLimiters.js"

for (const [name, limiter, max] of [
  ["password", loginRateLimiter, 5],
  ["Google", googleAuthRateLimiter, 20],
]) {
  test(`${name} sign-in counts failures, not successful logins`, async (t) => {
    const app = express()
    app.post("/login", limiter, (req, res) => {
      res.status(req.query.fail ? 401 : 200).json({ success: !req.query.fail })
    })
    const server = app.listen(0, "127.0.0.1")
    t.after(() => new Promise((resolve) => server.close(resolve)))
    await once(server, "listening")
    const url = `http://127.0.0.1:${server.address().port}/login`
    async function attempt(fail = false) {
      const response = await fetch(`${url}${fail ? "?fail=1" : ""}`, { method: "POST" })
      await response.json()
      return response
    }

    for (let i = 0; i < max + 2; i++) {
      assert.equal((await attempt()).status, 200, "successful logins must not exhaust the budget")
    }
    for (let i = 0; i < max - 1; i++) {
      assert.equal((await attempt(true)).status, 401)
    }
    assert.equal((await attempt()).status, 200)
    assert.equal((await attempt(true)).status, 401)
    const blocked = await attempt(true)
    assert.equal(blocked.status, 429, "successful login must not erase previous failed attempts")
    assert.ok(Number(blocked.headers.get("retry-after")) > 0)
  })
}
