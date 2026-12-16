import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/_app/_home/about')({
  component: About,
});

function About() {
  return (
    <div className="space-y-4">
      <h1 className="text-3xl font-bold">About</h1>
      <p>
        Each file in <code>src/routes</code> is a page: this one is{' '}
        <code>src/routes/_app/_home/about.tsx</code>.
      </p>
    </div>
  );
}
