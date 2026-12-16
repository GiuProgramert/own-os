import { ChevronLeft } from "lucide-react";
import { Button } from "@/components/ui/button";

/** The «<» before a page title, back to `href` (an address of this app). */
export function BackLink({ href, onClick }: { href: string; onClick: () => void }) {
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label="Volver"
      nativeButton={false}
      render={
        <a
          href={href}
          onClick={(event) => {
            event.preventDefault();
            onClick();
          }}
        />
      }
    >
      <ChevronLeft />
    </Button>
  );
}
