import { Elysia, t } from "elysia"
import { sessionPlugin } from "../../plugins/session"
import { db } from "../../prisma/db"

const HTTP_BAD_REQUEST = 400
const HTTP_CONFLICT = 409
const PQE_PUBLIC_KEY_MAX_LENGTH = 16_384
const PQE_ENCRYPTED_PRIVATE_KEY_MAX_LENGTH = 65_536
const PQE_MIN_ITERATIONS = 100_000
const PQE_MAX_ITERATIONS = 2_000_000
const BASE64_REGEX = /^[A-Za-z0-9+/]+={0,2}$/

function isValidBase64(value: string): boolean {
  if (!value || value.length % 4 !== 0 || !BASE64_REGEX.test(value)) return false
  const decoded = Buffer.from(value, "base64")
  return decoded.length > 0 && decoded.toString("base64") === value
}

function isValidPqeEnvelope(raw: string): boolean {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return false
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return false
  const env = parsed as Record<string, unknown>
  for (const field of ["salt", "iv", "wrapped"] as const) {
    if (typeof env[field] !== "string" || env[field].trim().length === 0) return false
  }
  if (env.iterations !== undefined) {
    if (
      typeof env.iterations !== "number" ||
      !Number.isInteger(env.iterations) ||
      env.iterations < PQE_MIN_ITERATIONS ||
      env.iterations > PQE_MAX_ITERATIONS
    ) {
      return false
    }
  }
  return true
}

const pqeKeyBodySchema = t.Object({
  pqePublicKey: t.String({ minLength: 1, maxLength: PQE_PUBLIC_KEY_MAX_LENGTH }),
  pqeEncryptedPrivateKey: t.String({ minLength: 1, maxLength: PQE_ENCRYPTED_PRIVATE_KEY_MAX_LENGTH }),
  pqeKeyVersion: t.Optional(t.Integer({ minimum: 1 })),
})

export const encryptionRoutes = new Elysia({ name: "eleuthia-encryption-routes", prefix: "/encryption" })
  .use(sessionPlugin)
  .get(
    "/pqe-key",
    {
      requireAuth: true,
      detail: { summary: "Fetch user's shared ML-KEM PQE keypair", tags: ["Encryption"] },
    },
    async ({ session }) => {
      const user = session.requireUser()
      const row = await db.orm.users.where({ id: user.id }).first()
      return {
        pqePublicKey: row?.pqePublicKey ?? null,
        pqeEncryptedPrivateKey: row?.pqeEncryptedPrivateKey ?? null,
        pqeKeyVersion: row?.pqeKeyVersion ?? null,
      }
    }
  )
  .put(
    "/pqe-key",
    {
      requireAuth: true,
      body: pqeKeyBodySchema,
      response: {
        200: t.Object({ success: t.Boolean() }),
        400: t.Object({ error: t.String() }),
        409: t.Object({ error: t.String() }),
      },
      detail: { summary: "Save user's shared ML-KEM PQE keypair", tags: ["Encryption"] },
    },
    async ({ body, session, status }) => {
      const user = session.requireUser()
      if (!isValidBase64(body.pqePublicKey)) {
        return status(HTTP_BAD_REQUEST, { error: "Invalid pqePublicKey: must be valid non-empty base64" })
      }
      if (!isValidPqeEnvelope(body.pqeEncryptedPrivateKey)) {
        return status(HTTP_BAD_REQUEST, {
          error: "Invalid pqeEncryptedPrivateKey envelope",
        })
      }

      const existing = await db.orm.users.where({ id: user.id }).first()
      const hasExistingKey = Boolean(existing?.pqePublicKey && existing?.pqeEncryptedPrivateKey)
      const currentVersion = existing?.pqeKeyVersion ?? 1

      if (hasExistingKey && (body.pqeKeyVersion === undefined || body.pqeKeyVersion <= currentVersion)) {
        return status(HTTP_CONFLICT, {
          error: "PQE key already exists; provide a strictly higher pqeKeyVersion to rotate",
        })
      }

      await db.orm.users.where({ id: user.id }).updateFirst({
        pqePublicKey: body.pqePublicKey,
        pqeEncryptedPrivateKey: body.pqeEncryptedPrivateKey,
        pqeKeyVersion: body.pqeKeyVersion ?? 1,
        updatedAt: new Date(),
      })
      return { success: true }
    }
  )
