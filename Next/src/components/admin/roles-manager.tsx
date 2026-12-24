"use client"

import * as React from "react"
import { useApps, useEleuthia } from "@NamelessLiberty/eleuthia-lib/react"
import type { RoleInfo } from "@NamelessLiberty/eleuthia-lib/react"
import {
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
  IconPlus,
  IconSearch,
  IconTrash,
  IconUsers,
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
import { RoleFormDialog } from "./role-form-dialog"
import { RoleMembersDialog } from "./role-members-dialog"
import { ROLES_API } from "./types"
import type { AdminRoleRecord, RoleMemberRecord } from "./types"

const SCOPE_ALL = "all"
const SCOPE_GLOBAL = "__global__"

export function RolesManager() {
  const { apps } = useApps()
  const { refresh: refreshSession } = useEleuthia()
  const [roles, setRoles] = React.useState<RoleInfo[]>([])
  const [members, setMembers] = React.useState<RoleMemberRecord[]>([])
  const [scopeFilter, setScopeFilter] = React.useState(SCOPE_ALL)
  const [search, setSearch] = React.useState("")
  const [isLoading, setIsLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)
  const [busyId, setBusyId] = React.useState<string | null>(null)

  const [formOpen, setFormOpen] = React.useState(false)
  const [editingRole, setEditingRole] = React.useState<RoleInfo | null>(null)
  const [membersRoleId, setMembersRoleId] = React.useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = React.useState<AdminRoleRecord | null>(null)

  const loadData = React.useCallback(async () => {
    setIsLoading(true)
    setError(null)
    try {
      const [rolesRes, membersRes] = await Promise.all([
        fetch(ROLES_API, { credentials: "include" }),
        fetch(`${ROLES_API}/members`, { credentials: "include" }),
      ])

      if (!rolesRes.ok) {
        const body = (await rolesRes.json().catch(() => ({}))) as { error?: string }
        throw new Error(body.error ?? `Failed to load roles (${rolesRes.status})`)
      }

      const rolesData = (await rolesRes.json()) as { roles?: RoleInfo[] }
      setRoles(rolesData.roles ?? [])

      if (membersRes.ok) {
        const membersData = (await membersRes.json()) as { members?: RoleMemberRecord[] }
        setMembers(membersData.members ?? [])
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load roles")
    } finally {
      setIsLoading(false)
    }
  }, [])

  React.useEffect(() => {
    void loadData()
  }, [loadData])

  const knownAppIds = React.useMemo(() => {
    const ids = new Set<string>()
    for (const app of apps) ids.add(app.id.toLowerCase())
    for (const role of roles) {
      if (role.appId) ids.add(role.appId.toLowerCase())
    }
    return [...ids].sort((a, b) => a.localeCompare(b))
  }, [apps, roles])

  const memberCountByRole = React.useMemo(() => {
    const counts = new Map<string, number>()
    for (const member of members) {
      for (const role of member.roles) {
        counts.set(role.id, (counts.get(role.id) ?? 0) + 1)
      }
    }
    return counts
  }, [members])

  const tableRows = React.useMemo<AdminRoleRecord[]>(() => {
    const q = search.trim().toLowerCase()
    return roles
      .filter((r) => {
        if (scopeFilter === SCOPE_GLOBAL && r.appId !== null) return false
        if (scopeFilter !== SCOPE_ALL && scopeFilter !== SCOPE_GLOBAL && r.appId !== scopeFilter) {
          return false
        }
        if (q) {
          const hay = [r.name, r.description ?? "", r.appId ?? "global", ...r.permissions]
            .join(" ")
            .toLowerCase()
          if (!hay.includes(q)) return false
        }
        return true
      })
      .map((r) => ({ ...r, memberCount: memberCountByRole.get(r.id) ?? 0 }))
  }, [roles, scopeFilter, search, memberCountByRole])

  const activeMembersRole = React.useMemo(
    () => (membersRoleId ? tableRows.find((r) => r.id === membersRoleId) ?? null : null),
    [membersRoleId, tableRows]
  )

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    setBusyId(deleteTarget.id)
    try {
      const res = await fetch(`${ROLES_API}/${encodeURIComponent(deleteTarget.id)}`, {
        method: "DELETE",
        credentials: "include",
      })
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string }
        throw new Error(body.error ?? `HTTP ${res.status}`)
      }
      toast.success(`Deleted role "${deleteTarget.name}"`)
      setDeleteTarget(null)
      await loadData()
      await refreshSession()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to delete role")
    } finally {
      setBusyId(null)
    }
  }

  const handleChanged = React.useCallback(async () => {
    await loadData()
    await refreshSession()
  }, [loadData, refreshSession])

  const globalCount = React.useMemo(() => roles.filter((r) => r.appId === null).length, [roles])
  const appScopedCount = roles.length - globalCount

  const columns = React.useMemo<DataTableColumn<AdminRoleRecord>[]>(
    () => [
      {
        key: "name",
        header: "Role",
        label: "Role",
        width: 220,
        minWidth: 160,
        sortable: true,
        cell: (row) => (
          <div className="min-w-0">
            <div className="truncate font-semibold text-foreground">{row.name}</div>
            {row.description ? (
              <div className="truncate text-xs text-muted-foreground">{row.description}</div>
            ) : null}
          </div>
        ),
      },
      {
        key: "appId",
        header: "Scope",
        label: "Scope",
        width: 140,
        minWidth: 110,
        sortable: true,
        cell: (row) => (
          <Badge variant={row.appId ? "outline" : "primary"} size="xs">
            {row.appId ?? "global"}
          </Badge>
        ),
      },
      {
        key: "permissions",
        header: "Permissions",
        label: "Permissions",
        width: 300,
        minWidth: 180,
        cell: (row) => {
          if (row.permissions.length === 0) {
            return <span className="text-xs text-muted-foreground">None</span>
          }
          const visible = row.permissions.slice(0, 4)
          const overflow = row.permissions.length - visible.length
          return (
            <div className="flex flex-wrap gap-1">
              {visible.map((perm) => (
                <Badge key={perm} variant={perm === "*" ? "warning" : "dim"} size="xs">
                  {perm}
                </Badge>
              ))}
              {overflow > 0 ? (
                <Badge variant="ghost" size="xs">
                  +{overflow}
                </Badge>
              ) : null}
            </div>
          )
        },
      },
      {
        key: "memberCount",
        header: "Members",
        label: "Members",
        width: 100,
        minWidth: 80,
        sortable: true,
        numeric: true,
        align: "end",
        cell: (row) => <span className="tabular-nums text-sm">{row.memberCount}</span>,
      },
      {
        key: "id",
        header: "Actions",
        label: "Actions",
        width: 130,
        minWidth: 120,
        align: "end",
        cell: (row) => {
          const isBusy = busyId === row.id
          return (
            <div className="flex items-center justify-end gap-1">
              <Tooltip>
                <TooltipTrigger>
                  <Button
                    type="button"
                    variant="icon"
                    size="s"
                    aria-label={`Manage members for ${row.name}`}
                    disabled={isBusy}
                    onClick={() => setMembersRoleId(row.id)}
                  >
                    <IconUsers className="size-4" aria-hidden="true" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Manage members</TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger>
                  <Button
                    type="button"
                    variant="icon"
                    size="s"
                    aria-label={`Edit ${row.name}`}
                    disabled={isBusy}
                    onClick={() => {
                      setEditingRole(row)
                      setFormOpen(true)
                    }}
                  >
                    <IconEdit className="size-4" aria-hidden="true" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Edit role</TooltipContent>
              </Tooltip>

              <Tooltip>
                <TooltipTrigger>
                  <Button
                    type="button"
                    variant="icon"
                    size="s"
                    aria-label={`Delete ${row.name}`}
                    disabled={isBusy}
                    onClick={() => setDeleteTarget(row)}
                    className="text-destructive hover:text-destructive"
                  >
                    <IconTrash className="size-4" aria-hidden="true" />
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Delete role</TooltipContent>
              </Tooltip>
            </div>
          )
        },
      },
    ],
    [busyId]
  )

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8">
      <AdminPageHeader
        title="Roles"
        description="Define shared roles across all apps and app-specific roles for individual services."
        onRefresh={() => void loadData()}
        isRefreshing={isLoading}
        actions={
          <Button
            type="button"
            variant="primary"
            startIcon={<IconPlus className="size-4" />}
            onClick={() => {
              setEditingRole(null)
              setFormOpen(true)
            }}
          >
            Create role
          </Button>
        }
      />

      <section aria-label="Role summary" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card effect="frost">
          <CardContent padding="m" className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">Total roles</span>
            <span className="text-2xl font-semibold tabular-nums">{roles.length}</span>
          </CardContent>
        </Card>
        <Card effect="frost">
          <CardContent padding="m" className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">Shared (Global)</span>
            <span className="text-2xl font-semibold tabular-nums">{globalCount}</span>
          </CardContent>
        </Card>
        <Card effect="frost">
          <CardContent padding="m" className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">App-specific</span>
            <span className="text-2xl font-semibold tabular-nums">{appScopedCount}</span>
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
                aria-label="Search roles"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter by name, scope, or permission"
                className="ps-9"
              />
            </div>

            <div className="w-full sm:w-52">
              <Select value={scopeFilter} onValueChange={setScopeFilter}>
                <SelectTrigger aria-label="Filter by scope">
                  <SelectValue placeholder="Scope" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={SCOPE_ALL}>All scopes</SelectItem>
                  <SelectItem value={SCOPE_GLOBAL}>Shared (Global)</SelectItem>
                  {knownAppIds.map((id) => (
                    <SelectItem key={id} value={id}>
                      App: {id}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <DataTable
            data={tableRows}
            columns={columns}
            getRowId={(row) => row.id}
            caption="Eleuthia roles"
            isLoading={isLoading}
            error={error}
            emptyMessage="No roles match your current filter."
          />
        </CardContent>
      </Card>

      <RoleFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        role={editingRole}
        defaultScope={scopeFilter}
        knownAppIds={knownAppIds}
        onSaved={handleChanged}
      />

      <RoleMembersDialog
        open={Boolean(activeMembersRole)}
        onOpenChange={(open) => !open && setMembersRoleId(null)}
        role={activeMembersRole}
        members={members}
        onChanged={handleChanged}
      />

      <Dialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent size="s">
          <DialogHeader>
            <DialogTitle>Delete role &ldquo;{deleteTarget?.name}&rdquo;?</DialogTitle>
            <DialogDescription>
              {deleteTarget && deleteTarget.memberCount > 0
                ? `This role is currently assigned to ${deleteTarget.memberCount} user(s) and will be revoked from them immediately.`
                : "This permanently removes the role."}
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
              Delete role
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  )
}
