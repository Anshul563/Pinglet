import { and, eq, ne, or } from "drizzle-orm";
import type { AppDb } from "../db";
import { blocksTable, chatParticipantsTable } from "../db/schema";

/**
 * A user may use a chat only while they are a participant, the peer exists,
 * and neither side has blocked the other. Shared by the message/history routes
 * and the Ably token endpoint so both enforce the same rule.
 */
export async function isChatParticipant(
  db: AppDb,
  conversationId: string,
  userId: string
): Promise<boolean> {
  const [participant] = await db
    .select({ user_id: chatParticipantsTable.user_id })
    .from(chatParticipantsTable)
    .where(
      and(
        eq(chatParticipantsTable.conversation_id, conversationId),
        eq(chatParticipantsTable.user_id, userId)
      )
    )
    .limit(1);
  if (!participant) return false;

  const [peer] = await db
    .select({ user_id: chatParticipantsTable.user_id })
    .from(chatParticipantsTable)
    .where(
      and(
        eq(chatParticipantsTable.conversation_id, conversationId),
        ne(chatParticipantsTable.user_id, userId)
      )
    )
    .limit(1);

  return Boolean(peer && !(await isBlocked(db, userId, peer.user_id)));
}

async function isBlocked(
  db: AppDb,
  firstUserId: string,
  secondUserId: string
): Promise<boolean> {
  const [block] = await db
    .select({ blocker_id: blocksTable.blocker_id })
    .from(blocksTable)
    .where(
      or(
        and(
          eq(blocksTable.blocker_id, firstUserId),
          eq(blocksTable.blocked_id, secondUserId)
        ),
        and(
          eq(blocksTable.blocker_id, secondUserId),
          eq(blocksTable.blocked_id, firstUserId)
        )
      )
    )
    .limit(1);

  return Boolean(block);
}
