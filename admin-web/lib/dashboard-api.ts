import { apiGet } from "@/lib/auth"

export type DashboardDailyActivity = {
  date: string
  profiles: number
  conversations: number
  notes: number
}

export type DashboardStats = {
  generatedAt: number
  totals: {
    users: number
    admins: number
    profiles: number
    conversations: number
    activeConversations: number
    notes: number
    activeNotes: number
    friendships: number
    devices: number
    publishedThemes: number
    appReleases: number
  }
  daily: DashboardDailyActivity[]
}

export async function getDashboardStats(): Promise<DashboardStats> {
  return apiGet<DashboardStats>("/api/admin/dashboard/stats")
}
