"use client"

import * as React from "react"
import { useEleuthia } from "@NamelessLiberty/eleuthia-lib/react"
import type { RoleInfo } from "@NamelessLiberty/eleuthia-lib/react"
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Button,
  Card,
  CardContent,
  DataTable,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  IconEdit,
  IconLogout,
  IconSearch,
  IconTrash,
  IconUserPlus,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  toast,
} from "@NamelessLiberty/hephaestus"
import type { DataTableColumn } from "@NamelessLiberty/hephaestus"
import { AdminPageHeader } from "./admin-page-header"
import { ADMIN_USERS_API, ROLES_API, formatShortDate, getInitials } from "./types"
import type { AdminUserRecord, AdminUsersSummary } from "./types"
import { UserFormDialog } from "./user-form-dialog"

const EMPTY_SUMMARY: AdminUsersSummary = {
  totalUsers: 0,
  adminUsers: 0,
  mfaUsers: 0,
  activeSessions: 0,
}

export function UsersManager() {
  const { user: currentUser, refresh: refreshSession } = useEleuthia()
  const [users, setUsers] = React.useState<AdminUserRecord[]>([])
  const [roles, setRoles] = React.useState<RoleInfo[]>([])
  const [summary, setSummary] = React.useState<AdminUsersSummary>(EMPTY_SUMMARY)
  const [search, setSearch] = React.useState("")
  const [roleFilter, setRoleFilter] = React.useState("all")
  const [isLoading, setIsLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)
  const [busyId, setBusyId] = React.useState<string | null>(null)

  const [formOpen, setFormOpen] = React.useState(false)
  const [editingUser, setEditingUser] = React.useState<AdminUserRecord | null>(null)
  const [deleteTarget, setDeleteTarget] = React.useState<AdminUserRecord | null>(null)

  const loadData = React.useCallback(async () => {
    setIsLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams()
      if (search.trim()) params.set("search", search.trim())
      if (roleFilter !== "all") params.set("role", roleFilter)
      const qs = params.toString()

      const [usersRes, rolesRes] = await Promise.all([
        fetch(`${ADMIN_USERS_API}${qs ? `?${qs}` : ""}`, { credentials: "include" }),
        fetch(ROLES_API, { credentials: "include" }),
      ])

      if (!usersRes.ok) {
        const body = (await usersRes.json().catch(() => ({}))) as { error?: string }
        throw new Error(body.error ?? `Failed to load users (${usersRes.status})`)
      }

      const usersData = (await usersRes.json()) as {
        users?: AdminUserRecord[]
        summary?: AdminUsersSummary
      }
      setUsers(usersData.users ?? [])
      setSummary(usersData.summary ?? EMPTY_SUMMARY)

      if (rolesRes.ok) {
        const rolesData = (await rolesRes.json()) as { roles?: RoleInfo[] }
        setRoles(rolesData.roles ?? [])
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load users")
    } finally {
      setIsLoading(false)
    }
  }, [search, roleFilter])

  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadData()
    }, search ? 200 : 0)
    return () => window.clearTimeout(timer)
  }, [loadData, search])

  const handleRevokeSessions = async (target: AdminUserRecord) => {
    setBusyId(target.id)
    try {
      const res = await fetch(`${ADMIN_USERS_API}/${encodeURIComponent(target.id)}/sessions/revoke`, {
        method: "POST",
        credentials: "include",
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = (await res.json()) as { revokedCount?: number }
      toast.success(`Revoked ${data.revokedCount ?? 0} session(s) for @${target.username}`)
      await loadData()
    } catch {
      toast.error("Failed to revoke sessions")
    } finally {
      setBusyId(null)
    }
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    setBusyId(deleteTarget.id)
    try {
      const res = await fetch(`${ADMIN_USERS_API}/${encodeURIComponent(deleteTarget.id)}`, {
        method: "DELETE",
        credentials: "include",
      })
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string }
        throw new Error(body.error ?? `HTTP ${res.status}`)
      }
      toast.success(`Deleted @${deleteTarget.username}`)
      setDeleteTarget(null)
      await loadData()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete user")
    } finally {
      setBusyId(null)
    }
  }

  const handleSaved = React.useCallback(async () => {
    await loadData()
    await refreshSession()
  }, [loadData, refreshSession])

  const columns = React.useMemo<DataTableColumn<AdminUserRecord>[]>(
    () => [
      {
        key: "username",
        header: "User",
        label: "User",
        width: 260,
        minWidth: 200,
        sortable: true,
        cell: (row) => {
          const label = row.displayName ?? row.username
          const isSelf = currentUser?.id === row.id
          return (
            <div className="flex min-w-0 items-center gap-2.5">
              <Avatar size="s">
                {row.avatarUrl ? <AvatarImage src={row.avatarUrl} alt={label} /> : null}
                <AvatarFallback>{getInitials(label)}</AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="truncate font-medium text-foreground">{label}</span>
                  {isSelf ? (
                    <Badge variant="info" size="xs">
                      You
                    </Badge>
                  ) : null}
                </div>
                <div className="truncate text-xs text-muted-foreground">
                  @{row.username}
                  {row.email ? ` · ${row.email}` : ""}
                </div>
              </div>
            </div>
          )
        },
      },
      {
        key: "roles",
        header: "Roles",
        label: "Roles",
        width: 250,
        minWidth: 160,
        cell: (row) => {
          if (row.roles.length === 0) {
            return <span className="text-xs text-muted-foreground">None</span>
          }
          const visible = row.roles.slice(0, 3)
          const overflow = row.roles.length - visible.length
          return (
            <div className="flex flex-wrap gap-1">
              {visible.map((role) => (
                <Badge
                  key={role.id}
                  variant={role.appId ? "outline" : "primary"}
                  size="xs"
                >
                  {role.appId ? `${role.appId}:${role.name}` : role.name}
                </Badge>
              ))}
              {overflow > 0 ? (
                <Badge variant="dim" size="xs">
                  +{overflow}
                </Badge>
              ) : null}
            </div>
          )
        },
      },
      {
        key: "totpEnabled",
        header: "MFA",
        label: "MFA",
        width: 110,
        minWidth: 90,
        sortable: true,
        cell: (row) => {
          const enabled = row.totpEnabled || row.emailMfaEnabled
          return (
            <Badge variant={enabled ? "positive" : "dim"} size="xs">
              {enabled ? "Enabled" : "Off"}
            </Badge>
          )
        },
      },
      {
        key: "sessionCount",
        header: "Sessions",
        label: "Sessions",
        width: 100,
        minWidth: 80,
        sortable: true,
        numeric: true,
        align: "end",
        cell: (row) => <span className="tabular-nums text-sm">{row.sessionCount}</span>,
      },
      {
        key: "createdAt",
        header: "Joined",
        label: "Joined",
        width: 130,
        minWidth: 100,
        sortable: true,
        cell: (row) => (
          <span className="tabular-nums text-xs text-muted-foreground">
            {formatShortDate(row.createdAt)}
          </span>
        ),
      },
      {
        key: "id",
        header: "Actions",
        label: "Actions",
        width: 130,
        minWidth: 120,
        align: "end",
        cell: (row) => {
          const isSelf = currentUser?.id === row.id
          const isBusy = busyId === row.id
          return (
            <div className="flex items-center justify-end gap-1">
              <Tooltip>
                <TooltipTrigger>
                  <Button
                    type="button"
                    variant="icon"
                    size="s"
                    aria-label={`Edit ${row.username}`}
                    disabled={isBusy}
                    onClick={() => {
                      setEditingUser(row)
                      setFormOpen(true)
                    }}
                  >
                    <IconEdit className="size-4" aria-hidden="true" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Edit user &amp; roles</TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger>
                  <Button
                    type="button"
                    variant="icon"
                    size="s"
                    aria-label={`Revoke sessions for ${row.username}`}
                    disabled={isBusy || row.sessionCount === 0}
                    onClick={() => void handleRevokeSessions(row)}
                  >
                    <IconLogout className="size-4" aria-hidden="true" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>
                  {row.sessionCount > 0 ? "Revoke all sessions" : "No active sessions"}
                </TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger>
                  <Button
                    type="button"
                    variant="icon"
                    size="s"
                    aria-label={`Delete ${row.username}`}
                    disabled={isBusy || isSelf}
                    onClick={() => setDeleteTarget(row)}
                    className="text-destructive hover:text-destructive"
                  >
                    <IconTrash className="size-4" aria-hidden="true" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>
                  {isSelf ? "Cannot delete your own account" : "Delete user"}
                </TooltipContent>
              </Tooltip>
            </div>
          )
        },
      },
    ],
    [busyId, currentUser?.id]
  )

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8">
      <AdminPageHeader
        title="Users"
        description="Manage accounts, active sessions, and assigned global or app-specific roles."
        onRefresh={() => void loadData()}
        isRefreshing={isLoading}
        actions={
          <Button
            type="button"
            variant="primary"
            startIcon={<IconUserPlus className="size-4" />}
            onClick={() => {
              setEditingUser(null)
              setFormOpen(true)
            }}
          >
            Create user
          </Button>
        }
      />

      <section
        aria-label="User summary"
        className="grid grid-cols-2 gap-3 sm:grid-cols-4"
      >
        <Card effect="frost">
          <CardContent padding="m" className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">Total users</span>
            <span className="text-2xl font-semibold tabular-nums">{summary.totalUsers}</span>
          </CardContent>
        </Card>
        <Card effect="frost">
          <CardContent padding="m" className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">Global admins</span>
            <span className="text-2xl font-semibold tabular-nums">{summary.adminUsers}</span>
          </CardContent>
        </Card>
        <Card effect="frost">
          <CardContent padding="m" className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">MFA enabled</span>
            <span className="text-2xl font-semibold tabular-nums">{summary.mfaUsers}</span>
          </CardContent>
        </Card>
        <Card effect="frost">
          <CardContent padding="m" className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">Active sessions</span>
            <span className="text-2xl font-semibold tabular-nums">{summary.activeSessions}</span>
          </CardContent>
        </Card>
      </section>

      <Card effect="frost">
        <CardContent padding="m" className="flex flex-col gap-4">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-sm">
              <IconSearch
                className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                type="search"
                aria-label="Search users"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by username, email, or name"
                className="ps-9"
              />
            </div>
            <div className="w-full sm:w-52">
              <Select value={roleFilter} onValueChange={setRoleFilter}>
                <SelectTrigger aria-label="Filter by role">
                  <SelectValue placeholder="Filter by role" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All roles</SelectItem>
                  <SelectItem value="none">No roles</SelectItem>
                  {roles.map((role) => (
                    <SelectItem key={role.id} value={role.id}>
                      {role.appId ? `${role.appId}:${role.name}` : `${role.name} (global)`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <DataTable
            data={users}
            columns={columns}
            getRowId={(row) => row.id}
            caption="Eleuthia users"
            isLoading={isLoading}
            error={error}
            emptyMessage="No users match your current filter."
          />
        </CardContent>
      </Card>

      <UserFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        user={editingUser}
        availableRoles={roles}
        onSaved={handleSaved}
      />

      <Dialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent size="s">
          <DialogHeader>
            <DialogTitle>Delete @{deleteTarget?.username}?</DialogTitle>
            <DialogDescription>
              This permanently removes the user account along with all active sessions, API keys,
              passkeys, OAuth tokens, and role assignments.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={busyId === deleteTarget?.id}
              onClick={() => setDeleteTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              loading={busyId === deleteTarget?.id}
              onClick={() => void handleConfirmDelete()}
            >
              Delete user
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  )
}
