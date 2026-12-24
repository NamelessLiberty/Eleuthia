import type { Metadata } from "next"
import { AdminGuard } from "../../../components/admin/admin-guard"
import { UsersManager } from "../../../components/admin/users-manager"

export const metadata: Metadata = {
  title: "Users · Admin",
  description: "Manage Eleuthia users, active sessions, and assigned roles.",
}

export default function AdminUsersPage() {
  return (
    <AdminGuard>
      <UsersManager />
    </AdminGuard>
  )
}
