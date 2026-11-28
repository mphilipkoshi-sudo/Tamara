/** Short pipeline-stage names that fit funnel labels on narrow cards. */
const SHORT: Record<string, string> = {
  appointmentscheduled: "Appointment",
  qualifiedtobuy: "Qualified",
  presentationscheduled: "Presentation",
  decisionmakerboughtin: "Decision maker in",
  contractsent: "Contract sent",
  closedwon: "Won",
  closedlost: "Lost",
};
export const shortStage = (stage: string, label: string) => SHORT[stage] ?? label;
