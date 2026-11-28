import { notFound } from "next/navigation";

// Component gallery for development only. Hidden in production unless explicitly enabled.
export default function DesignLayout({ children }: { children: React.ReactNode }) {
  if (process.env.NODE_ENV === "production" && process.env.ENABLE_DESIGN_GALLERY !== "1") notFound();
  return children;
}
