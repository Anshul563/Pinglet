"use client"

import { useCallback, useEffect, useState } from "react"
import { apiPost } from "@/lib/auth"
import { getNotificationStats, type NotificationStats } from "@/lib/notifications-api"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { Switch } from "@/components/ui/switch"
import { toast } from "@/components/ui/toast"
import { Toaster } from "@/components/ui/toast"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip"
import { NotificationAnalytics } from "@/components/notification-analytics"

type Priority = "low" | "normal" | "high" | "urgent"
type Channel = "in_app" | "push" | "email" | "sms"

const PRIORITIES: Priority[] = ["low", "normal", "high", "urgent"]
const CHANNELS: Channel[] = ["in_app", "push", "email", "sms"]

export default function NotificationsPage() {
  const [mode, setMode] = useState<"single" | "broadcast">("single")
  const [targetUserId, setTargetUserId] = useState("")
  const [title, setTitle] = useState("")
  const [body, setBody] = useState("")
  const [priority, setPriority] = useState<Priority>("normal")
  const [channels, setChannels] = useState<Channel[]>(["in_app", "push"])
  const [loading, setLoading] = useState(false)
  const [stats, setStats] = useState<NotificationStats | null>(null)
  const [statsLoading, setStatsLoading] = useState(true)
  const [statsError, setStatsError] = useState<string | null>(null)

  const isBroadcast = mode === "broadcast"

  const loadStats = useCallback(async () => {
    setStatsLoading(true)
    setStatsError(null)
    try {
      setStats(await getNotificationStats())
    } catch (error) {
      setStatsError(
        error instanceof Error ? error.message : "Could not load notification stats"
      )
    } finally {
      setStatsLoading(false)
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadStats()
  }, [loadStats])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) {
      toast.add({ title: "Title is required", type: "error" })
      return
    }
    if (!isBroadcast && !targetUserId.trim()) {
      toast.add({ title: "Target user is required", type: "error" })
      return
    }

    setLoading(true)
    try {
      const data = await apiPost<{ recipientCount?: number }>("/api/admin/notifications", {
        type: "system",
        title,
        body: body || undefined,
        priority,
        channels,
        ...(isBroadcast ? { broadcast: true } : { targetUserId })
      })
      toast.add({
        title: isBroadcast ? "Notification sent to all users" : "Notification sent",
        description: `${data.recipientCount ?? 0} recipient(s)`,
        type: "success"
      })
      setTitle("")
      setBody("")
      void loadStats()
    } catch (error) {
      toast.add({
        title: "Failed to send notification",
        description: error instanceof Error ? error.message : "Unknown error",
        type: "error"
      })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex flex-col gap-8">
      <Toaster />
      <div className="flex flex-col gap-2">
        <h1 className="text-xl font-medium">Notifications</h1>
        <p className="text-sm text-muted-foreground">
          Track notification volume and engagement, then compose a delivery to one
          user or every user.
        </p>
      </div>

      <NotificationAnalytics
        stats={stats}
        loading={statsLoading}
        error={statsError}
        onRefresh={() => void loadStats()}
      />

      <Separator />

      <div className="flex max-w-3xl flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-base font-medium">Send a notification</h2>
          <p className="text-sm text-muted-foreground">
            Compose and deliver a notification to one user or broadcast to all users.
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Notification details</CardTitle>
          </CardHeader>
          <CardContent className="grid w-full grid-cols-1 gap-4 md:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label htmlFor="title">Title</Label>
              <Input
                id="title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. System maintenance tonight"
              />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="body">Body</Label>
              <Textarea
                id="body"
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Optional message body"
              />
            </div>
            <div className="flex flex-col gap-2 md:col-span-2">
              <Label htmlFor="priority">Priority</Label>
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger>
                    <Input
                      id="priority"
                      type="text"
                      list="priority-list"
                      value={priority}
                      readOnly
                      onChange={(e) => setPriority(e.target.value as Priority)}
                    />
                  </TooltipTrigger>
                  <TooltipContent>
                    <p>Choose notification priority level</p>
                  </TooltipContent>
                </Tooltip>
                <datalist id="priority-list">
                  {PRIORITIES.map((p) => (
                    <option key={p} value={p} />
                  ))}
                </datalist>
              </TooltipProvider>
            </div>
            <div className="flex flex-col gap-2 md:col-span-2">
              <Label htmlFor="channels">Channels</Label>
              <div className="grid grid-cols-2 gap-2">
                {CHANNELS.map((ch) => (
                  <TooltipProvider key={ch}>
                    <Tooltip>
                      <TooltipTrigger>
                        <label className="flex items-center gap-2 cursor-pointer select-none">
                          <Switch
                            id={`channel-${ch}`}
                            checked={channels.includes(ch)}
                            onCheckedChange={(checked) => {
                              setChannels(checked
                                ? [...channels, ch]
                                : channels.filter((c) => c !== ch))
                            }}
                          />
                          <span className="text-sm">{ch}</span>
                        </label>
                      </TooltipTrigger>
                      <TooltipContent>
                        <p>Deliver via {ch}</p>
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recipients</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <Switch
                      id="broadcast"
                      checked={isBroadcast}
                      onCheckedChange={(checked) => {
                        setMode(checked ? "broadcast" : "single")
                      }}
                    />
                  </label>
                </TooltipTrigger>
                <TooltipContent>
                  <p>Send to all users in the platform</p>
                </TooltipContent>
              </Tooltip>
            </TooltipProvider>
            <Label htmlFor="broadcast" className="text-sm font-medium">
              Broadcast to all users
            </Label>
            {!isBroadcast && (
              <div className="flex flex-col gap-2">
                <Label htmlFor="target-user-id">Target user ID</Label>
                <Input
                  id="target-user-id"
                  value={targetUserId}
                  onChange={(e) => setTargetUserId(e.target.value)}
                  placeholder="e.g. usr_abc123"
                />
                <p className="text-xs text-muted-foreground">
                  Enter the target user&apos;s ID. Leave blank for broadcast.
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        <Button
          onClick={handleSubmit}
          disabled={loading}
          className="w-full"
        >
          {loading ? "Sending..." : "Send notification"}
        </Button>
      </div>
    </div>
  )
}
