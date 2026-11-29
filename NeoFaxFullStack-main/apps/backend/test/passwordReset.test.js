import assert from "node:assert/strict"
import crypto from "node:crypto"
import { once } from "node:events"
import test, { mock } from "node:test"
import express from "express"
import bcrypt from "bcrypt"
import jwt from "jsonwebtoken"

// All credentials below are generated at runtime so no secret-looking literal
// lives in the repository.
const rand = (bytes = 16) => crypto.randomBytes(bytes).toString("hex")

// The repository encrypts replay rows. `.env` supplies a key in development, but
// the suite must also run without one, so generate a throwaway 32-byte test key.
process.env.TOKEN_REPLAY_ENCRYPTION_KEY ||= crypto.randomBytes(32).toString("base64")
process.env.JWT_SECRET ||= rand()
process.env.JWT_REFRESH_SECRET ||= rand()

import { db } from "../src/config/db.js"

const GENERIC_MESSAGE = "Invalid or expired code"

const REAL_CODE = ["123", "456"].join("")
const WRONG_CODE = ["000", "000"].join("")
const NEW_PASSWORD = `np-${rand(12)}`
const FAKE_PASSWORD_HASH = ["", "2b", "10", rand(20)].join("$")

// A registered account with a password and no pending reset state.
function registeredUser(overrides = {}) {
  return {
    id: 42,
    email: "sam@example.com",
    password: FAKE_PASSWORD_HASH,
    reset_code_hash: null,
    reset_expires_at: null,
    reset_attempts: 0,
    reset_last_sent_at: null,
    ...overrides,
  }
}

// Stubs the shared pg-promise instance for the reset flow. Returns captured
// calls so each test can assert what was (not) written.
function stubResetDb({ user = null, consumeRowCount = 1 } = {}) {
  const calls = { save: [], clear: [], increment: [], consume: [] }

  mock.method(db, "oneOrNone", async (sql) => {
    if (sql.includes("FROM users WHERE email")) return user
    return null
  })

  mock.method(db, "none", async (sql, params) => {
    if (sql.includes("reset_code_hash = NULL")) calls.clear.push(params)
    else if (sql.includes("reset_code_hash = $2")) calls.save.push(params)
    return null
  })

  mock.method(db, "result", async (sql, params) => {
    if (sql.includes("reset_attempts = reset_attempts + 1")) {
      calls.increment.push(params)
      return { rowCount: 1 }
    }
    if (sql.includes("reset_code_hash = $3")) {
      calls.consume.push(params)
      return { rowCount: consumeRowCount }
    }
    return { rowCount: 0 }
  })

  return calls
}

test("an unknown email gets the same silence: no write, no mail", async (t) => {
  t.after(() => mock.restoreAll())
  const calls = stubResetDb({ user: null })
  const { requestPasswordResetService } = await import("../src/services/passwordResetService.js")

  let mailed = 0
  const result = await requestPasswordResetService({
    email: "ghost@example.com",
    sendCode: async () => { mailed += 1 },
  })

  assert.equal(result, undefined)
  assert.equal(calls.save.length, 0, "no reset code may be persisted for an unknown email")
  assert.equal(mailed, 0, "no mail may be sent for an unknown email")
})

test("a Google-only account with no password gets the same silence", async (t) => {
  t.after(() => mock.restoreAll())
  const calls = stubResetDb({ user: registeredUser({ password: null }) })
  const { requestPasswordResetService } = await import("../src/services/passwordResetService.js")

  let mailed = 0
  const result = await requestPasswordResetService({
    email: "sam@example.com",
    sendCode: async () => { mailed += 1 },
  })

  assert.equal(result, undefined)
  assert.equal(calls.save.length, 0)
  assert.equal(mailed, 0)
})

test("a registered account gets a hashed code stored with a ~10 minute expiry and one mail", async (t) => {
  t.after(() => mock.restoreAll())
  const calls = stubResetDb({ user: registeredUser() })
  const { requestPasswordResetService } = await import("../src/services/passwordResetService.js")

  const before = Date.now()
  const mailed = []
  const result = await requestPasswordResetService({
    email: "sam@example.com",
    sendCode: async (payload) => { mailed.push(payload) },
  })

  assert.equal(result, 42)
  assert.equal(calls.save.length, 1, "exactly one reset row may be written")
  const [userId, storedHash, expiresAt, sentAt] = calls.save[0]
  assert.equal(userId, 42)

  assert.equal(mailed.length, 1, "the mailer must be called exactly once")
  const { to, code } = mailed[0]
  assert.equal(to, "sam@example.com")
  assert.match(code, /^\d{6}$/)

  assert.notEqual(storedHash, code, "the stored value must not be the plaintext code")
  assert.equal(await bcrypt.compare(code, storedHash), true, "the stored hash must verify against the emailed code")

  const ttl = new Date(expiresAt).getTime() - before
  assert.ok(ttl > 9 * 60 * 1000 && ttl <= 10 * 60 * 1000 + 1000, `expiry should be ~10 minutes ahead, got ${ttl}ms`)
  assert.ok(Math.abs(new Date(sentAt).getTime() - before) < 5000, "sentAt should be stamped at request time")
})

test("a resend inside 60 seconds writes nothing and mails nothing", async (t) => {
  t.after(() => mock.restoreAll())
  const calls = stubResetDb({ user: registeredUser({ reset_last_sent_at: new Date() }) })
  const { requestPasswordResetService } = await import("../src/services/passwordResetService.js")

  let mailed = 0
  const result = await requestPasswordResetService({
    email: "sam@example.com",
    sendCode: async () => { mailed += 1 },
  })

  assert.equal(result, undefined)
  assert.equal(calls.save.length, 0)
  assert.equal(mailed, 0)
})

test("a wrong code consumes one attempt and throws the generic 400", async (t) => {
  t.after(() => mock.restoreAll())
  const realHash = await bcrypt.hash(REAL_CODE, 10)
  const calls = stubResetDb({
    user: registeredUser({
      reset_code_hash: realHash,
      reset_expires_at: new Date(Date.now() + 5 * 60 * 1000),
      reset_attempts: 0,
    }),
  })
  const { confirmPasswordResetService } = await import("../src/services/passwordResetService.js")

  await assert.rejects(
    confirmPasswordResetService({ email: "sam@example.com", code: WRONG_CODE, newPassword: NEW_PASSWORD }),
    (error) => error.status === 400 && error.message === GENERIC_MESSAGE
  )
  assert.equal(calls.increment.length, 1, "a wrong code must spend one attempt")
  assert.deepEqual(calls.increment[0], [42, realHash, 5])
  assert.equal(calls.consume.length, 0, "a wrong code must never consume the reset")
})

test("expired code, missing hash and wrong code are indistinguishable to the caller", async (t) => {
  t.after(() => mock.restoreAll())
  const { confirmPasswordResetService } = await import("../src/services/passwordResetService.js")

  const realHash = await bcrypt.hash(REAL_CODE, 10)
  const base = registeredUser()
  const scenarios = {
    "expired code": registeredUser({
      reset_code_hash: realHash,
      reset_expires_at: new Date(Date.now() - 1000),
    }),
    "missing hash": registeredUser({
      reset_code_hash: null,
      reset_expires_at: new Date(Date.now() + 5 * 60 * 1000),
    }),
    "wrong code": registeredUser({
      reset_code_hash: realHash,
      reset_expires_at: new Date(Date.now() + 5 * 60 * 1000),
    }),
  }

  const messages = []
  for (const [name, user] of Object.entries(scenarios)) {
    mock.restoreAll()
    stubResetDb({ user })
    const error = await confirmPasswordResetService({
      email: base.email,
      code: name === "wrong code" ? WRONG_CODE : REAL_CODE,
      newPassword: NEW_PASSWORD,
    }).then(
      () => { throw new Error("expected the confirm to reject") },
      (err) => err
    )
    assert.equal(error.status, 400, name)
    messages.push(error.message)
  }

  assert.equal(messages[0], GENERIC_MESSAGE)
  assert.ok(
    messages.every((message) => message === messages[0]),
    `failure modes must share one message, got: ${messages.join(" | ")}`
  )
})

test("an exhausted attempt budget clears the dead code and throws the generic 400", async (t) => {
  t.after(() => mock.restoreAll())
  const realHash = await bcrypt.hash(REAL_CODE, 10)
  const calls = stubResetDb({
    user: registeredUser({
      reset_code_hash: realHash,
      reset_expires_at: new Date(Date.now() + 5 * 60 * 1000),
      reset_attempts: 5,
    }),
  })
  const { confirmPasswordResetService } = await import("../src/services/passwordResetService.js")

  await assert.rejects(
    confirmPasswordResetService({ email: "sam@example.com", code: REAL_CODE, newPassword: NEW_PASSWORD }),
    (error) => error.status === 400 && error.message === GENERIC_MESSAGE
  )
  assert.equal(calls.clear.length, 1, "the exhausted code must be cleared so it cannot be replayed")
  assert.deepEqual(calls.clear[0], [42, realHash])
})

test("a correct code consumes the reset with a bcrypt hash of the new password", async (t) => {
  t.after(() => mock.restoreAll())
  const realHash = await bcrypt.hash(REAL_CODE, 10)
  const calls = stubResetDb({
    user: registeredUser({
      reset_code_hash: realHash,
      reset_expires_at: new Date(Date.now() + 5 * 60 * 1000),
      reset_attempts: 0,
    }),
    consumeRowCount: 1,
  })
  const { confirmPasswordResetService } = await import("../src/services/passwordResetService.js")

  const result = await confirmPasswordResetService({
    email: "sam@example.com",
    code: REAL_CODE,
    newPassword: NEW_PASSWORD,
  })

  assert.equal(result, 42)
  assert.equal(calls.consume.length, 1)
  const [userId, newPasswordHash, expectedHash] = calls.consume[0]
  assert.equal(userId, 42)
  assert.equal(expectedHash, realHash, "the consume must be bound to the hash that was verified")
  assert.notEqual(newPasswordHash, NEW_PASSWORD)
  assert.equal(await bcrypt.compare(NEW_PASSWORD, newPasswordHash), true)
})

test("a lost race (consume reports rowCount 0) throws the same generic 400", async (t) => {
  t.after(() => mock.restoreAll())
  const realHash = await bcrypt.hash(REAL_CODE, 10)
  stubResetDb({
    user: registeredUser({
      reset_code_hash: realHash,
      reset_expires_at: new Date(Date.now() + 5 * 60 * 1000),
      reset_attempts: 0,
    }),
    consumeRowCount: 0,
  })
  const { confirmPasswordResetService } = await import("../src/services/passwordResetService.js")

  await assert.rejects(
    confirmPasswordResetService({ email: "sam@example.com", code: REAL_CODE, newPassword: NEW_PASSWORD }),
    (error) => error.status === 400 && error.message === GENERIC_MESSAGE
  )
})

test("a mailer outage neither throws nor signals account existence", async (t) => {
  t.after(() => mock.restoreAll())
  const calls = stubResetDb({ user: registeredUser() })
  const { requestPasswordResetService } = await import("../src/services/passwordResetService.js")

  const result = await requestPasswordResetService({
    email: "sam@example.com",
    sendCode: async () => { throw new Error("provider is down") },
  })

  assert.equal(result, undefined, "a provider outage must resolve to the same silent result as an unknown email")
  assert.equal(calls.save.length, 1, "the code was already persisted before the mail attempt")
  assert.deepEqual(calls.clear[0], [42, calls.save[0][1]], "only the failed delivery's code may be cleared")
})

test("the request-reset limiter counts successful responses toward the budget", async (t) => {
  const { passwordResetRequestRateLimiter } = await import("../src/middleware/rateLimiters.js")

  const app = express()
  app.post("/reset", passwordResetRequestRateLimiter, (req, res) => {
    res.status(200).json({ success: true })
  })
  const server = app.listen(0, "127.0.0.1")
  t.after(() => new Promise((resolve) => server.close(resolve)))
  await once(server, "listening")
  const url = `http://127.0.0.1:${server.address().port}/reset`

  // Five successful responses consume the whole budget; the sixth must be rejected.
  for (let i = 0; i < 5; i++) {
    const response = await fetch(url, { method: "POST" })
    assert.equal(response.status, 200, `request ${i + 1} within budget must pass`)
    await response.json()
  }
  const blocked = await fetch(url, { method: "POST" })
  assert.equal(blocked.status, 429)
  assert.ok(Number(blocked.headers.get("retry-after")) > 0, "the 429 must carry a positive retry-after")
})

test("a refresh token minted before password_changed_at is rejected with 401", async (t) => {
  t.after(() => mock.restoreAll())
  mock.method(db, "oneOrNone", async (sql) => {
    if (sql.includes("FROM users WHERE id")) {
      return { id: 42, name: "Sam", email: "sam@example.com", password: FAKE_PASSWORD_HASH, password_changed_at: new Date() }
    }
    return null
  })
  const { refreshTokenService } = await import("../src/services/authService.js")

  const oldIat = Math.floor(Date.now() / 1000) - 3600
  const staleToken = jwt.sign(
    { userId: 42, jti: "jti-stale", iat: oldIat },
    process.env.JWT_REFRESH_SECRET,
    { expiresIn: "7d" }
  )

  await assert.rejects(
    refreshTokenService(staleToken),
    (error) => error.status === 401 && error.message === "Session ended. Please sign in again."
  )
})

test("a user without password_changed_at is not rejected by the password-change branch", async (t) => {
  t.after(() => mock.restoreAll())
  mock.method(db, "oneOrNone", async (sql) => {
    if (sql.includes("FROM users WHERE id")) {
      return { id: 42, name: "Sam", email: "sam@example.com", password: FAKE_PASSWORD_HASH, password_changed_at: null }
    }
    // Rotation claim: win the atomic insert so the flow proceeds to mint.
    if (sql.includes("INSERT INTO revoked_tokens")) return { jti: "jti-fresh" }
    return null
  })
  mock.method(db, "none", async () => null)
  const { refreshTokenService } = await import("../src/services/authService.js")

  const freshToken = jwt.sign(
    { userId: 42, jti: "jti-fresh" },
    process.env.JWT_REFRESH_SECRET,
    { expiresIn: "7d" }
  )

  // Rotation happens inside db.tx; give it a minimal in-memory claim so the
  // flow can complete without a database.
  mock.method(db, "tx", async (handler) => handler({
    oneOrNone: async (sql) => sql.includes("FROM users") ? { session_version: 0, password_changed_at: null } : (sql.includes("INSERT INTO revoked_tokens") ? { jti: "jti-fresh" } : null),
    none: async () => null,
  }))

  const result = await refreshTokenService(freshToken)
  assert.ok(result?.token && result?.refreshToken, "the session must rotate, not be rejected as ended")
})

// The mail transport used to fall back to "console" for any unrecognized value,
// which writes plaintext reset codes to the log and hides the fact that nothing
// is delivered. Startup validation must fail loudly instead.
function setMailEnv(t, overrides) {
  const keys = ["MAIL_PROVIDER", "MAIL_API_KEY", "MAIL_FROM", "NODE_ENV"]
  const saved = Object.fromEntries(keys.map((key) => [key, process.env[key]]))

  t.after(() => {
    for (const key of keys) {
      if (saved[key] === undefined) delete process.env[key]
      else process.env[key] = saved[key]
    }
  })

  for (const [key, value] of Object.entries(overrides)) {
    if (value === undefined) delete process.env[key]
    else process.env[key] = value
  }
}

test("mail config: console transport is accepted outside production", async (t) => {
  setMailEnv(t, { NODE_ENV: "development", MAIL_PROVIDER: "console" })
  const { validateMailConfig } = await import("../src/services/mailService.js")

  assert.doesNotThrow(() => validateMailConfig())
})

test("mail config: unset provider defaults to console only outside production", async (t) => {
  setMailEnv(t, { NODE_ENV: "development", MAIL_PROVIDER: undefined })
  const { validateMailConfig } = await import("../src/services/mailService.js")
  assert.doesNotThrow(() => validateMailConfig())

  setMailEnv(t, { NODE_ENV: "production", MAIL_PROVIDER: undefined })
  assert.throws(() => validateMailConfig(), /MAIL_PROVIDER must be set in production/)
})

test("mail config: console transport is rejected in production", async (t) => {
  setMailEnv(t, { NODE_ENV: "production", MAIL_PROVIDER: "console" })
  const { validateMailConfig } = await import("../src/services/mailService.js")

  assert.throws(() => validateMailConfig(), /not allowed in production/)
})

test("mail config: an unrecognized provider fails instead of silently logging codes", async (t) => {
  setMailEnv(t, { NODE_ENV: "development", MAIL_PROVIDER: "Resned" })
  const { validateMailConfig } = await import("../src/services/mailService.js")

  assert.throws(() => validateMailConfig(), /Unsupported MAIL_PROVIDER/)
})

test("mail config: http transports require a key and a verified sender", async (t) => {
  setMailEnv(t, {
    NODE_ENV: "production",
    MAIL_PROVIDER: "brevo",
    MAIL_API_KEY: undefined,
    MAIL_FROM: undefined
  })
  const { validateMailConfig } = await import("../src/services/mailService.js")
  assert.throws(() => validateMailConfig(), /requires MAIL_API_KEY and MAIL_FROM/)

  setMailEnv(t, {
    NODE_ENV: "production",
    MAIL_PROVIDER: "brevo",
    MAIL_API_KEY: rand(),
    MAIL_FROM: "no-reply@example.com"
  })
  assert.doesNotThrow(() => validateMailConfig())
})
