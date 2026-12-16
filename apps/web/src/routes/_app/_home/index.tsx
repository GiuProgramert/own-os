import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { API_PREFIX, type HealthResponse } from "@repo/shared";
import { apiFetch } from "@/lib/api";

export const Route = createFileRoute("/_app/")({
  component: Home,
});

function Home() {
  const [data, setData] = useState<HealthResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch("/health")
      .then((res) => res.json() as Promise<HealthResponse>)
      .then(setData)
      .catch((err: unknown) =>
        setError(err instanceof Error ? err.message : String(err)),
      );
  }, []);

  return (
    <>
      <h1 className="text-3xl font-bold">React + NestJS</h1>
      <p>
        Backend response from <code>/{API_PREFIX}/health</code>:
      </p>
      {error && <p className="text-destructive">Error: {error}</p>}
      {!error && !data && <p>Loading…</p>}
      {data && (
        <pre className="overflow-x-auto rounded-lg bg-muted p-4">
          {JSON.stringify(data, null, 2)}
        </pre>
      )}
    </>
  );
}
