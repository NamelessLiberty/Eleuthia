const UPPER = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
const LOWER = "abcdefghijklmnopqrstuvwxyz"
const DIGITS = "0123456789"
const SPECIAL = "!@#$%^&*()-_=+"
const ALL_CHARS = UPPER + LOWER + DIGITS + SPECIAL
const GENERATED_PASSWORD_LENGTH = 16
const BASE64_PAD_MOD = 4

function randomIndex(max: number): number {
  const arr = new Uint32Array(1)
  crypto.getRandomValues(arr)
  return (arr[0] ?? 0) % max
}

function pickChar(pool: string): string {
  return pool[randomIndex(pool.length)] ?? pool[0] ?? "a"
}

export function generateStrongPassword(): string {
  const chars = [
    pickChar(UPPER),
    pickChar(LOWER),
    pickChar(DIGITS),
    pickChar(DIGITS),
    pickChar(SPECIAL),
  ]
  while (chars.length < GENERATED_PASSWORD_LENGTH) {
    chars.push(pickChar(ALL_CHARS))
  }
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomIndex(i + 1)
    const tmp = chars[i]!
    chars[i] = chars[j]!
    chars[j] = tmp
  }
  return chars.join("")
}

export function base64UrlToUint8Array(base64url: string): Uint8Array {
  const padded = base64url.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((BASE64_PAD_MOD - (base64url.length % BASE64_PAD_MOD)) % BASE64_PAD_MOD)
  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}

export function arrayBufferToBase64Url(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  let binary = ""
  for (const byte of bytes) {
    binary += String.fromCharCode(byte)
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
}
