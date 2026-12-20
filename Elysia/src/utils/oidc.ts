import { createPrivateKey, createPublicKey, generateKeyPairSync, sign, verify } from "node:crypto"
import type { JsonWebKey, KeyObject } from "node:crypto"
import { MS_PER_SECOND, OIDC_ID_TOKEN_TTL_SECONDS, OIDC_KEY_ID, OIDC_KEY_TYPE, OIDC_KEY_USE, OIDC_SIGNING_ALGORITHM, THREE_PARTS } from "../constants"
import { env } from "../env/env"

export interface OidcSignInput {
  sub: string
  aud: string | string[]
  iss?: string
  iat?: number
  exp?: number
  nonce?: string
  preferred_username?: string
  email?: string
}

export interface OidcClaims extends OidcSignInput {
  iss: string
  exp: number
  iat: number
}

export interface JwkEntry extends JsonWebKey {
  kid: string
  use: string
  alg: string
  kty: string
}

interface SigningKeyPair {
  kid: string
  publicKey: KeyObject
  privateKey: KeyObject
  publicJwk: JwkEntry
}

let cachedKeyPair: SigningKeyPair | null = null

function getOrCreateSigningKeyPair(): SigningKeyPair {
  if (cachedKeyPair) return cachedKeyPair

  const envPrivatePem = Bun.env.OIDC_PRIVATE_KEY_PEM?.replace(/\\n/g, "\n")
  const envPublicPem = Bun.env.OIDC_PUBLIC_KEY_PEM?.replace(/\\n/g, "\n")

  if (envPrivatePem && envPublicPem) {
    const privateKey = createPrivateKey(envPrivatePem)
    const publicKey = createPublicKey(envPublicPem)
    const exported = publicKey.export({ format: "jwk" })
    cachedKeyPair = {
      kid: OIDC_KEY_ID,
      publicKey,
      privateKey,
      publicJwk: {
        ...exported,
        kty: exported.kty ?? OIDC_KEY_TYPE,
        kid: OIDC_KEY_ID,
        use: OIDC_KEY_USE,
        alg: OIDC_SIGNING_ALGORITHM,
      },
    }
    return cachedKeyPair
  }

  const { publicKey, privateKey } = generateKeyPairSync("ml-dsa-65" as Parameters<typeof generateKeyPairSync>[0])
  const exported = publicKey.export({ format: "jwk" })
  cachedKeyPair = {
    kid: OIDC_KEY_ID,
    publicKey,
    privateKey,
    publicJwk: {
      ...exported,
      kty: exported.kty ?? OIDC_KEY_TYPE,
      kid: OIDC_KEY_ID,
      use: OIDC_KEY_USE,
      alg: OIDC_SIGNING_ALGORITHM,
    },
  }
  return cachedKeyPair
}

function base64UrlEncodeJson(obj: Record<string, unknown>): string {
  return Buffer.from(JSON.stringify(obj), "utf8").toString("base64url")
}

export function getJwks(): { keys: JwkEntry[] } {
  const { publicJwk } = getOrCreateSigningKeyPair()
  return { keys: [publicJwk] }
}

export function signIdToken(payload: OidcSignInput): string {
  const { kid, privateKey } = getOrCreateSigningKeyPair()
  const nowSeconds = Math.floor(Date.now() / MS_PER_SECOND)
  const claims: OidcClaims = {
    ...payload,
    iss: payload.iss ?? env.OIDC_ISSUER,
    iat: payload.iat ?? nowSeconds,
    exp: payload.exp ?? nowSeconds + OIDC_ID_TOKEN_TTL_SECONDS,
  }

  const header = {
    alg: OIDC_SIGNING_ALGORITHM,
    typ: "JWT",
    kid,
  }

  const encodedHeader = base64UrlEncodeJson(header)
  const encodedPayload = base64UrlEncodeJson(claims as unknown as Record<string, unknown>)
  const signingInput = `${encodedHeader}.${encodedPayload}`
  const signature = sign(null, Buffer.from(signingInput, "utf8"), privateKey)

  return `${signingInput}.${signature.toString("base64url")}`
}

export function verifyIdToken(token: string): OidcClaims | null {
  const parts = token.split(".")
  if (parts.length !== THREE_PARTS) return null

  const [encodedHeader, encodedPayload, encodedSignature] = parts
  try {
    const header = JSON.parse(Buffer.from(encodedHeader, "base64url").toString("utf8")) as { alg?: string }
    if (header.alg !== OIDC_SIGNING_ALGORITHM) return null

    const { publicKey } = getOrCreateSigningKeyPair()
    const signingInput = `${encodedHeader}.${encodedPayload}`
    const signature = Buffer.from(encodedSignature, "base64url")
    const isValid = verify(null, Buffer.from(signingInput, "utf8"), publicKey, signature)
    if (!isValid) return null

    const claims = JSON.parse(Buffer.from(encodedPayload, "base64url").toString("utf8")) as OidcClaims
    const nowSeconds = Math.floor(Date.now() / MS_PER_SECOND)
    if (typeof claims.exp !== "number" || claims.exp <= nowSeconds) {
      return null
    }
    return claims
  } catch {
    return null
  }
}
