import {
  ApiError,
  AUTH_STORAGE_KEY,
  apiDelete,
  apiGet,
  apiPost,
  apiUrl,
  refreshAdminSession,
} from "@/lib/auth"
import { bytesToHex } from "@noble/hashes/utils.js"
import { sha256 } from "@noble/hashes/sha2.js"

export const MAX_APK_BYTES = 200 * 1024 * 1024
const HASH_CHUNK_BYTES = 8 * 1024 * 1024
export const APK_CONTENT_TYPE = "application/vnd.android.package-archive"

export type AppRelease = {
  id: string
  versionCode: number
  versionName: string
  minSupportedVersionCode: number
  apkKey: string
  /** Set when the APK is hosted on an external GitHub release link. */
  sourceUrl: string | null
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
  sha256?: string
  sizeBytes?: number
  /** Direct GitHub release asset link; the server resolves size and checksum. */
  sourceUrl?: string
  notes: string[]
}

export type CreatedAppRelease = {
  id: string
  versionCode: number
  apkKey: string
  uploadUrl?: string
  uploadMethod?: "PUT"
  uploadHeaders?: Record<string, string>
  sourceUrl?: string | null
  sha256?: string
  sizeBytes?: number
  uploaded?: boolean
}

/** True for direct GitHub release asset links that point at an .apk file. */
export function isGithubReleaseAssetUrl(value: string): boolean {
  try {
    const url = new URL(value.trim())
    return url.protocol === "https:"
      && (url.hostname === "github.com" || url.hostname === "www.github.com")
      && /\/releases\/download\/.+\/[^/]+\.apk$/i.test(url.pathname)
  } catch {
    return false
  }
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
  const hash = sha256.create()
  for (let offset = 0; offset < file.size; offset += HASH_CHUNK_BYTES) {
    const chunk = await file
      .slice(offset, Math.min(file.size, offset + HASH_CHUNK_BYTES))
      .arrayBuffer()
    hash.update(new Uint8Array(chunk))
  }
  return bytesToHex(hash.digest())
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
  const multipartPath = `${new URL(uploadUrl).pathname}/multipart`
  return uploadMultipartApk(multipartPath, file, sha256, onProgress)
}

async function uploadMultipartApk(
  multipartPath: string,
  file: File,
  sha256: string,
  onProgress?: (percent: number) => void
): Promise<void> {
  const started = await apiPost<{
    uploadId: string
    chunkSizeBytes: number
    partCount: number
  }>(`${multipartPath}/start`, {})
  if (
    !started.uploadId
    || !Number.isSafeInteger(started.chunkSizeBytes)
    || started.chunkSizeBytes < 5 * 1024 * 1024
    || started.partCount !== Math.ceil(file.size / started.chunkSizeBytes)
  ) {
    throw new Error("The server returned invalid multipart upload details.")
  }

  const parts: Array<{ partNumber: number; etag: string }> = []
  try {
    for (let partNumber = 1; partNumber <= started.partCount; partNumber += 1) {
      const start = (partNumber - 1) * started.chunkSizeBytes
      const end = Math.min(file.size, start + started.chunkSizeBytes)
      const part = await uploadMultipartPart(
        `${multipartPath}/part?uploadId=${encodeURIComponent(started.uploadId)}&partNumber=${partNumber}`,
        file.slice(start, end),
        (loaded) => {
          onProgress?.(Math.round(((start + loaded) / file.size) * 100))
        }
      )
      parts.push({ partNumber, etag: part.etag })
    }

    await apiPost(`${multipartPath}/complete`, {
      uploadId: started.uploadId,
      parts,
      sha256
    })
    onProgress?.(100)
  } catch (error) {
    try {
      await cancelMultipartUpload(multipartPath, started.uploadId)
    } catch (cancelError) {
      const uploadMessage = error instanceof Error ? error.message : String(error)
      const cancelMessage = cancelError instanceof Error
        ? cancelError.message
        : String(cancelError)
      throw new Error(`${uploadMessage} Multipart cleanup also failed: ${cancelMessage}`)
    }
    throw error
  }
}

function uploadMultipartPart(
  path: string,
  body: Blob,
  onProgress: (loaded: number) => void,
  hasRetried = false
): Promise<{ partNumber: number; etag: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open("PUT", apiUrl(path))
    xhr.setRequestHeader("Content-Type", "application/octet-stream")

    const token =
      typeof window !== "undefined"
        ? window.localStorage.getItem(AUTH_STORAGE_KEY)
        : null
    if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`)

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded)
    }

    xhr.onload = () => {
      if (xhr.status === 401 && !hasRetried) {
        void refreshAdminSession().then(
          (refreshed) => {
            if (!refreshed) {
              reject(new ApiError(401, "Your session has expired. Please sign in again."))
              return
            }
            void uploadMultipartPart(path, body, onProgress, true).then(resolve, reject)
          },
          reject
        )
        return
      }

      if (xhr.status < 200 || xhr.status >= 300) {
        reject(new ApiError(xhr.status, readErrorMessage(xhr)))
        return
      }

      try {
        const response = JSON.parse(xhr.responseText) as {
          data?: { partNumber?: number; etag?: string }
        }
        const part = response.data
        if (
          !part
          || !Number.isSafeInteger(part.partNumber)
          || typeof part.etag !== "string"
          || !part.etag
        ) {
          throw new Error("The server returned invalid multipart part details.")
        }
        resolve({ partNumber: part.partNumber as number, etag: part.etag })
      } catch (error) {
        reject(error)
      }
    }

    xhr.onerror = () =>
      reject(new ApiError(0, "Network error while uploading the APK"))
    xhr.onabort = () => reject(new ApiError(0, "APK upload was cancelled"))
    xhr.send(body)
  })
}

async function cancelMultipartUpload(
  multipartPath: string,
  uploadId: string
): Promise<void> {
  await apiDelete(
    `${multipartPath}?uploadId=${encodeURIComponent(uploadId)}`
  )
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
