import { AlertTriangle } from "lucide-react";
import { Avatar, Badge, cn, formatDateTime } from "@/components/ui";

export type FeedMessage = {
  id: string;
  createdAt: string;
  fromName: string | null;
  content: string;
  importance: string | null;
  channelName?: string | null;
};

/** A Teams-style message list (server component). Newest first, as given. */
export function MessageFeed({ messages, showChannel, dense }: { messages: FeedMessage[]; showChannel?: boolean; dense?: boolean }) {
  return (
    <ol className="divide-y divide-line">
      {messages.map((m) => {
        const flagged = m.importance === "high" || m.importance === "urgent";
        return (
          <li key={m.id} className={cn("flex gap-3", dense ? "py-3" : "py-4")}>
            <Avatar name={m.fromName ?? "?"} size="sm" className="mt-0.5 shrink-0" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="text-[13.5px] font-semibold text-ink">{m.fromName ?? "Unknown"}</span>
                <time dateTime={m.createdAt} className="text-[12px] text-ink-3 tabular">
                  {formatDateTime(m.createdAt)}
                </time>
                {showChannel && m.channelName ? (
                  <Badge tone="neutral" size="sm">
                    {m.channelName}
                  </Badge>
                ) : null}
                {flagged ? (
                  <Badge tone={m.importance === "urgent" ? "danger" : "warning"} size="sm" icon={<AlertTriangle aria-hidden />}>
                    {m.importance === "urgent" ? "Urgent" : "Important"}
                  </Badge>
                ) : null}
              </div>
              <p className="mt-1 text-[14px] leading-6 text-ink-2 [overflow-wrap:anywhere]">{m.content}</p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
