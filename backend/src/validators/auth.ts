import { z } from "zod";

const EmailSchema = z.preprocess(
  (value) => (typeof value === "string" ? value.trim().toLowerCase() : value),
  z.email().max(254)
);

export const OtpCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, "Enter the 6-digit code");

export const RegisterSchema = z.object({
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().min(1).max(80),
  age: z.number().int().min(13).max(120),
  email: EmailSchema,
  password: z.string().min(8).max(128)
});

export const LoginSchema = z.object({
  identifier: z.string().trim().min(1).max(254),
  password: z.string().min(1).max(128)
});

export const RefreshSchema = z.object({
  refreshToken: z.string().min(1)
});

export const VerifyEmailSchema = z.object({
  email: EmailSchema,
  code: OtpCodeSchema
});

export const ResendVerificationSchema = z.object({
  email: EmailSchema
});

export const ForgotPasswordSchema = z.object({
  email: EmailSchema
});

export const ResetPasswordSchema = z.object({
  email: EmailSchema,
  code: OtpCodeSchema,
  newPassword: z.string().min(8).max(128)
});

export type RegisterInput = z.infer<typeof RegisterSchema>;
