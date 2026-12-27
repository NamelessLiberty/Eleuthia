"use client"

import * as React from "react"
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  IconCheck,
  IconEdit,
  IconShield,
  IconTrash,
  IconX,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Spinner,
  toast,
} from "@NamelessLiberty/hephaestus"
import type { RoleInfo } from "./permissions"
import { useApps } from "./react"
import { createEleuthiaTreaty, extractTreatyErrorMessage } from "./treaty"

interface MemberWithRoles {
  id: string
  username: string
  email: string | null
  displayName: string | null
  avatarUrl: string | null
  roles: RoleInfo[]
}

const SCOPE_GLOBAL = "__global__"

function parsePermissionList(raw: string): string[] {
  return raw
    .split(/[,\n]/)
    .map((p) => p.trim())
    .filter(Boolean)
}

export function EleuthiaAdminRolesSettings() {
  const api = React.useMemo(() => createEleuthiaTreaty("/elysia"), [])
  const { apps } = useApps()
  const [selectedScope, setSelectedScope] = React.useState<string>(SCOPE_GLOBAL)
  const [roles, setRoles] = React.useState<RoleInfo[]>([])
  const [members, setMembers] = React.useState<MemberWithRoles[]>([])
  const [loading, setLoading] = React.useState(true)
  const [forbidden, setForbidden] = React.useState(false)
  const [busy, setBusy] = React.useState(false)

  const [roleName, setRoleName] = React.useState("")
  const [roleDesc, setRoleDesc] = React.useState("")
  const [rolePerms, setRolePerms] = React.useState("")
  const [editingRole, setEditingRole] = React.useState<RoleInfo | null>(null)
  const [assignRoleByUser, setAssignRoleByUser] = React.useState<Record<string, string>>({})

  const scopeAppId = selectedScope === SCOPE_GLOBAL ? null : selectedScope

  const loadData = React.useCallback(async () => {
    setLoading(true)
    setForbidden(false)
    try {
      const [rolesRes, usersRes] = await Promise.all([
        api.roles.get({
          query: scopeAppId
            ? { appId: scopeAppId, includeGlobal: "true" }
            : { appId: "global" },
        }),
        api.admin.users.get({ query: { limit: 200 } }),
      ])

      if (rolesRes.error?.status === 403 || usersRes.error?.status === 403) {
        setForbidden(true)
        setRoles([])
        setMembers([])
        return
      }

      if (!rolesRes.error && rolesRes.data?.roles) {
        setRoles(rolesRes.data.roles)
      }
      if (!usersRes.error && usersRes.data?.users) {
        const mapped: MemberWithRoles[] = usersRes.data.users.map((u) => ({
          id: u.id,
          username: u.username,
          email: u.email,
          displayName: u.displayName,
          avatarUrl: u.avatarUrl,
          roles: scopeAppId
            ? u.roles.filter((r) => r.appId === null || r.appId === scopeAppId)
            : u.roles,
        }))
        setMembers(mapped)
      }
    } catch {
      toast.error("Failed to load roles and permissions")
    } finally {
      setLoading(false)
    }
  }, [api, scopeAppId])

  React.useEffect(() => {
    void loadData()
  }, [loadData])

  const resetForm = () => {
    setEditingRole(null)
    setRoleName("")
    setRoleDesc("")
    setRolePerms("")
  }

  const handleSaveRole = async (e: React.FormEvent) => {
    e.preventDefault()
    const name = roleName.trim()
    if (!name) return
    const permissions = parsePermissionList(rolePerms)
    setBusy(true)
    try {
      const { error } = editingRole
        ? await api.roles({ id: editingRole.id }).patch({
            name,
            description: roleDesc.trim() || null,
            permissions,
          })
        : await api.roles.post({
            appId: scopeAppId,
            name,
            description: roleDesc.trim() || null,
            permissions,
          })

      if (error) {
        throw new Error(extractTreatyErrorMessage(error, `HTTP ${String(error.status)}`))
      }
      toast.success(editingRole ? `Updated role "${name}"` : `Created role "${name}"`)
      resetForm()
      await loadData()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save role")
    } finally {
      setBusy(false)
    }
  }

  const handleDeleteRole = async (role: RoleInfo) => {
    setBusy(true)
    try {
      const { error } = await api.roles({ id: role.id }).delete()
      if (error) throw new Error(extractTreatyErrorMessage(error, `HTTP ${String(error.status)}`))
      toast.success(`Deleted role "${role.name}"`)
      if (editingRole?.id === role.id) resetForm()
      await loadData()
    } catch {
      toast.error("Failed to delete role")
    } finally {
      setBusy(false)
    }
  }

  const handleAssignRole = async (userId: string) => {
    const roleId = assignRoleByUser[userId]
    if (!roleId) return
    setBusy(true)
    try {
      const { error } = await api.roles.users({ userId }).post({ roleId })
      if (error) throw new Error(extractTreatyErrorMessage(error, `HTTP ${String(error.status)}`))
      toast.success("Role assigned")
      setAssignRoleByUser((prev) => ({ ...prev, [userId]: "" }))
      await loadData()
    } catch {
      toast.error("Failed to assign role")
    } finally {
      setBusy(false)
    }
  }

  const handleRemoveRole = async (userId: string, roleId: string) => {
    setBusy(true)
    try {
      const { error } = await api.roles.users({ userId })({ roleId }).delete()
      if (error) throw new Error(extractTreatyErrorMessage(error, `HTTP ${String(error.status)}`))
      toast.success("Role removed")
      await loadData()
    } catch {
      toast.error("Failed to remove role")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div id="roles-permissions" data-settings-section="roles-permissions" className="gap-4 pb-8 flex flex-col">
      <Card effect="frost">
        <CardHeader>
          <div className="gap-3 flex flex-wrap items-center justify-between">
            <div>
              <CardTitle className="gap-2 flex items-center">
                <IconShield className="size-4" />
                <span>Roles & Permissions</span>
              </CardTitle>
              <CardDescription>Manage shared global roles across all apps and app-specific roles for individual services.</CardDescription>
            </div>
            <div className="w-48">
              <Select value={selectedScope} onValueChange={setSelectedScope}>
                <SelectTrigger>
                  <SelectValue placeholder="Scope" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={SCOPE_GLOBAL}>Shared (Global)</SelectItem>
                  {apps.map((app) => (
                    <SelectItem key={app.id} value={app.id.toLowerCase()}>
                      {app.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent className="gap-4 flex flex-col">
          {loading ? (
            <div className="h-32 flex items-center justify-center">
              <Spinner />
            </div>
          ) : forbidden ? (
            <p className="text-sm text-muted-foreground">
              You need the <code className="rounded px-1 py-0.5 text-xs bg-surface">eleuthia.roles.manage</code> permission to manage roles for this scope.
            </p>
          ) : (
            <>
              <form onSubmit={(e) => void handleSaveRole(e)} className="gap-3 rounded-xl p-3 flex flex-col border border-border bg-surface/50">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold">{editingRole ? `Edit "${editingRole.name}" (${editingRole.appId ?? "global"})` : `New ${scopeAppId ? `${scopeAppId} role` : "shared role"}`}</span>
                  {editingRole ? (
                    <Button type="button" size="xs" variant="ghost" onClick={resetForm}>
                      Cancel
                    </Button>
                  ) : null}
                </div>
                <div className="gap-2 sm:grid-cols-2 grid grid-cols-1">
                  <div className="space-y-1">
                    <Label size="s">Role Name</Label>
                    <Input value={roleName} onChange={(e) => setRoleName(e.target.value)} placeholder="admin, editor, viewer" required />
                  </div>
                  <div className="space-y-1">
                    <Label size="s">Description</Label>
                    <Input value={roleDesc} onChange={(e) => setRoleDesc(e.target.value)} placeholder="Optional description" />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label size="s">Permissions (comma-separated, supports * and namespace.*)</Label>
                  <Input value={rolePerms} onChange={(e) => setRolePerms(e.target.value)} placeholder="posts.read, posts.write, media.*" />
                </div>
                <Button type="submit" size="s" disabled={busy || !roleName.trim()} className="self-start">
                  <IconCheck className="size-3.5" />
                  <span>{editingRole ? "Save Role" : "Create Role"}</span>
                </Button>
              </form>

              <div className="gap-2 flex flex-col">
                {roles.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No roles defined for this scope yet.</p>
                ) : (
                  roles.map((role) => (
                    <div key={role.id} className="gap-2 rounded-xl p-2.5 flex flex-wrap items-center justify-between border border-border bg-surface/40">
                      <div className="min-w-0 space-y-1 flex-1">
                        <div className="gap-1.5 flex flex-wrap items-center">
                          <span className="text-xs font-semibold">{role.name}</span>
                          <Badge variant={role.appId ? "outline" : undefined} size="xs">
                            {role.appId ?? "global"}
                          </Badge>
                          {role.permissions.map((perm) => (
                            <Badge key={perm} variant="outline" size="xs">
                              {perm}
                            </Badge>
                          ))}
                        </div>
                        {role.description ? <p className="text-[11px] text-muted-foreground">{role.description}</p> : null}
                      </div>
                      <div className="gap-1 flex items-center">
                        <Button
                          type="button"
                          size="xs"
                          variant="ghost"
                          disabled={busy}
                          onClick={() => {
                            setEditingRole(role)
                            setRoleName(role.name)
                            setRoleDesc(role.description ?? "")
                            setRolePerms(role.permissions.join(", "))
                          }}
                        >
                          <IconEdit className="size-3.5" />
                        </Button>
                        <Button type="button" size="xs" variant="ghost" disabled={busy} onClick={() => void handleDeleteRole(role)}>
                          <IconTrash className="size-3.5" />
                        </Button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="space-y-2 pt-3 border-t border-border">
                <div className="text-xs font-semibold">User Role Assignments</div>
                {members.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No users found.</p>
                ) : (
                  members.map((member) => {
                    const assignedIds = new Set(member.roles.map((r) => r.id))
                    const availableRoles = roles.filter((r) => !assignedIds.has(r.id))
                    return (
                      <div key={member.id} className="gap-2 rounded-xl p-2.5 flex flex-wrap items-center justify-between border border-border bg-surface/40">
                        <div className="min-w-0 space-y-1 flex-1">
                          <div className="text-xs font-semibold">
                            {member.displayName ?? member.username} <span className="font-normal text-muted-foreground">@{member.username}</span>
                          </div>
                          <div className="gap-1 flex flex-wrap">
                            {member.roles.length === 0 ? (
                              <span className="text-[11px] text-muted-foreground">No roles assigned</span>
                            ) : (
                              member.roles.map((role) => (
                                <Badge key={role.id} variant={role.appId ? "outline" : undefined} size="xs">
                                  <span>{role.appId ? `${role.appId}:${role.name}` : role.name}</span>
                                  <button type="button" aria-label={`Remove ${role.name}`} disabled={busy} onClick={() => void handleRemoveRole(member.id, role.id)} className="opacity-70 hover:opacity-100">
                                    <IconX className="size-2.5" />
                                  </button>
                                </Badge>
                              ))
                            )}
                          </div>
                        </div>
                        {availableRoles.length > 0 ? (
                          <div className="gap-1.5 flex items-center">
                            <div className="w-40">
                              <Select value={assignRoleByUser[member.id] ?? ""} onValueChange={(val) => setAssignRoleByUser((prev) => ({ ...prev, [member.id]: val }))}>
                                <SelectTrigger>
                                  <SelectValue placeholder="Add role..." />
                                </SelectTrigger>
                                <SelectContent>
                                  {availableRoles.map((role) => (
                                    <SelectItem key={role.id} value={role.id}>
                                      {role.appId ? `${role.appId}:${role.name}` : `${role.name} (global)`}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                            <Button type="button" size="xs" variant="outline" disabled={busy || !assignRoleByUser[member.id]} onClick={() => void handleAssignRole(member.id)}>
                              Assign
                            </Button>
                          </div>
                        ) : null}
                      </div>
                    )
                  })
                )}
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
