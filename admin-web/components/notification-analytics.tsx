"use client"

import { cn } from "cn"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import { Skeleton } from "@/components/ui/skeleton"
import type {
  NotificationDailyPoint,
  NotificationStats,
  NotificationTypeStat,
} from "@/lib/notifications-api"

const TYPE_LABELS: Record<string, string> = {
  mention: "Mentions",
  message: "Messages",
  reaction: "Reactions",
  follow: "Follows",
  system: "System",
  reminder: "Reminders",
  invite: "Invites",
}

const TYPE_COLORS: Record<string, string> = {
  mention: "bg-primary",
  message: "bg-violet-400",
  reaction: "bg-pink-400",
  follow: "bg-sky-400",
  system: "bg-emerald-400",
  reminder: "bg-amber-400",
  invite: "bg-indigo-400",
}

const CHANNEL_LABELS: Record<string, string> = {
  in_app: "In-app",
  push: "Push",
  email: "Email",
  sms: "SMS",
}

function formatNumber(value: number): string {
  return value.toLocaleString("en-US")
}

function formatPercent(value: number): string {
  return `${Number.isInteger(value) ? value : value.toFixed(1)}%`
}

function formatDay(value: string): string {
  const [, month, day] = value.split("-")
  return `${month}/${day}`
}

function relativeTime(timestamp: number): string {
  const diff = Date.now() - timestamp
  const minutes = Math.floor(diff / 60_000)
  if (minutes < 1) return "just now"
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 30) return `${days}d ago`
  return new Date(timestamp).toLocaleDateString()
}

function TrendPill({ value, label }: { value: number | null; label: string }) {
  if (value === null) {
    return <span className="text-xs font-medium text-emerald-600">New {label}</span>
  }
  if (value === 0) {
    return <span className="text-xs text-muted-foreground">No change {label}</span>
  }
  const up = value > 0
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 text-xs font-medium",
        up ? "text-emerald-600" : "text-destructive"
      )}
    >
      <svg
        aria-hidden
        viewBox="0 0 12 12"
        className={cn("h-3 w-3", !up && "rotate-180")}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M6 9.5V2.5M2.5 6 6 2.5 9.5 6" />
      </svg>
      {up ? "+" : ""}
      {value}% {label}
    </span>
  )
}

function StatCard({
  title,
  value,
  description,
  trend,
}: {
  title: string
  value: number
  description: string
  trend?: React.ReactNode
}) {
  return (
    <Card size="sm">
      <CardContent className="flex flex-col gap-1">
        <span className="text-xs text-muted-foreground">{title}</span>
        <span className="text-2xl font-semibold tracking-tight">{formatNumber(value)}</span>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {trend}
          <span className="text-xs text-muted-foreground">{description}</span>
        </div>
      </CardContent>
    </Card>
  )
}

function DailyTrendChart({ data }: { data: NotificationDailyPoint[] }) {
  const width = 720
  const height = 232
  const padding = { top: 14, right: 14, bottom: 28, left: 36 }
  const innerWidth = width - padding.left - padding.right
  const innerHeight = height - padding.top - padding.bottom

  const maxValue = Math.max(
    1,
    ...data.flatMap((point) => [point.notifications, point.recipients])
  )
  const tickCount = 4
  const rawStep = maxValue / tickCount
  const magnitude = Math.pow(10, Math.floor(Math.log10(Math.max(rawStep, 1))))
  const niceStep = Math.max(1, Math.ceil(rawStep / magnitude) * magnitude)
  const chartMax = niceStep * tickCount

  const xFor = (index: number) =>
    padding.left + (index + 0.5) * (innerWidth / Math.max(data.length, 1))
  const yFor = (value: number) =>
    padding.top + innerHeight - (value / chartMax) * innerHeight

  const barWidth = Math.max(4, (innerWidth / Math.max(data.length, 1)) * 0.58)
  const linePoints = data
    .map((point, index) => `${xFor(index)},${yFor(point.recipients)}`)
    .join(" ")

  const labelEvery = Math.max(1, Math.ceil(data.length / 6))

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-primary" /> Notifications
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded-full bg-chart-2" /> Deliveries
        </span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-56 w-full"
        role="img"
        aria-label="Notifications and deliveries over the last 30 days"
      >
        {Array.from({ length: tickCount + 1 }, (_, index) => {
          const value = index * niceStep
          const y = yFor(value)
          return (
            <g key={value}>
              <line
                x1={padding.left}
                x2={width - padding.right}
                y1={y}
                y2={y}
                stroke="var(--border)"
                strokeDasharray={index === 0 ? undefined : "3 4"}
              />
              <text
                x={padding.left - 8}
                y={y + 3}
                textAnchor="end"
                className="fill-muted-foreground text-[10px]"
              >
                {formatNumber(value)}
              </text>
            </g>
          )
        })}

        {data.map((point, index) => {
          const x = xFor(index) - barWidth / 2
          const barHeight = innerHeight - (yFor(point.notifications) - padding.top)
          return (
            <g key={point.date}>
              <rect
                x={x}
                y={yFor(point.notifications)}
                width={barWidth}
                height={Math.max(barHeight, point.notifications > 0 ? 2 : 0)}
                rx={3}
                className="fill-primary"
              >
                <title>
                  {point.date}: {point.notifications} notification
                  {point.notifications === 1 ? "" : "s"}, {point.recipients} deliver
                  {point.recipients === 1 ? "y" : "ies"}
                </title>
              </rect>
              {index % labelEvery === 0 ? (
                <text
                  x={xFor(index)}
                  y={height - 8}
                  textAnchor="middle"
                  className="fill-muted-foreground text-[10px]"
                >
                  {formatDay(point.date)}
                </text>
              ) : null}
            </g>
          )
        })}

        <polyline
          points={linePoints}
          fill="none"
          stroke="var(--chart-2)"
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {data.map((point, index) => (
          <circle
            key={`dot-${point.date}`}
            cx={xFor(index)}
            cy={yFor(point.recipients)}
            r={2.4}
            fill="var(--chart-2)"
          >
            <title>
              {point.date}: {point.recipients} deliver
              {point.recipients === 1 ? "y" : "ies"}
            </title>
          </circle>
        ))}
      </svg>
    </div>
  )
}

function TypeBreakdown({ types }: { types: NotificationTypeStat[] }) {
  const total = types.reduce((sum, item) => sum + item.count, 0)

  if (!types.length) {
    return (
      <p className="text-sm text-muted-foreground">
        No notifications were sent in the last 30 days.
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      {types.map((item) => {
        const share = total > 0 ? (item.count / total) * 100 : 0
        return (
          <div key={item.type} className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="font-medium">
                {TYPE_LABELS[item.type] ?? item.type}
              </span>
              <span className="text-xs text-muted-foreground">
                {formatNumber(item.count)}
                {total > 0 ? ` · ${formatPercent(Math.round(share * 10) / 10)}` : ""}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
              <div
                className={cn(
                  "h-full rounded-full",
                  TYPE_COLORS[item.type] ?? "bg-primary"
                )}
                style={{ width: share > 0 ? `${Math.max(share, 1.5)}%` : "0%" }}
              />
            </div>
          </div>
        )
      })}
      <p className="text-xs text-muted-foreground">
        Distribution across the last 30 days.
      </p>
    </div>
  )
}

function EngagementPanel({ stats }: { stats: NotificationStats }) {
  const { totals, channels } = stats
  const maxChannel = Math.max(1, ...channels.map((channel) => channel.count))

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 gap-4">
        <div className="flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Deliveries</span>
          <span className="text-xl font-semibold">{formatNumber(totals.deliveries)}</span>
          <span className="text-xs text-muted-foreground">
            to {formatNumber(totals.uniqueRecipients)} user
            {totals.uniqueRecipients === 1 ? "" : "s"}
          </span>
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-xs text-muted-foreground">Broadcasts</span>
          <span className="text-xl font-semibold">{formatNumber(totals.broadcasts)}</span>
          <span className="text-xs text-muted-foreground">multi-recipient sends</span>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between">
          <span className="text-xs text-muted-foreground">Read rate</span>
          <span className="text-sm font-semibold">{formatPercent(totals.readRate)}</span>
        </div>
        <Progress value={Math.min(totals.readRate, 100)} />
        <span className="text-xs text-muted-foreground">
          {formatNumber(totals.reads)} of {formatNumber(totals.deliveries)} deliveries opened
        </span>
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-xs text-muted-foreground">Delivered by channel</span>
        {channels.map((channel) => (
          <div key={channel.channel} className="flex items-center gap-3">
            <span className="w-16 shrink-0 text-xs font-medium">
              {CHANNEL_LABELS[channel.channel] ?? channel.channel}
            </span>
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary"
                style={{
                  width: channel.count > 0
                    ? `${Math.max((channel.count / maxChannel) * 100, 2)}%`
                    : "0%",
                }}
              />
            </div>
            <span className="w-12 shrink-0 text-right text-xs text-muted-foreground">
              {formatNumber(channel.count)}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

function TopNotifications({ stats }: { stats: NotificationStats }) {
  if (!stats.topNotifications.length) {
    return (
      <p className="text-sm text-muted-foreground">
        Nothing to rank yet. Sent notifications show up here once they have
        recipients.
      </p>
    )
  }

  return (
    <div className="flex flex-col divide-y">
      {stats.topNotifications.map((item) => (
        <div key={item.id} className="flex flex-col gap-1.5 py-3 first:pt-0 last:pb-0">
          <div className="flex items-start justify-between gap-3">
            <span className="line-clamp-1 text-sm font-medium">{item.title}</span>
            <span className="shrink-0 text-xs text-muted-foreground">
              {relativeTime(item.createdAt)}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <Badge variant="secondary">
              {TYPE_LABELS[item.type] ?? item.type}
            </Badge>
            <span>
              {formatNumber(item.recipients)} recipient
              {item.recipients === 1 ? "" : "s"}
            </span>
            <span>·</span>
            <span>{formatPercent(item.readRate)} read</span>
          </div>
        </div>
      ))}
    </div>
  )
}

function AnalyticsSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <Card key={index} size="sm">
            <CardContent className="flex flex-col gap-2">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-7 w-16" />
              <Skeleton className="h-3 w-28" />
            </CardContent>
          </Card>
        ))}
      </div>
      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <Skeleton className="h-4 w-40" />
          </CardHeader>
          <CardContent>
            <Skeleton className="h-56 w-full" />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <Skeleton className="h-4 w-32" />
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

export function NotificationAnalytics({
  stats,
  loading,
  error,
  onRefresh,
}: {
  stats: NotificationStats | null
  loading: boolean
  error: string | null
  onRefresh: () => void
}) {
  const totals = stats?.totals

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 className="text-base font-medium">Notification analytics</h2>
          <p className="text-sm text-muted-foreground">
            Volume, reach, and engagement across every notification send.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {stats ? (
            <span className="text-xs text-muted-foreground">
              Updated {new Date(stats.generatedAt).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </span>
          ) : null}
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="rounded-lg border bg-transparent px-3 py-1.5 text-xs font-medium transition-colors hover:bg-accent hover:text-accent-foreground disabled:opacity-60"
          >
            {loading ? "Refreshing…" : "Refresh"}
          </button>
        </div>
      </div>

      {error && !stats ? (
        <Card size="sm">
          <CardContent className="flex items-center justify-between gap-4">
            <p className="text-sm text-destructive">{error}</p>
            <button
              type="button"
              onClick={onRefresh}
              className="rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors hover:bg-accent"
            >
              Try again
            </button>
          </CardContent>
        </Card>
      ) : null}

      {!stats && loading ? <AnalyticsSkeleton /> : null}

      {stats && totals ? (
        <>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <StatCard
              title="Sent today"
              value={totals.today}
              description="vs yesterday"
              trend={<TrendPill value={stats.trend.today} label="" />}
            />
            <StatCard
              title="Last 7 days"
              value={totals.last7}
              description="vs prior 7 days"
              trend={<TrendPill value={stats.trend.last7} label="" />}
            />
            <StatCard
              title="Last 30 days"
              value={totals.last30}
              description="vs prior 30 days"
              trend={<TrendPill value={stats.trend.last30} label="" />}
            />
            <StatCard
              title="All time"
              value={totals.allTime}
              description={`${formatNumber(totals.broadcasts)} broadcast${
                totals.broadcasts === 1 ? "" : "s"
              }`}
            />
          </div>

          <div className="grid gap-4 xl:grid-cols-3">
            <Card className="xl:col-span-2">
              <CardHeader>
                <CardTitle>Send volume</CardTitle>
                <CardDescription>
                  Notifications sent and per-user deliveries over the last 30 days.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <DailyTrendChart data={stats.daily} />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle>Reach &amp; engagement</CardTitle>
                <CardDescription>Delivery and read state, all time.</CardDescription>
              </CardHeader>
              <CardContent>
                <EngagementPanel stats={stats} />
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 xl:grid-cols-3">
            <Card>
              <CardHeader>
                <CardTitle>By type</CardTitle>
                <CardDescription>What kind of notifications you send.</CardDescription>
              </CardHeader>
              <CardContent>
                <TypeBreakdown types={stats.types} />
              </CardContent>
            </Card>
            <Card className="xl:col-span-2">
              <CardHeader>
                <CardTitle>Top sends</CardTitle>
                <CardDescription>
                  Highest-reach notifications from the last 30 days.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <TopNotifications stats={stats} />
              </CardContent>
            </Card>
          </div>
        </>
      ) : null}
    </section>
  )
}
