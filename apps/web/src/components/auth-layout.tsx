import type { ReactNode } from 'react';

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  children: ReactNode;
}

/** Centered column with a heading, for login and similar pages (design/pages/login.pen). */
export function AuthLayout({ title, subtitle, children }: AuthLayoutProps) {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center p-4 md:p-6">
      <div className="flex w-full max-w-90 flex-col items-center gap-6">
        <div className="space-y-2 text-center">
          <h1 className="text-xl font-semibold">{title}</h1>
          <p className="text-sm text-muted-foreground">{subtitle}</p>
        </div>
        {children}
      </div>
    </main>
  );
}
