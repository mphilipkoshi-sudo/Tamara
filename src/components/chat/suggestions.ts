// Suggested questions for Ask Tamra. Icon names map to lucide icons inside ChatPanel (client).

export type SuggestionIcon = "receipt" | "target" | "megaphone" | "trend" | "package" | "layers";

export interface Suggestion {
  question: string;
  domain: "Finance" | "Sales" | "Marketing" | "Operations";
  icon: SuggestionIcon;
}

export const DEFAULT_SUGGESTIONS: Suggestion[] = [
  { question: "What's our overdue AR by customer?", domain: "Finance", icon: "receipt" },
  { question: "Who is furthest behind target this month?", domain: "Sales", icon: "target" },
  { question: "Which campaign has the best ROAS?", domain: "Marketing", icon: "megaphone" },
  { question: "How has net profit moved over the last 6 months?", domain: "Finance", icon: "trend" },
  { question: "Which products are at or below reorder level, and is stock on the way?", domain: "Operations", icon: "package" },
  { question: "What's in the open pipeline by stage and account manager?", domain: "Sales", icon: "layers" },
];
