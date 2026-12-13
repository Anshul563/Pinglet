"use client"

import Link from "next/link"
import { useCallback, useEffect, useState } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  getDashboardStats,
  type DashboardDailyActivity,
  type DashboardStats,
} from "@/lib/dashboard-api"
import {
  getNotificationStats,
  type NotificationDailyPoint,
  type NotificationStats,
} from "@/lib/notifications-api"

const ACTIVITY_SERIES: {
  key: keyof Pick<DashboardDailyActivity, "profiles" | "conversations" | "notes">
  label: string
  color: string
}[] = [
  { key: "profiles", label: "New profiles", color: "#a855f7" },
  { key: "conversations", label: "New conversations", color: "#3b82f6" },
  { key: "notes", label: "New notes", color: "#10b981" },
]

function formatNumber(value: number): string {
  return value.toLocaleString("en-US")
}

function formatCompact(value: number): string {
  return new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value)
}

function formatDate(value: string): string {
  return new Date(`${value}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  })
}

function StatCard({
  label,
  value,
  detail,
  marker,
  tone,
}: {
  label: string
  value: number | null
  detail: string
  marker: string
  tone: string
}) {
  return (
    <Card className="relative">
      <CardContent className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className="mt-3 text-3xl font-semibold tracking-tight">
            {value === null ? "—" : formatNumber(value)}
          </p>
          <p className="mt-2 text-xs text-muted-foreground">{detail}</p>
        </div>
        <div
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-sm font-semibold ${tone}`}
          aria-hidden="true"
        >
          {marker}
        </div>
      </CardContent>
    </Card>
  )
}

function DailyActivityChart({ data }: { data: DashboardDailyActivity[] }) {
  const width = 800
  const height = 280
  const padding = { top: 16, right: 16, bottom: 34, left: 44 }
  const innerWidth = width - padding.left - padding.right
  const innerHeight = height - padding.top - padding.bottom
  const maxValue = Math.max(
    1,
    ...data.flatMap((point) => ACTIVITY_SERIES.map(({ key }) => point[key]))
  )
  const chartMax = Math.max(4, Math.ceil(maxValue / 4) * 4)
  const x = (index: number) =>
    padding.left + (index * innerWidth) / Math.max(data.length - 1, 1)
  const y = (value: number) =>
    padding.top + innerHeight - (value / chartMax) * innerHeight
  const labelEvery = Math.max(1, Math.ceil(data.length / 6))

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-x-5 gap-y-2">
        {ACTIVITY_SERIES.map((series) => (
          <span
            key={series.key}
            className="inline-flex items-center gap-2 text-xs text-muted-foreground"
          >
            <span
              className="h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: series.color }}
            />
            {series.label}
          </span>
        ))}
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-60 w-full overflow-visible"
        preserveAspectRatio="none"
        role="img"
        aria-label="Daily profiles, conversations, and notes created over the last 30 days"
      >
        {Array.from({ length: 5 }, (_, index) => {
          const value = (chartMax * index) / 4
          const position = y(value)
          return (
            <g key={value}>
              <line
                x1={padding.left}
                x2={width - padding.right}
                y1={position}
                y2={position}
                stroke="var(--border)"
                strokeDasharray={index === 0 ? undefined : "3 5"}
              />
              <text
                x={padding.left - 9}
                y={position + 4}
                textAnchor="end"
                className="fill-muted-foreground text-[10px]"
              >
                {formatCompact(value)}
              </text>
            </g>
          )
        })}
        {data.map((point, index) =>
          index % labelEvery === 0 || index === data.length - 1 ? (
            <text
              key={point.date}
              x={x(index)}
              y={height - 8}
              textAnchor="middle"
              className="fill-muted-foreground text-[10px]"
            >
              {formatDate(point.date)}
            </text>
          ) : null
        )}
        {ACTIVITY_SERIES.map((series) => {
          const points = data
            .map((point, index) => `${x(index)},${y(point[series.key])}`)
            .join(" ")
          return (
            <g key={series.key}>
              <polyline
                points={points}
                fill="none"
                stroke={series.color}
                strokeWidth={2.5}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              {data.map((point, index) => (
                <circle
                  key={`${series.key}-${point.date}`}
                  cx={x(index)}
                  cy={y(point[series.key])}
                  r={2.5}
                  fill={series.color}
                >
                  <title>
                    {formatDate(point.date)} · {series.label}:{" "}
                    {formatNumber(point[series.key])}
                  </title>
                </circle>
              ))}
            </g>
          )
        })}
      </svg>
    </div>
  )
}

function NotificationVolumeChart({
  data,
}: {
  data: NotificationDailyPoint[]
}) {
  const width = 800
  const height = 230
  const padding = { top: 12, right: 12, bottom: 32, left: 42 }
  const innerWidth = width - padding.left - padding.right
  const innerHeight = height - padding.top - padding.bottom
  const maxValue = Math.max(
    1,
    ...data.flatMap((point) => [point.notifications, point.recipients])
  )
  const chartMax = Math.max(4, Math.ceil(maxValue / 4) * 4)
  const groupWidth = innerWidth / Math.max(data.length, 1)
  const barWidth = Math.max(2, groupWidth * 0.32)
  const y = (value: number) =>
    padding.top + innerHeight - (value / chartMax) * innerHeight
  const labelEvery = Math.max(1, Math.ceil(data.length / 6))

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-sm bg-primary" />
          Notifications
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-sm bg-sky-500" />
          Deliveries
        </span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-52 w-full overflow-visible"
        preserveAspectRatio="none"
        role="img"
        aria-label="Daily notification sends and deliveries over the last 30 days"
      >
        {Array.from({ length: 5 }, (_, index) => {
          const value = (chartMax * index) / 4
          const position = y(value)
          return (
            <g key={value}>
              <line
                x1={padding.left}
                x2={width - padding.right}
                y1={position}
                y2={position}
                stroke="var(--border)"
                strokeDasharray={index === 0 ? undefined : "3 5"}
              />
              <text
                x={padding.left - 8}
                y={position + 4}
                textAnchor="end"
                className="fill-muted-foreground text-[10px]"
              >
                {formatCompact(value)}
              </text>
            </g>
          )
        })}
        {data.map((point, index) => {
          const left = padding.left + index * groupWidth + groupWidth / 2
          const notificationHeight = innerHeight - (y(point.notifications) - padding.top)
          const deliveryHeight = innerHeight - (y(point.recipients) - padding.top)
          return (
            <g key={point.date}>
              <rect
                x={left - barWidth - 1}
                y={y(point.notifications)}
                width={barWidth}
                height={Math.max(notificationHeight, point.notifications > 0 ? 2 : 0)}
                rx={2}
                className="fill-primary"
              >
                <title>
                  {formatDate(point.date)} · {point.notifications} notifications
                </title>
              </rect>
              <rect
                x={left + 1}
                y={y(point.recipients)}
                width={barWidth}
                height={Math.max(deliveryHeight, point.recipients > 0 ? 2 : 0)}
                rx={2}
                className="fill-sky-500"
              >
                <title>
                  {formatDate(point.date)} · {point.recipients} deliveries
                </title>
              </rect>
              {index % labelEvery === 0 || index === data.length - 1 ? (
                <text
                  x={left}
                  y={height - 7}
                  textAnchor="middle"
                  className="fill-muted-foreground text-[10px]"
                >
                  {formatDate(point.date)}
                </text>
              ) : null}
            </g>
          )
        })}
      </svg>
    </div>
  )
}

function NotificationEngagement({ stats }: { stats: NotificationStats }) {
  const channels = [...stats.channels].sort((a, b) => b.count - a.count)
  const channelTotal = channels.reduce((sum, channel) => sum + channel.count, 0)
  const channelNames: Record<string, string> = {
    in_app: "In-app",
    push: "Push",
    email: "Email",
    sms: "SMS",
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Notification engagement</CardTitle>
        <CardDescription>All-time delivery and read performance.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-sm text-muted-foreground">Read rate</p>
            <p className="mt-1 text-3xl font-semibold tracking-tight">
              {stats.totals.readRate.toFixed(1)}%
            </p>
          </div>
          <Badge variant="secondary">
            {formatNumber(stats.totals.reads)} reads
          </Badge>
        </div>
        <div
          className="h-2 overflow-hidden rounded-full bg-muted"
          role="progressbar"
          aria-label="Notification read rate"
          aria-valuenow={stats.totals.readRate}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div
            className="h-full rounded-full bg-primary transition-[width]"
            style={{ width: `${Math.min(stats.totals.readRate, 100)}%` }}
          />
        </div>
        <div className="grid grid-cols-2 gap-4 border-y py-4">
          <div>
            <p className="text-xs text-muted-foreground">Total events</p>
            <p className="mt-1 text-lg font-semibold">
              {formatNumber(stats.totals.allTime)}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Recipient deliveries</p>
            <p className="mt-1 text-lg font-semibold">
              {formatNumber(stats.totals.deliveries)}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Last 30 days</p>
            <p className="mt-1 text-lg font-semibold">
              {formatNumber(stats.totals.last30)}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Unique recipients</p>
            <p className="mt-1 text-lg font-semibold">
              {formatNumber(stats.totals.uniqueRecipients)}
            </p>
          </div>
        </div>
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium">Delivery channels</p>
            <span className="text-xs text-muted-foreground">All time</span>
          </div>
          {channels.map((channel) => {
            const share = channelTotal
              ? (channel.count / channelTotal) * 100
              : 0
            return (
              <div key={channel.channel} className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span>{channelNames[channel.channel] ?? channel.channel}</span>
                  <span className="text-muted-foreground">
                    {formatNumber(channel.count)}
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-sky-500"
                    style={{ width: `${share}%` }}
                  />
                </div>
              </div>
            )
          })}
        </div>
      </CardContent>
    </Card>
  )
}

function QuickLink({
  href,
  title,
  description,
}: {
  href: string
  title: string
  description: string
}) {
  return (
    <Link
      href={href}
      className="group flex items-center justify-between gap-4 rounded-2xl border p-4 transition-colors hover:bg-accent/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span className="min-w-0">
        <span className="block text-sm font-medium">{title}</span>
        <span className="mt-1 block text-xs text-muted-foreground">
          {description}
        </span>
      </span>
      <span
        className="text-lg text-muted-foreground transition-transform group-hover:translate-x-1"
        aria-hidden="true"
      >
        →
      </span>
    </Link>
  )
}

export default function HomePage() {
  const [dashboardStats, setDashboardStats] = useState<DashboardStats | null>(null)
  const [notificationStats, setNotificationStats] =
    useState<NotificationStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadStats = useCallback(async () => {
    setLoading(true)
    setError(null)
    const [dashboardResult, notificationResult] = await Promise.allSettled([
      getDashboardStats(),
      getNotificationStats(),
    ])
    if (dashboardResult.status === "fulfilled") {
      setDashboardStats(dashboardResult.value)
    }
    if (notificationResult.status === "fulfilled") {
      setNotificationStats(notificationResult.value)
    }
    const failures = [dashboardResult, notificationResult].filter(
      (result) => result.status === "rejected"
    )
    if (failures.length > 0) {
      const firstError = failures[0].reason
      setError(
        firstError instanceof Error
          ? firstError.message
          : "Could not load platform statistics."
      )
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    // Load the dashboard metrics when the page first opens.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadStats()
  }, [loadStats])

  const totals = dashboardStats?.totals
  const notificationTotals = notificationStats?.totals

  return (
    <div className="flex flex-col gap-7">
      <section className="relative overflow-hidden rounded-3xl border bg-gradient-to-br from-primary/10 via-card to-card p-6 sm:p-8">
        <div
          className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full bg-primary/10 blur-3xl"
          aria-hidden="true"
        />
        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border bg-background/70 px-3 py-1 text-xs text-muted-foreground">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              PLATFORM OVERVIEW
            </div>
            <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
              Dashboard
            </h1>
            <p className="mt-2 text-sm text-muted-foreground sm:text-base">
              A live snapshot of people, conversations, content, and delivery
              across Pinglet.
            </p>
            {dashboardStats ? (
              <p className="mt-3 text-xs text-muted-foreground">
                Updated{" "}
                {new Date(dashboardStats.generatedAt).toLocaleString(undefined, {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={() => void loadStats()}
              disabled={loading}
            >
              <svg
                viewBox="0 0 24 24"
                className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`}
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M20 7v5h-5M4 17v-5h5" />
                <path d="M5.5 9A7 7 0 0 1 18 6l2 2M4 16l2 2a7 7 0 0 0 12.5-3" />
              </svg>
              {loading ? "Refreshing…" : "Refresh"}
            </Button>
            <Link
              href="/dashboard/notifications"
              className="inline-flex h-9 items-center justify-center rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground shadow-sm transition-colors hover:bg-primary/90"
            >
              Send notification
            </Link>
          </div>
        </div>
      </section>

      {error ? (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm sm:flex-row sm:items-center sm:justify-between"
        >
          <div>
            <p className="font-medium">Some dashboard data could not be loaded.</p>
            <p className="mt-1 text-muted-foreground">{error}</p>
          </div>
          <Button variant="outline" onClick={() => void loadStats()}>
            Try again
          </Button>
        </div>
      ) : null}

      <section className="grid gap-4 sm:grid-cols-2 2xl:grid-cols-4">
        <StatCard
          label="Total accounts"
          value={totals?.users ?? null}
          detail={`${formatNumber(totals?.admins ?? 0)} administrator accounts`}
          marker="U"
          tone="bg-violet-500/10 text-violet-600 dark:text-violet-300"
        />
        <StatCard
          label="Conversations"
          value={totals?.conversations ?? null}
          detail={`${formatNumber(totals?.activeConversations ?? 0)} active in the last 30 days`}
          marker="C"
          tone="bg-blue-500/10 text-blue-600 dark:text-blue-300"
        />
        <StatCard
          label="Active notes"
          value={totals?.activeNotes ?? null}
          detail={`${formatNumber(totals?.notes ?? 0)} notes including trash`}
          marker="N"
          tone="bg-emerald-500/10 text-emerald-600 dark:text-emerald-300"
        />
        <StatCard
          label="Notifications · 30 days"
          value={notificationTotals?.last30 ?? null}
          detail={`${formatNumber(notificationTotals?.allTime ?? 0)} events all time`}
          marker="!"
          tone="bg-amber-500/10 text-amber-600 dark:text-amber-300"
        />
      </section>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
        <StatCard
          label="Profiles"
          value={totals?.profiles ?? null}
          detail="Profile records"
          marker="+"
          tone="bg-violet-500/10 text-violet-600 dark:text-violet-300"
        />
        <StatCard
          label="New conversations · 30d"
          value={
            dashboardStats
              ? dashboardStats.daily.reduce(
                  (sum, point) => sum + point.conversations,
                  0
                )
              : null
          }
          detail="Created in the selected window"
          marker="↗"
          tone="bg-blue-500/10 text-blue-600 dark:text-blue-300"
        />
        <StatCard
          label="New notes · 30d"
          value={
            dashboardStats
              ? dashboardStats.daily.reduce((sum, point) => sum + point.notes, 0)
              : null
          }
          detail="Created in the selected window"
          marker="✎"
          tone="bg-emerald-500/10 text-emerald-600 dark:text-emerald-300"
        />
        <StatCard
          label="Friend connections"
          value={totals?.friendships ?? null}
          detail="Unique accepted pairs"
          marker="↔"
          tone="bg-pink-500/10 text-pink-600 dark:text-pink-300"
        />
        <StatCard
          label="Push devices"
          value={totals?.devices ?? null}
          detail="Registered device tokens"
          marker="D"
          tone="bg-sky-500/10 text-sky-600 dark:text-sky-300"
        />
        <StatCard
          label="Published themes"
          value={totals?.publishedThemes ?? null}
          detail={`${formatNumber(totals?.appReleases ?? 0)} app releases`}
          marker="T"
          tone="bg-orange-500/10 text-orange-600 dark:text-orange-300"
        />
      </section>

      <section className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <CardTitle>Platform activity</CardTitle>
                <CardDescription className="mt-1">
                  Profiles, conversations, and notes created each day.
                </CardDescription>
              </div>
              <Badge variant="secondary">Last 30 days</Badge>
            </div>
          </CardHeader>
          <CardContent>
            {dashboardStats ? (
              <DailyActivityChart data={dashboardStats.daily} />
            ) : (
              <div className="h-60 animate-pulse rounded-xl bg-muted/50" />
            )}
            <p className="mt-3 text-xs text-muted-foreground">
              Account registration timestamps are not stored yet; the profile
              series uses profile creation dates.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <CardTitle>Notification volume</CardTitle>
                <CardDescription className="mt-1">
                  Events created and recipient deliveries per day.
                </CardDescription>
              </div>
              <Badge variant="secondary">Last 30 days</Badge>
            </div>
          </CardHeader>
          <CardContent>
            {notificationStats ? (
              <NotificationVolumeChart data={notificationStats.daily} />
            ) : (
              <div className="h-52 animate-pulse rounded-xl bg-muted/50" />
            )}
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(320px,0.7fr)]">
        {notificationStats ? (
          <NotificationEngagement stats={notificationStats} />
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>Notification engagement</CardTitle>
              <CardDescription>
                Delivery and read performance will appear here.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="h-40 animate-pulse rounded-xl bg-muted/50" />
            </CardContent>
          </Card>
        )}
        <Card>
          <CardHeader>
            <CardTitle>Quick actions</CardTitle>
            <CardDescription>Jump to common admin tasks.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            <QuickLink
              href="/dashboard/users"
              title="Manage users"
              description="Search accounts and inspect profiles"
            />
            <QuickLink
              href="/dashboard/notifications"
              title="Notifications"
              description="Review analytics or send a notification"
            />
            <QuickLink
              href="/dashboard/themes"
              title="Chat themes"
              description="Manage published themes"
            />
            <QuickLink
              href="/dashboard/app-updates"
              title="App releases"
              description="Publish or manage Android releases"
            />
          </CardContent>
        </Card>
      </section>
    </div>
  )
}
