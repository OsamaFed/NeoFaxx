import assert from "node:assert/strict"
import test from "node:test"
import { parseTrustProxy } from "../src/config/trustProxy.js"

test("TRUST_PROXY defaults to one hop and accepts explicit safe modes", () => {
  assert.equal(parseTrustProxy(undefined), 1)
  assert.equal(parseTrustProxy("false"), false)
  assert.equal(parseTrustProxy("0"), 0)
  assert.equal(parseTrustProxy("2"), 2)
})

test("TRUST_PROXY rejects ambiguous, unsafe, or invalid values", () => {
  for (const value of ["true", "1.5", "-1", "01", "1foo", "9007199254740992", "Infinity", " 1", "1 "]) {
    assert.throws(() => parseTrustProxy(value), /TRUST_PROXY/)
  }
})
