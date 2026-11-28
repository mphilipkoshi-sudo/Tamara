import { CheckCircle2, CircleDot, XCircle } from "lucide-react";
import { Badge } from "@/components/ui";

const SHORT: Record<string, string> = {
  appointmentscheduled: "Appointment",
  qualifiedtobuy: "Qualified",
  presentationscheduled: "Presentation",
  decisionmakerboughtin: "Decision maker in",
  contractsent: "Contract sent",
  closedwon: "Won",
  closedlost: "Lost",
};

/** Deal stage pill: icon + label (never colour alone). */
export function StageBadge({ stage, label, short }: { stage: string; label?: string; short?: boolean }) {
  const text = short ? (SHORT[stage] ?? label ?? stage) : (label ?? SHORT[stage] ?? stage);
  if (stage === "closedwon") return <Badge tone="success" icon={<CheckCircle2 aria-hidden />}>{text}</Badge>;
  if (stage === "closedlost") return <Badge tone="neutral" icon={<XCircle aria-hidden />}>{text}</Badge>;
  return (
    <Badge tone={stage === "contractsent" || stage === "decisionmakerboughtin" ? "accent" : "brand"} icon={<CircleDot aria-hidden />}>
      {text}
    </Badge>
  );
}

export const STAGE_SHORT = SHORT;
