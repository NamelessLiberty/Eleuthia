"use client"

import * as React from "react"
import type { RoleInfo } from "@NamelessLiberty/eleuthia-lib/react"
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  IconPlus,
  IconX,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toast,
} from "@NamelessLiberty/hephaestus"
import { ROLES_API } from "./types"

export interface RoleFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  role: RoleInfo | null
  defaultScope: string
  knownAppIds: readonly string[]
  onSaved: () => Promise<void>
}

const SCOPE_GLOBAL = "__global__"
const SCOPE_CUSTOM = "__custom__"
const QUICK_PERMISSIONS = ["*", "eleuthia.roles.manage", "users.read", "users.write"]

export function RoleFormDialog({
  open,
  onOpenChange,
  role,
  defaultScope,
  knownAppIds,
  onSaved,
}: RoleFormDialogProps) {
  const isEditing = Boolean(role)
  const [scopeChoice, setScopeChoice] = React.useState(SCOPE_GLOBAL)
  const [customAppId, setCustomAppId] = React.useState("")
  const [name, setName] = React.useState("")
  const [description, setDescription] = React.useState("")
  const [permissions, setPermissions] = React.useState<string[]>([])
  const [permInput, setPermInput] = React.useState("")
  const [submitting, setSubmitting] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  React.useEffect(() => {
    if (!open) return
    setError(null)
    setPermInput("")
    if (role) {
      setScopeChoice(role.appId ?? SCOPE_GLOBAL)
      setCustomAppId("")
      setName(role.name)
      setDescription(role.description ?? "")
      setPermissions([...role.permissions])
    } else {
      const initialScope =
        defaultScope && defaultScope !== "all" ? defaultScope : SCOPE_GLOBAL
      setScopeChoice(initialScope)
      setCustomAppId("")
      setName("")
      setDescription("")
      setPermissions([])
    }
  }, [open, role, defaultScope])

  const addPermissions = (raw: string) => {
    const tokens = raw
      .split(/[,\n\s]+/)
      .map((t) => t.trim())
      .filter(Boolean)
    if (tokens.length === 0) return
    setPermissions((prev) => {
      const seen = new Set(prev)
      const next = [...prev]
      for (const token of tokens) {
        if (!seen.has(token)) {
          seen.add(token)
          next.push(token)
        }
      }
      return next
    })
  }

  const removePermission = (perm: string) => {
    setPermissions((prev) => prev.filter((p) => p !== perm))
  }

  const handlePermKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault()
      if (permInput.trim()) {
        addPermissions(permInput)
        setPermInput("")
      }
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    const finalPermissions = [...permissions]
    if (permInput.trim()) {
      for (const token of permInput.split(/[,\n\s]+/).map((t) => t.trim()).filter(Boolean)) {
        if (!finalPermissions.includes(token)) finalPermissions.push(token)
      }
    }

    const resolvedAppId =
      scopeChoice === SCOPE_GLOBAL
        ? null
        : scopeChoice === SCOPE_CUSTOM
          ? customAppId.trim().toLowerCase()
          : scopeChoice.trim().toLowerCase()

    if (scopeChoice === SCOPE_CUSTOM && !resolvedAppId) {
      setError("Enter an app ID for this app-specific role.")
      return
    }

    setSubmitting(true)
    try {
      const res = await fetch(
        isEditing && role ? `${ROLES_API}/${encodeURIComponent(role.id)}` : ROLES_API,
        {
          method: isEditing ? "PATCH" : "POST",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(
            isEditing
              ? {
                  name: name.trim().toLowerCase(),
                  description: description.trim() || null,
                  permissions: finalPermissions,
                }
              : {
                  appId: resolvedAppId,
                  name: name.trim().toLowerCase(),
                  description: description.trim() || null,
                  permissions: finalPermissions,
                }
          ),
        }
      )

      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string }
        setError(body.error ?? `Request failed (${res.status})`)
        return
      }

      toast.success(isEditing ? `Updated role "${name.trim().toLowerCase()}"` : `Created role "${name.trim().toLowerCase()}"`)
      onOpenChange(false)
      await onSaved()
    } catch {
      setError("Network error while saving role")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="l">
        <DialogHeader>
          <DialogTitle>{isEditing ? `Edit role "${role?.name}"` : "Create role"}</DialogTitle>
          <DialogDescription>
            {isEditing
              ? `Update name, description, or permissions for this ${role?.appId ? `${role.appId}` : "shared global"} role.`
              : "Create a shared global role across all apps or scope it to a single app."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-4">
          {error ? (
            <div
              role="alert"
              className="rounded-(--radius-sm) border border-destructive/40 bg-[color-mix(in_srgb,var(--destructive)_12%,transparent)] px-3 py-2 text-xs text-destructive"
            >
              {error}
            </div>
          ) : null}

          {!isEditing ? (
            <div className="space-y-2">
              <Label htmlFor="admin-role-scope">Scope</Label>
              <Select value={scopeChoice} onValueChange={setScopeChoice}>
                <SelectTrigger id="admin-role-scope">
                  <SelectValue placeholder="Choose scope" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={SCOPE_GLOBAL}>Shared (Global — all apps)</SelectItem>
                  {knownAppIds.map((id) => (
                    <SelectItem key={id} value={id}>
                      App: {id}
                    </SelectItem>
                  ))}
                  <SelectItem value={SCOPE_CUSTOM}>Custom app ID…</SelectItem>
                </SelectContent>
              </Select>
              {scopeChoice === SCOPE_CUSTOM ? (
                <Input
                  aria-label="Custom app ID"
                  value={customAppId}
                  onChange={(e) => setCustomAppId(e.target.value)}
                  placeholder="e.g. amadeus, borealis, akaromi"
                />
              ) : null}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="admin-role-name">Role name</Label>
              <Input
                id="admin-role-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="admin, editor, moderator"
                maxLength={64}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="admin-role-desc">Description</Label>
              <Input
                id="admin-role-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Optional summary"
                maxLength={240}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="admin-role-perm-input">Permissions</Label>
            <div className="flex items-center gap-2">
              <Input
                id="admin-role-perm-input"
                value={permInput}
                onChange={(e) => setPermInput(e.target.value)}
                onKeyDown={handlePermKeyDown}
                placeholder="posts.write, media.*, *"
              />
              <Button
                type="button"
                variant="outline"
                size="m"
                startIcon={<IconPlus className="size-3.5" />}
                onClick={() => {
                  addPermissions(permInput)
                  setPermInput("")
                }}
              >
                Add
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Press Enter or comma to add. Supports exact keys,{" "}
              <code className="rounded-(--radius-xs) bg-(--surface-well) px-1 py-0.5 text-[11px]">
                namespace.*
              </code>
              , and{" "}
              <code className="rounded-(--radius-xs) bg-(--surface-well) px-1 py-0.5 text-[11px]">
                *
              </code>
              .
            </p>

            <div className="flex flex-wrap gap-1.5">
              {QUICK_PERMISSIONS.filter((p) => !permissions.includes(p)).map((perm) => (
                <button
                  key={perm}
                  type="button"
                  onClick={() => addPermissions(perm)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-(--radius-sm) border border-dashed border-border-strong px-2 py-0.5 text-[11px] text-muted-foreground transition-colors hover:border-primary hover:text-foreground"
                >
                  <IconPlus className="size-2.5" aria-hidden="true" />
                  <span>{perm}</span>
                </button>
              ))}
            </div>

            {permissions.length > 0 ? (
              <div className="flex flex-wrap gap-1.5 rounded-(--radius-sm) border border-border bg-(--surface-well)/50 p-2.5">
                {permissions.map((perm) => (
                  <Badge
                    key={perm}
                    variant={perm === "*" ? "warning" : "dim"}
                    size="s"
                    className="gap-1"
                  >
                    <span>{perm}</span>
                    <button
                      type="button"
                      aria-label={`Remove permission ${perm}`}
                      onClick={() => removePermission(perm)}
                      className="cursor-pointer opacity-70 hover:opacity-100"
                    >
                      <IconX className="size-3" aria-hidden="true" />
                    </button>
                  </Badge>
                ))}
              </div>
            ) : null}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={submitting}>
              {isEditing ? "Save role" : "Create role"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
