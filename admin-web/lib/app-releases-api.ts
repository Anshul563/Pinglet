import { ApiError, AUTH_STORAGE_KEY, apiGet, apiPost } from "@/lib/auth"

export const MAX_APK_BYTES = 100 * 1024 * 1024
export const APK_CONTENT_TYPE = "application/vnd.android.package-archive"

export type AppRelease = {
  id: string
  versionCode: number
  versionName: string
  minSupportedVersionCode: number
  apkKey: string
  sha256: string
  sizeBytes: number
  notes: string[]
  isActive: boolean
  uploaded: boolean
  createdAt: number
}

export type CreateAppReleaseInput = {
  versionCode: number
  versionName: string
  minSupportedVersionCode: number
  sha256: string
  sizeBytes: number
  notes: string[]
}

export type CreatedAppRelease = {
  id: string
  versionCode: number
  apkKey: string
  uploadUrl: string
  uploadMethod: "PUT"
  uploadHeaders: Record<string, string>
}

export async function listAppReleases(): Promise<AppRelease[]> {
  return apiGet<AppRelease[]>("/api/admin/app/releases")
}

export async function createAppRelease(
  input: CreateAppReleaseInput
): Promise<CreatedAppRelease> {
  return apiPost<CreatedAppRelease>("/api/admin/app/releases", input)
}

export async function activateAppRelease(id: string): Promise<{ id: string }> {
  return apiPost<{ id: string }>(`/api/admin/app/releases/${id}/activate`, {})
}

export async function deactivateAppRelease(id: string): Promise<{ id: string }> {
  return apiPost<{ id: string }>(`/api/admin/app/releases/${id}/deactivate`, {})
}

/**
 * Hash the APK locally so the SHA-256 we register in the release metadata is
 * exactly the digest of the bytes we are about to upload. The backend verifies
 * the bytes again before storing them in R2.
 */
export async function sha256File(file: File): Promise<string> {
  if (typeof crypto === "undefined" || !crypto.subtle) {
    throw new Error("This browser cannot compute SHA-256. Use a secure (https) connection.")
  }
  const buffer = await file.arrayBuffer()
  const digest = await crypto.subtle.digest("SHA-256", buffer)
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("")
}

/**
 * Upload the APK with XHR instead of fetch so the UI can show real upload
 * progress for large files.
 */
export function uploadReleaseApk(
  uploadUrl: string,
  file: File,
  sha256: string,
  onProgress?: (percent: number) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open("PUT", uploadUrl)
    xhr.setRequestHeader("Content-Type", APK_CONTENT_TYPE)
    xhr.setRequestHeader("X-Content-SHA256", sha256)

    const token =
      typeof window !== "undefined"
        ? window.localStorage.getItem(AUTH_STORAGE_KEY)
        : null
    if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`)

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        onProgress(Math.round((event.loaded / event.total) * 100))
      }
    }

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(100)
        resolve()
        return
      }
      reject(new ApiError(xhr.status, readErrorMessage(xhr)))
    }

    xhr.onerror = () =>
      reject(new ApiError(0, "Network error while uploading the APK"))
    xhr.onabort = () => reject(new ApiError(0, "APK upload was cancelled"))

    xhr.send(file)
  })
}

function readErrorMessage(xhr: XMLHttpRequest): string {
  const fallback = `Upload failed (${xhr.status})`
  try {
    const body = JSON.parse(xhr.responseText) as {
      message?: string
      data?: { message?: string }
    }
    return body?.message ?? body?.data?.message ?? fallback
  } catch {
    return fallback
  }
}
