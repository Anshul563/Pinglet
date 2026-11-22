import { z } from "zod";

export const RegisterSchema = z.object({
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().min(1).max(80),
  age: z.number().int().min(13).max(120),
  email: z.preprocess(
    (value) => (typeof value === "string" ? value.trim().toLowerCase() : value),
    z.email().max(254)
  ),
  password: z.string().min(8).max(128)
});

export const LoginSchema = z.object({
  identifier: z.string().trim().min(1).max(254),
  password: z.string().min(1).max(128)
});

export const RefreshSchema = z.object({
  refreshToken: z.string().min(1)
});

export type RegisterInput = z.infer<typeof RegisterSchema>;
