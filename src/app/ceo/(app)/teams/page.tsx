import { requireUser } from "@/lib/auth";
import { getLatestMessages } from "@/lib/data";
import { Card, CardHeader, EmptyState, PageHeader, Stack, formatDateTime, formatNumber } from "@/components/ui";
import { ChannelNav } from "@/components/ceo/ChannelNav";
import { ImportanceToggle } from "@/components/ceo/ImportanceToggle";
import { MessageFeed, type FeedMessage } from "@/components/ceo/MessageFeed";
import { param, withParams, type SearchParams } from "@/components/ceo/params";

export const metadata = { title: "Team chat" };

const PER_CHANNEL = 50; // the data layer's maximum per channel

export default async function CeoTeamsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const user = await requireUser(["ceo"]);
  const sp = await searchParams;
  const all = await getLatestMessages(user, { perChannel: PER_CHANNEL });
  const requested = param(sp, "channel");
  const channelId = all.some((c) => c.channelId === requested) ? (requested as string) : null;
  const importantOnly = param(sp, "importance") === "high";

  // "Important" = high or urgent. The data layer filters "high" only, so fetch those across all history
  // and add urgent messages from the latest-per-channel set.
  const high = importantOnly ? await getLatestMessages(user, { perChannel: PER_CHANNEL, importance: "high", channelId: channelId ?? undefined }) : [];

  const nameOf = new Map(all.map((c) => [c.channelId, c.name]));
  const scope = channelId ? all.filter((c) => c.channelId === channelId) : all;
  let messages: FeedMessage[] = scope.flatMap((c) => c.messages.map((m) => ({ ...m, channelName: c.name })));
  if (importantOnly) {
    const byId = new Map<string, FeedMessage>();
    for (const c of high) for (const m of c.messages) byId.set(m.id, { ...m, channelName: nameOf.get(m.channelId) ?? null });
    for (const m of messages) if (m.importance === "urgent") byId.set(m.id, m);
    messages = [...byId.values()];
  }
  messages.sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0));
  if (!channelId && !importantOnly) messages = messages.slice(0, 40);

  const total = all.reduce((s, c) => s + c.messageCount, 0);
  const current = channelId ? all.find((c) => c.channelId === channelId) : null;
  const links = [
    { id: null, name: "All channels", count: total, href: withParams("/ceo/teams", sp, { channel: undefined }) },
    ...all.map((c) => ({ id: c.channelId, name: c.name, description: c.description, count: c.messageCount, href: withParams("/ceo/teams", sp, { channel: c.channelId }) })),
  ];
  const latestAt = current?.latestAt ?? all.map((c) => c.latestAt).filter((x): x is string => !!x).sort().at(-1) ?? null;

  return (
    <Stack>
      <PageHeader
        eyebrow="Team chat · Microsoft Teams"
        title={current ? `# ${current.name}` : "What the team is saying"}
        description={
          current?.description ??
          `${formatNumber(total)} messages across ${formatNumber(all.length)} channels${latestAt ? `, latest ${formatDateTime(latestAt)}` : ""}. Read only.`
        }
        actions={
          <ImportanceToggle
            allHref={withParams("/ceo/teams", sp, { importance: undefined })}
            importantHref={withParams("/ceo/teams", sp, { importance: "high" })}
            active={importantOnly ? "important" : "all"}
          />
        }
      />
      <div className="grid gap-4 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <aside className="min-w-0">
          <ChannelNav channels={links} active={channelId} />
        </aside>
        <Card className="min-w-0">
          <CardHeader
            title={importantOnly ? "Important messages" : current ? "Latest messages" : "Latest across all channels"}
            subtitle={
              importantOnly
                ? `${formatNumber(messages.length)} high-importance or urgent messages`
                : current
                  ? `Newest first · showing ${formatNumber(messages.length)} of ${formatNumber(current.messageCount)}`
                  : `Newest first · showing ${formatNumber(messages.length)} of ${formatNumber(total)}`
            }
          />
          <div className="px-5 pb-2 sm:px-6">
            {messages.length ? (
              <MessageFeed messages={messages} showChannel={!channelId} />
            ) : (
              <EmptyState size="compact" title="No messages" description="Nothing matches this filter." />
            )}
          </div>
        </Card>
      </div>
    </Stack>
  );
}
