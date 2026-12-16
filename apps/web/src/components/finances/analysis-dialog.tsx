import { useEffect, useRef, useState } from "react";
import type { AnalysisPromptResponse, MovementsQuery } from "@repo/shared";
import { Check, Copy } from "lucide-react";
import { FormError } from "@/components/finances/page-states";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "@/lib/api";
import { financesApi } from "@/lib/finances/api";
import { formatDay } from "@/lib/finances/format";

interface AnalysisDialogProps {
  open: boolean;
  onClose: () => void;
  /** Filters and the period to analyze (`from` and `to` both set). */
  query: MovementsQuery & { from: string; to: string };
}

/**
 * «Prompt para analizar tus movimientos» (spec 5.7): a text to copy into the
 * user's own AI assistant. The app never calls a model.
 */
export function AnalysisDialog({ open, onClose, query }: AnalysisDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent showCloseButton={false} className="sm:max-w-2xl">
        {open && <AnalysisContent query={query} />}
      </DialogContent>
    </Dialog>
  );
}

function AnalysisContent({ query }: { query: AnalysisDialogProps["query"] }) {
  const [result, setResult] = useState<AnalysisPromptResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Generated when the dialog opens.
  useEffect(() => {
    let cancelled = false;

    financesApi.analysisPrompt(query).then(
      (response) => {
        if (cancelled) return;

        setResult(response);
        setText(response.text);
      },
      (err: unknown) => {
        if (cancelled) return;

        const invalidFilters = err instanceof ApiError && err.status === 400;

        setError(invalidFilters ? "Filtros inválidos" : "No se pudo generar el prompt");
      },
    );

    return () => {
      cancelled = true;
    };
  }, [query]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setCopyFailed(false);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // The browser doesn't allow it: select the text to copy by hand.
      textareaRef.current?.select();
      setCopyFailed(true);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>Prompt para analizar tus movimientos</DialogTitle>
        <DialogDescription>
          Período: {formatDay(query.from)} al {formatDay(query.to)}. Copialo y pegalo en tu agente
          de IA.
        </DialogDescription>
      </DialogHeader>

      <FormError title="No se pudo generar el prompt" message={error} />

      {!result && !error && (
        <div aria-label="Cargando" className="h-64 animate-pulse rounded-lg bg-muted" />
      )}

      {result && result.count === 0 && (
        <p className="text-sm text-muted-foreground">
          No hay movimientos para analizar con estos filtros.
        </p>
      )}

      {result && result.count > 0 && (
        <>
          {result.truncated && (
            <p className="text-sm text-muted-foreground">
              El período tiene más de 1000 movimientos: el prompt incluye solo los primeros 1000.
            </p>
          )}
          <Textarea
            ref={textareaRef}
            aria-label="Prompt"
            className="h-72 font-mono text-xs"
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
          <p className="text-xs text-muted-foreground">
            El texto es editable. La app no llama a ningún modelo: solo arma el texto para que lo
            copies.
          </p>
          {copyFailed && (
            <p className="text-sm text-destructive">
              No se pudo copiar automáticamente: el texto quedó seleccionado, copialo a mano.
            </p>
          )}
        </>
      )}

      <div className="flex gap-2">
        {result && result.count > 0 && (
          <Button onClick={() => void copy()}>
            {copied ? <Check /> : <Copy />}
            {copied ? "¡Copiado!" : "Copiar"}
          </Button>
        )}
        <DialogClose render={<Button variant="outline" />}>Cerrar</DialogClose>
      </div>
    </div>
  );
}
