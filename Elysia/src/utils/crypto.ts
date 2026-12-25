import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, pbkdf2Sync, timingSafeEqual as nodeTimingSafeEqual, randomBytes } from "node:crypto"
import { ml_kem768 } from "@noble/post-quantum/ml-kem.js"
import {
  AES_ALGORITHM,
  AES_AUTH_TAG_BYTES,
  AES_IV_BYTES,
  AES_KEY_HEX_LENGTH,
  BASE32_ALPHABET,
  BASE32_BITS_PER_CHAR,
  BASE32_MASK,
  BIT_SHIFT_8,
  BIT_SHIFT_16,
  BIT_SHIFT_24,
  BYTE_BITS,
  BYTE_MASK,
  MS_PER_SECOND,
  THREE_PARTS,
  TOKEN_RANDOM_BYTES,
  TOTP_COUNTER_BYTES,
  TOTP_DIGITS,
  TOTP_MODULUS,
  TOTP_OFFSET_MASK,
  TOTP_PERIOD_SECONDS,
  TOTP_SECRET_BYTES,
  TOTP_TRUNCATE_MASK,
  TOTP_WINDOW,
} from "../constants"
import { env } from "../env/env"

export function sha256Hex(value: string): string {
  const hasher = new Bun.CryptoHasher("sha256")
  hasher.update(value)
  return hasher.digest("hex")
}

export function generatePrefixedToken(prefix: string, byteLength: number = TOKEN_RANDOM_BYTES): string {
  const bytes = new Uint8Array(byteLength)
  crypto.getRandomValues(bytes)
  const encoded = Buffer.from(bytes).toString("base64url")
  return `${prefix}${encoded}`
}

export function generateHexId(): string {
  return crypto.randomUUID().replaceAll("-", "")
}

export function timingSafeEqual(a: string, b: string): boolean {
  const hashA = createHash("sha256").update(a, "utf8").digest()
  const hashB = createHash("sha256").update(b, "utf8").digest()
  return nodeTimingSafeEqual(hashA, hashB)
}

export async function hashPassword(password: string): Promise<string> {
  return Bun.password.hash(password, {
    algorithm: "argon2id",
  })
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return Bun.password.verify(password, hash)
}

function getEncryptionKeyBuffer(): Buffer {
  const hexKey = env.ENCRYPTION_KEY
  if (hexKey.length !== AES_KEY_HEX_LENGTH || !/^[0-9a-fA-F]+$/.test(hexKey)) {
    throw new Error("ENCRYPTION_KEY must be a 64-character hex string (32 bytes)")
  }
  return Buffer.from(hexKey, "hex")
}

export function encryptSecret(plaintext: string): string {
  const key = getEncryptionKeyBuffer()
  const iv = randomBytes(AES_IV_BYTES)
  const cipher = createCipheriv(AES_ALGORITHM, key, iv)
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()])
  const authTag = cipher.getAuthTag()
  return `${iv.toString("base64url")}.${authTag.toString("base64url")}.${encrypted.toString("base64url")}`
}

export function decryptSecret(ciphertext: string): string {
  const parts = ciphertext.split(".")
  if (parts.length !== THREE_PARTS) {
    throw new Error("Invalid encrypted secret format")
  }
  const [ivB64, tagB64, dataB64] = parts
  const key = getEncryptionKeyBuffer()
  const iv = Buffer.from(ivB64, "base64url")
  const authTag = Buffer.from(tagB64, "base64url")
  if (iv.length !== AES_IV_BYTES || authTag.length !== AES_AUTH_TAG_BYTES) {
    throw new Error("Invalid encrypted secret metadata")
  }
  const decipher = createDecipheriv(AES_ALGORITHM, key, iv)
  decipher.setAuthTag(authTag)
  const decrypted = Buffer.concat([decipher.update(Buffer.from(dataB64, "base64url")), decipher.final()])
  return decrypted.toString("utf8")
}

export function base32Encode(data: Uint8Array): string {
  let bits = 0
  let value = 0
  let output = ""
  for (const byte of data) {
    value = (value << BYTE_BITS) | byte
    bits += BYTE_BITS
    while (bits >= BASE32_BITS_PER_CHAR) {
      output += BASE32_ALPHABET[(value >>> (bits - BASE32_BITS_PER_CHAR)) & BASE32_MASK]
      bits -= BASE32_BITS_PER_CHAR
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (BASE32_BITS_PER_CHAR - bits)) & BASE32_MASK]
  }
  return output
}

export function base32Decode(input: string): Uint8Array {
  const cleaned = input.toUpperCase().replace(/=+$/, "").replace(/\s+/g, "")
  let bits = 0
  let value = 0
  const bytes: number[] = []
  for (const char of cleaned) {
    const idx = BASE32_ALPHABET.indexOf(char)
    if (idx === -1) {
      throw new Error("Invalid base32 character")
    }
    value = (value << BASE32_BITS_PER_CHAR) | idx
    bits += BASE32_BITS_PER_CHAR
    if (bits >= BYTE_BITS) {
      bytes.push((value >>> (bits - BYTE_BITS)) & BYTE_MASK)
      bits -= BYTE_BITS
    }
  }
  return new Uint8Array(bytes)
}

export function generateTotpSecret(): string {
  const bytes = new Uint8Array(TOTP_SECRET_BYTES)
  crypto.getRandomValues(bytes)
  return base32Encode(bytes)
}

function computeHotp(secretBytes: Uint8Array, counter: number): string {
  const counterBuf = Buffer.alloc(TOTP_COUNTER_BYTES)
  counterBuf.writeBigUInt64BE(BigInt(counter), 0)
  const digest = createHmac("sha1", secretBytes).update(counterBuf).digest()
  const offset = digest[digest.length - 1] & TOTP_OFFSET_MASK
  const code =
    ((digest[offset] & TOTP_TRUNCATE_MASK) << BIT_SHIFT_24) |
    ((digest[offset + 1] & BYTE_MASK) << BIT_SHIFT_16) |
    ((digest[offset + 2] & BYTE_MASK) << BIT_SHIFT_8) |
    (digest[offset + THREE_PARTS] & BYTE_MASK)
  return String(code % TOTP_MODULUS).padStart(TOTP_DIGITS, "0")
}

export function verifyTotpCode(secret: string, code: string, nowMs: number = Date.now()): boolean {
  if (!/^\d{6}$/.test(code)) return false
  const secretBytes = base32Decode(secret)
  const currentStep = Math.floor(nowMs / MS_PER_SECOND / TOTP_PERIOD_SECONDS)
  for (let delta = -TOTP_WINDOW; delta <= TOTP_WINDOW; delta++) {
    const expected = computeHotp(secretBytes, currentStep + delta)
    if (timingSafeEqual(code, expected)) {
      return true
    }
  }
  return false
}

const PQE_PBKDF2_ITERATIONS = 100_000
const PQE_SALT_BYTES = 16
const PQE_KEY_BYTES = 32
const PQE_KEY_VERSION = 1

export function generatePqeKeysFromPassword(password: string): {
  pqePublicKey: string
  pqeEncryptedPrivateKey: string
  pqeKeyVersion: number
} {
  const { publicKey, secretKey } = ml_kem768.keygen()
  const salt = randomBytes(PQE_SALT_BYTES)
  const iv = randomBytes(AES_IV_BYTES)
  const wrappingKey = pbkdf2Sync(password, salt, PQE_PBKDF2_ITERATIONS, PQE_KEY_BYTES, "sha256")
  const cipher = createCipheriv(AES_ALGORITHM, wrappingKey, iv)
  const encrypted = Buffer.concat([cipher.update(secretKey), cipher.final()])
  const authTag = cipher.getAuthTag()
  const wrapped = Buffer.concat([encrypted, authTag])

  return {
    pqePublicKey: Buffer.from(publicKey).toString("base64"),
    pqeEncryptedPrivateKey: JSON.stringify({
      version: PQE_KEY_VERSION,
      salt: salt.toString("base64"),
      iv: iv.toString("base64"),
      wrapped: wrapped.toString("base64"),
    }),
    pqeKeyVersion: PQE_KEY_VERSION,
  }
}

const PQE_SEED_BYTES = 64
const PQE_ENVELOPE_PARTS = 4

function getMasterPqeKeypair() {
  const masterKey = getEncryptionKeyBuffer()
  const seed = hkdfSync("sha512", masterKey, Buffer.from("eleuthia-pqe-salt"), Buffer.from("eleuthia-pqe-ml-kem-768"), PQE_SEED_BYTES)
  return ml_kem768.keygen(new Uint8Array(seed))
}

export function encryptPqeSecret(plaintext: string): string {
  const { publicKey } = getMasterPqeKeypair()
  const { cipherText: encapsulatedKey, sharedSecret } = ml_kem768.encapsulate(publicKey)
  const aesKey = createHash("sha256").update(sharedSecret).digest()
  const iv = randomBytes(AES_IV_BYTES)
  const cipher = createCipheriv(AES_ALGORITHM, aesKey, iv)
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()])
  const authTag = cipher.getAuthTag()
  return `pqe1.${Buffer.from(encapsulatedKey).toString("base64url")}.${iv.toString("base64url")}.${authTag.toString("base64url")}.${encrypted.toString("base64url")}`
}

export function decryptPqeSecret(ciphertext: string): string {
  if (!ciphertext.startsWith("pqe1.")) {
    return decryptSecret(ciphertext)
  }
  const rest = ciphertext.slice(5).split(".")
  if (rest.length !== PQE_ENVELOPE_PARTS) {
    throw new Error("Invalid PQE encrypted secret format")
  }
  const [encB64, ivB64, tagB64, dataB64] = rest
  const { secretKey } = getMasterPqeKeypair()
  const sharedSecret = ml_kem768.decapsulate(new Uint8Array(Buffer.from(encB64, "base64url")), secretKey)
  const aesKey = createHash("sha256").update(sharedSecret).digest()
  const iv = Buffer.from(ivB64, "base64url")
  const authTag = Buffer.from(tagB64, "base64url")
  if (iv.length !== AES_IV_BYTES || authTag.length !== AES_AUTH_TAG_BYTES) {
    throw new Error("Invalid PQE encrypted secret metadata")
  }
  const decipher = createDecipheriv(AES_ALGORITHM, aesKey, iv)
  decipher.setAuthTag(authTag)
  const decrypted = Buffer.concat([decipher.update(Buffer.from(dataB64, "base64url")), decipher.final()])
  return decrypted.toString("utf8")
}
