"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { toast } from "@/components/ui/toast"
import { Toaster } from "@/components/ui/toast"
import { apiUrl } from "@/lib/auth"
import {
  archiveTheme,
  createTheme,
  listThemes,
  publishTheme,
  unpublishTheme,
  updateTheme,
  type ThemeSummary,
} from "@/lib/theme-api"

function StatusBadge({ status }: { status: ThemeSummary["status"] }) {
  const variant =
    status === "published" ? "default" : status === "archived" ? "secondary" : "outline"
  return <Badge variant={variant}>{status}</Badge>
}

export default function ThemesPage() {
  const router = useRouter()
  const [themes, setThemes] = useState<ThemeSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [draggingId, setDraggingId] = useState<string | null>(null)

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      setThemes(await listThemes())
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load themes")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [])

  const handlePublish = async (theme: ThemeSummary) => {
    try {
      await publishTheme(theme.id)
      toast.add({ title: "Published", description: `${theme.name} is now live`, type: "success" })
      await load()
    } catch (e) {
      toast.add({ title: "Publish failed", description: e instanceof Error ? e.message : "", type: "error" })
    }
  }

  const handleUnpublish = async (theme: ThemeSummary) => {
    try {
      await unpublishTheme(theme.id)
      toast.add({ title: "Unpublished", description: `${theme.name} moved to draft`, type: "success" })
      await load()
    } catch (e) {
      toast.add({ title: "Unpublish failed", description: e instanceof Error ? e.message : "", type: "error" })
    }
  }

  const handleArchive = async (theme: ThemeSummary) => {
    try {
      await archiveTheme(theme.id)
      toast.add({ title: "Archived", description: `${theme.name} archived`, type: "success" })
      await load()
    } catch (e) {
      toast.add({ title: "Archive failed", description: e instanceof Error ? e.message : "", type: "error" })
    }
  }

  const handleDuplicate = async (theme: ThemeSummary) => {
    try {
      const created = await createTheme({
        slug: `${theme.slug}-copy-${Date.now().toString(36)}`,
        name: `${theme.name} (copy)`,
        status: "draft",
        isPremium: theme.isPremium,
        sortOrder: theme.sortOrder + 1,
        config: theme.config,
        wallpaperKey: theme.wallpaperKey,
        previewKey: theme.previewKey,
      })
      toast.add({ title: "Duplicated", type: "success" })
      router.push(`/dashboard/themes/${created.id}`)
    } catch (e) {
      toast.add({ title: "Duplicate failed", description: e instanceof Error ? e.message : "", type: "error" })
    }
  }

  const handleDrop = async (targetId: string) => {
    if (!draggingId || draggingId === targetId) return
    const from = themes.findIndex((t) => t.id === draggingId)
    const to = themes.findIndex((t) => t.id === targetId)
    if (from < 0 || to < 0) return
    const next = [...themes]
    const [moved] = next.splice(from, 1)
    next.splice(to, 0, moved)
    const reordered = next.map((t, index) => ({ ...t, sortOrder: index }))
    setThemes(reordered)
    setDraggingId(null)
    try {
      await Promise.all(reordered.map((t) => updateTheme(t.id, { sortOrder: t.sortOrder })))
    } catch (e) {
      toast.add({ title: "Reorder failed", description: e instanceof Error ? e.message : "", type: "error" })
      await load()
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <Toaster />
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-medium">Chat Themes</h1>
          <p className="text-sm text-muted-foreground">Manage themes delivered to the mobile app.</p>
        </div>
        <Button onClick={() => router.push("/dashboard/themes/new")}>New theme</Button>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-48 w-full" />
          ))}
        </div>
      ) : error ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-destructive">{error}</CardContent>
        </Card>
      ) : themes.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            No themes yet. Create your first one.
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {themes.map((theme) => (
            <Card
              key={theme.id}
              draggable
              onDragStart={() => setDraggingId(theme.id)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => handleDrop(theme.id)}
              className="cursor-move"
            >
              <CardContent className="flex flex-col gap-3 p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <StatusBadge status={theme.status} />
                    {theme.isPremium ? <Badge variant="secondary">Premium</Badge> : null}
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {theme.updatedAt ? new Date(theme.updatedAt).toLocaleString() : ""}
                  </span>
                </div>
                <div className="flex h-32 items-center justify-center rounded-lg border bg-muted/40">
                  {theme.previewKey ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={apiUrl(`/api/avatars/${theme.previewKey}`)}
                      alt={theme.name}
                      className="h-full w-full rounded-lg object-cover"
                    />
                  ) : (
                    <span className="text-xs text-muted-foreground">No preview</span>
                  )}
                </div>
                <div className="flex items-center justify-between">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{theme.name}</p>
                    <p className="truncate text-xs text-muted-foreground">{theme.slug}</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => router.push(`/dashboard/themes/${theme.id}`)}>
                    Edit
                  </Button>
                  {theme.status === "published" ? (
                    <Button size="sm" variant="outline" onClick={() => handleUnpublish(theme)}>
                      Unpublish
                    </Button>
                  ) : (
                    <Button size="sm" onClick={() => handlePublish(theme)}>
                      Publish
                    </Button>
                  )}
                  <Button size="sm" variant="ghost" onClick={() => handleDuplicate(theme)}>
                    Duplicate
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => handleArchive(theme)}>
                    Archive
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
void StatusBadge