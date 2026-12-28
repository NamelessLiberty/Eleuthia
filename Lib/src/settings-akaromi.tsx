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
  Dialog,
  DialogAction,
  DialogCancel,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  PasswordInput,
  PasswordStrength,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  Textarea,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  IconBell,
  IconChevronLeft,
  IconChevronRight,
  IconDownload,
  IconFileImport,
  IconFolder,
  IconFolderPlus,
  IconKeyRotate,
  IconLock,
  IconPlus,
  IconShieldCheck,
  IconTrash,
  IconUpload,
  IconUserPlus,
  IconUsersGroup,
  IconVault,
} from "@NamelessLiberty/hephaestus"
import { useEleuthia } from "./eleuthia-provider"
import { PASSWORD_RULE_COUNT, evaluatePasswordStrength } from "./password-strength"
import { AppNotificationsSettings } from "./settings-notifications"
import type { AppSettingsTab } from "./settings-types"
import {
  formatAkaromiFingerprint,
  getRemoteAkaromiSnapshot,
  remoteCancelMember,
  remoteChangeMasterPassword,
  remoteConfirmMember,
  remoteCreateFolder,
  remoteCreateVault,
  remoteDeleteFolder,
  remoteDeleteVault,
  remoteDisablePin,
  remoteEnablePin,
  remoteExportVault,
  remoteImportFile,
  remoteLoadMeta,
  remoteLock,
  remotePrepareInvite,
  remoteRotatePersonalKey,
  remoteRotateSharedVaultKey,
  remoteSendInvite,
  remoteUnlockWithPassword,
  remoteUnlockWithPin,
  remoteUpdateMemberRole,
  remoteUpdateSettings,
  remoteUpdateVaultMeta,
  subscribeRemoteAkaromi,
  type RemoteAkaromiSnapshot,
  type RemoteKdfType,
  type RemoteVault,
  type RemoteVaultRole,
} from "./akaromi-remote"

function useRemoteAkaromi(): RemoteAkaromiSnapshot {
  const { user } = useEleuthia()
  const snap = React.useSyncExternalStore(
    subscribeRemoteAkaromi,
    getRemoteAkaromiSnapshot,
    getRemoteAkaromiSnapshot,
  )
  React.useEffect(() => {
    void remoteLoadMeta(user?.id ?? null)
  }, [user?.id])
  return snap
}

function downloadBlob(fileName: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = fileName
  a.click()
  URL.revokeObjectURL(url)
}

function RemoteUnlockCard({ snap }: { snap: RemoteAkaromiSnapshot }) {
  const [password, setPassword] = React.useState("")
  const [pin, setPin] = React.useState("")
  const [usePin, setUsePin] = React.useState(snap.pinEnabled)
  const [err, setErr] = React.useState<string | null>(null)

  React.useEffect(() => {
    setUsePin(snap.pinEnabled)
  }, [snap.pinEnabled])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErr(null)
    if (usePin) {
      const res = await remoteUnlockWithPin(pin)
      setPin("")
      if (!res.ok) {
        setErr(res.wiped ? "PIN cleared. Use your Master Password." : `Incorrect PIN. ${res.remainingAttempts} attempts left.`)
        if (res.wiped) setUsePin(false)
      }
      return
    }
    try {
      await remoteUnlockWithPassword(password)
      setPassword("")
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Failed to unlock vault")
    }
  }

  return (
    <Card>
      <CardHeader>
        <div className="gap-2 flex items-center">
          <IconLock className="size-4 text-primary" aria-hidden="true" />
          <CardTitle>Unlock Akaromi</CardTitle>
        </div>
        <CardDescription>
          {snap.account && !snap.account.initialized
            ? "Initialize your vault in Akaromi first."
            : "Unlock to manage vaults, folders, PIN, keys, and import/export."}
        </CardDescription>
      </CardHeader>
      {(!snap.account || snap.account.initialized) && (
        <CardContent>
          <form onSubmit={(e) => void submit(e)} className="space-y-3 max-w-sm">
            {snap.pinEnabled && (
              <div className="gap-2 p-1 grid grid-cols-2 rounded-xl border border-border bg-surface/50">
                <button
                  type="button"
                  onClick={() => setUsePin(true)}
                  className={usePin ? "rounded-lg py-1 text-xs font-semibold bg-background" : "rounded-lg py-1 text-xs text-muted-foreground"}
                >
                  PIN
                </button>
                <button
                  type="button"
                  onClick={() => setUsePin(false)}
                  className={!usePin ? "rounded-lg py-1 text-xs font-semibold bg-background" : "rounded-lg py-1 text-xs text-muted-foreground"}
                >
                  Master Password
                </button>
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="rem-unlock-pw">{usePin ? "PIN" : "Master Password"}</Label>
              <PasswordInput
                id="rem-unlock-pw"
                value={usePin ? pin : password}
                placeholder={usePin ? "Enter PIN" : "Enter Master Password"}
                onChange={(e) => (usePin ? setPin(e.target.value) : setPassword(e.target.value))}
              />
            </div>
            {(err || snap.error) && <p className="text-xs text-destructive">{err ?? snap.error}</p>}
            <Button type="submit" size="s" disabled={snap.busy}>
              <IconLock className="size-3.5" aria-hidden="true" />
              <span>{snap.busy ? "Unlocking…" : "Unlock"}</span>
            </Button>
          </form>
        </CardContent>
      )}
    </Card>
  )
}

function RemoteVaultDetail({
  snap,
  vault,
  onBack,
}: {
  snap: RemoteAkaromiSnapshot
  vault: RemoteVault
  onBack: () => void
}) {
  const canManage = vault.role === "owner" || vault.role === "admin"
  const isOwner = vault.role === "owner"
  const vaultFolders = snap.folders.filter((f) => f.vaultId === vault.id)

  const [name, setName] = React.useState(vault.meta.name)
  const [description, setDescription] = React.useState(vault.meta.description ?? "")
  const [newFolderName, setNewFolderName] = React.useState("")
  const [newFolderParent, setNewFolderParent] = React.useState("__root__")

  const [identifier, setIdentifier] = React.useState("")
  const [inviteRole, setInviteRole] = React.useState<Exclude<RemoteVaultRole, "owner">>("editor")
  const [customMessage, setCustomMessage] = React.useState("")
  const [lookupResult, setLookupResult] = React.useState<{
    targetUser: { id: string; username: string; displayName: string | null; avatarUrl: string | null }
    akaromiPublicKey: string | null
    initialized: boolean
  } | null>(null)
  const [busy, setBusy] = React.useState(false)
  const [feedback, setFeedback] = React.useState<{ ok: boolean; text: string } | null>(null)
  const [deleteOpen, setDeleteOpen] = React.useState(false)
  const [rotateOpen, setRotateOpen] = React.useState(false)
  const [removeMemberTarget, setRemoveMemberTarget] = React.useState<{ id: string; username: string } | null>(null)

  React.useEffect(() => {
    setName(vault.meta.name)
    setDescription(vault.meta.description ?? "")
    setLookupResult(null)
    setFeedback(null)
  }, [vault.id, vault.meta.description, vault.meta.name])

  return (
    <div className="space-y-4">
      <div className="gap-2 flex items-center justify-between">
        <Button type="button" variant="ghost" size="s" onClick={onBack}>
          <IconChevronLeft className="size-4" aria-hidden="true" />
          <span>All Vaults</span>
        </Button>
        <Badge variant="secondary" className="capitalize">
          {vault.isPersonal ? "Personal" : vault.role}
        </Badge>
      </div>

      <Card>
        <CardHeader>
          <div className="gap-2 flex items-center">
            <IconVault className="size-4 text-primary" aria-hidden="true" />
            <CardTitle>{vault.meta.name}</CardTitle>
          </div>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              if (!name.trim()) return
              setBusy(true)
              setFeedback(null)
              try {
                await remoteUpdateVaultMeta(vault.id, name.trim(), description.trim() || undefined)
                setFeedback({ ok: true, text: "Vault updated." })
              } catch (err) {
                setFeedback({ ok: false, text: err instanceof Error ? err.message : "Failed" })
              } finally {
                setBusy(false)
              }
            }}
            className="space-y-3"
          >
            <div className="space-y-1.5">
              <Label htmlFor="rv-name">Vault name</Label>
              <Input id="rv-name" value={name} readOnly={!canManage} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rv-desc">Description</Label>
              <Textarea id="rv-desc" rows={2} value={description} readOnly={!canManage} onChange={(e) => setDescription(e.target.value)} />
            </div>
            {canManage && (
              <Button type="submit" size="s" disabled={busy || !name.trim()}>
                Save Vault Details
              </Button>
            )}
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="gap-2 flex items-center">
            <IconFolder className="size-4 text-primary" aria-hidden="true" />
            <CardTitle>Folders</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {vaultFolders.length === 0 ? (
            <p className="text-xs text-muted-foreground">No folders yet in this vault.</p>
          ) : (
            <ul className="space-y-1.5">
              {vaultFolders.map((f) => {
                const parent = f.parentId ? vaultFolders.find((x) => x.id === f.parentId) : null
                return (
                  <li key={f.id} className="px-3 py-2 flex items-center justify-between rounded-xl border border-border bg-surface/50 text-xs">
                    <span className="gap-2 flex items-center">
                      <IconFolder className="size-3.5 text-muted-foreground" aria-hidden="true" />
                      <span className="font-medium">{f.name}</span>
                      {parent && <span className="text-muted-foreground">inside {parent.name}</span>}
                    </span>
                    {vault.role !== "viewer" && (
                      <Tooltip>
                        <TooltipTrigger>
                          <Button type="button" variant="ghost" size="s" iconOnly aria-label={`Delete folder ${f.name}`} onClick={() => void remoteDeleteFolder(f.id)}>
                            <IconTrash className="size-3.5 text-destructive" aria-hidden="true" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>Delete folder</TooltipContent>
                      </Tooltip>
                    )}
                  </li>
                )
              })}
            </ul>
          )}

          {vault.role !== "viewer" && (
            <div className="gap-2 pt-2 flex flex-wrap items-end border-t border-border">
              <div className="space-y-1 flex-1 min-w-36">
                <Label className="text-[11px] text-muted-foreground">New folder</Label>
                <Input value={newFolderName} placeholder="Folder name" onChange={(e) => setNewFolderName(e.target.value)} />
              </div>
              <div className="space-y-1 w-44">
                <Label className="text-[11px] text-muted-foreground">Parent</Label>
                <Select value={newFolderParent} onValueChange={setNewFolderParent}>
                  <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__root__">Top level</SelectItem>
                    {vaultFolders.map((f) => (
                      <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button
                type="button"
                size="s"
                disabled={!newFolderName.trim()}
                onClick={async () => {
                  await remoteCreateFolder(vault.id, newFolderName.trim(), newFolderParent === "__root__" ? null : newFolderParent)
                  setNewFolderName("")
                  setNewFolderParent("__root__")
                }}
              >
                <IconFolderPlus className="size-4" aria-hidden="true" />
                <span>Add</span>
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {!vault.isPersonal && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="gap-2 flex items-center">
                <IconUsersGroup className="size-4 text-primary" aria-hidden="true" />
                <CardTitle>Members &amp; Sharing</CardTitle>
              </div>
              <Badge variant="secondary">Key v{vault.keyVersion}</Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <ul className="space-y-2">
              {vault.members.map((m) => (
                <li key={m.id || m.userId} className="gap-2 px-3 py-2.5 flex flex-wrap items-center justify-between rounded-xl border border-border bg-surface/50 text-xs">
                  <div>
                    <div className="font-semibold">
                      {m.displayName || m.username} <span className="font-normal text-muted-foreground">@{m.username}</span>
                    </div>
                    <div className="gap-2 mt-0.5 flex items-center">
                      <Badge variant={m.status === "active" ? "primary" : "secondary"}>{m.status}</Badge>
                      <span className="capitalize text-muted-foreground">{m.role}</span>
                    </div>
                  </div>
                  <div className="gap-1.5 flex items-center">
                    {canManage && m.status === "accepted_awaiting_key" && m.publicKey && (
                      <Button type="button" size="s" onClick={() => void remoteConfirmMember(vault.id, m.id, m.publicKey!)}>
                        Grant Key
                      </Button>
                    )}
                    {isOwner && m.role !== "owner" && m.status === "active" && (
                      <Select value={m.role} onValueChange={(r) => void remoteUpdateMemberRole(vault.id, m.id, r as Exclude<RemoteVaultRole, "owner">)}>
                        <SelectTrigger className="w-24 h-8 text-xs"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="admin">Admin</SelectItem>
                          <SelectItem value="editor">Editor</SelectItem>
                          <SelectItem value="viewer">Viewer</SelectItem>
                        </SelectContent>
                      </Select>
                    )}
                    {canManage && m.role !== "owner" && (
                      <Tooltip>
                        <TooltipTrigger>
                          <Button
                            type="button"
                            variant="ghost"
                            size="s"
                            iconOnly
                            aria-label={`Remove ${m.username}`}
                            onClick={() => {
                              if (m.status === "active") setRemoveMemberTarget({ id: m.id, username: m.username })
                              else void remoteCancelMember(vault.id, m.id)
                            }}
                          >
                            <IconTrash className="size-3.5 text-destructive" aria-hidden="true" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>Remove member</TooltipContent>
                      </Tooltip>
                    )}
                  </div>
                </li>
              ))}
            </ul>

            {canManage && (
              <div className="space-y-3 pt-3 border-t border-border">
                <div className="gap-2 flex items-center text-xs font-semibold">
                  <IconUserPlus className="size-4 text-primary" aria-hidden="true" />
                  <span>Invite User</span>
                </div>
                <div className="gap-2 flex flex-wrap">
                  <Input value={identifier} placeholder="Exact username or email" className="flex-1 min-w-44" onChange={(e) => setIdentifier(e.target.value)} />
                  <Button
                    type="button"
                    variant="outline"
                    size="s"
                    disabled={busy || !identifier.trim()}
                    onClick={async () => {
                      setBusy(true)
                      setFeedback(null)
                      setLookupResult(null)
                      try {
                        setLookupResult(await remotePrepareInvite(vault.id, identifier.trim()))
                      } catch (err) {
                        setFeedback({ ok: false, text: err instanceof Error ? err.message : "Lookup failed" })
                      } finally {
                        setBusy(false)
                      }
                    }}
                  >
                    Lookup User
                  </Button>
                </div>

                {lookupResult && (
                  <div className="space-y-2.5 rounded-xl p-3 border border-primary/30 bg-primary/5">
                    <div className="text-xs">
                      Found <span className="font-semibold">@{lookupResult.targetUser.username}</span>{" "}
                      <Badge variant={lookupResult.initialized ? "primary" : "secondary"}>{lookupResult.initialized ? "Ready" : "Pending Setup"}</Badge>
                    </div>
                    <div className="gap-2 grid grid-cols-1 sm:grid-cols-2">
                      <Select value={inviteRole} onValueChange={(r) => setInviteRole(r as Exclude<RemoteVaultRole, "owner">)}>
                        <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {isOwner && <SelectItem value="admin">Admin</SelectItem>}
                          <SelectItem value="editor">Editor</SelectItem>
                          <SelectItem value="viewer">Viewer</SelectItem>
                        </SelectContent>
                      </Select>
                      <Input maxLength={280} value={customMessage} placeholder="Optional note" onChange={(e) => setCustomMessage(e.target.value)} />
                    </div>
                    <Button
                      type="button"
                      size="s"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true)
                        setFeedback(null)
                        try {
                          await remoteSendInvite(vault.id, lookupResult.targetUser.id, inviteRole, lookupResult.akaromiPublicKey, customMessage.trim() || undefined)
                          setIdentifier("")
                          setCustomMessage("")
                          setLookupResult(null)
                          setFeedback({ ok: true, text: "Invitation sent." })
                        } catch (err) {
                          setFeedback({ ok: false, text: err instanceof Error ? err.message : "Failed" })
                        } finally {
                          setBusy(false)
                        }
                      }}
                    >
                      <IconPlus className="size-4" aria-hidden="true" />
                      <span>Send Invite</span>
                    </Button>
                  </div>
                )}
              </div>
            )}

            {canManage && (
              <div className="gap-2 pt-3 border-t border-border flex flex-wrap items-center justify-between">
                <Button type="button" variant="outline" size="s" onClick={() => setRotateOpen(true)}>
                  <IconKeyRotate className="size-4" aria-hidden="true" />
                  <span>Rotate Vault Key</span>
                </Button>
                {isOwner && (
                  <Button type="button" variant="destructive" size="s" onClick={() => setDeleteOpen(true)}>
                    <IconTrash className="size-4" aria-hidden="true" />
                    <span>Delete Vault</span>
                  </Button>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {feedback && <p className={feedback.ok ? "text-xs text-primary" : "text-xs text-destructive"}>{feedback.text}</p>}

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete vault?</DialogTitle>
            <DialogDescription>This permanently removes the vault, all folders, and all items for every member.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogCancel>Cancel</DialogCancel>
            <DialogAction onClick={async () => { setDeleteOpen(false); await remoteDeleteVault(vault.id); onBack() }}>Delete Vault</DialogAction>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={rotateOpen} onOpenChange={setRotateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rotate Shared Vault Key?</DialogTitle>
            <DialogDescription>Generates a new vault key and re-seals access for active members.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogCancel>Cancel</DialogCancel>
            <DialogAction onClick={async () => { setRotateOpen(false); await remoteRotateSharedVaultKey(vault.id); setFeedback({ ok: true, text: "Vault key rotated." }) }}>Rotate Key</DialogAction>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(removeMemberTarget)} onOpenChange={(o) => !o && setRemoveMemberTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove @{removeMemberTarget?.username}?</DialogTitle>
            <DialogDescription>Removing this member rotates the vault key automatically.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogCancel>Cancel</DialogCancel>
            <DialogAction
              onClick={async () => {
                const target = removeMemberTarget
                setRemoveMemberTarget(null)
                if (target) {
                  await remoteRotateSharedVaultKey(vault.id, target.id)
                  setFeedback({ ok: true, text: `Removed @${target.username} and rotated vault key.` })
                }
              }}
            >
              Remove &amp; Rotate
            </DialogAction>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function AkaromiVaultsRemote() {
  const snap = useRemoteAkaromi()
  const [selectedVaultId, setSelectedVaultId] = React.useState<string | null>(null)
  const [name, setName] = React.useState("")
  const [description, setDescription] = React.useState("")
  const [busy, setBusy] = React.useState(false)
  const [msg, setMsg] = React.useState<string | null>(null)

  if (!snap.unlocked) return <RemoteUnlockCard snap={snap} />

  const selected = selectedVaultId ? snap.vaults.find((v) => v.id === selectedVaultId) ?? null : null
  if (selected) return <RemoteVaultDetail snap={snap} vault={selected} onBack={() => setSelectedVaultId(null)} />

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <div className="gap-2 flex items-center justify-between">
            <div className="gap-2 flex items-center">
              <IconPlus className="size-4 text-primary" aria-hidden="true" />
              <CardTitle>Create Vault</CardTitle>
            </div>
            <Tooltip>
              <TooltipTrigger>
                <Button type="button" variant="ghost" size="s" iconOnly aria-label="Lock vault" onClick={remoteLock}>
                  <IconLock className="size-4" aria-hidden="true" />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Lock vault</TooltipContent>
            </Tooltip>
          </div>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              if (!name.trim()) return
              setBusy(true)
              setMsg(null)
              try {
                const created = await remoteCreateVault(name.trim(), description.trim() || undefined)
                setName("")
                setDescription("")
                setSelectedVaultId(created.id)
              } catch (err) {
                setMsg(err instanceof Error ? err.message : "Failed")
              } finally {
                setBusy(false)
              }
            }}
            className="space-y-3"
          >
            <div className="gap-3 grid grid-cols-1 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="rcv-name">Vault name</Label>
                <Input id="rcv-name" value={name} placeholder="e.g. Homelab, Family, Work" onChange={(e) => setName(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="rcv-desc">Description</Label>
                <Input id="rcv-desc" value={description} placeholder="Optional description" onChange={(e) => setDescription(e.target.value)} />
              </div>
            </div>
            <Button type="submit" size="s" disabled={busy || !name.trim()}>
              <IconPlus className="size-4" aria-hidden="true" />
              <span>{busy ? "Creating…" : "Create Vault"}</span>
            </Button>
            {msg && <p className="text-xs text-destructive">{msg}</p>}
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Available Vaults</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {snap.vaults.map((v) => {
            const folderCount = snap.folders.filter((f) => f.vaultId === v.id).length
            const itemCount = snap.ciphers.filter((c) => c.vaultId === v.id && !c.deletedAt).length
            return (
              <button
                key={v.id}
                type="button"
                onClick={() => setSelectedVaultId(v.id)}
                className="gap-3 p-3 flex w-full cursor-pointer items-center justify-between rounded-xl border border-border bg-surface/50 text-start transition-colors hover:bg-accent/50"
              >
                <div className="gap-3 min-w-0 flex items-center">
                  <div className="size-9 rounded-xl flex shrink-0 items-center justify-center border border-border bg-background/70">
                    {v.isPersonal ? (
                      <IconVault className="size-4 text-primary" aria-hidden="true" />
                    ) : v.members.length > 1 ? (
                      <IconUsersGroup className="size-4 text-primary" aria-hidden="true" />
                    ) : (
                      <IconVault className="size-4" aria-hidden="true" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold truncate">{v.meta.name}</div>
                    <div className="text-xs text-muted-foreground truncate">
                      {itemCount} items · {folderCount} folders
                      {v.meta.description ? ` · ${v.meta.description}` : ""}
                    </div>
                  </div>
                </div>
                <div className="gap-2 flex shrink-0 items-center">
                  <Badge variant="secondary" className="capitalize">{v.isPersonal ? "Personal" : v.role}</Badge>
                  <IconChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
                </div>
              </button>
            )
          })}
        </CardContent>
      </Card>
    </div>
  )
}

function AkaromiLockingRemote() {
  const snap = useRemoteAkaromi()
  const [saving, setSaving] = React.useState(false)
  const [msg, setMsg] = React.useState<string | null>(null)
  const [pin, setPin] = React.useState("")
  const [persist, setPersist] = React.useState(false)
  const [pinMsg, setPinMsg] = React.useState<string | null>(null)

  const save = async (patch: { autoLockMinutes?: number; lockOnHidden?: boolean }) => {
    setSaving(true)
    setMsg(null)
    try {
      await remoteUpdateSettings(patch)
      setMsg("Saved")
      setTimeout(() => setMsg(null), 1500)
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Failed")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Vault Locking</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5 max-w-xs">
            <Label>Auto-lock after inactivity</Label>
            <Select value={String(snap.settings.autoLockMinutes)} onValueChange={(v) => void save({ autoLockMinutes: Number(v) })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="1">1 minute</SelectItem>
                <SelectItem value="5">5 minutes</SelectItem>
                <SelectItem value="15">15 minutes</SelectItem>
                <SelectItem value="30">30 minutes</SelectItem>
                <SelectItem value="60">1 hour</SelectItem>
                <SelectItem value="240">4 hours</SelectItem>
                <SelectItem value="0">On browser reload only</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <label className="gap-3 px-3 py-2.5 flex cursor-pointer items-center justify-between rounded-xl border border-border bg-surface/50">
            <span className="text-sm font-medium">Lock when tab is hidden</span>
            <Switch checked={snap.settings.lockOnHidden} disabled={saving} onCheckedChange={(c) => void save({ lockOnHidden: Boolean(c) })} />
          </label>
          {msg && <p className="text-xs text-primary">{msg}</p>}
        </CardContent>
      </Card>

      {!snap.unlocked ? (
        <RemoteUnlockCard snap={snap} />
      ) : (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Local PIN</CardTitle>
              <Badge variant={snap.pinEnabled ? "primary" : "secondary"}>{snap.pinEnabled ? "Enabled" : "Off"}</Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="gap-2 flex flex-wrap items-end">
              <div className="space-y-1.5 flex-1 min-w-44">
                <Label htmlFor="rpin-input">PIN (min 4 chars)</Label>
                <PasswordInput id="rpin-input" value={pin} placeholder="Enter PIN" onChange={(e) => setPin(e.target.value)} />
              </div>
              <Button
                type="button"
                disabled={pin.trim().length < 4}
                onClick={async () => {
                  await remoteEnablePin(pin, persist)
                  setPin("")
                  setPinMsg("PIN enabled.")
                }}
              >
                {snap.pinEnabled ? "Update PIN" : "Enable PIN"}
              </Button>
              {snap.pinEnabled && (
                <Button type="button" variant="outline" onClick={() => { remoteDisablePin(); setPinMsg("PIN disabled.") }}>
                  Disable
                </Button>
              )}
            </div>
            <label className="gap-2 text-xs flex cursor-pointer items-center justify-between rounded-xl p-3 border border-border bg-surface/50">
              <span>Keep PIN after page reload</span>
              <Switch checked={persist} onCheckedChange={(c) => setPersist(Boolean(c))} />
            </label>
            {pinMsg && <p className="text-xs text-primary">{pinMsg}</p>}
          </CardContent>
        </Card>
      )}
    </div>
  )
}

function AkaromiKeyRotationRemote() {
  const snap = useRemoteAkaromi()
  const [confirmOpen, setConfirmOpen] = React.useState(false)
  const [currentPw, setCurrentPw] = React.useState("")
  const [newPw, setNewPw] = React.useState("")
  const [kdfType, setKdfType] = React.useState<RemoteKdfType>("argon2id")
  const [busy, setBusy] = React.useState(false)
  const [feedback, setFeedback] = React.useState<{ ok: boolean; text: string } | null>(null)
  const newPwEval = React.useMemo(() => evaluatePasswordStrength(newPw), [newPw])

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Encryption Key</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="gap-3 grid grid-cols-1 sm:grid-cols-3">
            <div className="rounded-xl p-3 border border-border bg-surface/50">
              <div className="text-xs text-muted-foreground">Key Version</div>
              <div className="font-mono text-lg font-semibold">{snap.account?.keyVersion ? `v${snap.account.keyVersion}` : "—"}</div>
            </div>
            <div className="rounded-xl p-3 border border-border bg-surface/50">
              <div className="text-xs text-muted-foreground">KDF</div>
              <div className="font-mono text-sm font-semibold">{snap.account?.kdfParams?.kdfType ?? "—"}</div>
            </div>
            <div className="rounded-xl p-3 border border-border bg-surface/50">
              <div className="text-xs text-muted-foreground">Last Rotated</div>
              <div className="text-xs font-medium">{snap.account?.rotatedAt ? new Date(snap.account.rotatedAt).toLocaleString() : "Never"}</div>
            </div>
          </div>
          {snap.account?.publicKey && (
            <div className="rounded-xl p-3 border border-border bg-surface/50">
              <div className="text-xs text-muted-foreground">Fingerprint</div>
              <code className="font-mono text-xs break-all">{formatAkaromiFingerprint(snap.account.publicKey)}</code>
            </div>
          )}
        </CardContent>
      </Card>

      {!snap.unlocked ? (
        <RemoteUnlockCard snap={snap} />
      ) : (
        <Card>
          <CardHeader>
            <div className="gap-2 flex items-center">
              <IconKeyRotate className="size-4 text-primary" aria-hidden="true" />
              <CardTitle>Key Rotation</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="rrot-pw">Current Master Password</Label>
              <PasswordInput id="rrot-pw" value={currentPw} placeholder="Enter current master password" onChange={(e) => setCurrentPw(e.target.value)} />
            </div>
            <Button type="button" variant="outline" disabled={!currentPw || busy} onClick={() => setConfirmOpen(true)}>
              <IconKeyRotate className="size-4" aria-hidden="true" />
              <span>Rotate Encryption Key</span>
            </Button>

            <div className="pt-4 mt-2 space-y-3 border-t border-border">
              <div className="text-sm font-semibold">Master Password</div>
              <div className="gap-3 grid grid-cols-1 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="rnew-mp">New Master Password</Label>
                  <PasswordInput id="rnew-mp" value={newPw} placeholder="New password" onChange={(e) => setNewPw(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label>KDF</Label>
                  <Select value={kdfType} onValueChange={(v) => setKdfType(v as RemoteKdfType)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="argon2id">Argon2id</SelectItem>
                      <SelectItem value="pbkdf2-sha256">PBKDF2-SHA256</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              {newPw.length > 0 && (
                <PasswordStrength score={newPwEval.score} maxScore={PASSWORD_RULE_COUNT} strengthLabel={newPwEval.strengthLabel} rules={newPwEval.rules} />
              )}
              <Button
                type="button"
                disabled={!currentPw || newPw.length < 8 || busy}
                onClick={async () => {
                  setBusy(true)
                  setFeedback(null)
                  try {
                    await remoteChangeMasterPassword(currentPw, newPw, kdfType)
                    setCurrentPw("")
                    setNewPw("")
                    setFeedback({ ok: true, text: "Master password updated." })
                  } catch (err) {
                    setFeedback({ ok: false, text: err instanceof Error ? err.message : "Failed" })
                  } finally {
                    setBusy(false)
                  }
                }}
              >
                Update Master Password
              </Button>
            </div>
            {feedback && <p className={feedback.ok ? "text-xs text-primary" : "text-xs text-destructive"}>{feedback.text}</p>}
          </CardContent>
        </Card>
      )}

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rotate Encryption Key?</DialogTitle>
            <DialogDescription>Keep this tab open until rotation completes.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogCancel>Cancel</DialogCancel>
            <DialogAction
              onClick={async () => {
                setConfirmOpen(false)
                setBusy(true)
                setFeedback(null)
                try {
                  await remoteRotatePersonalKey(currentPw)
                  setCurrentPw("")
                  setFeedback({ ok: true, text: "Encryption key rotated." })
                } catch (err) {
                  setFeedback({ ok: false, text: err instanceof Error ? err.message : "Rotation failed" })
                } finally {
                  setBusy(false)
                }
              }}
            >
              Rotate Key
            </DialogAction>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function AkaromiImportExportRemote() {
  const snap = useRemoteAkaromi()
  const writableVaults = React.useMemo(() => snap.vaults.filter((v) => v.role !== "viewer"), [snap.vaults])
  const [targetVaultId, setTargetVaultId] = React.useState("")
  const [importPass, setImportPass] = React.useState("")
  const [exportFormat, setExportFormat] = React.useState<"akaromi-enc" | "iris" | "bitwarden" | "akaromi-json" | "csv">("akaromi-enc")
  const [exportPass, setExportPass] = React.useState("")
  const [busy, setBusy] = React.useState(false)
  const [msg, setMsg] = React.useState<string | null>(null)

  React.useEffect(() => {
    if (!targetVaultId && writableVaults[0]) setTargetVaultId(writableVaults[0].id)
  }, [targetVaultId, writableVaults])

  if (!snap.unlocked) return <RemoteUnlockCard snap={snap} />

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <div className="gap-2 flex items-center">
            <IconUpload className="size-4 text-primary" aria-hidden="true" />
            <CardTitle>Import</CardTitle>
          </div>
          <CardDescription>Iris Pass, Bitwarden, Akaromi JSON, and CSV.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="gap-3 grid grid-cols-1 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Target vault</Label>
              <Select value={targetVaultId} onValueChange={setTargetVaultId}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {writableVaults.map((v) => (
                    <SelectItem key={v.id} value={v.id}>{v.meta.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="rimp-pass">Passphrase (encrypted exports only)</Label>
              <PasswordInput id="rimp-pass" value={importPass} onChange={(e) => setImportPass(e.target.value)} />
            </div>
          </div>
          <Label className="gap-2 rounded-xl px-4 py-3 inline-flex cursor-pointer items-center border border-dashed border-border bg-surface/40 hover:bg-surface/80 text-sm font-medium">
            <IconFileImport className="size-4 text-primary" aria-hidden="true" />
            <span>{busy ? "Importing…" : "Choose file (.json, .csv)"}</span>
            <input
              type="file"
              accept=".json,.csv"
              className="sr-only"
              disabled={busy}
              onChange={async (e) => {
                const file = e.target.files?.[0]
                e.target.value = ""
                if (!file) return
                setBusy(true)
                setMsg(null)
                try {
                  const destId = targetVaultId || writableVaults[0]?.id
                  if (!destId) throw new Error("No writable vault selected")
                  const count = await remoteImportFile(destId, file.name, await file.text(), importPass || undefined)
                  setMsg(`Imported ${count} items.`)
                } catch (err) {
                  setMsg(err instanceof Error ? err.message : "Import failed")
                } finally {
                  setBusy(false)
                }
              }}
            />
          </Label>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="gap-2 flex items-center">
            <IconDownload className="size-4 text-primary" aria-hidden="true" />
            <CardTitle>Export</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="gap-3 grid grid-cols-1 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Format</Label>
              <Select value={exportFormat} onValueChange={(v) => setExportFormat(v as typeof exportFormat)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="akaromi-enc">Akaromi Encrypted (JSON)</SelectItem>
                  <SelectItem value="iris">Iris Pass (JSON)</SelectItem>
                  <SelectItem value="bitwarden">Bitwarden (JSON)</SelectItem>
                  <SelectItem value="akaromi-json">Akaromi Unencrypted (JSON)</SelectItem>
                  <SelectItem value="csv">CSV</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {exportFormat === "akaromi-enc" && (
              <div className="space-y-1.5">
                <Label htmlFor="rexp-pass">Backup passphrase</Label>
                <PasswordInput id="rexp-pass" value={exportPass} placeholder="Min 8 characters" onChange={(e) => setExportPass(e.target.value)} />
              </div>
            )}
          </div>
          <Button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              setMsg(null)
              try {
                const destId = targetVaultId || writableVaults[0]?.id
                if (!destId) throw new Error("No vault selected")
                const res = await remoteExportVault(destId, exportFormat, exportPass || undefined)
                downloadBlob(res.fileName, res.content, res.mime)
                setMsg(`Exported ${res.count} items.`)
              } catch (err) {
                setMsg(err instanceof Error ? err.message : "Export failed")
              } finally {
                setBusy(false)
              }
            }}
          >
            <IconDownload className="size-4" aria-hidden="true" />
            <span>Export Vault</span>
          </Button>
          {msg && <p className="text-xs text-primary">{msg}</p>}
        </CardContent>
      </Card>
    </div>
  )
}

function AkaromiNotificationsRemote() {
  return <AppNotificationsSettings appId="akaromi" appName="Akaromi" />
}

export const akaromiSettingsTabs: AppSettingsTab[] = [
  {
    id: "vaults",
    label: "Vaults",
    icon: <IconVault className="size-4" />,
    component: AkaromiVaultsRemote,
  },
  {
    id: "locking",
    label: "Vault Locking",
    icon: <IconLock className="size-4" />,
    component: AkaromiLockingRemote,
  },
  {
    id: "encryption",
    label: "Key Rotation",
    icon: <IconShieldCheck className="size-4" />,
    component: AkaromiKeyRotationRemote,
  },
  {
    id: "import-export",
    label: "Import / Export",
    icon: <IconFileImport className="size-4" />,
    component: AkaromiImportExportRemote,
  },
  {
    id: "notifications",
    label: "Notifications",
    icon: <IconBell className="size-4" />,
    component: AkaromiNotificationsRemote,
  },
]

export default akaromiSettingsTabs
