"use client"

import { ml_kem768 } from "@noble/post-quantum/ml-kem.js"

const PBKDF2_ITERATIONS = 100_000
const SALT_BYTES = 16
const IV_BYTES = 12
const KEY_VERSION = 1
const IDB_NAME = "eleuthia_device_pin_db"
const IDB_STORE = "pin_unlock"
const IDB_VERSION = 1

function toBase64(bytes: Uint8Array): string {
  let binary = ""
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!)
  }
  return btoa(binary)
}

function fromBase64(b64: string): Uint8Array {
  const binary = atob(b64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  return copy.buffer
}

async function deriveAesKeyFromPassphrase(passphrase: string, salt: Uint8Array): Promise<CryptoKey> {
  const encoder = new TextEncoder()
  const baseKey = await crypto.subtle.importKey("raw", encoder.encode(passphrase), "PBKDF2", false, ["deriveKey"])
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: toArrayBuffer(salt), iterations: PBKDF2_ITERATIONS, hash: "SHA-256" },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  )
}

export async function unwrapPqePrivateKey(pqeEncryptedPrivateKey: string, passphrase: string): Promise<Uint8Array> {
  const parsed = JSON.parse(pqeEncryptedPrivateKey) as {
    salt: string
    iv: string
    wrapped: string
  }
  const salt = fromBase64(parsed.salt)
  const iv = fromBase64(parsed.iv)
  const wrapped = fromBase64(parsed.wrapped)
  const wrappingKey = await deriveAesKeyFromPassphrase(passphrase, salt)
  const decrypted = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: toArrayBuffer(iv) },
    wrappingKey,
    toArrayBuffer(wrapped)
  )
  return new Uint8Array(decrypted)
}

export interface DevicePinRecord {
  userId: string
  version: number
  salt: string
  iv: string
  ciphertext: string
  updatedAt: number
}

function openPinDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || !window.indexedDB) {
      reject(new Error("IndexedDB is not available"))
      return
    }
    const req = indexedDB.open(IDB_NAME, IDB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE, { keyPath: "userId" })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error("Failed to open IndexedDB"))
  })
}

export async function saveDevicePinRecord(userId: string, secretKey: Uint8Array, pin: string): Promise<void> {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES))
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES))
  const key = await deriveAesKeyFromPassphrase(pin, salt)
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv: toArrayBuffer(iv) }, key, toArrayBuffer(secretKey))
  )
  const record: DevicePinRecord = {
    userId,
    version: KEY_VERSION,
    salt: toBase64(salt),
    iv: toBase64(iv),
    ciphertext: toBase64(ciphertext),
    updatedAt: Date.now(),
  }
  const db = await openPinDb()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, "readwrite")
    const req = tx.objectStore(IDB_STORE).put(record)
    req.onsuccess = () => resolve()
    req.onerror = () => reject(req.error ?? new Error("Failed to save PIN record"))
  })
}

export async function getDevicePinRecord(userId: string): Promise<DevicePinRecord | null> {
  try {
    const db = await openPinDb()
    return await new Promise<DevicePinRecord | null>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, "readonly")
      const req = tx.objectStore(IDB_STORE).get(userId)
      req.onsuccess = () => resolve((req.result as DevicePinRecord | undefined) ?? null)
      req.onerror = () => reject(req.error ?? new Error("Failed to read PIN record"))
    })
  } catch {
    return null
  }
}

export async function unlockWithDevicePin(userId: string, pin: string): Promise<Uint8Array> {
  const record = await getDevicePinRecord(userId)
  if (!record) throw new Error("No PIN configured on this device")
  const salt = fromBase64(record.salt)
  const iv = fromBase64(record.iv)
  const ciphertext = fromBase64(record.ciphertext)
  const key = await deriveAesKeyFromPassphrase(pin, salt)
  const decrypted = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: toArrayBuffer(iv) },
    key,
    toArrayBuffer(ciphertext)
  )
  return new Uint8Array(decrypted)
}

export async function deleteDevicePinRecord(userId: string): Promise<void> {
  const db = await openPinDb()
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, "readwrite")
    const req = tx.objectStore(IDB_STORE).delete(userId)
    req.onsuccess = () => resolve()
    req.onerror = () => reject(req.error ?? new Error("Failed to delete PIN record"))
  })
}

export { ml_kem768 }
