import { useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { Info, LoaderCircle } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { errorText } from "@/lib/finances/api";

/** `pendingComponent` of the finance pages. */
export function PagePending() {
  return (
    <div className="grid flex-1 place-items-center text-muted-foreground">
      <LoaderCircle aria-label="Cargando" className="animate-spin" />
    </div>
  );
}

/** `errorComponent` of the finance pages: the server's message and a retry. */
export function PageError({ error }: ErrorComponentProps) {
  const router = useRouter();

  return (
    <Alert variant="destructive">
      <Info />
      <AlertTitle>No se pudo cargar la página</AlertTitle>
      <AlertDescription className="flex flex-col items-start gap-3">
        <span>{errorText(error)}</span>
        <Button variant="outline" size="sm" onClick={() => void router.invalidate()}>
          Reintentar
        </Button>
      </AlertDescription>
    </Alert>
  );
}

/** An error of a form or a dialog, from the server. */
export function FormError({ title, message }: { title: string; message: string | null }) {
  if (!message) return null;

  return (
    <Alert variant="destructive">
      <Info />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  );
}
