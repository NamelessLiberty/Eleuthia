import { createElement } from "react"
import { hasRole } from "@NamelessLiberty/eleuthia-lib/react"
import { IconShield, IconUsers } from "@NamelessLiberty/hephaestus"
import type { AppSidebarConfig, AppSidebarSection, SidebarItem } from "@NamelessLiberty/hephaestus"

export interface EleuthiaSidebarItem extends SidebarItem {
  adminOnly?: boolean
}

export interface EleuthiaSidebarSection extends Omit<AppSidebarSection, "items"> {
  adminOnly?: boolean
  items: EleuthiaSidebarItem[]
}

export const sidebarConfig: EleuthiaSidebarSection[] = [
  {
    dataKey: "admin",
    section: "Admin",
    adminOnly: true,
    items: [
      {
        dataKey: "admin-users",
        label: "Users",
        href: "/admin/users",
        icon: createElement(IconUsers, { className: "size-4" }),
        adminOnly: true,
      },
      {
        dataKey: "admin-roles",
        label: "Roles",
        href: "/admin/roles",
        icon: createElement(IconShield, { className: "size-4" }),
        adminOnly: true,
      },
    ],
  },
]

export function filterSidebarConfig(
  config: readonly EleuthiaSidebarSection[],
  roles: readonly string[]
): AppSidebarConfig {
  const isAdmin = hasRole(roles, "admin")
  return config
    .filter((section) => !section.adminOnly || isAdmin)
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => !item.adminOnly || isAdmin),
    }))
    .filter((section) => section.items.length > 0)
}
