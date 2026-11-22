import { z } from "zod";
import { UsernameSchema } from "./username";

export const CreateDirectChatSchema = z.object({
  username: UsernameSchema
});
