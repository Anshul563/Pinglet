import { z } from "zod";
import { UsernameSchema } from "./username";

export const CreateDirectChatSchema = z.object({
  username: UsernameSchema
});

const MessageTextSchema = z
  .string()
  .min(1)
  .max(4000)
  .refine((value) => value.trim().length > 0, {
    message: "Message text cannot be empty"
  });

export const SendMessageSchema = z
  .object({
    clientMessageId: z.string().trim().min(1).max(64),
    // A message can be an image with no caption, so text is optional when an
    // attachment is present.
    text: z.string().max(4000).optional(),
    attachmentId: z.string().trim().min(1).max(64).optional(),
    replyToMessageId: z.string().trim().min(1).max(64).optional()
  })
  .refine(
    (value) =>
      (value.text?.trim().length ?? 0) > 0 ||
      (value.attachmentId?.length ?? 0) > 0,
    { message: "A message needs text or an attachment" }
  );

export const EditMessageSchema = z.object({
  text: MessageTextSchema
});

export const DeleteMessageScopeSchema = z.enum(["me", "everyone"]);

export const ToggleReactionSchema = z.object({
  emoji: z
    .string()
    .trim()
    .min(1)
    .max(32)
    .refine((value) => value.length > 0, {
      message: "Reaction cannot be empty"
    })
});

export const SetChatMuteSchema = z.object({
  muted: z.boolean()
});
