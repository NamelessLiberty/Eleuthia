import type { Metadata } from "next"
import { AdminGuard } from "../../../components/admin/admin-guard"
import { RolesManager } from "../../../components/admin/roles-manager"

export const metadata: Metadata = {
  title: "Roles · Admin",
  description: "Manage shared global roles and app-specific permissions.",
}

export default function AdminRolesPage() {
  return (
    <AdminGuard>
      <RolesManager />
    </AdminGuard>
  )
}
