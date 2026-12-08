import { z } from "zod";
import { UsernameSchema } from "./username";

export const CreateDirectChatSchema = z.object({
  username: UsernameSchema
});

export const SendMessageSchema = z.object({
  clientMessageId: z.string().trim().min(1).max(64),
  text: z
    .string()
    .min(1)
    .max(4000)
    .refine((value) => value.trim().length > 0, {
      message: "Message text cannot be empty"
    })
});

export const SetChatMuteSchema = z.object({
  muted: z.boolean()
});
