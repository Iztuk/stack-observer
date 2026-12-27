import * as React from "react"
import { BoxesIcon, FileTextIcon, Layers3Icon, LayoutDashboardIcon, ScanLineIcon, ServerIcon } from "lucide-react"
import { Link } from "react-router"
import { NavMain } from "@/components/nav-main"
import { Sidebar, SidebarContent, SidebarFooter, SidebarHeader, SidebarMenu, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar"
import { useAuth } from "@/src/app/auth/auth-context"

const navigation = [
  { title: "Dashboard", url: "/dashboard", icon: <LayoutDashboardIcon /> },
  { title: "SBOMs", url: "/sboms", icon: <FileTextIcon /> },
  { title: "Packages", url: "/packages", icon: <BoxesIcon /> },
  { title: "Scans", url: "/scans", icon: <ScanLineIcon /> },
  { title: "Agents", url: "/agents", icon: <ServerIcon /> },
]

export function AppSidebar(props: React.ComponentProps<typeof Sidebar>) {
  const { user } = useAuth()

  return (
    <Sidebar collapsible="offcanvas" {...props}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton className="data-[slot=sidebar-menu-button]:p-1.5!" render={<Link to="/dashboard" />}>
              <Layers3Icon className="size-5!" />
              <span className="text-base font-semibold">Stack Observer</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <NavMain items={navigation} />
      </SidebarContent>
      {user && (
        <SidebarFooter className="border-t px-4 py-3 text-sm">
          <span className="truncate font-medium">
            {`${user.first_name} ${user.last_name}`.trim() || user.username}
          </span>
          <span className="truncate text-xs text-muted-foreground">{user.username}</span>
        </SidebarFooter>
      )}
    </Sidebar>
  )
}
