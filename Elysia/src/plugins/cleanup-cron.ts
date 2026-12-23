import { Elysia } from "elysia"
import { cron, Patterns } from "@elysia/cron"
import { getLogger } from "@logtape/logtape"
import { CACHE_PREFIX_SESSION } from "../constants"
import { db } from "../prisma/db"
import { runMonthlyConnectionSync } from "../routes/connections/service"
import { cache } from "../utils/cache"

const logger = getLogger(["eleuthia", "cron"])

export async function runEleuthiaCleanup(): Promise<void> {
  if (Bun.env.ELYSIA_BUILD === "1") return

  const now = new Date()
  const nowMs = now.getTime()

  const users = await db.orm.users.all()
  const validUserIds = new Set(users.map((u) => u.id))

  const sessions = await db.orm.sessions.all()
  let removedSessions = 0
  for (const s of sessions) {
    const isOrphan = !validUserIds.has(s.userId)
    const isExpired = s.accessExpiresAt.getTime() <= nowMs && s.refreshExpiresAt !== null && s.refreshExpiresAt.getTime() <= nowMs
    if (isOrphan || isExpired) {
      await cache.del(`${CACHE_PREFIX_SESSION}${s.accessTokenHash}`)
      await db.orm.sessions.where({ id: s.id }).deleteFirst()
      removedSessions++
    }
  }

  const quickConnects = await db.orm.quick_connect.all()
  let removedQuickConnects = 0
  for (const qc of quickConnects) {
    if (qc.expiresAt.getTime() <= nowMs) {
      await db.orm.quick_connect.where({ id: qc.id }).deleteFirst()
      removedQuickConnects++
    }
  }

  const authCodes = await db.orm.oauth_authorization_codes.all()
  for (const code of authCodes) {
    if (code.expiresAt.getTime() <= nowMs) {
      await db.orm.oauth_authorization_codes.where({ id: code.id }).deleteFirst()
    }
  }

  const oauthAccess = await db.orm.oauth_access_tokens.all()
  for (const tok of oauthAccess) {
    if (tok.expiresAt.getTime() <= nowMs) {
      await db.orm.oauth_access_tokens.where({ id: tok.id }).deleteFirst()
    }
  }

  const oauthRefresh = await db.orm.oauth_refresh_tokens.all()
  for (const rt of oauthRefresh) {
    if (rt.revoked || rt.expiresAt.getTime() <= nowMs) {
      await db.orm.oauth_refresh_tokens.where({ id: rt.id }).deleteFirst()
    }
  }

  const notifications = await db.orm.notifications.all()
  for (const n of notifications) {
    if ((n.expiresAt && n.expiresAt.getTime() <= nowMs) || !validUserIds.has(n.userId)) {
      await db.orm.notifications.where({ id: n.id }).deleteFirst()
    }
  }

  if (removedSessions > 0 || removedQuickConnects > 0) {
    logger.info("Cleanup finished: removed {sessions} sessions and {qcs} quick connects", {
      sessions: removedSessions,
      qcs: removedQuickConnects,
    })
  }

  await runMonthlyConnectionSync()
}

export const cleanupCronPlugin: Elysia = new Elysia({ name: "eleuthia-cleanup-cron" }).use(
  cron({
    name: "eleuthia-cleanup",
    pattern: Patterns.EVERY_HOUR,
    run: () => {
      void runEleuthiaCleanup()
    },
  })
) as unknown as Elysia
