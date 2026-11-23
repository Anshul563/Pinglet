"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"
import { useAuth } from "@/lib/auth"
import { DashboardLayout } from "@/components/DashboardLayout"

export default function DashboardLayoutWrapper({
  children,
}: {
  children: React.ReactNode
}) {
  const { state } = useAuth()
  const router = useRouter()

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

  return <DashboardLayout>{children}</DashboardLayout>
}