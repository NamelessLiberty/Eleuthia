"use client"

import React, { useCallback, useEffect, useMemo, useState } from "react"
import { IconCheck, IconEdit, IconPlus, IconRefresh, IconSearch, IconTrash, IconX } from "@NamelessLiberty/hephaestus/icons"
import { Button, Input, Tooltip, TooltipContent, TooltipTrigger, cn } from "@NamelessLiberty/hephaestus"

type StorageKind = "local" | "session" | "cookies"

interface StorageEntry {
  key: string
  value: string
}

function readStorage(kind: StorageKind): StorageEntry[] {
  if (typeof window === "undefined") return []
  try {
    if (kind === "cookies") {
      if (!document.cookie) return []
      return document.cookie
        .split(";")
        .map((c) => {
          const idx = c.indexOf("=")
          if (idx === -1) return { key: c.trim(), value: "" }
          const key = decodeURIComponent(c.slice(0, idx).trim())
          const value = decodeURIComponent(c.slice(idx + 1).trim())
          return { key, value }
        })
        .sort((a, b) => a.key.localeCompare(b.key))
    }

    const store = kind === "local" ? window.localStorage : window.sessionStorage
    const entries: StorageEntry[] = []
    for (let i = 0; i < store.length; i++) {
      const key = store.key(i)
      if (key !== null) {
        entries.push({ key, value: store.getItem(key) ?? "" })
      }
    }
    return entries.sort((a, b) => a.key.localeCompare(b.key))
  } catch {
    return []
  }
}

function writeStorageItem(kind: StorageKind, key: string, value: string) {
  if (kind === "cookies") {
    document.cookie = `${encodeURIComponent(key)}=${encodeURIComponent(value)}; path=/`
  } else {
    const store = kind === "local" ? window.localStorage : window.sessionStorage
    store.setItem(key, value)
  }
}

function removeStorageItem(kind: StorageKind, key: string) {
  if (kind === "cookies") {
    document.cookie = `${encodeURIComponent(key)}=; path=/; max-age=0`
  } else {
    const store = kind === "local" ? window.localStorage : window.sessionStorage
    store.removeItem(key)
  }
}

export function StoragePanel() {
  const [kind, setKind] = useState<StorageKind>("local")
  const [entries, setEntries] = useState<StorageEntry[]>([])
  const [query, setQuery] = useState("")
  const [editingKey, setEditingKey] = useState<string | null>(null)
  const [editValue, setEditValue] = useState("")
  const [adding, setAdding] = useState(false)
  const [newKey, setNewKey] = useState("")
  const [newValue, setNewValue] = useState("")

  const refresh = useCallback(() => {
    setEntries(readStorage(kind))
  }, [kind])

  useEffect(() => {
    refresh()
    setEditingKey(null)
    setAdding(false)
  }, [refresh])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return entries
    return entries.filter((e) => e.key.toLowerCase().includes(q) || e.value.toLowerCase().includes(q))
  }, [entries, query])

  const handleSaveEdit = (key: string) => {
    writeStorageItem(kind, key, editValue)
    setEditingKey(null)
    refresh()
  }

  const handleAdd = () => {
    if (!newKey.trim()) return
    writeStorageItem(kind, newKey.trim(), newValue)
    setNewKey("")
    setNewValue("")
    setAdding(false)
    refresh()
  }

  const handleDelete = (key: string) => {
    removeStorageItem(kind, key)
    refresh()
  }

  return (
    <div className="min-h-0 flex h-full flex-col">
      <div className="gap-2 px-3 py-2 flex flex-wrap items-center border-b border-border/70">
        <div className="p-0.5 flex items-center rounded-md border border-border bg-accent/40 text-[11px]">
          {(
            [
              { id: "local", label: "localStorage" },
              { id: "session", label: "sessionStorage" },
              { id: "cookies", label: "Cookies" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setKind(item.id)}
              className={cn("rounded px-2 py-0.5 font-mono transition-colors", kind === item.id ? "shadow-xs bg-background text-foreground" : "text-muted-foreground hover:text-foreground")}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="relative min-w-[140px] flex-1">
          <IconSearch className="start-2.5 size-3.5 pointer-events-none absolute top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input size="s" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filter keys..." className="ps-8 pe-7 font-mono" />
          {query && (
            <button type="button" onClick={() => setQuery("")} className="end-2 absolute top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
              <IconX className="size-3" />
            </button>
          )}
        </div>

        <Button variant="ghost" onClick={() => setAdding((v) => !v)} aria-label="Add entry">
          <IconPlus className="size-3.5" />
          <span>Add</span>
        </Button>

        <Button variant="ghost" onClick={refresh} aria-label="Refresh">
          <IconRefresh className="size-3.5" />
        </Button>
      </div>

      {adding && (
        <div className="gap-2 px-3 py-2 flex flex-wrap items-center border-b border-border/70 bg-accent/30">
          <Input size="s" value={newKey} onChange={(e) => setNewKey(e.target.value)} placeholder="Key" className="min-w-[120px] flex-1 font-mono" />
          <Input size="s" value={newValue} onChange={(e) => setNewValue(e.target.value)} placeholder="Value" className="min-w-[160px] flex-[2] font-mono" />
          <Button onClick={handleAdd}>Save</Button>
          <Button variant="ghost" onClick={() => setAdding(false)}>
            Cancel
          </Button>
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto">
        {filtered.length === 0 ? (
          <div className="p-6 text-xs flex h-full items-center justify-center font-mono text-muted-foreground">No entries found.</div>
        ) : (
          filtered.map((entry) => {
            const isEditing = editingKey === entry.key
            return (
              <div key={entry.key} className="gap-2 px-3 py-2 flex items-start border-b border-border/40 font-mono text-[11px] hover:bg-accent/30">
                <span className="font-semibold w-1/3 shrink-0 truncate text-foreground">{entry.key}</span>

                <div className="min-w-0 flex-1">
                  {isEditing ? (
                    <div className="gap-1.5 flex items-center">
                      <Input size="xs" value={editValue} onChange={(e) => setEditValue(e.target.value)} className="flex-1 font-mono" />
                      <Tooltip delayDuration={200}>
                        <TooltipTrigger>
                          <button type="button" onClick={() => handleSaveEdit(entry.key)} aria-label="Save" className="rounded p-1 text-emerald-400 hover:bg-accent">
                            <IconCheck className="size-3.5" />
                          </button>
                        </TooltipTrigger>
                        <TooltipContent>Save</TooltipContent>
                      </Tooltip>
                      <Tooltip delayDuration={200}>
                        <TooltipTrigger>
                          <button type="button" onClick={() => setEditingKey(null)} aria-label="Cancel" className="rounded p-1 text-muted-foreground hover:bg-accent">
                            <IconX className="size-3.5" />
                          </button>
                        </TooltipTrigger>
                        <TooltipContent>Cancel</TooltipContent>
                      </Tooltip>
                    </div>
                  ) : (
                    <span className="break-all text-muted-foreground">{entry.value || <em className="opacity-50">(empty)</em>}</span>
                  )}
                </div>

                {!isEditing && (
                  <div className="gap-0.5 flex shrink-0 items-center">
                    <Tooltip delayDuration={200}>
                      <TooltipTrigger>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingKey(entry.key)
                            setEditValue(entry.value)
                          }}
                          aria-label="Edit"
                          className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                        >
                          <IconEdit className="size-3.5" />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent>Edit</TooltipContent>
                    </Tooltip>
                    <Tooltip delayDuration={200}>
                      <TooltipTrigger>
                        <button type="button" onClick={() => handleDelete(entry.key)} aria-label="Delete" className="rounded p-1 hover:text-rose-400 text-muted-foreground hover:bg-accent">
                          <IconTrash className="size-3.5" />
                        </button>
                      </TooltipTrigger>
                      <TooltipContent>Delete</TooltipContent>
                    </Tooltip>
                  </div>
                )}
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
