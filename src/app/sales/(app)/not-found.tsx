import { SearchX } from "lucide-react";
import { ButtonLink, Card, EmptyState } from "@/components/ui";

export default function SalesNotFound() {
  return (
    <Card>
      <EmptyState
        icon={<SearchX aria-hidden />}
        title="We couldn't find that record"
        description="It may not exist in the latest CRM snapshot, or it isn't available to your account."
        action={<ButtonLink href="/sales" variant="secondary" size="sm">Back to overview</ButtonLink>}
      />
    </Card>
  );
}
