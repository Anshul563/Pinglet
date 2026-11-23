"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"
import { useAuth } from "@/lib/auth"

export default function RootPage() {
  const { state } = useAuth()
  const router = useRouter()

  useEffect(() => {
    if (!state.isLoading) {
      if (state.token) {
        router.push("/dashboard")
      } else {
        router.push("/login")
      }
    }
  }, [state.isLoading, state.token, router])

  return (
    <div className="flex min-h-svh items-center justify-center">
      <div className="animate-pulse flex h-8 w-24 items-center justify-center rounded-lg bg-muted" />
    </div>
  )
}