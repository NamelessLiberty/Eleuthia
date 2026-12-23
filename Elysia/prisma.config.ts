import { existsSync, readFileSync } from "node:fs"
import { resolve } from "node:path"
import { definePrismaConfig } from "@prisma/cli-engine"
import { defineConfig as ormConfig } from "@prisma/orm-mongo/config"

function getDatabaseUrl(): string | undefined {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL
  const baseDir = typeof import.meta.dirname === "string" ? import.meta.dirname : process.cwd()
  const envPath = resolve(baseDir, "..", ".env.eleuthia")
  if (!existsSync(envPath)) return undefined
  for (const rawLine of readFileSync(envPath, "utf-8").split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith("#")) continue
    const eqIdx = line.indexOf("=")
    if (eqIdx <= 0) continue
    if (line.slice(0, eqIdx).trim() !== "DATABASE_URL") continue
    let val = line.slice(eqIdx + 1).trim()
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1)
    }
    return val
  }
  return undefined
}

export default definePrismaConfig({
  orm: ormConfig({
    contract: "./src/prisma/contract.prisma",
    db: {
      connection: getDatabaseUrl(),
    },
  }),
})
