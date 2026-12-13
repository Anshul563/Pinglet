import { apiGet } from "@/lib/auth"

export type NotificationTotals = {
  allTime: number
  today: number
  yesterday: number
  last7: number
  previous7: number
  last30: number
  previous30: number
  broadcasts: number
  deliveries: number
  uniqueRecipients: number
  reads: number
  readRate: number
}

export type NotificationTrend = {
  today: number | null
  last7: number | null
  last30: number | null
}

export type NotificationDailyPoint = {
  date: string
  notifications: number
  recipients: number
  reads: number
}

export type NotificationChannelStat = {
  channel: "in_app" | "push" | "email" | "sms"
  count: number
}

export type NotificationTypeStat = {
  type: string
  count: number
}

export type TopNotification = {
  id: string
  title: string
  type: string
  createdAt: number
  recipients: number
  reads: number
  readRate: number
}

export type NotificationStats = {
  generatedAt: number
  totals: NotificationTotals
  trend: NotificationTrend
  daily: NotificationDailyPoint[]
  channels: NotificationChannelStat[]
  types: NotificationTypeStat[]
  topNotifications: TopNotification[]
}

export async function getNotificationStats(): Promise<NotificationStats> {
  return apiGet<NotificationStats>("/api/admin/notifications/stats")
}
