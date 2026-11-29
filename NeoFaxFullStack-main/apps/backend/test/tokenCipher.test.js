import assert from "node:assert/strict";
import test from "node:test";

// 32 bytes of 0x07, base64. Tests must not depend on a developer .env.
const TEST_KEY = "BwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwc=";
process.env.TOKEN_REPLAY_ENCRYPTION_KEY ||= TEST_KEY;

import {
  decryptToken,
  encryptToken,
  validateTokenReplayKey,
} from "../src/utils/tokenCipher.js";

function withEnv(name, value, run) {
  const previous = process.env[name];
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
  try {
    return run();
  } finally {
    if (previous === undefined) delete process.env[name];
    else process.env[name] = previous;
  }
}

test("encrypt/decrypt round-trips a token for its own row", () => {
  const plaintext = "header.payload.signature";
  const encrypted = encryptToken(plaintext, "jti-1");
  assert.notEqual(encrypted, plaintext);
  assert.ok(!encrypted.includes(plaintext));
  assert.equal(decryptToken(encrypted, "jti-1"), plaintext);
});

test("each encryption uses a fresh IV, so identical tokens are not correlated", () => {
  const first = encryptToken("same-token", "jti-1");
  const second = encryptToken("same-token", "jti-1");
  assert.notEqual(first, second);
  assert.equal(decryptToken(first, "jti-1"), "same-token");
  assert.equal(decryptToken(second, "jti-1"), "same-token");
});

test("a ciphertext moved to another row fails authentication", () => {
  const encrypted = encryptToken("row-one-token", "jti-1");
  assert.throws(() => decryptToken(encrypted, "jti-2"));
});

test("tampered ciphertext is rejected instead of being replayed", () => {
  const parts = encryptToken("tamper-me", "jti-1").split(".");
  const last = parts[3].slice(-1);
  parts[3] = parts[3].slice(0, -1) + (last === "A" ? "B" : "A");
  assert.throws(() => decryptToken(parts.join("."), "jti-1"));
});

test("malformed payloads are rejected", () => {
  for (const payload of ["", "plain-token", "v2.a.b.c", "v1.a.b", "v1.!!!!.!!!!.!!!!"]) {
    assert.throws(() => decryptToken(payload, "jti-1"));
  }
});

test("the key must be present, 32 bytes and distinct from the JWT secrets", () => {
  withEnv("TOKEN_REPLAY_ENCRYPTION_KEY", undefined, () => {
    assert.throws(() => validateTokenReplayKey(), /must be set/);
  });

  withEnv("TOKEN_REPLAY_ENCRYPTION_KEY", "dG9vLXNob3J0", () => {
    assert.throws(() => validateTokenReplayKey(), /32 bytes/);
  });

  withEnv("JWT_SECRET", TEST_KEY, () => {
    withEnv("TOKEN_REPLAY_ENCRYPTION_KEY", TEST_KEY, () => {
      assert.throws(() => validateTokenReplayKey(), /different from the JWT secrets/);
    });
  });

  withEnv("TOKEN_REPLAY_ENCRYPTION_KEY", TEST_KEY, () => {
    assert.doesNotThrow(() => validateTokenReplayKey());
  });
});
