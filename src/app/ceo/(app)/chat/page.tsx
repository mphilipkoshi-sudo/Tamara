import type { Metadata } from "next";
import { ChatPanel } from "@/components/chat/ChatPanel";
import { requireUser } from "@/lib/auth";
import { isChatConfigured } from "@/lib/chat/config";
import { getDataAsOf } from "@/lib/data";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Ask Tamra" };

export default async function AskTamraPage() {
  const user = await requireUser(["ceo"]);
  const asOf = await getDataAsOf();
  const firstName = user.name.trim().split(/\s+/)[0] || undefined;
  return (
    <div className="pt-2 sm:pt-4">
      <h1 className="sr-only">Ask Tamra</h1>
      <ChatPanel variant="page" asOf={asOf} firstName={firstName} available={isChatConfigured()} />
    </div>
  );
}
