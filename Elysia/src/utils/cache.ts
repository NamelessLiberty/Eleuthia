import { RedisClient } from "bun"
import { MS_PER_SECOND } from "../constants"

interface MemoryEntry {
  value: string
  expiresAt: number | null
}

class EleuthiaCache {
  private redis: RedisClient | null = null
  private memory = new Map<string, MemoryEntry>()
  private memorySets = new Map<string, Set<string>>()

  init(redisUrl?: string): void {
    if (!redisUrl) {
      this.redis = null
      return
    }
    this.redis = new RedisClient(redisUrl)
  }

  async get<T>(key: string): Promise<T | null> {
    if (this.redis) {
      const raw = await this.redis.get(key)
      if (!raw) return null
      return JSON.parse(raw) as T
    }
    const entry = this.memory.get(key)
    if (!entry) return null
    if (entry.expiresAt !== null && entry.expiresAt <= Date.now()) {
      this.memory.delete(key)
      return null
    }
    return JSON.parse(entry.value) as T
  }

  async set(key: string, value: unknown, ttlSeconds?: number): Promise<void> {
    const serialized = JSON.stringify(value)
    if (this.redis) {
      if (ttlSeconds && ttlSeconds > 0) {
        await this.redis.set(key, serialized, "EX", ttlSeconds)
      } else {
        await this.redis.set(key, serialized)
      }
      return
    }
    const expiresAt = ttlSeconds && ttlSeconds > 0 ? Date.now() + ttlSeconds * MS_PER_SECOND : null
    this.memory.set(key, { value: serialized, expiresAt })
  }

  async del(key: string): Promise<void> {
    if (this.redis) {
      await this.redis.del(key)
      return
    }
    this.memory.delete(key)
    this.memorySets.delete(key)
  }

  async sadd(key: string, member: string): Promise<void> {
    if (this.redis) {
      await this.redis.sadd(key, member)
      return
    }
    let set = this.memorySets.get(key)
    if (!set) {
      set = new Set()
      this.memorySets.set(key, set)
    }
    set.add(member)
  }

  async srem(key: string, member: string): Promise<void> {
    if (this.redis) {
      await this.redis.srem(key, member)
      return
    }
    this.memorySets.get(key)?.delete(member)
  }

  async smembers(key: string): Promise<string[]> {
    if (this.redis) {
      return await this.redis.smembers(key)
    }
    return Array.from(this.memorySets.get(key) ?? [])
  }

  clearMemory(): void {
    this.memory.clear()
    this.memorySets.clear()
  }
}

export const cache = new EleuthiaCache()
