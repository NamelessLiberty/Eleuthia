"use client"

import * as React from "react"
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  IconSearch,
  Input,
  toast,
} from "@NamelessLiberty/hephaestus"
import { ROLES_API, getInitials } from "./types"
import type { AdminRoleRecord, RoleMemberRecord } from "./types"

export interface RoleMembersDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  role: AdminRoleRecord | null
  members: readonly RoleMemberRecord[]
  onChanged: () => Promise<void>
}

export function RoleMembersDialog({
  open,
  onOpenChange,
  role,
  members,
  onChanged,
}: RoleMembersDialogProps) {
  const [search, setSearch] = React.useState("")
  const [busyUserId, setBusyUserId] = React.useState<string | null>(null)

  React.useEffect(() => {
    if (open) setSearch("")
  }, [open])

  const filteredMembers = React.useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return members
    return members.filter((m) =>
      [m.username, m.displayName ?? "", m.email ?? ""].join(" ").toLowerCase().includes(q)
    )
  }, [members, search])

  const handleToggle = async (member: RoleMemberRecord, shouldAssign: boolean) => {
    if (!role) return
    setBusyUserId(member.id)
    try {
      const res = shouldAssign
        ? await fetch(`${ROLES_API}/users/${encodeURIComponent(member.id)}`, {
            method: "POST",
            credentials: "include",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ roleId: role.id }),
          })
        : await fetch(
            `${ROLES_API}/users/${encodeURIComponent(member.id)}/${encodeURIComponent(role.id)}`,
            {
              method: "DELETE",
              credentials: "include",
            }
          )

      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      toast.success(
        shouldAssign
          ? `Assigned "${role.name}" to @${member.username}`
          : `Removed "${role.name}" from @${member.username}`
      )
      await onChanged()
    } catch {
      toast.error("Failed to update role assignment")
    } finally {
      setBusyUserId(null)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="l">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2">
            <span>Members · {role?.name}</span>
            {role ? (
              <Badge variant={role.appId ? "outline" : "primary"} size="xs">
                {role.appId ?? "global"}
              </Badge>
            ) : null}
          </DialogTitle>
          <DialogDescription>
            Toggle which users hold this role. Changes take effect immediately.
          </DialogDescription>
        </DialogHeader>

        <div className="relative">
          <IconSearch
            className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            aria-label="Search members"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search users..."
            className="ps-9"
          />
        </div>

        <div className="max-h-72 space-y-1.5 overflow-y-auto pe-1">
          {filteredMembers.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">No users found.</p>
          ) : (
            filteredMembers.map((member) => {
              const assigned = Boolean(role && member.roles.some((r) => r.id === role.id))
              const display = member.displayName ?? member.username
              const id = `role-member-${member.id}`
              return (
                <label
                  key={member.id}
                  htmlFor={id}
                  className="flex cursor-pointer items-center justify-between gap-3 rounded-(--radius-sm) border border-border bg-(--surface-well)/50 px-3 py-2 transition-colors hover:border-border-strong"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Avatar size="xs">
                      {member.avatarUrl ? <AvatarImage src={member.avatarUrl} alt={display} /> : null}
                      <AvatarFallback>{getInitials(display)}</AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <div className="truncate text-xs font-medium text-foreground">{display}</div>
                      <div className="truncate text-[11px] text-muted-foreground">
                        @{member.username}
                        {member.email ? ` · ${member.email}` : ""}
                      </div>
                    </div>
                  </div>
                  <Checkbox
                    id={id}
                    size="s"
                    checked={assigned}
                    disabled={busyUserId === member.id}
                    onCheckedChange={(checked) => void handleToggle(member, checked)}
                  />
                </label>
              )
            })
          )}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
