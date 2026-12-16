import type { ReactNode } from "react";
import { Link, type LinkProps } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { errorText } from "@/lib/finances/api";
import { cn } from "@/lib/utils";

interface DashboardCardProps {
  title: string;
  description?: ReactNode;
  /** «Ver todas»-style link at the top right. */
  link?: { label: string } & Pick<LinkProps, "to" | "search">;
  /** Loading the card's data for the first time: shows its skeleton. */
  loading?: boolean;
  error?: unknown;
  className?: string;
  children?: ReactNode;
}

/** A dashboard card: title, description, its own link, skeleton and error (spec 5.2). */
export function DashboardCard({
  title,
  description,
  link,
  loading = false,
  error,
  className,
  children,
}: DashboardCardProps) {
  return (
    <Card className={cn("gap-4", className)}>
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <CardTitle>{title}</CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </div>
        {link && (
          <Button
            variant="ghost"
            size="sm"
            className="shrink-0"
            nativeButton={false}
            render={<Link to={link.to} search={link.search} />}
          >
            {link.label}
          </Button>
        )}
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-3">
        {error ? (
          <p className="text-sm text-destructive">No se pudo cargar: {errorText(error)}</p>
        ) : loading ? (
          <CardSkeleton />
        ) : (
          children
        )}
      </CardContent>
    </Card>
  );
}

function CardSkeleton() {
  return (
    <div aria-label="Cargando" className="flex animate-pulse flex-col gap-2">
      <div className="h-6 w-2/5 rounded-md bg-muted" />
      <div className="h-4 w-4/5 rounded-md bg-muted" />
      <div className="h-4 w-3/5 rounded-md bg-muted" />
    </div>
  );
}

/** A card's empty state. */
export function CardEmpty({ children }: { children: ReactNode }) {
  return <p className="text-sm text-muted-foreground">{children}</p>;
}
