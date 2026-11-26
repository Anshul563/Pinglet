"use client"

import { ThemeConfigV1, type ThemeConfigV1Input } from "@/lib/theme-config"

type Props = {
  config: ThemeConfigV1Input | null
  mode: "light" | "dark"
}

function color(value: string | undefined, fallback: string) {
  return value || fallback
}

export function ThemePreview({ config, mode }: Props) {
  const colors = config?.colors
  const radius = config?.radius ?? 12
  const background = color(colors?.background, mode === "light" ? "#F7F7F7" : "#0A0A0A")
  const surface = color(colors?.surface, mode === "light" ? "#FFFFFF" : "#1A1A1A")
  const text = color(colors?.text, mode === "light" ? "#1B1030" : "#F7F7F7")
  const accent = color(colors?.accent, "#A828F5")
  const primary = color(colors?.primary, accent)

  const messages = [
    { side: "left", text: "Hey! How are you?" },
    { side: "right", text: "Doing great, thanks!" },
    { side: "left", text: "Want to grab coffee later?" },
    { side: "right", text: "Sure, 3pm works." },
    { side: "left", text: "Perfect, see you then.", reply: "Sure, 3pm works." },
    { side: "right", text: "See you!" },
  ]

  return (
    <div className="flex items-center justify-center">
      <div
        className="relative w-[320px] overflow-hidden rounded-[40px] border-4 border-zinc-800 bg-black shadow-xl"
        style={{ height: 640 }}
      >
        <div className="absolute inset-0" style={{ background, color: text }}>
          <div className="flex h-12 items-center gap-2 px-4 pt-6">
            <div className="h-6 w-6 rounded-full" style={{ background: accent }} />
            <div className="flex gap-1">
              <span className="rounded-full px-2 py-0.5 text-[10px]" style={{ background: surface, color: text }}>
                All
              </span>
              <span className="rounded-full px-2 py-0.5 text-[10px]" style={{ background: accent, color: "#fff" }}>
                Unread
              </span>
              <span className="rounded-full px-2 py-0.5 text-[10px]" style={{ background: surface, color: text }}>
                Groups
              </span>
            </div>
          </div>
          <div className="flex flex-col gap-2 px-3 py-2">
            <div className="mx-auto rounded-full px-2 py-0.5 text-[9px]" style={{ background: surface, color: text, opacity: 0.7 }}>
              Today
            </div>
            {messages.map((m, i) => (
              <div key={i} className={`flex ${m.side === "right" ? "justify-end" : "justify-start"}`}>
                <div
                  className="max-w-[70%] px-3 py-2 text-[11px]"
                  style={{
                    background: m.side === "right" ? primary : surface,
                    color: m.side === "right" ? "#fff" : text,
                    borderRadius: radius,
                  }}
                >
                  {m.reply ? (
                    <div className="mb-1 rounded-md px-2 py-1 text-[9px] opacity-70" style={{ background: "rgba(0,0,0,0.12)" }}>
                      {m.reply}
                    </div>
                  ) : null}
                  {m.text}
                </div>
              </div>
            ))}
          </div>
          <div className="absolute bottom-0 left-0 right-0 p-3">
            <div
              className="flex items-center gap-2 px-3 py-2"
              style={{ background: surface, borderRadius: radius * 2, color: text }}
            >
              <span className="text-[11px] opacity-60">Message…</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
void ThemeConfigV1