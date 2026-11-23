"use client"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"

type StatCardProps = {
  title: string
  value: string | number
  description?: string
  trend?: string
}

function StatCard({ title, value, description, trend }: StatCardProps) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium">{title}</CardTitle>
        <CardDescription className="ml-auto text-right">{trend}</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold">{value}</div>
        {description && <p className="text-xs text-muted-foreground">{description}</p>}
      </CardContent>
    </Card>
  )
}

function ActivityItem({ time, user, action }: { time: string; user: string; action: string }) {
  return (
    <div className="flex items-center gap-3">
      <div className="flex h-8 w-8 items-center justify-center rounded-full bg-muted text-xs font-medium">
        {user.charAt(0).toUpperCase()}
      </div>
      <div className="flex flex-col min-w-0">
        <p className="text-sm font-medium truncate">{user}</p>
        <p className="text-xs text-muted-foreground truncate">{action}</p>
      </div>
      <span className="ml-auto text-xs text-muted-foreground">{time}</span>
    </div>
  )
}

export default function HomePage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
          <p className="text-muted-foreground">Overview of your Pinglet platform.</p>
        </div>
      </div>

      <Separator />

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Total Users" value="1,234" description="↑ 12% this month" trend="+12%" />
        <StatCard title="Active Chats" value="567" description="↓ 5% this week" trend="-5%" />
        <StatCard title="Notes Created" value="890" description="↑ 22% this month" trend="+22%" />
        <StatCard title="Notifications Sent" value="3,421" description="↑ 40% today" trend="+40%" />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Recent Activity</CardTitle>
            <CardDescription>Latest actions across the platform.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <ActivityItem time="2m ago" user="alice" action="sent a notification to all users" />
              <ActivityItem time="15m ago" user="bob" action="created a new direct chat" />
              <ActivityItem time="1h ago" user="carol" action="updated their profile" />
              <ActivityItem time="3h ago" user="dave" action="sent a message in #general" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Quick Actions</CardTitle>
            <CardDescription>Common administrative tasks.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            <button className="w-full justify-start text-left py-3 border rounded-xl bg-transparent hover:bg-accent hover:text-accent-foreground text-sm transition-colors">
              Send Notification
            </button>
            <button className="w-full justify-start text-left py-3 border rounded-xl bg-transparent hover:bg-accent hover:text-accent-foreground text-sm transition-colors">
              Manage Users
            </button>
            <button className="w-full justify-start text-left py-3 border rounded-xl bg-transparent hover:bg-accent hover:text-accent-foreground text-sm transition-colors">
              View Analytics
            </button>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}