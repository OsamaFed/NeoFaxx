import { createCipheriv, createDecipheriv, randomBytes } from "crypto"

// Replay rows contain bearer credentials: authenticated encryption protects database dumps
// and rejects tampering. Keep the key outside the database and separate from JWT secrets.
const ENV_NAME = "TOKEN_REPLAY_ENCRYPTION_KEY"
const ALGORITHM = "aes-256-gcm"
const VERSION = "v1"
const KEY_BYTES = 32
const IV_BYTES = 12
const TAG_BYTES = 16

function encryptionKey() {
  const encoded = process.env[ENV_NAME]
  if (!encoded) {
    throw new Error(`${ENV_NAME} must be set to a base64-encoded ${KEY_BYTES}-byte key`)
  }
  if (encoded === process.env.JWT_SECRET || encoded === process.env.JWT_REFRESH_SECRET) {
    throw new Error(`${ENV_NAME} must be different from the JWT secrets`)
  }
  // Buffer.from is lenient about padding; validate the decoded key length.
  const key = Buffer.from(encoded, "base64")
  if (key.length !== KEY_BYTES) {
    throw new Error(`${ENV_NAME} must decode to exactly ${KEY_BYTES} bytes`)
  }
  return key
}

// Called once at startup so a missing or malformed key fails the process
// instead of surfacing as a 500 on the first refresh.
export function validateTokenReplayKey() {
  encryptionKey()
}

// `context` is the row's jti. Binding it as additional authenticated data means
// a ciphertext copied into another row's columns fails authentication.
export function encryptToken(plaintext, context = "") {
  if (typeof plaintext !== "string" || plaintext.length === 0) {
    throw new Error("token to encrypt must be a non-empty string")
  }
  const iv = randomBytes(IV_BYTES)
  const cipher = createCipheriv(ALGORITHM, encryptionKey(), iv, { authTagLength: TAG_BYTES })
  cipher.setAAD(Buffer.from(context, "utf8"))
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()])
  const tag = cipher.getAuthTag()
  return [VERSION, iv.toString("base64url"), tag.toString("base64url"), ciphertext.toString("base64url")].join(".")
}

export function decryptToken(payload, context = "") {
  if (typeof payload !== "string") {
    throw new Error("encrypted token must be a string")
  }
  const parts = payload.split(".")
  if (parts.length !== 4 || parts[0] !== VERSION) {
    throw new Error("unsupported encrypted token format")
  }

  const iv = Buffer.from(parts[1], "base64url")
  const tag = Buffer.from(parts[2], "base64url")
  const ciphertext = Buffer.from(parts[3], "base64url")
  if (iv.length !== IV_BYTES || tag.length !== TAG_BYTES) {
    throw new Error("invalid encrypted token header")
  }

  const decipher = createDecipheriv(ALGORITHM, encryptionKey(), iv, { authTagLength: TAG_BYTES })
  decipher.setAAD(Buffer.from(context, "utf8"))
  decipher.setAuthTag(tag)
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8")
}
