import { S3Client } from "bun"
import { Elysia, t } from "elysia"
import { HTTP_BAD_REQUEST, HTTP_NOT_FOUND } from "../../constants"
import { env } from "../../env/env"
import { sessionPlugin } from "../../plugins/session"
import { changePasswordBodySchema, updateProfileBodySchema, userProfileSchema } from "./model"
import { changeUserPassword, getUserProfile, updateUserProfile } from "./service"

const ASSET_BUCKET = "eleuthia-assets"
const MAX_ASSET_BYTES = 10 * 1024 * 1024

const s3 = new S3Client({
  accessKeyId: env.S3_ACCESS_KEY,
  secretAccessKey: env.S3_SECRET_KEY,
  region: env.S3_REGION,
  endpoint: env.S3_URL,
  bucket: ASSET_BUCKET,
  virtualHostedStyle: false,
})

const ASSET_PREFIX = "/elysia/eleuthia/profile/assets/"
const ASSET_MARKER = "/profile/assets/"

async function deleteAssetByUrl(url: string | null | undefined): Promise<void> {
  if (!url) return
  const markerIdx = url.indexOf(ASSET_MARKER)
  if (markerIdx === -1) return
  try {
    const key = decodeURIComponent(url.slice(markerIdx + ASSET_MARKER.length))
    if (key) await s3.delete(key)
  } catch (err) {
    console.warn("[profile/assets] Failed to delete old asset:", err)
  }
}

function getFileExtension(file: File): string {
  const fromName = file.name.split(".").pop()?.toLowerCase()
  if (fromName && /^[a-z0-9]{1,8}$/.test(fromName)) return fromName
  const fromType = file.type.split("/")[1]?.split("+")[0]?.toLowerCase()
  return fromType || "bin"
}

export const profileRoutes = new Elysia({ name: "eleuthia-profile-routes", prefix: "/profile" })
  .use(sessionPlugin)
  .get(
    "/",
    {
      requireAuth: true,
      response: {
        200: t.Object({ profile: userProfileSchema }),
        404: t.Object({ error: t.String() }),
      },
      detail: { summary: "Get current user profile", tags: ["Profile"] },
    },
    async ({ session, status }) => {
      const user = session.requireUser()
      const profile = await getUserProfile(user.id)
      if (!profile) return status(HTTP_NOT_FOUND, { error: "User not found" })
      return { profile }
    }
  )
  .patch(
    "/",
    {
      requireAuth: true,
      body: updateProfileBodySchema,
      response: {
        200: t.Object({ profile: userProfileSchema }),
        404: t.Object({ error: t.String() }),
      },
      detail: { summary: "Update current user profile", tags: ["Profile"] },
    },
    async ({ body, session, status }) => {
      const user = session.requireUser()
      const previous = await getUserProfile(user.id)
      const profile = await updateUserProfile(user.id, body)
      if (!profile) return status(HTTP_NOT_FOUND, { error: "User not found" })
      if (previous) {
        const assetFields = ["avatarUrl", "avatarFrame", "bannerUrl", "bannerFrame", "nameplate"] as const
        const deletions = assetFields
          .filter((field) => body[field] !== undefined && previous[field] && previous[field] !== profile[field])
          .map((field) => deleteAssetByUrl(previous[field]))
        await Promise.all(deletions)
      }
      return { profile }
    }
  )
  .post(
    "/assets",
    {
      requireAuth: true,
      body: t.Object({
        file: t.File({ maxSize: MAX_ASSET_BYTES }),
        assetType: t.Union([
          t.Literal("avatar"),
          t.Literal("avatarFrame"),
          t.Literal("banner"),
          t.Literal("bannerFrame"),
          t.Literal("nameplate"),
        ]),
      }),
      response: {
        200: t.Object({ url: t.String() }),
        400: t.Object({ error: t.String() }),
      },
      detail: { summary: "Upload a profile image asset", tags: ["Profile"] },
    },
    async ({ body, session, status }) => {
      const user = session.requireUser()
      const ext = getFileExtension(body.file)
      const key = `${user.id}-${body.assetType}-${Date.now()}.${ext}`
      try {
        await s3.write(key, body.file, { type: body.file.type || "application/octet-stream" })
        return { url: `${ASSET_PREFIX}${encodeURIComponent(key)}` }
      } catch (err) {
        console.error("[profile/assets] S3 upload error:", err)
        return status(HTTP_BAD_REQUEST, { error: err instanceof Error ? err.message : "Failed to upload asset" })
      }
    }
  )
  .get(
    "/assets/:key",
    async ({ params, status }) => {
      try {
        const key = decodeURIComponent(params.key)
        const file = s3.file(key)
        if (!(await file.exists())) {
          return status(HTTP_NOT_FOUND, { error: "Asset not found" })
        }
        const stat = await file.stat()
        return new Response(file.stream(), {
          headers: {
            "content-type": stat.type || "application/octet-stream",
            "cache-control": "public, max-age=31536000, immutable",
          },
        })
      } catch {
        return status(HTTP_NOT_FOUND, { error: "Asset not found" })
      }
    }
  )
  .post(
    "/password",
    {
      requireAuth: true,
      body: changePasswordBodySchema,
      response: {
        200: t.Object({ ok: t.Boolean() }),
        400: t.Object({ error: t.String() }),
      },
      detail: { summary: "Change current user password", tags: ["Profile"] },
    },
    async ({ body, session, status }) => {
      const user = session.requireUser()
      const result = await changeUserPassword(user.id, body)
      if (!result.ok) return status(HTTP_BAD_REQUEST, { error: result.error })
      return { ok: true }
    }
  )
