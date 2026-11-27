"use client"

import { useEffect, useMemo, useState, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Switch } from "@/components/ui/switch"
import { toast } from "@/components/ui/toast"
import { Toaster } from "@/components/ui/toast"
import { ThemePreview } from "@/components/theme-preview"
import { ThemeConfigV1, type ThemeConfigV1Input } from "@/lib/theme-config"
import { isLowContrast } from "@/lib/contrast"
import {
  archiveTheme,
  createTheme,
  getTheme,
  publishTheme,
  unpublishTheme,
  updateTheme,
  uploadImage,
  type AuditEntry,
} from "@/lib/theme-api"
import { apiGet } from "@/lib/auth"

function ColorField({
  label,
  value,
  onChange,
  warning,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  warning?: boolean
}) {
  const hex = value.startsWith("#") ? value.slice(0, 7) : "#000000"
  const alpha = value.length === 9 ? parseInt(value.slice(7, 9), 16) : 255
  return (
    <div className="flex flex-col gap-1">
      <Label className="text-xs">{label}</Label>
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={hex}
          onChange={(e) => onChange(e.target.value + (alpha === 255 ? "" : alpha.toString(16).padStart(2, "0")))}
          className="h-8 w-8 cursor-pointer rounded border"
        />
        <Input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-8 text-xs"
        />
        {warning ? <Badge variant="destructive">Low contrast</Badge> : null}
      </div>
    </div>
  )
}

function ColorSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className="grid grid-cols-2 gap-3">{children}</CardContent>
    </Card>
  )
}

const DEFAULT_CONFIG: ThemeConfigV1Input = {
  colors: {
    primary: "#A828F5",
    background: "#0A0A0A",
    surface: "#1A1A1A",
    text: "#F7F7F7",
    accent: "#C77DFF",
  },
  radius: 12,
  wallpaper: { type: "solid", color: "#0A0A0A" },
}

export function ThemeEditor({ themeId }: { themeId?: string }) {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [publishing, setPublishing] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [previewMode, setPreviewMode] = useState<"light" | "dark">("dark")
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [confirmName, setConfirmName] = useState("")
  const [tab, setTab] = useState<"editor" | "audit">("editor")
  const [audit, setAudit] = useState<AuditEntry[]>([])

  const [slug, setSlug] = useState("")
  const [name, setName] = useState("")
  const [isPremium, setIsPremium] = useState(false)
  const [sortOrder, setSortOrder] = useState(0)
  const [status, setStatus] = useState<"draft" | "published" | "archived">("draft")
  const [config, setConfig] = useState<ThemeConfigV1Input>(DEFAULT_CONFIG)
  const [wallpaperKey, setWallpaperKey] = useState<string | null>(null)
  const [previewKey, setPreviewKey] = useState<string | null>(null)
  const markDirty = () => setDirty(true)

  useEffect(() => {
    if (!themeId) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLoading(false)
      return
    }
    let cancelled = false
    ;(async () => {
      try {
        const theme = await getTheme(themeId)
        if (cancelled) return
        setSlug(theme.slug)
        setName(theme.name)
        setIsPremium(theme.isPremium)
        setSortOrder(theme.sortOrder)
        setStatus(theme.status)
        setConfig((theme.config as ThemeConfigV1Input) ?? DEFAULT_CONFIG)
        setWallpaperKey(theme.wallpaperKey)
        setPreviewKey(theme.previewKey)
        try {
          const entries = await apiGet<AuditEntry[]>(`/api/admin/themes/${theme.id}/audit`)
          if (!cancelled) setAudit(entries)
        } catch {
          // audit endpoint may not exist; ignore
        }
      } catch (e) {
        toast.add({ title: "Failed to load theme", description: e instanceof Error ? e.message : "", type: "error" })
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [themeId])

  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (dirty) {
        e.preventDefault()
        e.returnValue = ""
      }
    }
    window.addEventListener("beforeunload", handler)
    return () => window.removeEventListener("beforeunload", handler)
  }, [dirty])

  const validate = (): boolean => {
    const result = ThemeConfigV1.safeParse(config)
    const nextErrors: Record<string, string> = {}
    if (!slug.trim()) nextErrors.slug = "Slug is required"
    if (!name.trim()) nextErrors.name = "Name is required"
    if (!result.success) {
      for (const issue of result.error.issues) {
        nextErrors[issue.path.join(".")] = issue.message
      }
    }
    setErrors(nextErrors)
    return Object.keys(nextErrors).length === 0
  }

  const buildBody = () => ({
    slug,
    name,
    status,
    isPremium,
    sortOrder,
    config,
    wallpaperKey,
    previewKey,
  })

  const handleSave = async () => {
    if (!validate()) return
    setSaving(true)
    try {
      if (themeId) {
        await updateTheme(themeId, buildBody())
      } else {
        const created = await createTheme(buildBody())
        router.replace(`/dashboard/themes/${created.id}`)
      }
      setDirty(false)
      toast.add({ title: "Draft saved", type: "success" })
    } catch (e) {
      toast.add({ title: "Save failed", description: e instanceof Error ? e.message : "", type: "error" })
    } finally {
      setSaving(false)
    }
  }

  const handlePublish = async () => {
    if (!validate()) return
    // first publish requires typing the name
    const isFirstPublish = status !== "published"
    if (isFirstPublish && confirmName !== name) {
      toast.add({ title: "Type the theme name to confirm", type: "error" })
      return
    }
    setPublishing(true)
    try {
      let id = themeId
      if (id) {
        await updateTheme(id, buildBody())
      } else {
        const created = await createTheme(buildBody())
        id = created.id
        router.replace(`/dashboard/themes/${id}`)
      }
      await publishTheme(id)
      setStatus("published")
      setDirty(false)
      setConfirmOpen(false)
      setConfirmName("")
      toast.add({ title: "Published", description: "Live for all users", type: "success" })
    } catch (e) {
      toast.add({ title: "Publish failed", description: e instanceof Error ? e.message : "", type: "error" })
    } finally {
      setPublishing(false)
    }
  }

  const handleUnpublish = async () => {
    if (!themeId) return
    try {
      await unpublishTheme(themeId)
      setStatus("draft")
      toast.add({ title: "Unpublished", type: "success" })
    } catch (e) {
      toast.add({ title: "Unpublish failed", description: e instanceof Error ? e.message : "", type: "error" })
    }
  }

  const handleArchive = async () => {
    if (!themeId) return
    try {
      await archiveTheme(themeId)
      toast.add({ title: "Archived", type: "success" })
      router.push("/dashboard/themes")
    } catch (e) {
      toast.add({ title: "Archive failed", description: e instanceof Error ? e.message : "", type: "error" })
    }
  }

  const handleImageUpload = async (kind: "wallpaper" | "preview", file: File) => {
    try {
      const key = await uploadImage(kind, file)
      if (kind === "wallpaper") {
        setWallpaperKey(key)
        setConfig((prev) => ({ ...prev, wallpaper: { type: "image", key } }))
      } else {
        setPreviewKey(key)
      }
      markDirty()
      toast.add({ title: "Uploaded", type: "success" })
    } catch (e) {
      toast.add({ title: "Upload failed", description: e instanceof Error ? e.message : "", type: "error" })
    }
  }

  const updateConfig = (patch: Partial<ThemeConfigV1Input>) => {
    setConfig((prev) => ({ ...prev, ...patch }))
    markDirty()
  }

  const updateColors = (patch: Partial<NonNullable<ThemeConfigV1Input["colors"]>>) => {
    setConfig((prev) => ({
      ...prev,
      colors: { ...prev.colors, ...patch },
    }))
    markDirty()
  }

  const wallpaper = config.wallpaper

  const lowContrastPairs = useMemo(() => {
    const c = config.colors
    const pairs: { label: string; fg: string; bg: string }[] = []
    if (c) {
      pairs.push({ label: "My bubble text", fg: "#FFFFFF", bg: c.primary })
      pairs.push({ label: "Other bubble text", fg: c.text, bg: c.secondary ?? c.surface })
      pairs.push({ label: "Composer text", fg: c.text, bg: c.surface })
      pairs.push({ label: "Date chip text", fg: c.text, bg: c.surface })
    }
    return pairs.filter((p) => isLowContrast(p.fg, p.bg))
  }, [config.colors])

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-muted border-t-primary" />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <Toaster />
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-medium">{themeId ? "Edit theme" : "New theme"}</h1>
          <p className="text-sm text-muted-foreground">Split editor with live preview.</p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            onClick={() => {
              if (dirty && !window.confirm("Discard unsaved changes?")) return
              router.push("/dashboard/themes")
            }}
          >
            Back
          </Button>
          <Button variant="outline" onClick={handleSave} disabled={saving}>
            {saving ? "Saving..." : "Save draft"}
          </Button>
          <Button onClick={() => setConfirmOpen(true)} disabled={publishing}>
            Publish
          </Button>
          {themeId ? (
            <Button variant="ghost" onClick={handleUnpublish}>
              Unpublish
            </Button>
          ) : null}
          {themeId ? (
            <Button variant="ghost" onClick={handleArchive}>
              Archive
            </Button>
          ) : null}
        </div>
      </div>

      <div className="flex gap-2">
        <Button size="sm" variant={tab === "editor" ? "default" : "outline"} onClick={() => setTab("editor")}>
          Editor
        </Button>
        <Button size="sm" variant={tab === "audit" ? "default" : "outline"} onClick={() => setTab("audit")}>
          Audit log
        </Button>
      </div>
      {tab === "editor" ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="flex flex-col gap-4">
              {Object.keys(errors).length > 0 ? (
                <Card>
                  <CardHeader>
                    <CardTitle>Fix these issues</CardTitle>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-1">
                    {Object.entries(errors).map(([field, message]) => (
                      <p key={field} className="text-xs text-destructive">
                        <span className="font-medium">{field}</span>: {message}
                      </p>
                    ))}
                  </CardContent>
                </Card>
              ) : null}
              <Card>
                <CardHeader>
                  <CardTitle>Basics</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-4">
                  <div className="flex flex-col gap-2">
                    <Label>Slug</Label>
                    <Input value={slug} onChange={(e) => { setSlug(e.target.value); markDirty() }} />
                    {errors.slug ? <p className="text-xs text-destructive">{errors.slug}</p> : null}
                  </div>
                  <div className="flex flex-col gap-2">
                    <Label>Name</Label>
                    <Input value={name} onChange={(e) => { setName(e.target.value); markDirty() }} />
                    {errors.name ? <p className="text-xs text-destructive">{errors.name}</p> : null}
                  </div>
                  <div className="flex items-center gap-3">
                    <Switch checked={isPremium} onCheckedChange={(v) => { setIsPremium(v); markDirty() }} />
                    <Label>Premium</Label>
                  </div>
                  <div className="flex flex-col gap-2">
                    <Label>Sort order</Label>
                    <Input
                      type="number"
                      value={sortOrder}
                      onChange={(e) => { setSortOrder(Number(e.target.value)); markDirty() }}
                    />
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Wallpaper</CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col gap-3">
                  <div className="flex gap-2">
                    {(["solid", "gradient", "image"] as const).map((t) => (
                      <Button
                        key={t}
                        size="sm"
                        variant={wallpaper?.type === t ? "default" : "outline"}
                        onClick={() => {
                          if (t === "solid") updateConfig({ wallpaper: { type: "solid", color: "#0A0A0A" } })
                          if (t === "gradient") updateConfig({ wallpaper: { type: "gradient", gradient: { stops: [{ color: "#0A0A0A" }, { color: "#A828F5" }], angle: 135 } } })
                          if (t === "image") updateConfig({ wallpaper: { type: "image", key: wallpaperKey ?? "" } })
                        }}
                      >
                        {t}
                      </Button>
                    ))}
                  </div>
                  {wallpaper?.type === "solid" ? (
                    <ColorField
                      label="Color"
                      value={wallpaper.color}
                      onChange={(v) => updateConfig({ wallpaper: { type: "solid", color: v } })}
                    />
                  ) : null}
                  {wallpaper?.type === "gradient" ? (
                    <div className="flex flex-col gap-2">
                      <Label>Angle</Label>
                      <Input
                        type="number"
                        value={wallpaper.gradient.angle ?? 0}
                        onChange={(e) =>
                          updateConfig({
                            wallpaper: {
                              type: "gradient",
                              gradient: { ...wallpaper.gradient, angle: Number(e.target.value) },
                            },
                          })
                        }
                      />
                      {wallpaper.gradient.stops.map((stop, i) => (
                        <div key={i} className="flex items-end gap-2">
                          <div className="flex-1">
                            <ColorField
                              label={`Stop ${i + 1}`}
                              value={stop.color}
                              onChange={(v) => {
                                const stops = [...wallpaper.gradient.stops]
                                stops[i] = { ...stops[i], color: v }
                                updateConfig({
                                  wallpaper: { type: "gradient", gradient: { ...wallpaper.gradient, stops } },
                                })
                              }}
                            />
                          </div>
                          {wallpaper.gradient.stops.length > 2 ? (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => {
                                const stops = wallpaper.gradient.stops.filter((_, index) => index !== i)
                                updateConfig({
                                  wallpaper: { type: "gradient", gradient: { ...wallpaper.gradient, stops } },
                                })
                              }}
                            >
                              Remove
                            </Button>
                          ) : null}
                        </div>
                      ))}
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          if (wallpaper.gradient.stops.length >= 4) return
                          const stops = [...wallpaper.gradient.stops, { color: "#FFFFFF" }]
                          updateConfig({ wallpaper: { type: "gradient", gradient: { ...wallpaper.gradient, stops } } })
                        }}
                      >
                        Add stop
                      </Button>
                    </div>
                  ) : null}
                  {wallpaper?.type === "image" ? (
                    <div className="flex flex-col gap-2">
                      <Label>Wallpaper image</Label>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                          const f = e.target.files?.[0]
                          if (f) void handleImageUpload("wallpaper", f)
                        }}
                      />
                      {wallpaperKey ? <p className="text-xs text-muted-foreground">{wallpaperKey}</p> : null}
                    </div>
                  ) : null}
                </CardContent>
              </Card>

              <ColorSection title="App bar">
                <ColorField
                  label="Background"
                  value={config.colors.background}
                  onChange={(v) => updateColors({ background: v })}
                />
                <ColorField
                  label="Text"
                  value={config.colors.text}
                  onChange={(v) => updateColors({ text: v })}
                  warning={isLowContrast(config.colors.text, config.colors.background)}
                />
              </ColorSection>

              <ColorSection title="My bubble">
                <ColorField
                  label="Bubble"
                  value={config.colors.primary}
                  onChange={(v) => updateColors({ primary: v })}
                  warning={isLowContrast("#FFFFFF", config.colors.primary)}
                />
                <p className="self-end text-xs text-muted-foreground">Text is white for contrast.</p>
              </ColorSection>

              <ColorSection title="Other bubble">
                <ColorField
                  label="Bubble"
                  value={config.colors.secondary ?? config.colors.surface}
                  onChange={(v) => updateColors({ secondary: v })}
                  warning={isLowContrast(config.colors.text, config.colors.secondary ?? config.colors.surface)}
                />
                <ColorField
                  label="Text"
                  value={config.colors.text}
                  onChange={(v) => updateColors({ text: v })}
                  warning={isLowContrast(config.colors.text, config.colors.secondary ?? config.colors.surface)}
                />
              </ColorSection>

              <ColorSection title="Composer">
                <ColorField
                  label="Background"
                  value={config.colors.surface}
                  onChange={(v) => updateColors({ surface: v })}
                  warning={isLowContrast(config.colors.text, config.colors.surface)}
                />
                <ColorField
                  label="Text"
                  value={config.colors.text}
                  onChange={(v) => updateColors({ text: v })}
                  warning={isLowContrast(config.colors.text, config.colors.surface)}
                />
              </ColorSection>

              <ColorSection title="Date chip">
                <ColorField
                  label="Background"
                  value={config.colors.surface}
                  onChange={(v) => updateColors({ surface: v })}
                />
                <ColorField
                  label="Text"
                  value={config.colors.text}
                  onChange={(v) => updateColors({ text: v })}
                  warning={isLowContrast(config.colors.text, config.colors.surface)}
                />
              </ColorSection>

              <ColorSection title="Accent">
                <ColorField
                  label="Accent"
                  value={config.colors.accent}
                  onChange={(v) => updateColors({ accent: v })}
                />
                <ColorField
                  label="Background"
                  value={config.colors.background}
                  onChange={(v) => updateColors({ background: v })}
                  warning={isLowContrast(config.colors.accent, config.colors.background)}
                />
              </ColorSection>

              <Card>
                <CardHeader>
                  <CardTitle>Radius</CardTitle>
                </CardHeader>
                <CardContent>
                  <Input
                    type="number"
                    value={config.radius}
                    onChange={(e) => updateConfig({ radius: Number(e.target.value) })}
                  />
                  {errors["radius"] ? <p className="text-xs text-destructive">{errors["radius"]}</p> : null}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Preview image</CardTitle>
                </CardHeader>
                <CardContent>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const f = e.target.files?.[0]
                      if (f) void handleImageUpload("preview", f)
                    }}
                  />
                  {previewKey ? <p className="text-xs text-muted-foreground">{previewKey}</p> : null}
                </CardContent>
              </Card>

              {lowContrastPairs.length > 0 ? (
                <Card>
                  <CardHeader>
                    <CardTitle>Contrast warnings</CardTitle>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-1">
                    {lowContrastPairs.map((p) => (
                      <p key={p.label} className="text-xs text-destructive">
                        {p.label}: {p.fg} on {p.bg} is below 4.5:1
                      </p>
                    ))}
                  </CardContent>
                </Card>
              ) : null}
            </div>

            <div className="flex flex-col items-center gap-3">
              <div className="flex items-center gap-2">
                <Button size="sm" variant={previewMode === "light" ? "default" : "outline"} onClick={() => setPreviewMode("light")}>
                  Light
                </Button>
                <Button size="sm" variant={previewMode === "dark" ? "default" : "outline"} onClick={() => setPreviewMode("dark")}>
                  Dark
                </Button>
              </div>
              <ThemePreview config={config} mode={previewMode} />
            </div>
          </div>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>Audit log</CardTitle>
            </CardHeader>
            <CardContent>
              {audit.length === 0 ? (
                <p className="text-sm text-muted-foreground">No audit entries.</p>
              ) : (
                <div className="flex flex-col gap-2">
                  {audit.map((entry) => (
                    <div key={entry.id} className="flex items-center justify-between border-b py-2 text-sm">
                      <span>{entry.action}</span>
                      <span className="text-xs text-muted-foreground">
                        {entry.adminId} · {new Date(entry.createdAt).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )}

      {confirmOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <Card className="w-full max-w-md">
            <CardHeader>
              <CardTitle>Publish theme</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <p className="text-sm text-muted-foreground">
                This changes the app for all users immediately.
              </p>
              <div className="flex flex-col gap-2">
                <Label>Type the theme name to confirm</Label>
                <Input value={confirmName} onChange={(e) => setConfirmName(e.target.value)} />
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setConfirmOpen(false)}>
                  Cancel
                </Button>
                <Button onClick={handlePublish} disabled={publishing || confirmName !== name}>
                  {publishing ? "Publishing..." : "Publish"}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : null}
    </div>
  )
}
void ColorField