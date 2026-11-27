"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"
import { useAuth } from "@/lib/auth"
import { DashboardLayout } from "@/components/DashboardLayout"
import { Button } from "@/components/ui/button"

export default function DashboardLayoutWrapper({
  children,
}: {
  children: React.ReactNode
}) {
  const { state, actions } = useAuth()
  const router = useRouter()
  const isAdmin = state.user?.role === "admin"

  useEffect(() => {
    if (!state.isLoading && !state.token) {
      router.replace("/login")
    }
  }, [router, state.isLoading, state.token])

  if (state.isLoading) {
    return (
      <div className="flex h-svh items-center justify-center">
        <div className="animate-pulse flex h-8 w-24 items-center justify-center rounded-lg bg-muted" />
      </div>
    )
  }

  if (!state.token) {
    return null
  }

  if (!isAdmin) {
    return (
      <div className="flex h-svh flex-col items-center justify-center gap-4">
        <h1 className="text-xl font-medium">Admin access required</h1>
        <p className="text-sm text-muted-foreground">
          This account does not have permission to use the admin dashboard.
        </p>
        <Button
          onClick={() => {
            actions.logout()
            router.replace("/login")
          }}
        >
          Sign out
        </Button>
      </div>
    )
  }

  return <DashboardLayout>{children}</DashboardLayout>
}
