import { z } from "zod"

const HexColor = z.string().regex(/^#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/)

const GradientStop = z
  .object({
    color: HexColor,
    offset: z.number().min(0).max(1).optional(),
  })
  .strict()

const Gradient = z
  .object({
    stops: z.array(GradientStop).min(2).max(4),
    angle: z.number().optional(),
  })
  .strict()

export const ThemeConfigV1 = z
  .object({
    colors: z
      .object({
        primary: HexColor,
        secondary: HexColor.optional(),
        background: HexColor,
        surface: HexColor,
        text: HexColor,
        accent: HexColor,
      })
      .strict(),
    radius: z.number().int().min(0).max(32),
    wallpaper: z.discriminatedUnion("type", [
      z.object({ type: z.literal("solid"), color: HexColor }).strict(),
      z.object({ type: z.literal("gradient"), gradient: Gradient }).strict(),
      z
        .object({ type: z.literal("image"), key: z.string().min(1).max(512) })
        .strict(),
    ]),
    gradients: z.array(Gradient).max(4).optional(),
  })
  .strict()

export type ThemeConfigV1Input = z.infer<typeof ThemeConfigV1>

void HexColor
void GradientStop
void Gradient
