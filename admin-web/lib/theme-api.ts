import { apiDelete, apiGet, apiPost, apiPut } from "@/lib/auth"

export type ThemeStatus = "draft" | "published" | "archived"

export type ThemeSummary = {
  id: string
  slug: string
  name: string
  status: ThemeStatus
  isPremium: boolean
  sortOrder: number
  config: unknown
  wallpaperKey: string | null
  previewKey: string | null
  createdAt?: number
  updatedAt?: number
  publishedAt?: number | null
}

export type AuditEntry = {
  id: string
  adminId: string
  action: string
  themeId: string | null
  createdAt: number
}

export type UploadUrl = {
  key: string
  uploadUrl: string
  method: "PUT"
  maxBytes: number
}

export async function listThemes(): Promise<ThemeSummary[]> {
  return apiGet<ThemeSummary[]>("/api/admin/themes")
}

export async function getTheme(id: string): Promise<ThemeSummary> {
  const themes = await listThemes()
  const theme = themes.find((t) => t.id === id)
  if (!theme) throw new Error("Theme not found")
  return theme
}

export async function createTheme(body: Record<string, unknown>): Promise<{ id: string }> {
  return apiPost<{ id: string }>("/api/admin/themes", body)
}

export async function updateTheme(id: string, body: Record<string, unknown>): Promise<{ id: string }> {
  return apiPut<{ id: string }>(`/api/admin/themes/${id}`, body)
}

export async function publishTheme(id: string): Promise<{ id: string; version: number }> {
  return apiPost<{ id: string; version: number }>(`/api/admin/themes/${id}/publish`, {})
}

export async function unpublishTheme(id: string): Promise<{ id: string; version: number }> {
  return apiPost<{ id: string; version: number }>(`/api/admin/themes/${id}/unpublish`, {})
}

export async function archiveTheme(id: string): Promise<{ id: string }> {
  return apiDelete<{ id: string }>(`/api/admin/themes/${id}`)
}

export async function createUploadUrl(kind: "wallpaper" | "preview", contentType: string): Promise<UploadUrl> {
  return apiPost<UploadUrl>("/api/admin/themes/upload-url", { kind, contentType })
}

export async function uploadImage(kind: "wallpaper" | "preview", file: File): Promise<string> {
  const { key, uploadUrl } = await createUploadUrl(kind, file.type)
  const response = await fetch(
    `${process.env.NEXT_PUBLIC_API_BASE_URL ?? "https://backend.anshulshakya18168.workers.dev"}${uploadUrl}`,
    {
      method: "PUT",
      headers: { "Content-Type": file.type },
      body: file,
    }
  )
  if (!response.ok) throw new Error("Upload failed")
  return key
}
