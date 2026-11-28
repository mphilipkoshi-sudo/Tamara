import "server-only";

import { asc, desc, eq, sql } from "drizzle-orm";
import { assertAccess, type SessionUser } from "@/lib/contracts";
import { teamsChannels, teamsMessages } from "@/lib/db/schema";
import { getDb, n } from "./_shared";

// Domain "teams" (CEO only).

export interface TeamsMessageRow {
  id: string;
  channelId: string;
  createdAt: string; // ISO timestamp
  fromId: string | null;
  fromName: string | null;
  content: string; // plain text (contentType "text" in this dataset)
  importance: string | null; // normal | high
}

export interface ChannelWithMessages {
  channelId: string;
  name: string;
  description: string | null;
  messageCount: number;
  latestAt: string | null;
  messages: TeamsMessageRow[]; // newest first
}

/** Latest N messages per channel (default 5, max 50). Optionally a single channel. Channels in API order. */
export async function getLatestMessages(
  user: SessionUser,
  f: { perChannel?: number; channelId?: string; importance?: "high" } = {},
): Promise<ChannelWithMessages[]> {
  assertAccess(user, "teams");
  const db = await getDb();
  const per = Math.min(50, Math.max(1, f.perChannel ?? 5));
  const channels = await db
    .select({
      id: teamsChannels.id,
      name: teamsChannels.displayName,
      description: teamsChannels.description,
      // fully qualified: inside the subquery an unqualified "id" would bind to teams_messages.id
      count: sql<number>`(select count(*) from teams_messages m where m.channel_id = teams_channels.id)`,
      latest: sql<string | null>`(select max(m.created_at) from teams_messages m where m.channel_id = teams_channels.id)`,
    })
    .from(teamsChannels)
    .where(f.channelId ? eq(teamsChannels.id, f.channelId) : undefined)
    .orderBy(asc(sql`rowid`));
  const out: ChannelWithMessages[] = [];
  for (const c of channels) {
    const msgs = await db
      .select({
        id: teamsMessages.id,
        channelId: teamsMessages.channelId,
        createdAt: teamsMessages.createdAt,
        fromId: teamsMessages.fromId,
        fromName: teamsMessages.fromName,
        content: teamsMessages.content,
        importance: teamsMessages.importance,
      })
      .from(teamsMessages)
      .where(
        f.importance
          ? sql`${teamsMessages.channelId} = ${c.id} and ${teamsMessages.importance} = ${f.importance}`
          : eq(teamsMessages.channelId, c.id),
      )
      .orderBy(desc(teamsMessages.createdAt), desc(teamsMessages.id))
      .limit(per);
    out.push({ channelId: c.id, name: c.name, description: c.description, messageCount: n(c.count), latestAt: c.latest, messages: msgs });
  }
  return out;
}

/** High-importance messages across all channels, newest first (for the alerts panel). */
export async function getImportantMessages(user: SessionUser, f: { limit?: number } = {}): Promise<(TeamsMessageRow & { channelName: string | null })[]> {
  assertAccess(user, "teams");
  const db = await getDb();
  return db
    .select({
      id: teamsMessages.id,
      channelId: teamsMessages.channelId,
      channelName: teamsChannels.displayName,
      createdAt: teamsMessages.createdAt,
      fromId: teamsMessages.fromId,
      fromName: teamsMessages.fromName,
      content: teamsMessages.content,
      importance: teamsMessages.importance,
    })
    .from(teamsMessages)
    .leftJoin(teamsChannels, eq(teamsChannels.id, teamsMessages.channelId))
    .where(eq(teamsMessages.importance, "high"))
    .orderBy(desc(teamsMessages.createdAt))
    .limit(Math.min(100, Math.max(1, f.limit ?? 10)));
}
