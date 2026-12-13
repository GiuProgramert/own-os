import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { API_PREFIX, type HealthResponse } from "@repo/shared";

export const Route = createFileRoute("/")({
  component: Home,
});

function Home() {
  const [data, setData] = useState<HealthResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/${API_PREFIX}/health`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<HealthResponse>;
      })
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
      {error && <p className="text-red-600">Error: {error}</p>}
      {!error && !data && <p>Loading…</p>}
      {data && (
        <pre className="overflow-x-auto rounded-lg bg-gray-500/15 p-4">
          {JSON.stringify(data, null, 2)}
        </pre>
      )}
    </>
  );
}
