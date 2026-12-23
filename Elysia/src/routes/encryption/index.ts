import { Elysia, t } from "elysia"
import { sessionPlugin } from "../../plugins/session"
import { db } from "../../prisma/db"

const pqeKeyBodySchema = t.Object({
  pqePublicKey: t.String({ minLength: 1 }),
  pqeEncryptedPrivateKey: t.String({ minLength: 1 }),
  pqeKeyVersion: t.Optional(t.Number()),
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
      detail: { summary: "Save user's shared ML-KEM PQE keypair", tags: ["Encryption"] },
    },
    async ({ body, session }) => {
      const user = session.requireUser()
      await db.orm.users.where({ id: user.id }).updateFirst({
        pqePublicKey: body.pqePublicKey,
        pqeEncryptedPrivateKey: body.pqeEncryptedPrivateKey,
        pqeKeyVersion: body.pqeKeyVersion ?? 1,
        updatedAt: new Date(),
      })
      return { success: true }
    }
  )
