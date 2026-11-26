"use client"

import { useParams } from "next/navigation"
import { ThemeEditor } from "@/components/theme-editor"

export default function EditThemePage() {
  const params = useParams<{ id: string }>()
  return <ThemeEditor themeId={params.id} />
}
