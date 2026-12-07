"use client"
import { usePathname, useRouter } from "next/navigation"
import { useAuth } from "@/lib/auth"
import { Button } from "@/components/ui/button"
import {
  Sidebar,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarHeader,
  SidebarFooter,
  SidebarSeparator,
  SidebarInset,
} from "@/components/ui/sidebar"
import {
  Toaster,
  ToastViewport,
  ToastProvider,
} from "@/components/ui/toast"

const NAV_ITEMS = [
  { href: "/dashboard", label: "Home", icon: "home" },
  { href: "/dashboard/users", label: "Users", icon: "users" },
  { href: "/dashboard/notifications", label: "Notifications", icon: "bell" },
  { href: "/dashboard/app-updates", label: "App Updates", icon: "download" },
]

const APPEARANCE_ITEMS = [
  { href: "/dashboard/themes", label: "Chat Themes", icon: "palette" },
]

export function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { state, actions } = useAuth()
  const pathname = usePathname()
  const router = useRouter()

  const handleLogout = () => {
    actions.logout()
    router.push("/login")
  }

  return (
    <>
      <Toaster />
      <ToastProvider>
        <ToastViewport />
        <SidebarProvider defaultOpen>
          <div className="flex h-svh w-full bg-background">
            <Sidebar className="hidden md:flex w-64 shrink-0">
              <SidebarHeader className="px-4">
                <div className="flex items-center gap-2">
                  <div className="h-8 w-8 rounded-xl bg-primary flex items-center justify-center text-primary-foreground text-sm font-medium">
                    P
                  </div>
                  <span className="font-semibold text-sidebar-foreground tracking-tight">
                    Pinglet Admin
                  </span>
                </div>
              </SidebarHeader>
              <SidebarSeparator />
              <SidebarGroup>
                <SidebarGroupLabel>Navigation</SidebarGroupLabel>
                <SidebarMenu>
                  {NAV_ITEMS.map((item) => (
                    <SidebarMenuItem key={item.href}>
                      <SidebarMenuButton
                        isActive={pathname === item.href}
                        onClick={() => router.push(item.href)}
                      >
                        <span className="flex items-center gap-2">
                          {getIcon(item.icon)}
                          <span>{item.label}</span>
                        </span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  ))}
                </SidebarMenu>
              </SidebarGroup>
              <SidebarSeparator />
              <SidebarGroup>
                <SidebarGroupLabel>Appearance</SidebarGroupLabel>
                <SidebarMenu>
                  {APPEARANCE_ITEMS.map((item) => (
                    <SidebarMenuItem key={item.href}>
                      <SidebarMenuButton
                        isActive={pathname === item.href || pathname.startsWith(item.href + "/")}
                        onClick={() => router.push(item.href)}
                      >
                        <span className="flex items-center gap-2">
                          {getIcon(item.icon)}
                          <span>{item.label}</span>
                        </span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  ))}
                </SidebarMenu>
              </SidebarGroup>
              <SidebarSeparator />
                <SidebarGroup>
                  <SidebarGroupLabel>Account</SidebarGroupLabel>
                  <SidebarMenu>
                    <SidebarMenuItem>
                      <SidebarMenuButton
                        variant="outline"
                      onClick={handleLogout}
                    >
                      <span className="flex items-center gap-2">
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          width="16"
                          height="16"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                          <polyline points="16 17 21 12 16 7" />
                          <line x1="21" y1="12" x2="9" y2="12" />
                        </svg>
                        <span>Sign out</span>
                      </span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                </SidebarMenu>
              </SidebarGroup>
              <SidebarFooter className="mt-auto p-4">
                <div className="text-xs text-sidebar-foreground/60">
                  {state.user?.role?.toUpperCase()}
                </div>
              </SidebarFooter>
            </Sidebar>

            <SidebarInset className="flex-1 min-w-0">
              <div className="flex h-svh flex-col bg-background">
                <header className="flex w-full items-center justify-between px-6 py-4 border-b bg-background">
                  <div className="flex items-center gap-2">
                    <Button variant="ghost" size="icon-sm" className="hidden md:block">
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        width="16"
                        height="16"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      >
                        <line x1="4" y1="7" x2="20" y2="7" />
                        <line x1="4" y1="12" x2="20" y2="12" />
                        <line x1="4" y1="17" x2="20" y2="17" />
                      </svg>
                    </Button>
                    <span className="font-medium text-foreground">
                      {getPageTitle(pathname)}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="hidden md:flex flex-col items-end">
                      <span className="text-sm font-medium text-foreground">
                        {state.user?.firstName ?? ""} {state.user?.lastName ?? ""}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {state.user?.email ?? ""}
                      </span>
                    </span>
                    <Button onClick={handleLogout} size="sm">
                      Sign out
                    </Button>
                  </div>
                </header>
                <main className="flex-1 overflow-y-auto">
                  <div className="mx-auto max-w-[1600px] px-6 lg:px-8 py-6 w-full">
                    {children}
                  </div>
                </main>
              </div>
            </SidebarInset>
          </div>
        </SidebarProvider>
      </ToastProvider>
    </>
  )
}

function getPageTitle(pathname: string): string {
  const item = NAV_ITEMS.find((i) => pathname === i.href || pathname.startsWith(i.href + "/"))
  return item ? item.label : "Dashboard"
}

function getIcon(name: string): React.ReactNode {
  const icons: Record<string, React.ReactNode> = {
    home: (
      <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
        <polyline points="9 22 9 12 15 12 15 22" />
      </svg>
    ),
    users: (
      <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
      </svg>
    ),
    bell: (
      <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
        <path d="M13.73 21a2 2 0 0 1-3.46 0" />
      </svg>
    ),
    palette: (
      <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="13.5" cy="6.5" r=".5" fill="currentColor" />
        <circle cx="17.5" cy="10.5" r=".5" fill="currentColor" />
        <circle cx="8.5" cy="7.5" r=".5" fill="currentColor" />
        <circle cx="6.5" cy="12.5" r=".5" fill="currentColor" />
        <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.687 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.991 6.5 17.5 2 12 2z" />
      </svg>
    ),
    download: (
      <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
        <polyline points="7 10 12 15 17 10" />
        <line x1="12" y1="15" x2="12" y2="3" />
      </svg>
    ),
  }
  return icons[name] ?? icons.home
}
