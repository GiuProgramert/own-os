import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/about')({
  component: About,
});

function About() {
  return (
    <>
      <h1 className="text-3xl font-bold">About</h1>
      <p>
        Each file in <code>src/routes</code> is a page: this one is{' '}
        <code>src/routes/about.tsx</code>.
      </p>
    </>
  );
}
