"use client"

import * as React from "react"
import type { RoleInfo } from "@NamelessLiberty/eleuthia-lib/react"
import {
  Badge,
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  IconKey,
  Input,
  Label,
  toast,
} from "@NamelessLiberty/hephaestus"
import { generateStrongPassword } from "../auth/auth-helpers"
import { ADMIN_USERS_API, groupRolesByScope } from "./types"
import type { AdminUserRecord } from "./types"

export interface UserFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  user: AdminUserRecord | null
  availableRoles: readonly RoleInfo[]
  onSaved: () => Promise<void>
}

export function UserFormDialog({
  open,
  onOpenChange,
  user,
  availableRoles,
  onSaved,
}: UserFormDialogProps) {
  const isEditing = Boolean(user)
  const [username, setUsername] = React.useState("")
  const [email, setEmail] = React.useState("")
  const [displayName, setDisplayName] = React.useState("")
  const [password, setPassword] = React.useState("")
  const [selectedRoleIds, setSelectedRoleIds] = React.useState<Set<string>>(new Set())
  const [submitting, setSubmitting] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  React.useEffect(() => {
    if (!open) return
    setError(null)
    if (user) {
      setUsername(user.username)
      setEmail(user.email ?? "")
      setDisplayName(user.displayName ?? "")
      setPassword("")
      setSelectedRoleIds(new Set(user.roles.map((r) => r.id)))
    } else {
      setUsername("")
      setEmail("")
      setDisplayName("")
      setPassword("")
      setSelectedRoleIds(new Set())
    }
  }, [open, user])

  const roleGroups = React.useMemo(() => groupRolesByScope(availableRoles), [availableRoles])

  const toggleRole = (roleId: string, checked: boolean) => {
    setSelectedRoleIds((prev) => {
      const next = new Set(prev)
      if (checked) next.add(roleId)
      else next.delete(roleId)
      return next
    })
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSubmitting(true)

    try {
      const roleIds = [...selectedRoleIds]
      const payload: Record<string, unknown> = {
        username: username.trim(),
        email: email.trim() || null,
        displayName: displayName.trim() || null,
        roleIds,
      }
      if (!isEditing || password.length > 0) {
        payload.password = password
      }

      const res = await fetch(
        isEditing && user ? `${ADMIN_USERS_API}/${encodeURIComponent(user.id)}` : ADMIN_USERS_API,
        {
          method: isEditing ? "PATCH" : "POST",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload),
        }
      )

      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string }
        setError(body.error ?? `Request failed (${res.status})`)
        return
      }

      toast.success(isEditing ? `Updated @${username.trim()}` : `Created @${username.trim()}`)
      onOpenChange(false)
      await onSaved()
    } catch {
      setError("Network error while saving user")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="xl">
        <DialogHeader>
          <DialogTitle>{isEditing ? `Edit @${user?.username}` : "Create user"}</DialogTitle>
          <DialogDescription>
            {isEditing
              ? "Update account details, reset password, or assign global and app-specific roles."
              : "Provision a new Eleuthia account and assign its initial roles."}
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

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="admin-user-username">Username</Label>
              <Input
                id="admin-user-username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="iris"
                minLength={3}
                maxLength={64}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="admin-user-display-name">Display name</Label>
              <Input
                id="admin-user-display-name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Optional"
                maxLength={120}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="admin-user-email">Email</Label>
            <Input
              id="admin-user-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="iris@example.com"
              required={!isEditing}
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="admin-user-password">
                {isEditing ? "New password (optional)" : "Password"}
              </Label>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                startIcon={<IconKey className="size-3" />}
                onClick={() => setPassword(generateStrongPassword())}
              >
                Generate
              </Button>
            </div>
            <Input
              id="admin-user-password"
              type="text"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={
                isEditing
                  ? "Leave blank to keep current password"
                  : "12+ chars, upper, lower, 2 digits, symbol"
              }
              required={!isEditing}
            />
            {isEditing ? (
              <p className="text-xs text-muted-foreground">
                Setting a new password will sign this user out of all active sessions.
              </p>
            ) : null}
          </div>

          <div className="space-y-2.5 border-t border-border pt-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-foreground">Assigned roles</span>
              <span className="text-xs text-muted-foreground tabular-nums">
                {selectedRoleIds.size} selected
              </span>
            </div>

            {roleGroups.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No roles exist yet. Create roles in /admin/roles first.
              </p>
            ) : (
              <div className="max-h-56 space-y-3 overflow-y-auto pe-1">
                {roleGroups.map((group) => (
                  <div key={group.label} className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        {group.label}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      {group.roles.map((role) => {
                        const checked = selectedRoleIds.has(role.id)
                        const checkboxId = `user-role-${role.id}`
                        return (
                          <label
                            key={role.id}
                            htmlFor={checkboxId}
                            className="flex cursor-pointer items-start gap-2.5 rounded-(--radius-sm) border border-border bg-(--surface-well)/60 p-2.5 transition-colors hover:border-border-strong"
                          >
                            <Checkbox
                              id={checkboxId}
                              size="s"
                              checked={checked}
                              onCheckedChange={(val) => toggleRole(role.id, val)}
                            />
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="flex items-center gap-1.5">
                                <span className="truncate text-xs font-semibold text-foreground">
                                  {role.name}
                                </span>
                                <Badge variant={role.appId ? "outline" : "primary"} size="xs">
                                  {role.appId ?? "global"}
                                </Badge>
                              </div>
                              {role.description ? (
                                <p className="truncate text-[11px] text-muted-foreground">
                                  {role.description}
                                </p>
                              ) : null}
                            </div>
                          </label>
                        )
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={submitting}>
              {isEditing ? "Save changes" : "Create user"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
