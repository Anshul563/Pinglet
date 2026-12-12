"use client"

import { useEffect, useRef, useState } from "react"
import { apiUrl } from "@/lib/auth"
import {
  MAX_APK_BYTES,
  activateAppRelease,
  createAppRelease,
  deactivateAppRelease,
  isGithubReleaseAssetUrl,
  listAppReleases,
  sha256File,
  uploadReleaseApk,
  type AppRelease,
} from "@/lib/app-releases-api"
import { Badge } from "@/components/ui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Progress } from "@/components/ui/progress"
import { Skeleton } from "@/components/ui/skeleton"
import { Switch } from "@/components/ui/switch"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { toast } from "@/components/ui/toast"

type UploadStage = "resolving" | "hashing" | "creating" | "uploading" | "activating"
type AttachMode = "upload" | "link"

const STAGE_LABELS: Record<UploadStage, string> = {
  resolving: "Reading GitHub release metadata…",
  hashing: "Computing SHA-256 checksum…",
  creating: "Reserving release version…",
  uploading: "Uploading APK…",
  activating: "Publishing release…",
}

const MAX_VERSION_CODE = 2_147_483_647

function parseVersionCode(value: string, label: string, allowZero: boolean): number {
  const trimmed = value.trim()
  if (!/^\d+$/.test(trimmed)) {
    throw new Error(`${label} must be a whole number`)
  }
  const parsed = Number(trimmed)
  if (
    !Number.isSafeInteger(parsed) ||
    parsed > MAX_VERSION_CODE ||
    (!allowZero && parsed < 1)
  ) {
    throw new Error(`${label} is out of range`)
  }
  return parsed
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  const units = ["KB", "MB", "GB"]
  let value = bytes / 1024
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit += 1
  }
  return `${value.toFixed(value >= 10 ? 0 : 1)} ${units[unit]}`
}

function isApkFile(file: File): boolean {
  return /\.apk$/i.test(file.name)
}

export default function AppUpdatesPage() {
  const [releases, setReleases] = useState<AppRelease[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [versionCode, setVersionCode] = useState("")
  const [versionName, setVersionName] = useState("")
  const [minSupportedVersionCode, setMinSupportedVersionCode] = useState("")
  const [notes, setNotes] = useState("")
  const [attachMode, setAttachMode] = useState<AttachMode>("upload")
  const [githubUrl, setGithubUrl] = useState("")
  const [file, setFile] = useState<File | null>(null)
  const [autoActivate, setAutoActivate] = useState(true)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [stage, setStage] = useState<UploadStage | null>(null)
  const [uploadProgress, setUploadProgress] = useState<number | null>(null)
  const [uploadingId, setUploadingId] = useState<string | null>(null)
  const [actionId, setActionId] = useState<string | null>(null)

  const creating = stage !== null
  const busy = creating || uploadingId !== null || actionId !== null
  const activeRelease = releases.find((release) => release.isActive) ?? null
  const latestVersionCode = releases.reduce(
    (max, release) => Math.max(max, release.versionCode),
    0
  )

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await listAppReleases()
      setReleases(data)
      const nextVersion = data.reduce(
        (max, release) => Math.max(max, release.versionCode),
        0
      ) + 1
      setVersionCode((previous) => (previous.trim() ? previous : String(nextVersion)))
      setMinSupportedVersionCode((previous) => (previous.trim() ? previous : "0"))
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load app releases")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load()
  }, [])

  const resetForm = () => {
    setVersionCode("")
    setVersionName("")
    setMinSupportedVersionCode("")
    setNotes("")
    setGithubUrl("")
    setFile(null)
    if (fileInputRef.current) fileInputRef.current.value = ""
  }

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0] ?? null
    if (!selected) {
      setFile(null)
      return
    }
    if (!isApkFile(selected)) {
      toast.add({
        title: "Choose an .apk file",
        description: "Only Android APK files can be uploaded.",
        type: "error",
      })
      event.target.value = ""
      return
    }
    if (selected.size > MAX_APK_BYTES) {
      toast.add({
        title: "APK is too large",
        description: `The maximum upload size is ${formatBytes(MAX_APK_BYTES)}.`,
        type: "error",
      })
      event.target.value = ""
      return
    }
    setFile(selected)
  }

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault()
    if (busy) return

    const usingLink = attachMode === "link"
    const apkFile = usingLink ? null : file
    const trimmedGithubUrl = githubUrl.trim()

    if (!usingLink && !apkFile) {
      toast.add({ title: "Attach an APK file", type: "error" })
      return
    }
    if (usingLink && !isGithubReleaseAssetUrl(trimmedGithubUrl)) {
      toast.add({
        title: "Paste a GitHub release APK link",
        description:
          "Use a direct asset link such as https://github.com/<owner>/<repo>/releases/download/<tag>/<file>.apk",
        type: "error",
      })
      return
    }

    let parsedVersionCode: number
    let parsedMinSupported: number
    let parsedNotes: string[]
    try {
      parsedVersionCode = parseVersionCode(versionCode, "Version code", false)
      parsedMinSupported = parseVersionCode(
        minSupportedVersionCode || "0",
        "Minimum supported version",
        true
      )
      if (parsedMinSupported > parsedVersionCode) {
        throw new Error("Minimum supported version cannot exceed the release version")
      }
      if (!versionName.trim()) {
        throw new Error("Version name is required")
      }
      if (versionName.trim().length > 64) {
        throw new Error("Version name must be 64 characters or fewer")
      }
      parsedNotes = notes
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean)
      if (parsedNotes.length > 30) {
        throw new Error("Add at most 30 release notes")
      }
      if (parsedNotes.some((note) => note.length > 500)) {
        throw new Error("Each release note must be 500 characters or fewer")
      }
      if (apkFile && apkFile.size > MAX_APK_BYTES) {
        throw new Error(`The maximum upload size is ${formatBytes(MAX_APK_BYTES)}`)
      }
    } catch (e) {
      toast.add({
        title: "Check the release details",
        description: e instanceof Error ? e.message : "Invalid release details",
        type: "error",
      })
      return
    }

    let createdId: string | null = null
    let uploaded = false

    try {
      if (apkFile) {
        setStage("hashing")
        setUploadProgress(null)
        const sha256 = await sha256File(apkFile)

        setStage("creating")
        const created = await createAppRelease({
          versionCode: parsedVersionCode,
          versionName: versionName.trim(),
          minSupportedVersionCode: parsedMinSupported,
          sha256,
          sizeBytes: apkFile.size,
          notes: parsedNotes,
        })
        createdId = created.id
        if (!created.uploadUrl) {
          throw new Error("The server did not return an upload URL.")
        }

        setStage("uploading")
        setUploadProgress(0)
        await uploadReleaseApk(created.uploadUrl, apkFile, sha256, (percent) =>
          setUploadProgress(percent)
        )
        uploaded = true
      } else {
        setStage("resolving")
        setUploadProgress(null)
        const created = await createAppRelease({
          versionCode: parsedVersionCode,
          versionName: versionName.trim(),
          minSupportedVersionCode: parsedMinSupported,
          sourceUrl: trimmedGithubUrl,
          notes: parsedNotes,
        })
        createdId = created.id
        // The APK already lives on GitHub, so the release is installable now.
        uploaded = true
      }

      if (autoActivate && createdId) {
        setStage("activating")
        await activateAppRelease(createdId)
      }

      toast.add({
        title: `Version ${versionName.trim()} ready`,
        description: autoActivate
          ? "Published to the sideload channel."
          : usingLink
            ? "Linked to GitHub. Activate it when you are ready to publish."
            : "Uploaded. Activate it when you are ready to publish.",
        type: "success",
      })
      resetForm()
      await load()
    } catch (e) {
      const description = e instanceof Error ? e.message : "Unknown error"
      if (createdId && uploaded) {
        toast.add({
          title: "Release saved but not published",
          description: `${description} Use Activate in the releases table to publish it.`,
          type: "error",
        })
        resetForm()
      } else if (createdId) {
        toast.add({
          title: "Release saved without an APK",
          description: `${description} Upload the APK from the releases table to finish.`,
          type: "error",
        })
        resetForm()
      } else {
        toast.add({
          title: "Could not create the release",
          description,
          type: "error",
        })
      }
      await load()
    } finally {
      setStage(null)
      setUploadProgress(null)
    }
  }

  const handleActivate = async (release: AppRelease) => {
    setActionId(release.id)
    try {
      await activateAppRelease(release.id)
      toast.add({
        title: "Release activated",
        description: `Version ${release.versionName} is now the sideload latest.`,
        type: "success",
      })
      await load()
    } catch (e) {
      toast.add({
        title: "Activation failed",
        description: e instanceof Error ? e.message : "Unknown error",
        type: "error",
      })
    } finally {
      setActionId(null)
    }
  }

  const handleDeactivate = async (release: AppRelease) => {
    setActionId(release.id)
    try {
      await deactivateAppRelease(release.id)
      toast.add({
        title: "Release deactivated",
        description: `Version ${release.versionName} is no longer published.`,
        type: "success",
      })
      await load()
    } catch (e) {
      toast.add({
        title: "Deactivation failed",
        description: e instanceof Error ? e.message : "Unknown error",
        type: "error",
      })
    } finally {
      setActionId(null)
    }
  }

  const handleExistingUpload = async (release: AppRelease, nextFile: File) => {
    if (!isApkFile(nextFile)) {
      toast.add({ title: "Choose an .apk file", type: "error" })
      return
    }
    if (nextFile.size !== release.sizeBytes) {
      toast.add({
        title: "APK does not match the release",
        description: `This release expects exactly ${formatBytes(release.sizeBytes)}.`,
        type: "error",
      })
      return
    }

    setUploadingId(release.id)
    setUploadProgress(null)
    try {
      const sha256 = await sha256File(nextFile)
      if (sha256 !== release.sha256) {
        throw new Error(
          "This APK's SHA-256 does not match the checksum registered for the release."
        )
      }
      setUploadProgress(0)
      await uploadReleaseApk(
        apiUrl(`/api/admin/app/releases/${release.id}/apk`),
        nextFile,
        sha256,
        (percent) => setUploadProgress(percent)
      )
      toast.add({
        title: "APK uploaded",
        description: `Version ${release.versionName} can now be activated.`,
        type: "success",
      })
      await load()
    } catch (e) {
      toast.add({
        title: "Upload failed",
        description: e instanceof Error ? e.message : "Unknown error",
        type: "error",
      })
    } finally {
      setUploadingId(null)
      setUploadProgress(null)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-xl font-medium">App Updates</h1>
        <p className="text-sm text-muted-foreground">
          Create sideload releases and attach the APK that the Android app will
          download and install. Upload an APK file or paste a GitHub release
          link.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card size="sm">
          <CardContent className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">Published release</span>
            <span className="font-medium">
              {activeRelease ? `v${activeRelease.versionName}` : "None"}
            </span>
            <span className="text-xs text-muted-foreground">
              {activeRelease
                ? `versionCode ${activeRelease.versionCode}`
                : "The sideload channel has no active release"}
            </span>
          </CardContent>
        </Card>
        <Card size="sm">
          <CardContent className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">Latest version code</span>
            <span className="font-medium">{latestVersionCode || "—"}</span>
            <span className="text-xs text-muted-foreground">
              Next suggested code: {latestVersionCode + 1}
            </span>
          </CardContent>
        </Card>
        <Card size="sm">
          <CardContent className="flex flex-col gap-1">
            <span className="text-xs text-muted-foreground">Stored releases</span>
            <span className="font-medium">{releases.length}</span>
            <span className="text-xs text-muted-foreground">
              {releases.filter((release) => release.uploaded).length} with an APK
            </span>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>New release</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreate} className="flex flex-col gap-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="flex flex-col gap-2">
                <Label htmlFor="version-code">Version code</Label>
                <Input
                  id="version-code"
                  inputMode="numeric"
                  value={versionCode}
                  onChange={(e) => setVersionCode(e.target.value)}
                  placeholder="e.g. 12"
                  disabled={busy}
                />
                <p className="text-xs text-muted-foreground">
                  Must increase with every release.
                </p>
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="version-name">Version name</Label>
                <Input
                  id="version-name"
                  value={versionName}
                  onChange={(e) => setVersionName(e.target.value)}
                  placeholder="e.g. 1.4.0"
                  disabled={busy}
                />
                <p className="text-xs text-muted-foreground">
                  Shown in the app update prompt.
                </p>
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="min-supported">Minimum supported code</Label>
                <Input
                  id="min-supported"
                  inputMode="numeric"
                  value={minSupportedVersionCode}
                  onChange={(e) => setMinSupportedVersionCode(e.target.value)}
                  placeholder="e.g. 8"
                  disabled={busy}
                />
                <p className="text-xs text-muted-foreground">
                  Older builds are asked to update.
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <Label>APK source</Label>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={attachMode === "upload" ? "default" : "outline"}
                  onClick={() => setAttachMode("upload")}
                  disabled={busy}
                >
                  Upload .apk file
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={attachMode === "link" ? "default" : "outline"}
                  onClick={() => setAttachMode("link")}
                  disabled={busy}
                >
                  Paste GitHub release link
                </Button>
              </div>

              {attachMode === "upload" ? (
                <div className="mt-1 flex flex-col gap-2">
                  <Label htmlFor="apk-file">APK file</Label>
                  <Input
                    id="apk-file"
                    ref={fileInputRef}
                    type="file"
                    accept=".apk,application/vnd.android.package-archive"
                    onChange={handleFileChange}
                    disabled={busy}
                    className="file:mr-3 file:rounded-full file:bg-primary file:px-3 file:py-1 file:text-primary-foreground file:hover:bg-primary/80"
                  />
                  <p className="text-xs text-muted-foreground">
                    {file
                      ? `${file.name} · ${formatBytes(file.size)}`
                      : `Maximum ${formatBytes(MAX_APK_BYTES)}. The SHA-256 checksum is computed in your browser and verified before storing.`}
                  </p>
                </div>
              ) : (
                <div className="mt-1 flex flex-col gap-2">
                  <Label htmlFor="github-url">GitHub release link</Label>
                  <Input
                    id="github-url"
                    type="url"
                    inputMode="url"
                    value={githubUrl}
                    onChange={(e) => setGithubUrl(e.target.value)}
                    placeholder="https://github.com/Anshul563/Pinglet/releases/download/v1.0.0/Pinglet-1.0.0.apk"
                    disabled={busy}
                  />
                  <p className="text-xs text-muted-foreground">
                    Paste the direct <code>.apk</code> asset link from a GitHub
                    release. The server reads its size and SHA-256 from GitHub,
                    so the file stays on GitHub. The version code must match the
                    APK&apos;s Android build version code.
                  </p>
                </div>
              )}
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="notes">Release notes</Label>
              <Textarea
                id="notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={"One note per line\ne.g. Fixed message sync on slow networks"}
                disabled={busy}
              />
            </div>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <label className="flex items-center gap-2 text-sm">
                <Switch
                  checked={autoActivate}
                  onCheckedChange={setAutoActivate}
                  disabled={busy}
                />
                Publish immediately after saving
              </label>
              <Button
                type="submit"
                disabled={
                  busy ||
                  (attachMode === "upload" ? !file : !githubUrl.trim())
                }
              >
                {creating ? "Creating…" : "Create release"}
              </Button>
            </div>

            {creating ? (
              <div className="flex flex-col gap-2 rounded-2xl bg-muted/40 p-4">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium">
                    {stage ? STAGE_LABELS[stage] : "Working…"}
                  </span>
                  {stage === "uploading" && uploadProgress !== null ? (
                    <span className="tabular-nums text-muted-foreground">
                      {uploadProgress}%
                    </span>
                  ) : null}
                </div>
                <Progress
                  value={stage === "uploading" ? (uploadProgress ?? 0) : null}
                />
              </div>
            ) : null}
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Releases</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {uploadingId ? (
            <div className="flex flex-col gap-2 rounded-2xl bg-muted/40 p-4">
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium">Uploading APK…</span>
                <span className="tabular-nums text-muted-foreground">
                  {uploadProgress ?? 0}%
                </span>
              </div>
              <Progress value={uploadProgress ?? 0} />
            </div>
          ) : null}

          {loading ? (
            <div className="flex flex-col gap-2">
              {Array.from({ length: 4 }).map((_, index) => (
                <Skeleton key={index} className="h-12 w-full" />
              ))}
            </div>
          ) : error ? (
            <div className="py-8 text-center text-sm text-destructive">{error}</div>
          ) : releases.length === 0 ? (
            <div className="py-10 text-center text-sm text-muted-foreground">
              No releases yet. Create your first sideload update above.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Version</TableHead>
                    <TableHead>Notes</TableHead>
                    <TableHead>Size</TableHead>
                    <TableHead>Min supported</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Created</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {releases.map((release) => {
                    const rowBusy =
                      actionId === release.id || uploadingId === release.id
                    return (
                      <TableRow key={release.id}>
                        <TableCell>
                          <div className="flex flex-col">
                            <span className="font-medium">
                              v{release.versionName}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              code {release.versionCode}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="max-w-[22rem]">
                          {release.notes.length > 0 ? (
                            <ul className="list-inside list-disc text-xs text-muted-foreground">
                              {release.notes.slice(0, 3).map((note, index) => (
                                <li key={index} className="truncate">
                                  {note}
                                </li>
                              ))}
                              {release.notes.length > 3 ? (
                                <li className="list-none text-muted-foreground/70">
                                  +{release.notes.length - 3} more
                                </li>
                              ) : null}
                            </ul>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-sm">
                          {formatBytes(release.sizeBytes)}
                        </TableCell>
                        <TableCell className="text-sm">
                          {release.minSupportedVersionCode}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap items-center gap-1">
                            {release.isActive ? (
                              <Badge>Active</Badge>
                            ) : (
                              <Badge variant="secondary">Inactive</Badge>
                            )}
                            {release.sourceUrl ? (
                              <Badge variant="outline">GitHub link</Badge>
                            ) : null}
                            {release.uploaded ? (
                              <Badge variant="outline">APK stored</Badge>
                            ) : (
                              <Badge variant="destructive">Pending upload</Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                          {release.createdAt
                            ? new Date(release.createdAt).toLocaleString()
                            : "—"}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap items-center justify-end gap-2">
                            {!release.sourceUrl ? (
                              <>
                                <input
                                  type="file"
                                  accept=".apk,application/vnd.android.package-archive"
                                  id={`apk-upload-${release.id}`}
                                  className="sr-only"
                                  disabled={busy}
                                  onChange={(event) => {
                                    const nextFile =
                                      event.currentTarget.files?.[0] ?? null
                                    event.currentTarget.value = ""
                                    if (nextFile) {
                                      void handleExistingUpload(release, nextFile)
                                    }
                                  }}
                                />
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={busy}
                                  onClick={() =>
                                    document
                                      .getElementById(`apk-upload-${release.id}`)
                                      ?.click()
                                  }
                                >
                                  {rowBusy && uploadingId === release.id
                                    ? "Uploading…"
                                    : release.uploaded
                                      ? "Replace APK"
                                      : "Upload APK"}
                                </Button>
                              </>
                            ) : null}
                            {release.isActive ? (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={busy}
                                onClick={() => void handleDeactivate(release)}
                              >
                                {actionId === release.id ? "Working…" : "Deactivate"}
                              </Button>
                            ) : (
                              <Button
                                size="sm"
                                disabled={busy || !release.uploaded}
                                onClick={() => void handleActivate(release)}
                              >
                                {actionId === release.id ? "Working…" : "Activate"}
                              </Button>
                            )}
                            {release.isActive ? (
                              <a
                                href={apiUrl(`/app/releases/${release.id}/apk`)}
                                className={buttonVariants({ variant: "ghost", size: "sm" })}
                                download
                              >
                                Download
                              </a>
                            ) : null}
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
