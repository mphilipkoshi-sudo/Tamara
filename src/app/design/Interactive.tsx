"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Dialog } from "@/components/ui/Dialog";
import { useToast } from "@/components/ui/Toast";

export function DialogDemo() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Open dialog
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Deactivate user?"
        description="They will be signed out and cannot sign in until reactivated."
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={() => setOpen(false)}>
              Deactivate
            </Button>
          </>
        }
      >
        This action is recorded in the audit log.
      </Dialog>
    </>
  );
}

export function ToastDemo() {
  const { toast } = useToast();
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="secondary" onClick={() => toast({ title: "Export ready", description: "deals-2026-11-26.csv downloaded", tone: "success" })}>
        Success toast
      </Button>
      <Button variant="secondary" onClick={() => toast({ title: "Sync is 2 days old", description: "Figures may be out of date.", tone: "warning" })}>
        Warning toast
      </Button>
      <Button variant="secondary" onClick={() => toast({ title: "Could not load data", tone: "danger" })}>
        Error toast
      </Button>
    </div>
  );
}
