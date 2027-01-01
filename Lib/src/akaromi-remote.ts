"use client"

import { argon2id } from "@noble/hashes/argon2.js"
import { hkdf } from "@noble/hashes/hkdf.js"
import { sha256 } from "@noble/hashes/sha2.js"
import { fetchWithAuthRefresh } from "./auth-fetch"

const AKAROMI_HEADERS = { "x-target-app": "akaromi" }
const PIN_STORAGE_PREFIX = "akaromi.pin.v1."
const PRIV_STORAGE_PREFIX = "akaromi.priv."
const PIN_PBKDF2_ITERATIONS = 600_000
const PIN_MAX_ATTEMPTS = 5
const EXPORT_FORMAT_UNENCRYPTED = "akaromi-export-v2"
const EXPORT_FORMAT_ENCRYPTED = "akaromi-encrypted-export-v2"

export type RemoteKdfType = "argon2id" | "pbkdf2-sha256"
export type RemoteVaultRole = "owner" | "admin" | "editor" | "viewer"

export interface RemoteKdfParams {
  kdfType: RemoteKdfType
  kdfIterations: number
  kdfMemoryMb: number | null
  kdfParallelism: number | null
  kdfSalt: string
}

interface StretchedKey {
  encKey: Uint8Array
  macKey: Uint8Array
  raw: Uint8Array
}

interface EncAad {
  vaultId?: string
  recordType?: "account" | "vault" | "folder" | "cipher" | "itemKey"
  recordId?: string
  keyVersion?: number
}

export interface RemoteAccountStatus {
  initialized: boolean
  kdfParams: RemoteKdfParams | null
  keyVersion: number | null
  publicKey: string | null
  personalVaultId: string | null
  rotatedAt: string | null
}

export interface RemoteSettings {
  autoLockMinutes: number
  lockOnHidden: boolean
  defaultVaultId: string | null
}

export interface RemoteVaultMember {
  id: string
  userId: string
  username: string
  displayName: string | null
  avatarUrl: string | null
  role: RemoteVaultRole
  status: string
  publicKey: string | null
  customMessage: string | null
}

export interface RemoteVault {
  id: string
  ownerId: string
  isPersonal: boolean
  meta: { name: string; description?: string; color?: string; icon?: string }
  keyVersion: number
  role: RemoteVaultRole
  vaultKey: StretchedKey
  members: RemoteVaultMember[]
}

export interface RemoteFolder {
  id: string
  vaultId: string
  parentId: string | null
  name: string
  sortOrder: number
  keyVersion: number
}

export interface RemoteCipher {
  id: string
  vaultId: string
  folderId: string | null
  type: "LOGIN" | "NOTE" | "CARD" | "KEY" | "IDENTITY"
  title: string
  data: Record<string, unknown>
  favorite: boolean
  pinned: boolean
  keyVersion: number
  wrappedItemKey: string
  encryptedPayload: string
  deletedAt: string | null
}

// ---------------------------------------------------------------------------
// Base64 / UTF-8 / Crypto primitives (exact Akaromi wire format)
// ---------------------------------------------------------------------------

function utf8ToBytes(str: string): Uint8Array {
  return new TextEncoder().encode(str)
}
function bytesToUtf8(bytes: Uint8Array): string {
  return new TextDecoder().decode(bytes)
}
function toAB(bytes: Uint8Array): ArrayBuffer {
  const copy = new ArrayBuffer(bytes.byteLength)
  new Uint8Array(copy).set(bytes)
  return copy
}
function bytesToBase64(bytes: Uint8Array): string {
  let bin = ""
  for (let i = 0; i < bytes.byteLength; i++) bin += String.fromCharCode(bytes[i]!)
  return btoa(bin)
}
function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64.replace(/\s+/g, ""))
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}
function concatBytes(...chunks: Uint8Array[]): Uint8Array {
  const len = chunks.reduce((s, c) => s + c.byteLength, 0)
  const out = new Uint8Array(len)
  let offset = 0
  for (const c of chunks) {
    out.set(c, offset)
    offset += c.byteLength
  }
  return out
}
function randomBytes(len: number): Uint8Array {
  const out = new Uint8Array(len)
  crypto.getRandomValues(out)
  return out
}
function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.byteLength !== b.byteLength) return false
  let diff = 0
  for (let i = 0; i < a.byteLength; i++) diff |= a[i]! ^ b[i]!
  return diff === 0
}

export function formatAkaromiFingerprint(publicKeySpkiB64: string): string {
  try {
    const hash = sha256(base64ToBytes(publicKeySpkiB64))
    let hex = ""
    for (let i = 0; i < Math.min(16, hash.byteLength); i++) {
      hex += hash[i]!.toString(16).padStart(2, "0").toUpperCase()
    }
    return hex.match(/.{1,4}/g)?.join(" ") ?? hex
  } catch {
    return "INVALID"
  }
}

function defaultKdfParams(type: RemoteKdfType): RemoteKdfParams {
  const kdfSalt = bytesToBase64(randomBytes(32))
  if (type === "pbkdf2-sha256") {
    return { kdfType: "pbkdf2-sha256", kdfIterations: 600_000, kdfMemoryMb: null, kdfParallelism: null, kdfSalt }
  }
  return { kdfType: "argon2id", kdfIterations: 3, kdfMemoryMb: 64, kdfParallelism: 4, kdfSalt }
}

async function deriveMasterKey(password: string, params: RemoteKdfParams): Promise<Uint8Array> {
  const pwBytes = utf8ToBytes(password)
  const saltBytes = base64ToBytes(params.kdfSalt)
  if (params.kdfType === "argon2id") {
    const pre = sha256(saltBytes)
    return new Uint8Array(
      argon2id(pwBytes, pre, {
        t: params.kdfIterations,
        m: (params.kdfMemoryMb ?? 64) * 1024,
        p: params.kdfParallelism ?? 4,
        dkLen: 32,
      }),
    )
  }
  const km = await crypto.subtle.importKey("raw", toAB(pwBytes), "PBKDF2", false, ["deriveBits"])
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: toAB(saltBytes), iterations: Math.max(600_000, params.kdfIterations), hash: "SHA-256" },
    km,
    256,
  )
  return new Uint8Array(bits)
}

function stretchKey(masterKey: Uint8Array): StretchedKey {
  const encKey = new Uint8Array(hkdf(sha256, masterKey, undefined, utf8ToBytes("enc"), 32))
  const macKey = new Uint8Array(hkdf(sha256, masterKey, undefined, utf8ToBytes("mac"), 32))
  return { encKey, macKey, raw: concatBytes(encKey, macKey) }
}

function splitKey64(raw: Uint8Array): StretchedKey {
  return { encKey: raw.subarray(0, 32), macKey: raw.subarray(32, 64), raw }
}

function genKey64(): StretchedKey {
  return splitKey64(randomBytes(64))
}

async function deriveAuthHash(masterKey: Uint8Array, password: string): Promise<string> {
  const km = await crypto.subtle.importKey("raw", toAB(masterKey), "PBKDF2", false, ["deriveBits"])
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: toAB(utf8ToBytes(password)), iterations: 1, hash: "SHA-256" },
    km,
    256,
  )
  return bytesToBase64(new Uint8Array(bits))
}

function serializeAad(ctx?: EncAad): Uint8Array {
  if (!ctx) return new Uint8Array(0)
  return utf8ToBytes(
    JSON.stringify({
      v: 1,
      vaultId: ctx.vaultId ?? null,
      recordType: ctx.recordType ?? null,
      recordId: ctx.recordId ?? null,
      keyVersion: ctx.keyVersion ?? null,
    }),
  )
}

async function encType2(plaintext: Uint8Array, key: StretchedKey, aad?: EncAad): Promise<string> {
  const iv = randomBytes(16)
  const aes = await crypto.subtle.importKey("raw", toAB(key.encKey), { name: "AES-CBC" }, false, ["encrypt"])
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-CBC", iv: toAB(iv) }, aes, toAB(plaintext)))
  const aadB = serializeAad(aad)
  const hm = await crypto.subtle.importKey("raw", toAB(key.macKey), { name: "HMAC", hash: "SHA-256" }, false, ["sign"])
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", hm, toAB(aadB.byteLength > 0 ? concatBytes(iv, ct, aadB) : concatBytes(iv, ct))))
  return `2.${bytesToBase64(iv)}|${bytesToBase64(ct)}|${bytesToBase64(mac)}`
}

async function decType2(enc: string, key: StretchedKey, aad?: EncAad): Promise<Uint8Array> {
  if (!enc.startsWith("2.")) throw new Error("Invalid Type 2 envelope")
  const [ivB, ctB, macB] = enc.slice(2).split("|")
  if (!ivB || !ctB || !macB) throw new Error("Malformed Type 2 envelope")
  const iv = base64ToBytes(ivB)
  const ct = base64ToBytes(ctB)
  const expMac = base64ToBytes(macB)
  const aadB = serializeAad(aad)
  const hm = await crypto.subtle.importKey("raw", toAB(key.macKey), { name: "HMAC", hash: "SHA-256" }, false, ["sign"])
  const gotMac = new Uint8Array(await crypto.subtle.sign("HMAC", hm, toAB(aadB.byteLength > 0 ? concatBytes(iv, ct, aadB) : concatBytes(iv, ct))))
  if (!constantTimeEqual(expMac, gotMac)) throw new Error("Decryption failed (wrong password or tampered data)")
  const aes = await crypto.subtle.importKey("raw", toAB(key.encKey), { name: "AES-CBC" }, false, ["decrypt"])
  return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-CBC", iv: toAB(iv) }, aes, toAB(ct)))
}

async function encType4(plaintext: Uint8Array, spkiB64: string): Promise<string> {
  const pub = await crypto.subtle.importKey("spki", toAB(base64ToBytes(spkiB64)), { name: "RSA-OAEP", hash: "SHA-256" }, false, ["encrypt"])
  return `4.${bytesToBase64(new Uint8Array(await crypto.subtle.encrypt({ name: "RSA-OAEP" }, pub, toAB(plaintext))))}`
}

async function decType4(enc: string, pkcs8: Uint8Array): Promise<Uint8Array> {
  const priv = await crypto.subtle.importKey("pkcs8", toAB(pkcs8), { name: "RSA-OAEP", hash: "SHA-256" }, false, ["decrypt"])
  return new Uint8Array(await crypto.subtle.decrypt({ name: "RSA-OAEP" }, priv, toAB(base64ToBytes(enc.slice(2)))))
}

async function genRsa2048(): Promise<{ publicKeySpki: string; privateKeyPkcs8: Uint8Array }> {
  const kp = await crypto.subtle.generateKey(
    { name: "RSA-OAEP", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    true,
    ["encrypt", "decrypt"],
  )
  return {
    publicKeySpki: bytesToBase64(new Uint8Array(await crypto.subtle.exportKey("spki", kp.publicKey))),
    privateKeyPkcs8: new Uint8Array(await crypto.subtle.exportKey("pkcs8", kp.privateKey)),
  }
}

async function akaromiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {
    ...AKAROMI_HEADERS,
    ...(init?.body ? { "content-type": "application/json" } : {}),
    ...(init?.headers as Record<string, string> | undefined),
  }
  const res = await fetchWithAuthRefresh(`/elysia${path}`, {
    ...init,
    headers,
    credentials: "include",
  })
  const text = await res.text()
  const json = text ? (JSON.parse(text) as Record<string, unknown>) : {}
  if (!res.ok) {
    throw new Error(typeof json.error === "string" ? json.error : `Request failed (${res.status})`)
  }
  return json as T
}

// ---------------------------------------------------------------------------
// PIN local storage helpers (shared keys with Akaromi/Lib)
// ---------------------------------------------------------------------------

interface PinEnv {
  salt: string
  wrappedUserSymmetricKey: string
  failedAttempts: number
  persisted: boolean
}

const memPinMap = new Map<string, PinEnv>()

async function derivePinKey(pin: string, saltB64: string): Promise<StretchedKey> {
  const km = await crypto.subtle.importKey("raw", toAB(utf8ToBytes(pin)), "PBKDF2", false, ["deriveBits"])
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: toAB(base64ToBytes(saltB64)), iterations: PIN_PBKDF2_ITERATIONS, hash: "SHA-256" },
    km,
    256,
  )
  return stretchKey(new Uint8Array(bits))
}

function getPinEnv(userId: string): PinEnv | null {
  const m = memPinMap.get(userId)
  if (m) return m
  if (typeof window === "undefined") return null
  try {
    const raw = window.localStorage.getItem(`${PIN_STORAGE_PREFIX}${userId}`)
    if (!raw) return null
    const parsed = JSON.parse(raw) as PinEnv
    return parsed?.salt && parsed?.wrappedUserSymmetricKey ? parsed : null
  } catch {
    return null
  }
}

// ---------------------------------------------------------------------------
// Shared cross-tab singleton store for Akaromi settings outside Akaromi
// ---------------------------------------------------------------------------

export interface RemoteAkaromiSnapshot {
  unlocked: boolean
  userId: string | null
  busy: boolean
  error: string | null
  account: RemoteAccountStatus | null
  settings: RemoteSettings
  vaults: RemoteVault[]
  folders: RemoteFolder[]
  ciphers: RemoteCipher[]
  pinEnabled: boolean
}

interface InternalKeys {
  usk: StretchedKey
  privPkcs8: Uint8Array
  pubSpki: string
  keyVersion: number
}

let state: RemoteAkaromiSnapshot = {
  unlocked: false,
  userId: null,
  busy: false,
  error: null,
  account: null,
  settings: { autoLockMinutes: 15, lockOnHidden: false, defaultVaultId: null },
  vaults: [],
  folders: [],
  ciphers: [],
  pinEnabled: false,
}

let keys: InternalKeys | null = null
const listeners = new Set<() => void>()

function emit(patch: Partial<RemoteAkaromiSnapshot>) {
  state = { ...state, ...patch }
  for (const fn of listeners) fn()
}

export function subscribeRemoteAkaromi(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function getRemoteAkaromiSnapshot(): RemoteAkaromiSnapshot {
  return state
}

export async function remoteLoadMeta(userId: string | null): Promise<void> {
  const pinEnabled = userId ? getPinEnv(userId) !== null : false
  if (userId && state.userId !== userId) {
    keys = null
    emit({ unlocked: false, userId, vaults: [], folders: [], ciphers: [], pinEnabled })
  } else {
    emit({ userId, pinEnabled })
  }
  try {
    const [statusRes, settingsRes] = await Promise.all([
      akaromiFetch<RemoteAccountStatus>("/account/status"),
      akaromiFetch<{ settings?: RemoteSettings }>("/settings").catch(() => ({ settings: undefined })),
    ])
    emit({
      account: statusRes,
      settings: settingsRes.settings ?? state.settings,
      error: null,
    })
  } catch (err) {
    emit({ error: err instanceof Error ? err.message : "Could not reach Akaromi" })
  }
}

async function loadVaultData(bundle: InternalKeys): Promise<void> {
  const [vRes, fRes, cRes] = await Promise.all([
    akaromiFetch<{
      vaults: Array<{
        id: string
        ownerId: string
        isPersonal: boolean
        encryptedMeta: string
        keyVersion: number
        role: RemoteVaultRole
        wrappedVaultKey: string | null
        memberKeyVersion: number | null
        members: RemoteVaultMember[]
      }>
    }>("/vaults"),
    akaromiFetch<{
      folders: Array<{ id: string; vaultId: string; parentId: string | null; encryptedName: string; sortOrder: number; keyVersion: number }>
    }>("/folders"),
    akaromiFetch<{
      ciphers: Array<{
        id: string
        vaultId: string
        folderId: string | null
        type: RemoteCipher["type"]
        wrappedItemKey: string
        encryptedPayload: string
        favorite: boolean
        pinned: boolean
        keyVersion: number
        deletedAt: string | null
      }>
    }>("/ciphers?includeTrash=true"),
  ])

  const vaults: RemoteVault[] = []
  const keyMap = new Map<string, StretchedKey>()
  for (const rv of vRes.vaults) {
    if (!rv.wrappedVaultKey) continue
    try {
      const rawKey = rv.wrappedVaultKey.startsWith("4.")
        ? await decType4(rv.wrappedVaultKey, bundle.privPkcs8)
        : await decType2(rv.wrappedVaultKey, bundle.usk, { recordType: "vault", keyVersion: rv.memberKeyVersion ?? rv.keyVersion })
      const vk = splitKey64(rawKey)
      keyMap.set(rv.id, vk)
      const metaRaw = await decType2(rv.encryptedMeta, vk, { recordType: "vault", keyVersion: rv.keyVersion })
      const meta = JSON.parse(bytesToUtf8(metaRaw)) as RemoteVault["meta"]
      vaults.push({ id: rv.id, ownerId: rv.ownerId, isPersonal: rv.isPersonal, meta, keyVersion: rv.keyVersion, role: rv.role, vaultKey: vk, members: rv.members ?? [] })
    } catch {
      // skip unreadable vault
    }
  }

  const folders: RemoteFolder[] = []
  for (const rf of fRes.folders) {
    const vk = keyMap.get(rf.vaultId)
    if (!vk) continue
    try {
      const name = bytesToUtf8(await decType2(rf.encryptedName, vk, { recordType: "folder", keyVersion: rf.keyVersion }))
      folders.push({ id: rf.id, vaultId: rf.vaultId, parentId: rf.parentId, name, sortOrder: rf.sortOrder, keyVersion: rf.keyVersion })
    } catch {
      // skip unreadable folder
    }
  }

  const ciphers: RemoteCipher[] = []
  for (const rc of cRes.ciphers) {
    const vk = keyMap.get(rc.vaultId)
    if (!vk) continue
    try {
      const rawItemKey = await decType2(rc.wrappedItemKey, vk, { recordType: "itemKey", keyVersion: rc.keyVersion })
      const itemKey = splitKey64(rawItemKey)
      const payload = JSON.parse(bytesToUtf8(await decType2(rc.encryptedPayload, itemKey, { recordType: "cipher", keyVersion: rc.keyVersion }))) as { title?: string; data?: Record<string, unknown> }
      ciphers.push({
        id: rc.id,
        vaultId: rc.vaultId,
        folderId: rc.folderId,
        type: rc.type,
        title: payload.title ?? "Untitled",
        data: payload.data ?? {},
        favorite: rc.favorite,
        pinned: rc.pinned,
        keyVersion: rc.keyVersion,
        wrappedItemKey: rc.wrappedItemKey,
        encryptedPayload: rc.encryptedPayload,
        deletedAt: rc.deletedAt,
      })
    } catch {
      // skip unreadable cipher
    }
  }

  emit({ vaults, folders, ciphers, unlocked: true })
}

export async function remoteUnlockWithPassword(password: string): Promise<void> {
  if (!state.account?.kdfParams) throw new Error("Akaromi account is not initialized")
  emit({ busy: true, error: null })
  try {
    const mk = await deriveMasterKey(password, state.account.kdfParams)
    const stretched = stretchKey(mk)
    const clientAuthHash = await deriveAuthHash(mk, password)
    const res = await akaromiFetch<{
      keyVersion: number
      publicKey: string
      protectedSymmetricKey: string
      protectedPrivateKey: string
    }>("/account/verify", {
      method: "POST",
      body: JSON.stringify({ clientAuthHash }),
    })
    const usk = splitKey64(await decType2(res.protectedSymmetricKey, stretched, { recordType: "account", keyVersion: res.keyVersion }))
    const privPkcs8 = await decType2(res.protectedPrivateKey, usk, { recordType: "account", keyVersion: res.keyVersion })
    if (state.userId && typeof window !== "undefined") {
      try {
        window.sessionStorage.setItem(`${PRIV_STORAGE_PREFIX}${state.userId}`, res.protectedPrivateKey)
      } catch {
        // ignore
      }
    }
    keys = { usk, privPkcs8, pubSpki: res.publicKey, keyVersion: res.keyVersion }
    await loadVaultData(keys)
  } finally {
    emit({ busy: false })
  }
}

export async function remoteUnlockWithPin(pin: string): Promise<{ ok: boolean; wiped: boolean; remainingAttempts: number }> {
  const uid = state.userId
  if (!uid || !state.account?.publicKey || !state.account.keyVersion) {
    return { ok: false, wiped: false, remainingAttempts: 0 }
  }
  const env = getPinEnv(uid)
  if (!env) return { ok: false, wiped: true, remainingAttempts: 0 }
  emit({ busy: true, error: null })
  try {
    const pk = await derivePinKey(pin, env.salt)
    const usk = splitKey64(await decType2(env.wrappedUserSymmetricKey, pk, { recordType: "account" }))
    const cachedPriv =
      typeof window !== "undefined"
        ? window.sessionStorage.getItem(`${PRIV_STORAGE_PREFIX}${uid}`) ?? window.localStorage.getItem(`${PRIV_STORAGE_PREFIX}${uid}`)
        : null
    if (!cachedPriv) {
      throw new Error("Master Password required after reload")
    }
    const privPkcs8 = await decType2(cachedPriv, usk, { recordType: "account", keyVersion: state.account.keyVersion })
    const resetEnv: PinEnv = { ...env, failedAttempts: 0 }
    memPinMap.set(uid, resetEnv)
    if (resetEnv.persisted && typeof window !== "undefined") {
      window.localStorage.setItem(`${PIN_STORAGE_PREFIX}${uid}`, JSON.stringify(resetEnv))
    }
    keys = { usk, privPkcs8, pubSpki: state.account.publicKey, keyVersion: state.account.keyVersion }
    await loadVaultData(keys)
    return { ok: true, wiped: false, remainingAttempts: PIN_MAX_ATTEMPTS }
  } catch {
    const failed = env.failedAttempts + 1
    if (failed >= PIN_MAX_ATTEMPTS) {
      memPinMap.delete(uid)
      if (typeof window !== "undefined") window.localStorage.removeItem(`${PIN_STORAGE_PREFIX}${uid}`)
      emit({ pinEnabled: false })
      return { ok: false, wiped: true, remainingAttempts: 0 }
    }
    const updated: PinEnv = { ...env, failedAttempts: failed }
    memPinMap.set(uid, updated)
    if (updated.persisted && typeof window !== "undefined") {
      window.localStorage.setItem(`${PIN_STORAGE_PREFIX}${uid}`, JSON.stringify(updated))
    }
    return { ok: false, wiped: false, remainingAttempts: PIN_MAX_ATTEMPTS - failed }
  } finally {
    emit({ busy: false })
  }
}

export function remoteLock(): void {
  if (keys) {
    keys.usk.raw.fill(0)
    keys.privPkcs8.fill(0)
    keys = null
  }
  emit({ unlocked: false, vaults: [], folders: [], ciphers: [] })
}

export async function remoteEnablePin(pin: string, persist: boolean): Promise<void> {
  if (!keys || !state.userId) throw new Error("Unlock vault first")
  if (pin.trim().length < 4) throw new Error("PIN must be at least 4 characters")
  const salt = bytesToBase64(randomBytes(32))
  const pk = await derivePinKey(pin, salt)
  const wrappedUserSymmetricKey = await encType2(keys.usk.raw, pk, { recordType: "account" })
  const env: PinEnv = { salt, wrappedUserSymmetricKey, failedAttempts: 0, persisted: persist }
  memPinMap.set(state.userId, env)
  if (typeof window !== "undefined") {
    if (persist) window.localStorage.setItem(`${PIN_STORAGE_PREFIX}${state.userId}`, JSON.stringify(env))
    else window.localStorage.removeItem(`${PIN_STORAGE_PREFIX}${state.userId}`)
  }
  emit({ pinEnabled: true })
}

export function remoteDisablePin(): void {
  if (!state.userId) return
  memPinMap.delete(state.userId)
  if (typeof window !== "undefined") window.localStorage.removeItem(`${PIN_STORAGE_PREFIX}${state.userId}`)
  emit({ pinEnabled: false })
}

export async function remoteUpdateSettings(patch: Partial<RemoteSettings>): Promise<void> {
  const res = await akaromiFetch<{ settings?: RemoteSettings }>("/settings", {
    method: "PUT",
    body: JSON.stringify(patch),
  })
  if (res.settings) emit({ settings: res.settings })
}

export async function remoteCreateVault(name: string, description?: string): Promise<RemoteVault> {
  if (!keys) throw new Error("Unlock vault first")
  const vk = genKey64()
  const meta = { name, ...(description ? { description } : {}) }
  const encryptedMeta = await encType2(utf8ToBytes(JSON.stringify(meta)), vk, { recordType: "vault", keyVersion: 1 })
  const wrappedVaultKey = await encType2(vk.raw, keys.usk, { recordType: "vault", keyVersion: 1 })
  const res = await akaromiFetch<{ vault: { id: string } }>("/vaults", {
    method: "POST",
    body: JSON.stringify({ encryptedMeta, wrappedVaultKey }),
  })
  await loadVaultData(keys)
  const created = state.vaults.find((v) => v.id === res.vault.id)
  if (!created) throw new Error("Vault created but failed to reload")
  return created
}

export async function remoteUpdateVaultMeta(vaultId: string, name: string, description?: string): Promise<void> {
  if (!keys) throw new Error("Unlock vault first")
  const v = state.vaults.find((x) => x.id === vaultId)
  if (!v) return
  const meta = { ...v.meta, name, description: description || undefined }
  const encryptedMeta = await encType2(utf8ToBytes(JSON.stringify(meta)), v.vaultKey, { recordType: "vault", keyVersion: v.keyVersion })
  await akaromiFetch(`/vaults/${encodeURIComponent(vaultId)}`, { method: "PATCH", body: JSON.stringify({ encryptedMeta }) })
  await loadVaultData(keys)
}

export async function remoteDeleteVault(vaultId: string): Promise<void> {
  if (!keys) throw new Error("Unlock vault first")
  await akaromiFetch(`/vaults/${encodeURIComponent(vaultId)}`, { method: "DELETE" })
  await loadVaultData(keys)
}

export async function remoteCreateFolder(vaultId: string, name: string, parentId: string | null): Promise<void> {
  if (!keys) throw new Error("Unlock vault first")
  const v = state.vaults.find((x) => x.id === vaultId)
  if (!v) return
  const encryptedName = await encType2(utf8ToBytes(name), v.vaultKey, { recordType: "folder", keyVersion: v.keyVersion })
  await akaromiFetch("/folders", { method: "POST", body: JSON.stringify({ vaultId, parentId, encryptedName }) })
  await loadVaultData(keys)
}

export async function remoteDeleteFolder(folderId: string): Promise<void> {
  if (!keys) throw new Error("Unlock vault first")
  await akaromiFetch(`/folders/${encodeURIComponent(folderId)}`, { method: "DELETE" })
  await loadVaultData(keys)
}

export async function remotePrepareInvite(vaultId: string, identifier: string) {
  return akaromiFetch<{
    targetUser: { id: string; username: string; displayName: string | null; avatarUrl: string | null }
    akaromiPublicKey: string | null
    initialized: boolean
  }>(`/vaults/${encodeURIComponent(vaultId)}/invites/prepare`, {
    method: "POST",
    body: JSON.stringify({ identifier }),
  })
}

export async function remoteSendInvite(
  vaultId: string,
  targetUserId: string,
  role: Exclude<RemoteVaultRole, "owner">,
  publicKeySpki: string | null,
  customMessage?: string,
): Promise<void> {
  if (!keys) throw new Error("Unlock vault first")
  const v = state.vaults.find((x) => x.id === vaultId)
  if (!v) return
  const wrappedVaultKey = publicKeySpki ? await encType4(v.vaultKey.raw, publicKeySpki) : null
  await akaromiFetch(`/vaults/${encodeURIComponent(vaultId)}/invites`, {
    method: "POST",
    body: JSON.stringify({ targetUserId, role, wrappedVaultKey, customMessage: customMessage || null }),
  })
  await loadVaultData(keys)
}

export async function remoteConfirmMember(vaultId: string, memberId: string, publicKeySpki: string): Promise<void> {
  if (!keys) throw new Error("Unlock vault first")
  const v = state.vaults.find((x) => x.id === vaultId)
  if (!v) return
  const wrappedVaultKey = await encType4(v.vaultKey.raw, publicKeySpki)
  await akaromiFetch(`/vaults/${encodeURIComponent(vaultId)}/members/${encodeURIComponent(memberId)}/confirm`, {
    method: "POST",
    body: JSON.stringify({ wrappedVaultKey }),
  })
  await loadVaultData(keys)
}

export async function remoteUpdateMemberRole(vaultId: string, memberId: string, role: Exclude<RemoteVaultRole, "owner">): Promise<void> {
  if (!keys) throw new Error("Unlock vault first")
  await akaromiFetch(`/vaults/${encodeURIComponent(vaultId)}/members/${encodeURIComponent(memberId)}`, {
    method: "PATCH",
    body: JSON.stringify({ role }),
  })
  await loadVaultData(keys)
}

export async function remoteCancelMember(vaultId: string, memberId: string): Promise<void> {
  if (!keys) throw new Error("Unlock vault first")
  await akaromiFetch(`/vaults/${encodeURIComponent(vaultId)}/members/${encodeURIComponent(memberId)}`, { method: "DELETE" })
  await loadVaultData(keys)
}

export async function remoteRotateSharedVaultKey(vaultId: string, removeMemberId?: string): Promise<void> {
  if (!keys) throw new Error("Unlock vault first")
  const v = state.vaults.find((x) => x.id === vaultId)
  if (!v) return
  const nextKv = v.keyVersion + 1
  const nextVk = genKey64()
  const encryptedMeta = await encType2(utf8ToBytes(JSON.stringify(v.meta)), nextVk, { recordType: "vault", keyVersion: nextKv })
  const activeMembers = v.members.filter((m) => m.status === "active" && m.id !== removeMemberId)
  const members = await Promise.all(
    activeMembers.map(async (m) => {
      const wrappedVaultKey =
        m.userId === state.userId && m.role === "owner"
          ? await encType2(nextVk.raw, keys!.usk, { recordType: "vault", keyVersion: nextKv })
          : await encType4(nextVk.raw, m.publicKey!)
      return { memberId: m.id, wrappedVaultKey }
    }),
  )
  const folders = await Promise.all(
    state.folders
      .filter((f) => f.vaultId === vaultId)
      .map(async (f) => ({ id: f.id, encryptedName: await encType2(utf8ToBytes(f.name), nextVk, { recordType: "folder", keyVersion: nextKv }) })),
  )
  const ciphers = await Promise.all(
    state.ciphers
      .filter((c) => c.vaultId === vaultId)
      .map(async (c) => {
        const rawIk = await decType2(c.wrappedItemKey, v.vaultKey, { recordType: "itemKey", keyVersion: c.keyVersion })
        return { id: c.id, wrappedItemKey: await encType2(rawIk, nextVk, { recordType: "itemKey", keyVersion: nextKv }) }
      }),
  )
  await akaromiFetch(`/vaults/${encodeURIComponent(vaultId)}/rotate-key`, {
    method: "POST",
    body: JSON.stringify({ nextKeyVersion: nextKv, encryptedMeta, ...(removeMemberId ? { removeMemberId } : {}), members, folders, ciphers }),
  })
  await loadVaultData(keys)
}

export async function remoteChangeMasterPassword(currentPw: string, newPw: string, nextKdfType: RemoteKdfType): Promise<void> {
  if (!keys || !state.account?.kdfParams) throw new Error("Unlock vault first")
  const curMk = await deriveMasterKey(currentPw, state.account.kdfParams)
  const currentClientAuthHash = await deriveAuthHash(curMk, currentPw)
  const nextKdf = defaultKdfParams(nextKdfType)
  const newMk = await deriveMasterKey(newPw, nextKdf)
  const newStretched = stretchKey(newMk)
  const newClientAuthHash = await deriveAuthHash(newMk, newPw)
  const protectedSymmetricKey = await encType2(keys.usk.raw, newStretched, { recordType: "account", keyVersion: keys.keyVersion })
  await akaromiFetch("/account/master-password", {
    method: "PUT",
    body: JSON.stringify({ currentClientAuthHash, newClientAuthHash, kdfParams: nextKdf, protectedSymmetricKey }),
  })
  await remoteLoadMeta(state.userId)
}

export async function remoteRotatePersonalKey(currentPw: string): Promise<void> {
  if (!keys || !state.account?.kdfParams) throw new Error("Unlock vault first")
  const personal = state.vaults.find((v) => v.isPersonal)
  if (!personal) throw new Error("Personal vault not found")
  const curMk = await deriveMasterKey(currentPw, state.account.kdfParams)
  const curStretched = stretchKey(curMk)
  const currentClientAuthHash = await deriveAuthHash(curMk, currentPw)

  const nextKeyVersion = keys.keyVersion + 1
  const nextUsk = genKey64()
  const rsa = await genRsa2048()
  const protectedSymmetricKey = await encType2(nextUsk.raw, curStretched, { recordType: "account", keyVersion: nextKeyVersion })
  const protectedPrivateKey = await encType2(rsa.privateKeyPkcs8, nextUsk, { recordType: "account", keyVersion: nextKeyVersion })

  const nextPvVer = personal.keyVersion + 1
  const nextPvKey = genKey64()
  const pvMeta = await encType2(utf8ToBytes(JSON.stringify(personal.meta)), nextPvKey, { recordType: "vault", keyVersion: nextPvVer })
  const pvWrap = await encType2(nextPvKey.raw, nextUsk, { recordType: "vault", keyVersion: nextPvVer })

  const pvFolders = await Promise.all(
    state.folders
      .filter((f) => f.vaultId === personal.id)
      .map(async (f) => ({ id: f.id, encryptedName: await encType2(utf8ToBytes(f.name), nextPvKey, { recordType: "folder", keyVersion: nextPvVer }) })),
  )
  const pvCiphers = await Promise.all(
    state.ciphers
      .filter((c) => c.vaultId === personal.id)
      .map(async (c) => {
        const ik = genKey64()
        const wrappedItemKey = await encType2(ik.raw, nextPvKey, { recordType: "itemKey", keyVersion: nextPvVer })
        const encryptedPayload = await encType2(utf8ToBytes(JSON.stringify({ title: c.title, data: c.data })), ik, { recordType: "cipher", keyVersion: nextPvVer })
        return { id: c.id, wrappedItemKey, encryptedPayload }
      }),
  )
  const sharedVaultKeyUpdates = await Promise.all(
    state.vaults
      .filter((v) => !v.isPersonal)
      .map(async (v) => ({ vaultId: v.id, wrappedVaultKey: await encType4(v.vaultKey.raw, rsa.publicKeySpki) })),
  )

  await akaromiFetch("/account/rotate-key", {
    method: "POST",
    body: JSON.stringify({
      currentClientAuthHash,
      nextKeyVersion,
      protectedSymmetricKey,
      publicKey: rsa.publicKeySpki,
      protectedPrivateKey,
      personalVault: {
        encryptedMeta: pvMeta,
        wrappedVaultKey: pvWrap,
        nextVaultKeyVersion: nextPvVer,
        folders: pvFolders,
        ciphers: pvCiphers,
      },
      sharedVaultKeyUpdates,
    }),
  })
  keys = { usk: nextUsk, privPkcs8: rsa.privateKeyPkcs8, pubSpki: rsa.publicKeySpki, keyVersion: nextKeyVersion }
  await Promise.all([remoteLoadMeta(state.userId), loadVaultData(keys)])
}

export async function remoteExportVault(
  vaultId: string,
  format: "akaromi-enc" | "akaromi-json" | "iris" | "bitwarden" | "csv",
  passphrase?: string,
): Promise<{ content: string; fileName: string; mime: string; count: number }> {
  const vFolders = state.folders.filter((f) => f.vaultId === vaultId)
  const vCiphers = state.ciphers.filter((c) => c.vaultId === vaultId)
  const stamp = new Date().toISOString().slice(0, 10)
  const basePayload = {
    format: EXPORT_FORMAT_UNENCRYPTED,
    exportedAt: new Date().toISOString(),
    folders: vFolders.map((f) => ({ id: f.id, parentId: f.parentId, name: f.name })),
    items: vCiphers.map((c) => ({ id: c.id, folderId: c.folderId, type: c.type, title: c.title, favorite: c.favorite, pinned: c.pinned, data: c.data })),
  }
  if (format === "akaromi-enc") {
    if (!passphrase || passphrase.length < 8) throw new Error("Enter an export passphrase (min 8 characters).")
    const kdfParams = defaultKdfParams("pbkdf2-sha256")
    const mk = await deriveMasterKey(passphrase, kdfParams)
    const stretched = stretchKey(mk)
    const payload = await encType2(utf8ToBytes(JSON.stringify(basePayload)), stretched, { recordType: "vault" })
    return {
      content: JSON.stringify({ format: EXPORT_FORMAT_ENCRYPTED, exportedAt: basePayload.exportedAt, kdfParams, payload }, null, 2),
      fileName: `akaromi-export-${stamp}.encrypted.json`,
      mime: "application/json",
      count: vCiphers.length,
    }
  }
  if (format === "iris") {
    const iris = {
      encrypted: false,
      version: "1.0",
      exportDate: basePayload.exportedAt,
      folders: vFolders.map((f) => ({ id: f.id, name: f.name })),
      items: vCiphers.map((c) => ({ id: c.id, type: c.type, title: c.title, favorite: c.favorite, folderId: c.folderId, data: c.data })),
    }
    return { content: JSON.stringify(iris, null, 2), fileName: `iris-export-${stamp}.json`, mime: "application/json", count: vCiphers.length }
  }
  if (format === "bitwarden") {
    const bw = {
      encrypted: false,
      folders: vFolders.map((f) => ({ id: f.id, name: f.name })),
      items: vCiphers.map((c) => ({
        id: c.id,
        folderId: c.folderId,
        type: c.type === "NOTE" ? 2 : c.type === "CARD" ? 3 : c.type === "IDENTITY" ? 4 : 1,
        name: c.title,
        favorite: c.favorite,
        notes: typeof c.data.notes === "string" ? c.data.notes : null,
        login: c.type === "LOGIN" ? { username: c.data.username ?? "", password: c.data.password ?? "", uris: c.data.uris ?? [] } : undefined,
      })),
    }
    return { content: JSON.stringify(bw, null, 2), fileName: `bitwarden-export-${stamp}.json`, mime: "application/json", count: vCiphers.length }
  }
  if (format === "csv") {
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`
    const rows = [
      ["type", "title", "username", "password", "url", "notes"].join(","),
      ...vCiphers.map((c) => {
        const uris = Array.isArray(c.data.uris) ? (c.data.uris as Array<{ uri?: string }>)[0]?.uri ?? "" : ""
        return [esc(c.type), esc(c.title), esc(c.data.username), esc(c.data.password), esc(uris), esc(c.data.notes)].join(",")
      }),
    ]
    return { content: rows.join("\n"), fileName: `akaromi-export-${stamp}.csv`, mime: "text/csv", count: vCiphers.length }
  }
  return { content: JSON.stringify(basePayload, null, 2), fileName: `akaromi-export-${stamp}.json`, mime: "application/json", count: vCiphers.length }
}

export async function remoteImportFile(vaultId: string, fileName: string, text: string, passphrase?: string): Promise<number> {
  if (!keys) throw new Error("Unlock vault first")
  const v = state.vaults.find((x) => x.id === vaultId)
  if (!v) throw new Error("Target vault not found")
  let items: Array<{ type: RemoteCipher["type"]; title: string; favorite?: boolean; pinned?: boolean; data: Record<string, unknown> }> = []

  if (fileName.toLowerCase().endsWith(".json") || text.trim().startsWith("{")) {
    let parsed = JSON.parse(text) as Record<string, unknown>
    if (parsed.format === EXPORT_FORMAT_ENCRYPTED && parsed.kdfParams && typeof parsed.payload === "string") {
      if (!passphrase) throw new Error("Enter the passphrase for this encrypted backup.")
      const mk = await deriveMasterKey(passphrase, parsed.kdfParams as RemoteKdfParams)
      const stretched = stretchKey(mk)
      parsed = JSON.parse(bytesToUtf8(await decType2(parsed.payload, stretched, { recordType: "vault" }))) as Record<string, unknown>
    }
    const rawItems = Array.isArray(parsed.items) ? (parsed.items as Array<Record<string, unknown>>) : []
    items = rawItems.map((it) => {
      if (it.data && typeof it.data === "object") {
        const t = (typeof it.type === "string" ? it.type.toUpperCase() : "LOGIN") as RemoteCipher["type"]
        return {
          type: ["LOGIN", "NOTE", "CARD", "KEY", "IDENTITY"].includes(t) ? t : "LOGIN",
          title: String(it.title ?? it.name ?? "Imported item"),
          favorite: Boolean(it.favorite),
          pinned: Boolean(it.pinned),
          data: it.data as Record<string, unknown>,
        }
      }
      const login = (it.login ?? {}) as Record<string, unknown>
      return {
        type: it.type === 2 ? "NOTE" : it.type === 3 ? "CARD" : it.type === 4 ? "IDENTITY" : "LOGIN",
        title: String(it.name ?? it.title ?? "Imported item"),
        favorite: Boolean(it.favorite),
        data: {
          itemType: it.type === 2 ? "note" : it.type === 3 ? "card" : it.type === 4 ? "identity" : "login",
          username: String(login.username ?? ""),
          password: String(login.password ?? ""),
          uris: Array.isArray(login.uris) ? login.uris : [],
          notes: String(it.notes ?? ""),
        },
      }
    })
  } else {
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0)
    if (lines.length < 2) throw new Error("CSV file has no data rows")
    const headers = lines[0]!.split(",").map((h) => h.replace(/^"|"$/g, "").trim().toLowerCase())
    const idx = (names: string[]) => headers.findIndex((h) => names.includes(h))
    const iName = idx(["title", "name", "site"])
    const iUser = idx(["username", "user", "login_username"])
    const iPass = idx(["password", "login_password"])
    const iUrl = idx(["url", "uri", "login_uri"])
    const iNote = idx(["notes", "note", "extra"])
    for (let r = 1; r < lines.length; r++) {
      const cols = lines[r]!.split(",").map((c) => c.replace(/^"|"$/g, "").replace(/""/g, '"'))
      items.push({
        type: "LOGIN",
        title: (iName >= 0 ? cols[iName] : cols[0]) || "Imported Login",
        data: {
          itemType: "login",
          username: iUser >= 0 ? (cols[iUser] ?? "") : "",
          password: iPass >= 0 ? (cols[iPass] ?? "") : "",
          uris: iUrl >= 0 && cols[iUrl] ? [{ id: crypto.randomUUID(), uri: cols[iUrl]!, match: "HOST" }] : [],
          notes: iNote >= 0 ? (cols[iNote] ?? "") : "",
        },
      })
    }
  }

  let count = 0
  for (const item of items) {
    const ik = genKey64()
    const wrappedItemKey = await encType2(ik.raw, v.vaultKey, { recordType: "itemKey", keyVersion: v.keyVersion })
    const encryptedPayload = await encType2(utf8ToBytes(JSON.stringify({ title: item.title, data: item.data })), ik, {
      recordType: "cipher",
      keyVersion: v.keyVersion,
    })
    await akaromiFetch("/ciphers", {
      method: "POST",
      body: JSON.stringify({
        vaultId,
        type: item.type,
        wrappedItemKey,
        encryptedPayload,
        favorite: Boolean(item.favorite),
        pinned: Boolean(item.pinned),
      }),
    })
    count++
  }
  await loadVaultData(keys)
  return count
}
