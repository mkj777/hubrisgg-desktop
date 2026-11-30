import { Toast } from "radix-ui";
import { X } from "lucide-react";

import { Button } from "@/components/ui/button";

export type Notice = { id: number; title: string; message: string };

/** Notices that pop up at the bottom right and leave on their own. */
export function Notices({
  notices,
  onDismiss,
}: {
  notices: Notice[];
  onDismiss: (id: number) => void;
}) {
  // The provider is only mounted while there is something to show: after a notice
  // is closed under the pointer it stays paused, and the next one would not leave.
  if (notices.length === 0) return null;
  return (
    <Toast.Provider swipeDirection="right" duration={8000}>
      {notices.map((notice) => (
        <Toast.Root
          key={notice.id}
          onOpenChange={(open) => !open && onDismiss(notice.id)}
          className="relative rounded-lg bg-popover py-3 pr-11 pl-4 text-sm text-popover-foreground shadow-xl ring-1 ring-foreground/10 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:slide-in-from-right-4"
        >
          <Toast.Title className="font-semibold break-words">{notice.title}</Toast.Title>
          <Toast.Description className="text-muted-foreground">
            {notice.message}
          </Toast.Description>
          <Toast.Close asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Dismiss"
              className="absolute top-2 right-2"
            >
              <X />
            </Button>
          </Toast.Close>
        </Toast.Root>
      ))}
      <Toast.Viewport className="fixed right-4 bottom-4 z-[60] flex w-80 flex-col gap-2 outline-none" />
    </Toast.Provider>
  );
}
