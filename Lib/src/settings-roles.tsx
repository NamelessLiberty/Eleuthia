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

interface MemberWithRoles {
  id: string
  username: string
  email: string | null
  displayName: string | null
  avatarUrl: string | null
  roles: RoleInfo[]
}

const API_BASE = "/elysia/eleuthia/roles"
const SCOPE_GLOBAL = "__global__"

function parsePermissionList(raw: string): string[] {
  return raw
    .split(/[,\n]/)
    .map((p) => p.trim())
    .filter(Boolean)
}

export function EleuthiaAdminRolesSettings() {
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
      const rolesQuery = scopeAppId ? `?appId=${encodeURIComponent(scopeAppId)}&includeGlobal=true` : "?appId=global"
      const membersQuery = scopeAppId ? `?appId=${encodeURIComponent(scopeAppId)}` : ""
      const [rolesRes, membersRes] = await Promise.all([
        fetch(`${API_BASE}${rolesQuery}`, { credentials: "include" }),
        fetch(`${API_BASE}/members${membersQuery}`, { credentials: "include" }),
      ])

      if (rolesRes.status === 403 || membersRes.status === 403) {
        setForbidden(true)
        setRoles([])
        setMembers([])
        return
      }

      if (rolesRes.ok) {
        const data = (await rolesRes.json()) as { roles?: RoleInfo[] }
        setRoles(data.roles ?? [])
      }
      if (membersRes.ok) {
        const data = (await membersRes.json()) as { members?: MemberWithRoles[] }
        setMembers(data.members ?? [])
      }
    } catch {
      toast.error("Failed to load roles and permissions")
    } finally {
      setLoading(false)
    }
  }, [scopeAppId])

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
      const res = editingRole
        ? await fetch(`${API_BASE}/${encodeURIComponent(editingRole.id)}`, {
            method: "PATCH",
            credentials: "include",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              name,
              description: roleDesc.trim() || null,
              permissions,
            }),
          })
        : await fetch(API_BASE, {
            method: "POST",
            credentials: "include",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              appId: scopeAppId,
              name,
              description: roleDesc.trim() || null,
              permissions,
            }),
          })

      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string }
        throw new Error(err.error ?? `HTTP ${res.status}`)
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
      const res = await fetch(`${API_BASE}/${encodeURIComponent(role.id)}`, {
        method: "DELETE",
        credentials: "include",
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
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
      const res = await fetch(`${API_BASE}/users/${encodeURIComponent(userId)}`, {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ roleId }),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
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
      const res = await fetch(`${API_BASE}/users/${encodeURIComponent(userId)}/${encodeURIComponent(roleId)}`, {
        method: "DELETE",
        credentials: "include",
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      toast.success("Role removed")
      await loadData()
    } catch {
      toast.error("Failed to remove role")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div id="roles-permissions" data-settings-section="roles-permissions" className="flex flex-col gap-4 pb-8">
      <Card effect="frost">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2">
                <IconShield className="size-4" />
                <span>Roles & Permissions</span>
              </CardTitle>
              <CardDescription>
                Manage shared global roles across all apps and app-specific roles for individual services.
              </CardDescription>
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
        <CardContent className="flex flex-col gap-4">
          {loading ? (
            <div className="flex h-32 items-center justify-center">
              <Spinner />
            </div>
          ) : forbidden ? (
            <p className="text-sm text-muted-foreground">
              You need the <code className="rounded bg-(--surface) px-1 py-0.5 text-xs">eleuthia.roles.manage</code>{" "}
              permission to manage roles for this scope.
            </p>
          ) : (
            <>
              <form
                onSubmit={(e) => void handleSaveRole(e)}
                className="flex flex-col gap-3 rounded-xl border border-(--border) bg-(--surface)/50 p-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold">
                    {editingRole
                      ? `Edit "${editingRole.name}" (${editingRole.appId ?? "global"})`
                      : `New ${scopeAppId ? `${scopeAppId} role` : "shared role"}`}
                  </span>
                  {editingRole ? (
                    <Button type="button" size="xs" variant="ghost" onClick={resetForm}>
                      Cancel
                    </Button>
                  ) : null}
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label className="text-xs">Role Name</Label>
                    <Input
                      value={roleName}
                      onChange={(e) => setRoleName(e.target.value)}
                      placeholder="admin, editor, viewer"
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs">Description</Label>
                    <Input
                      value={roleDesc}
                      onChange={(e) => setRoleDesc(e.target.value)}
                      placeholder="Optional description"
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Permissions (comma-separated, supports * and namespace.*)</Label>
                  <Input
                    value={rolePerms}
                    onChange={(e) => setRolePerms(e.target.value)}
                    placeholder="posts.read, posts.write, media.*"
                  />
                </div>
                <Button type="submit" size="s" disabled={busy || !roleName.trim()} className="self-start">
                  <IconCheck className="size-3.5" />
                  <span>{editingRole ? "Save Role" : "Create Role"}</span>
                </Button>
              </form>

              <div className="flex flex-col gap-2">
                {roles.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No roles defined for this scope yet.</p>
                ) : (
                  roles.map((role) => (
                    <div
                      key={role.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-(--border) bg-(--surface)/40 p-2.5"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-semibold">{role.name}</span>
                          <Badge variant={role.appId ? "outline" : undefined} className="text-[10px]">
                            {role.appId ?? "global"}
                          </Badge>
                          {role.permissions.map((perm) => (
                            <Badge key={perm} variant="outline" className="text-[10px]">
                              {perm}
                            </Badge>
                          ))}
                        </div>
                        {role.description ? (
                          <p className="text-[11px] text-muted-foreground">{role.description}</p>
                        ) : null}
                      </div>
                      <div className="flex items-center gap-1">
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
                        <Button
                          type="button"
                          size="xs"
                          variant="ghost"
                          disabled={busy}
                          onClick={() => void handleDeleteRole(role)}
                        >
                          <IconTrash className="size-3.5" />
                        </Button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="space-y-2 border-t border-(--border) pt-3">
                <div className="text-xs font-semibold">User Role Assignments</div>
                {members.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No users found.</p>
                ) : (
                  members.map((member) => {
                    const assignedIds = new Set(member.roles.map((r) => r.id))
                    const availableRoles = roles.filter((r) => !assignedIds.has(r.id))
                    return (
                      <div
                        key={member.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-(--border) bg-(--surface)/40 p-2.5"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="text-xs font-semibold">
                            {member.displayName ?? member.username}{" "}
                            <span className="font-normal text-muted-foreground">@{member.username}</span>
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {member.roles.length === 0 ? (
                              <span className="text-[11px] text-muted-foreground">No roles assigned</span>
                            ) : (
                              member.roles.map((role) => (
                                <Badge key={role.id} variant={role.appId ? "outline" : undefined} className="gap-1 text-[10px]">
                                  <span>{role.appId ? `${role.appId}:${role.name}` : role.name}</span>
                                  <button
                                    type="button"
                                    aria-label={`Remove ${role.name}`}
                                    disabled={busy}
                                    onClick={() => void handleRemoveRole(member.id, role.id)}
                                    className="opacity-70 hover:opacity-100"
                                  >
                                    <IconX className="size-2.5" />
                                  </button>
                                </Badge>
                              ))
                            )}
                          </div>
                        </div>
                        {availableRoles.length > 0 ? (
                          <div className="flex items-center gap-1.5">
                            <div className="w-40">
                              <Select
                                value={assignRoleByUser[member.id] ?? ""}
                                onValueChange={(val) =>
                                  setAssignRoleByUser((prev) => ({ ...prev, [member.id]: val }))
                                }
                              >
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
                            <Button
                              type="button"
                              size="xs"
                              variant="outline"
                              disabled={busy || !assignRoleByUser[member.id]}
                              onClick={() => void handleAssignRole(member.id)}
                            >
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
