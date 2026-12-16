import type { ReactNode } from "react";
import { Ellipsis, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Table } from "@/components/ui/table";
import { cn } from "@/lib/utils";

export interface RowAction {
  label: string;
  icon: LucideIcon;
  onClick: () => void;
  destructive?: boolean;
}

/** A list's table, on wide screens only: narrow ones show `ListCards` (spec 5.0). */
export function ListTable({ children }: { children: ReactNode }) {
  return (
    <div className="hidden overflow-hidden rounded-xl border md:block">
      <Table className="[&_td]:px-3 [&_td]:py-3 [&_th]:px-3 [&_th]:font-normal [&_th]:text-muted-foreground">
        {children}
      </Table>
    </div>
  );
}

/** The same list as cards, on narrow screens only. */
export function ListCards({ children }: { children: ReactNode }) {
  return <ul className="flex flex-col gap-3 md:hidden">{children}</ul>;
}

/** A card of `ListCards`, with the row's actions in a «⋯» menu. */
export function ListCard({
  children,
  actions,
  className,
}: {
  children: ReactNode;
  actions?: RowAction[];
  className?: string;
}) {
  return (
    <li>
      <Card size="sm" className={cn("relative px-4", className)}>
        {children}
        {actions && actions.length > 0 && (
          <div className="absolute top-2 right-2">
            <RowActionsMenu actions={actions} />
          </div>
        )}
      </Card>
    </li>
  );
}

/** The row's actions as icon buttons, for a table cell. */
export function RowActionButtons({ actions }: { actions: RowAction[] }) {
  return (
    <div className="flex items-center gap-1">
      {actions.map(({ label, icon: Icon, onClick }) => (
        <Button
          key={label}
          variant="ghost"
          size="icon"
          aria-label={label}
          title={label}
          onClick={onClick}
        >
          <Icon />
        </Button>
      ))}
    </div>
  );
}

/** The row's actions as a «⋯» menu, destructive ones last. */
export function RowActionsMenu({ actions }: { actions: RowAction[] }) {
  const sorted = [...actions].sort((a, b) => Number(!!a.destructive) - Number(!!b.destructive));

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label="Acciones" />}>
        <Ellipsis />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {sorted.map(({ label, icon: Icon, onClick, destructive }) => (
          <DropdownMenuItem
            key={label}
            variant={destructive ? "destructive" : "default"}
            onClick={onClick}
          >
            <Icon />
            {label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
